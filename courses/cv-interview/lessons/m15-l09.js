/* Lesson 15.9 · 3D Gaussian Splatting */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const bytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : (b / 1e3).toFixed(1) + " kB";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (typeof v === "string" && v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgbStr = (a, alpha) => `rgba(${a[0]},${a[1]},${a[2]},${alpha === undefined ? 1 : alpha})`;

/* The lab's training code: the same text was prototyped and measured in Node (seeds 1-5, budgets 50, 100, 200). */
/* lab core begin */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const GS = (function () {
  const W = 48, H = 48, P = W * H, CAP = 512;
  const ITERS = 1000;
  /* the drawing: ink in [0, 1] on a blank page, 4 x 4 supersampled */
  function ink(x, y) {
    let v = 0;
    const d1 = Math.hypot(x - 13, y - 13); if (d1 <= 7.5) v = Math.max(v, 0.85);
    const rr = Math.hypot(x - 35, y - 12); if (Math.abs(rr - 6) <= 1) v = Math.max(v, 0.7);
    const a = 35 * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ux = (x - 32) * ca + (y - 31) * sa, uy = -(x - 32) * sa + (y - 31) * ca;
    if (Math.abs(ux) <= 12 && Math.abs(uy) <= 2.5) v = Math.max(v, 0.55);
    const lx = 44 - 4, ly = 38 - 44, L = Math.hypot(lx, ly), t = ((x - 4) * lx + (y - 44) * ly) / (L * L), dd = Math.abs((x - 4) * ly - (y - 44) * lx) / L;
    if (t >= 0 && t <= 1 && dd <= 0.6) v = Math.max(v, 1.0);
    v = Math.max(v, 0.5 * Math.exp(-((x - 11) ** 2 + (y - 33) ** 2) / (2 * 25)));
    return v;
  }
  function makeImage() {
    const im = new Float64Array(P);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) s += ink(x + (a + 0.5) / 4, y + (b + 0.5) / 4); im[y * W + x] = s / 16; }
    return im;
  }
  const NP = 7; /* mx, my, log sx, log sy, theta, opacity logit, colour logit */
  const sig = (z) => 1 / (1 + Math.exp(-z)), logit = (p) => Math.log(p / (1 - p));
  const LR = [0.25, 0.25, 0.03, 0.03, 0.03, 0.05, 0.05];
  function create(seed, adaptive, budget) {
    const u = rngU(seed * 7919 + (adaptive ? 1 : 0)), g = gauss(u);
    const S = { seed, adaptive, budget, it: 0, n: 0, p: new Float64Array(CAP * NP), m: new Float64Array(CAP * NP), v: new Float64Array(CAP * NP),
      gacc: new Float64Array(CAP), gcnt: new Float64Array(CAP), target: TARGET || (TARGET = makeImage()), u, g, hist: [], img: new Float64Array(P) };
    const n0 = adaptive ? Math.max(4, Math.round(budget / 8)) : budget;
    const s0 = Math.log(0.5 * W / Math.sqrt(n0));
    for (let i = 0; i < n0; i++) add(S, [u() * W, u() * H, s0, s0, u() * Math.PI, logit(0.5), logit(0.5)]);
    forward(S, S.img); S.hist.push({ it: 0, psnr: psnr(S.img, S.target), n: S.n });
    return S;
  }
  let TARGET = null;
  function add(S, vals) { const k = S.n * NP; for (let j = 0; j < NP; j++) { S.p[k + j] = vals[j]; S.m[k + j] = 0; S.v[k + j] = 0; } S.gacc[S.n] = 0; S.gcnt[S.n] = 0; S.n++; }
  function copyTo(S, from, to) { for (let j = 0; j < NP; j++) { S.p[to * NP + j] = S.p[from * NP + j]; S.m[to * NP + j] = S.m[from * NP + j]; S.v[to * NP + j] = S.v[from * NP + j]; } S.gacc[to] = S.gacc[from]; S.gcnt[to] = S.gcnt[from]; }
  /* buffers */
  const TS = 8, TW = W / TS, TH = H / TS, TLIST = new Int32Array(TW * TH * CAP), TCNT = new Int32Array(TW * TH);
  const LIST = new Int32Array(P * CAP), AL = new Float64Array(P * CAP), CNT = new Int32Array(P), TEND = new Float64Array(P);
  const pre = { c: new Float64Array(CAP), s: new Float64Array(CAP), a: new Float64Array(CAP), b: new Float64Array(CAP), o: new Float64Array(CAP), col: new Float64Array(CAP), r: new Float64Array(CAP) };
  function prep(S) {
    for (let i = 0; i < S.n; i++) {
      const k = i * NP, sx = Math.exp(S.p[k + 2]), sy = Math.exp(S.p[k + 3]);
      pre.c[i] = Math.cos(S.p[k + 4]); pre.s[i] = Math.sin(S.p[k + 4]); pre.a[i] = 1 / (sx * sx); pre.b[i] = 1 / (sy * sy);
      pre.o[i] = sig(S.p[k + 5]); pre.col[i] = sig(S.p[k + 6]); pre.r[i] = 3 * Math.max(sx, sy);
    }
  }
  /* forward: front-to-back alpha blending in index order (index = depth order) */
  function forward(S, out) {
    prep(S);
    const n = S.n, p = S.p;
    /* bin Gaussians into 8 x 8 tiles by their 3-sigma box, keeping index (depth) order */
    TCNT.fill(0);
    for (let i = 0; i < n; i++) {
      const r = pre.r[i], mx = p[i * NP], my = p[i * NP + 1];
      const tx0 = Math.max(0, Math.floor((mx - r) / TS)), tx1 = Math.min(TW - 1, Math.floor((mx + r) / TS));
      const ty0 = Math.max(0, Math.floor((my - r) / TS)), ty1 = Math.min(TH - 1, Math.floor((my + r) / TS));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const t = ty * TW + tx; TLIST[t * CAP + TCNT[t]++] = i; }
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5, py = y + 0.5, pix = y * W + x, tile = ((y / TS) | 0) * TW + ((x / TS) | 0), tn = TCNT[tile], tb = tile * CAP;
      let T = 1, C = 0, cnt = 0; const base = pix * CAP;
      for (let q = 0; q < tn; q++) {
        const i = TLIST[tb + q];
        const dx = px - p[i * NP], dy = py - p[i * NP + 1], r = pre.r[i];
        if (dx > r || dx < -r || dy > r || dy < -r) continue;
        const u1 = pre.c[i] * dx + pre.s[i] * dy, u2 = -pre.s[i] * dx + pre.c[i] * dy;
        const pw = -0.5 * (pre.a[i] * u1 * u1 + pre.b[i] * u2 * u2);
        let al = pre.o[i] * Math.exp(pw);
        if (al < 1 / 255) continue;
        if (al > 0.99) al = 0.99;
        C += pre.col[i] * al * T; T *= 1 - al;
        LIST[base + cnt] = i; AL[base + cnt] = al; cnt++;
        if (T < 1e-4) break;
      }
      CNT[pix] = cnt; TEND[pix] = T; out[pix] = C; /* blank page: background ink 0 */
    }
  }
  const GR = new Float64Array(CAP * NP);
  function psnr(img, tgt) { let s = 0; for (let i = 0; i < P; i++) { const d = img[i] - tgt[i]; s += d * d; } return 10 * Math.log10(1 / (s / P)); }
  function backward(S) {
    const img = S.img, tgt = S.target, n = S.n, p = S.p;
    forward(S, img);
    GR.fill(0, 0, n * NP);
    for (let pix = 0; pix < P; pix++) {
      const cnt = CNT[pix]; if (!cnt) continue;
      const dLdC = 2 * (img[pix] - tgt[pix]) / P;
      const x = pix % W, y = (pix - x) / W, px = x + 0.5, py = y + 0.5, base = pix * CAP;
      let T = TEND[pix], acc = 0; /* acc = colour from everything behind, background 0 */
      for (let k = cnt - 1; k >= 0; k--) {
        const i = LIST[base + k], al = AL[base + k];
        T /= 1 - al; /* T before Gaussian i */
        const ci = pre.col[i], dCdal = ci * T - acc / (1 - al);
        acc += ci * al * T;
        const gi = i * NP;
        GR[gi + 6] += dLdC * al * T * ci * (1 - ci);
        if (al >= 0.99) continue; /* clamped: no gradient through alpha */
        const dLdal = dLdC * dCdal, G = al / pre.o[i];
        GR[gi + 5] += dLdal * G * pre.o[i] * (1 - pre.o[i]);
        const dLdpw = dLdal * al;
        const dx = px - p[gi], dy = py - p[gi + 1], c = pre.c[i], s = pre.s[i], a = pre.a[i], b = pre.b[i];
        const u1 = c * dx + s * dy, u2 = -s * dx + c * dy;
        GR[gi] += dLdpw * (a * u1 * c - b * u2 * s);
        GR[gi + 1] += dLdpw * (a * u1 * s + b * u2 * c);
        GR[gi + 2] += dLdpw * a * u1 * u1;
        GR[gi + 3] += dLdpw * b * u2 * u2;
        GR[gi + 4] += dLdpw * (-u1 * u2 * (a - b));
      }
    }
  }
  function step(S) {
    const n = S.n, img = S.img, tgt = S.target;
    backward(S);
    /* Adam */
    S.it++;
    const b1 = 0.9, b2 = 0.999, bc1 = 1 - Math.pow(b1, S.it), bc2 = 1 - Math.pow(b2, S.it), decay = 1 - 0.9 * S.it / ITERS;
    for (let i = 0; i < n; i++) {
      S.gacc[i] += Math.hypot(GR[i * NP], GR[i * NP + 1]); S.gcnt[i]++;
      for (let j = 0; j < NP; j++) {
        const k = i * NP + j, gg = GR[k];
        S.m[k] = b1 * S.m[k] + (1 - b1) * gg; S.v[k] = b2 * S.v[k] + (1 - b2) * gg * gg;
        S.p[k] -= LR[j] * (j < 2 ? decay : 1) * (S.m[k] / bc1) / (Math.sqrt(S.v[k] / bc2) + 1e-12);
      }
      if (S.p[i * NP + 2] < -1.5) S.p[i * NP + 2] = -1.5; if (S.p[i * NP + 3] < -1.5) S.p[i * NP + 3] = -1.5;
    }
    if (S.adaptive && S.it % DENS_EVERY === 0 && S.it <= DENS_UNTIL) densify(S);
    if (S.it % 25 === 0 || S.it === 1) S.hist.push({ it: S.it, psnr: psnr(img, tgt), n: S.n });
  }
  let DENS_EVERY = 100, DENS_UNTIL = 600, TAU = 4e-6, SPLIT_S = 2.0;
  function densify(S) {
    /* prune nearly transparent Gaussians */
    let w = 0;
    for (let i = 0; i < S.n; i++) { if (sig(S.p[i * NP + 5]) < 0.02) continue; if (w !== i) copyTo(S, i, w); w++; }
    S.n = w;
    /* candidates: mean positional gradient above tau, largest first */
    const cand = [];
    for (let i = 0; i < S.n; i++) { const gm = S.gacc[i] / Math.max(1, S.gcnt[i]); if (gm > TAU) cand.push([gm, i]); }
    cand.sort((A, B) => B[0] - A[0]);
    const room = S.budget - S.n, n0 = S.n;
    for (let q = 0; q < Math.min(room, cand.length); q++) {
      const i = cand[q][1], k = i * NP, sx = Math.exp(S.p[k + 2]), sy = Math.exp(S.p[k + 3]);
      if (Math.max(sx, sy) > SPLIT_S) {
        /* split: two children sampled from the parent, scales / 1.6 */
        const c = Math.cos(S.p[k + 4]), s = Math.sin(S.p[k + 4]);
        const vals = Array.from(S.p.subarray(k, k + NP));
        const mk = () => { const e1 = S.g() * sx, e2 = S.g() * sy; return [vals[0] + c * e1 - s * e2, vals[1] + s * e1 + c * e2, vals[2] - Math.log(1.6), vals[3] - Math.log(1.6), vals[4], vals[5], vals[6]]; };
        const a = mk(), b = mk();
        for (let j = 0; j < NP; j++) { S.p[k + j] = a[j]; S.m[k + j] = 0; S.v[k + j] = 0; }
        add(S, b);
      } else {
        /* clone: a copy of a small Gaussian */
        add(S, Array.from(S.p.subarray(k, k + NP)));
      }
    }
    for (let i = 0; i < S.n; i++) { S.gacc[i] = 0; S.gcnt[i] = 0; }
  }
  function render(S) { forward(S, S.img); return S.img; }
  /* one Gaussian in display terms: centre, 1-sigma radii, angle, opacity, ink */
  function gauss2(S, i) { const k = i * NP, p = S.p; return { x: p[k], y: p[k + 1], sx: Math.exp(p[k + 2]), sy: Math.exp(p[k + 3]), th: p[k + 4], o: sig(p[k + 5]), c: sig(p[k + 6]) }; }
  return { W, H, P, ITERS, NP, BUDGETS: [50, 100, 200], create, step, backward, grad: () => GR, forward, render, psnr, makeImage, gauss2, densifyUntil: () => DENS_UNTIL, blendStats: () => { let s = 0, m = 0; for (let i = 0; i < P; i++) { s += CNT[i]; if (CNT[i] > m) m = CNT[i]; } return { mean: s / P, max: m }; }, densifyEvery: () => DENS_EVERY, set: (o) => { if (o.DENS_EVERY) DENS_EVERY = o.DENS_EVERY; if (o.DENS_UNTIL) DENS_UNTIL = o.DENS_UNTIL; if (o.TAU) TAU = o.TAU; if (o.SPLIT_S) SPLIT_S = o.SPLIT_S; } };
})();
/* lab core end */

/* Widgets: projection, blending, memory (pure functions, checked in Node). */
/* widget core begin */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const n = Math.hypot(a[0], a[1], a[2]); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mm = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const tr = (A) => A[0].map((_, j) => A.map(r => r[j]));

/* ================= shared room (module 15) =================
   Copied unchanged from lesson 15.1's script, where it is defined.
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
/* end of the shared room */
function boxEdges(b) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, h = b.h;
  const P = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], [x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]];
  return [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([i, j]) => [P[i], P[j]]);
}

/* ---------- covariance projection ---------- */
/* rotation about the world y axis (yaw) then about the Gaussian's own x axis (tilt); columns are the Gaussian's axes */
function rotYX(yawDeg, tiltDeg) {
  const a = yawDeg * D2R, b = tiltDeg * D2R, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const Ry = [[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], Rx = [[1, 0, 0], [0, cb, -sb], [0, sb, cb]];
  return mm(Ry, Rx);
}
/* Σ = R S Sᵀ Rᵀ with S = diag(s) */
function covRS(R, s) { const L = R.map(r => [r[0] * s[0], r[1] * s[1], r[2] * s[2]]); return mm(L, tr(L)); }
/* EWA / 3DGS projection: mean projects exactly; Σ' = J W Σ Wᵀ Jᵀ (+ dil on the diagonal) */
function projectEWA(cam, K, mu, Sig, dil) {
  const t = toCam(cam, mu), fx = K[0][0], fy = K[1][1];
  const J = [[fx / t[2], 0, -fx * t[0] / (t[2] * t[2])], [0, fy / t[2], -fy * t[1] / (t[2] * t[2])]];
  const T = mm(J, cam.R), C = mm(mm(T, Sig), tr(T));
  return { u: fx * t[0] / t[2] + K[0][2], v: fy * t[1] / t[2] + K[1][2], depth: t[2], J, cov: [[C[0][0] + dil, C[0][1]], [C[1][0], C[1][1] + dil]] };
}
/* unscented transform: 6 sigma points mu ± sqrt(3)·(R s)_i, weight 1/6 each, projected exactly */
function projectUT(cam, K, mu, R, s) {
  const pts = [];
  for (let i = 0; i < 3; i++) for (const sg of [1, -1]) {
    const k = sg * Math.sqrt(3) * s[i], X = [mu[0] + k * R[0][i], mu[1] + k * R[1][i], mu[2] + k * R[2][i]], c = toCam(cam, X);
    if (c[2] <= 0.05) return null;
    pts.push([K[0][0] * c[0] / c[2] + K[0][2], K[1][1] * c[1] / c[2] + K[1][2]]);
  }
  const m = [0, 0]; pts.forEach(p => { m[0] += p[0] / 6; m[1] += p[1] / 6; });
  const C = [[0, 0], [0, 0]]; pts.forEach(p => { const d = [p[0] - m[0], p[1] - m[1]]; C[0][0] += d[0] * d[0] / 6; C[0][1] += d[0] * d[1] / 6; C[1][1] += d[1] * d[1] / 6; });
  C[1][0] = C[0][1];
  return { u: m[0], v: m[1], cov: C };
}
/* eigen-decomposition of a symmetric 2x2: radii (sqrt of eigenvalues) and angle of the major axis */
function ell2(C) {
  const a = C[0][0], b = C[0][1], d = C[1][1], mid = (a + d) / 2, r = Math.sqrt(Math.max(0, (a - d) * (a - d) / 4 + b * b));
  const l1 = mid + r, l2 = mid - r;
  return { l1, l2, r1: Math.sqrt(Math.max(0, l1)), r2: Math.sqrt(Math.max(0, l2)), ang: 0.5 * Math.atan2(2 * b, a - d), det: a * d - b * b };
}
/* seeded samples of the 3D Gaussian, projected exactly (points behind z = 0.05 dropped) */
function projectSamples(cam, K, mu, R, s, n, seed) {
  const g = gaussS(rngS(seed)), out = [];
  for (let i = 0; i < n; i++) {
    const e = [g() * s[0], g() * s[1], g() * s[2]], X = [mu[0] + R[0][0] * e[0] + R[0][1] * e[1] + R[0][2] * e[2], mu[1] + R[1][0] * e[0] + R[1][1] * e[1] + R[1][2] * e[2], mu[2] + R[2][0] * e[0] + R[2][1] * e[1] + R[2][2] * e[2]];
    const c = toCam(cam, X); if (c[2] > 0.05) out.push([K[0][0] * c[0] / c[2] + K[0][2], K[1][1] * c[1] / c[2] + K[1][2]]);
  }
  return out;
}
function rngS(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussS(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
/* presets: where the Gaussian sits in the shared room, its 1-sigma scales (m) and orientation */
const PROJ_PRESETS = [
  { name: "flat on box B", mu: [0, 1.61, 5.0], s: [0.35, 0.01, 0.2], yaw: 0, tilt: 0 },
  { name: "needle on the floor", mu: [1.0, 0.03, 4.2], s: [0.015, 0.015, 1.2], yaw: 0, tilt: 0 },
  { name: "blob near the camera", mu: [0.35, 1.1, 1.6], s: [0.3, 0.3, 0.3], yaw: 0, tilt: 0 },
  { name: "tiny, far (on box D)", mu: [-0.4, 0.61, 6.5], s: [0.0015, 0.0015, 0.0015], yaw: 0, tilt: 0 }
];
function projState(preset, az, size, yaw, tilt, dil) {
  const P = PROJ_PRESETS[preset], cam = lookAt(arcCenter(az), ROOM.target);
  const s = P.s.map(v => v * size), R = rotYX(P.yaw + yaw, P.tilt + tilt), Sig = covRS(R, s);
  const ewa = projectEWA(cam, K_ROOM, P.mu, Sig, dil), ewa0 = dil ? projectEWA(cam, K_ROOM, P.mu, Sig, 0) : ewa, ut = projectUT(cam, K_ROOM, P.mu, R, s);
  return { P, cam, s, R, Sig, ewa, ewa0, ut, e: ell2(ewa.cov), e0: ell2(ewa0.cov), eu: ut ? ell2(ut.cov) : null };
}

/* ---------- blending order in flatland (top view: x right, z forward) ---------- */
/* two elongated 2D Gaussians crossing like an X; a 1D camera on a circle of radius 3 m around the origin */
const BLEND = {
  G: [{ mu: [-0.12, 0], ang: 35, s: [0.7, 0.07], o: 0.9, c: "--accent" }, { mu: [0.12, 0.05], ang: -35, s: [0.7, 0.07], o: 0.9, c: "--hot" }],
  R: 3, N: 96, fov: 40
};
function covInv2(ang, s) { const a = ang * D2R, c = Math.cos(a), sn = Math.sin(a), i0 = 1 / (s[0] * s[0]), i1 = 1 / (s[1] * s[1]); return [[c * c * i0 + sn * sn * i1, c * sn * (i0 - i1)], [c * sn * (i0 - i1), sn * sn * i0 + c * c * i1]]; }
/* camera at angle phi (deg) on the circle, looking at the origin; returns per-pixel colours (as weights) for both sort modes */
function blendRender(phiDeg, N) {
  N = N || BLEND.N;
  const ph = phiDeg * D2R, o = [BLEND.R * Math.sin(ph), -BLEND.R * Math.cos(ph)], fwd = [-Math.sin(ph), Math.cos(ph)], right = [Math.cos(ph), Math.sin(ph)];
  const Gs = BLEND.G.map(g => ({ g, Si: covInv2(g.ang, g.s), zc: (g.mu[0] - o[0]) * fwd[0] + (g.mu[1] - o[1]) * fwd[1] }));
  const globalOrder = Gs.map((_, i) => i).sort((a, b) => Gs[a].zc - Gs[b].zc);
  const half = Math.tan(BLEND.fov / 2 * D2R), out = { global: [], pixel: [], order: globalOrder, zc: Gs.map(x => x.zc), swapPix: 0 };
  for (let p = 0; p < N; p++) {
    const xn = ((p + 0.5) / N * 2 - 1) * half, d0 = [fwd[0] + xn * right[0], fwd[1] + xn * right[1]], L = Math.hypot(d0[0], d0[1]), d = [d0[0] / L, d0[1] / L];
    const hits = Gs.map((G, i) => {
      const m = [G.g.mu[0] - o[0], G.g.mu[1] - o[1]], Sd = [G.Si[0][0] * d[0] + G.Si[0][1] * d[1], G.Si[1][0] * d[0] + G.Si[1][1] * d[1]], Sm = [G.Si[0][0] * m[0] + G.Si[0][1] * m[1], G.Si[1][0] * m[0] + G.Si[1][1] * m[1]];
      const dSd = d[0] * Sd[0] + d[1] * Sd[1], dSm = d[0] * Sm[0] + d[1] * Sm[1], mSm = m[0] * Sm[0] + m[1] * Sm[1];
      const tStar = dSm / dSd, m2 = Math.max(0, mSm - dSm * dSm / dSd);
      return { i, t: tStar, a: Math.min(0.99, G.g.o * Math.exp(-0.5 * m2)) };
    });
    const comp = (ord) => { let T = 1; const w = [0, 0]; for (const i of ord) { const h = hits[i]; w[i] += h.a * T; T *= 1 - h.a; } return { w, T }; };
    const pOrd = hits.map(h => h.i).sort((a, b) => hits[a].t - hits[b].t);
    if (pOrd[0] !== globalOrder[0] && Math.max(hits[0].a, hits[1].a) > 1 / 255) out.swapPix++;
    out.global.push(comp(globalOrder)); out.pixel.push(comp(pOrd));
  }
  return out;
}

/* ---------- memory ---------- */
const floatsPerGaussian = (deg) => 3 + 3 + 4 + 1 + 3 * (deg + 1) * (deg + 1);
/* original NeRF MLP (Mildenhall et al. 2020): gamma(x) 63 dims, gamma(d) 27 dims, 8 layers of 256 with a skip at layer 5, sigma head, 256 feature, 128 view layer, RGB */
function nerfParams() {
  const lin = (i, o) => i * o + o;
  const trunk = lin(63, 256) + 4 * lin(256, 256) + lin(256 + 63, 256) + 2 * lin(256, 256);
  return trunk + lin(256, 1) + lin(256, 256) + lin(256 + 27, 128) + lin(128, 3);
}
function nerfMacsPerSample() { return 63 * 256 + 4 * 256 * 256 + 319 * 256 + 2 * 256 * 256 + 256 + 256 * 256 + 283 * 128 + 128 * 3; }
/* Instant-NGP hash grid: L levels, T entries max, F features, Nmin..Nmax, fp16 (2 bytes) */
function ngpEntries(L, T, Nmin, Nmax) {
  const b = Math.exp((Math.log(Nmax) - Math.log(Nmin)) / (L - 1)); let tot = 0; const lv = [];
  for (let l = 0; l < L; l++) { const N = Math.floor(Nmin * Math.pow(b, l)), dense = Math.pow(N + 1, 3), e = Math.min(T, dense); lv.push({ N, e, hashed: dense > T }); tot += e; }
  return { tot, lv, b };
}
/* widget core end */

/* ================= covariance projection ================= */
const Proj = (function () {
  let pre = 0, az = 0, sizeV = 8, yaw = 0, dil = true, showUT = true, S = null;
  const sizeOf = (v) => Math.pow(2, (v - 8) / 4);
  function ellipsePath(u, v, e, k) {
    let d = ""; const c = Math.cos(e.ang), s = Math.sin(e.ang);
    for (let i = 0; i <= 72; i++) { const t = i / 72 * 2 * Math.PI, x = k * e.r1 * Math.cos(t), y = k * e.r2 * Math.sin(t); d += (i ? "L" : "M") + (u + c * x - s * y).toFixed(1) + " " + (v + s * x + c * y).toFixed(1); }
    return d + "Z";
  }
  function render() {
    S = projState(pre, ROOM.azimuths[az], sizeOf(sizeV), yaw, 0, dil ? 0.3 : 0);
    const svg = $("#gs9PSvg"); svg.innerHTML = "";
    const line = css("--line"), mut = css("--muted"), acc = css("--accent"), hot = css("--hot"), ink = css("--ink");
    svgEl("rect", { x: 0, y: 0, width: 640, height: 480, fill: css("--sunk"), stroke: line }, svg);
    /* the room's boxes as wireframes, clipped to points in front of the camera */
    ROOM.boxes.forEach(b => boxEdges(b).forEach(([A, B]) => {
      const a = toCam(S.cam, A), c = toCam(S.cam, B); if (a[2] < 0.1 || c[2] < 0.1) return;
      svgEl("line", { x1: F_ROOM * a[0] / a[2] + 320, y1: F_ROOM * a[1] / a[2] + 240, x2: F_ROOM * c[0] / c[2] + 320, y2: F_ROOM * c[1] / c[2] + 240, stroke: css(b.c), "stroke-width": 1.5, opacity: 0.55 }, svg);
    }));
    /* exactly projected samples of the 3D Gaussian */
    const pts = projectSamples(S.cam, K_ROOM, S.P.mu, S.R, S.s, 500, 11);
    pts.forEach(p => { if (p[0] > -20 && p[0] < 660 && p[1] > -20 && p[1] < 500) svgEl("circle", { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 1.6, fill: ink, opacity: 0.35 }, svg); });
    const u = S.ewa.u, v = S.ewa.v, tiny = S.e.r1 < 4;
    /* EWA ellipses at 1, 2 and 3 sigma (3 sigma is the rasterizer's cut-off) */
    [1, 2, 3].forEach(k => svgEl("path", { d: ellipsePath(u, v, tiny ? { r1: S.e.r1 * 12, r2: S.e.r2 * 12, ang: S.e.ang } : S.e, k), fill: "none", stroke: acc, "stroke-width": k === 1 ? 2.5 : 1.2, "stroke-dasharray": k === 3 ? "5 4" : "none" }, svg));
    if (showUT && S.ut) svgEl("path", { d: ellipsePath(S.ut.u, S.ut.v, tiny ? { r1: S.eu.r1 * 12, r2: S.eu.r2 * 12, ang: S.eu.ang } : S.eu, 1), fill: "none", stroke: hot, "stroke-width": 2, "stroke-dasharray": "7 4" }, svg);
    svgEl("circle", { cx: u, cy: v, r: 3.5, fill: acc }, svg);
    txt(svg, { x: 12, y: 30, class: "gs9-big" }, `camera ${ROOM.azimuths[az]}° · ${S.P.name}` + (tiny ? " · drawn 12× larger" : ""));
    const inImg = u >= 0 && u <= 640 && v >= 0 && v <= 480;
    const C = S.ewa.cov, e = S.e, e0 = S.e0;
    const rows = [
      ["Mean pixel", `(${u.toFixed(1)}, ${v.toFixed(1)})`, inImg ? `depth ${S.ewa.depth.toFixed(2)} m · projected exactly` : `outside the 640 × 480 image · depth ${S.ewa.depth.toFixed(2)} m`],
      ["2D covariance Σ′", `[${C[0][0].toFixed(1)}, ${C[0][1].toFixed(1)}; ${C[0][1].toFixed(1)}, ${C[1][1].toFixed(1)}] px²`, dil ? "including +0.3 px² on the diagonal" : "no dilation"],
      ["1σ radii (EWA)", `${e.r1.toFixed(e.r1 < 4 ? 2 : 1)} × ${e.r2.toFixed(e.r2 < 4 ? 2 : 1)} px`, dil ? `without dilation ${e0.r1.toFixed(e0.r1 < 4 ? 2 : 1)} × ${e0.r2.toFixed(e0.r2 < 4 ? 2 : 1)} px` : `3σ footprint ${(6 * e.r1).toFixed(0)} px long`],
      ["Unscented transform", S.eu ? `${S.eu.r1.toFixed(S.eu.r1 < 4 ? 2 : 1)} × ${S.eu.r2.toFixed(S.eu.r2 < 4 ? 2 : 1)} px` : "a sigma point is behind the camera", S.eu ? `major axis EWA/UT ${(e0.r1 / S.eu.r1).toFixed(3)} · centre shift ${Math.hypot(S.ut.u - u, S.ut.v - v).toFixed(1)} px` : "the linearization is meaningless here"]
    ];
    $("#gs9PRes").innerHTML = resHTML(rows);
    $("#gs9PSizeO").textContent = sizeOf(sizeV).toFixed(2) + "×";
    $("#gs9PYawO").textContent = yaw + "°";
  }
  function init() {
    segInit("gs9PPre", 0, (v) => { pre = v; render(); });
    segInit("gs9PCam", 2, (v) => { az = v; render(); });
    const sz = $("#gs9PSize"), yw = $("#gs9PYaw");
    sz.value = sizeV; yw.value = yaw;
    sz.addEventListener("input", () => { sizeV = +sz.value; render(); });
    yw.addEventListener("input", () => { yaw = +yw.value; render(); });
    $("#gs9PDil").checked = dil; $("#gs9PDil").addEventListener("change", (e) => { dil = e.target.checked; render(); });
    $("#gs9PUT").checked = showUT; $("#gs9PUT").addEventListener("change", (e) => { showUT = e.target.checked; render(); });
    render();
  }
  return { init, render, state: () => S, set: (o) => { if ("pre" in o) pre = o.pre; if ("az" in o) az = o.az; if ("size" in o) sizeV = o.size; if ("yaw" in o) yaw = o.yaw; render(); return S; } };
})();

/* ================= blending order and popping ================= */
const Blend = (function () {
  let phi = 0, R = null;
  const X0 = 180, Z0 = 150, SC = 60; /* top view: world metres to SVG */
  function pixColour(w, T, cols, bg) { return [0, 1, 2].map(k => Math.round(cols[0][k] * w[0] + cols[1][k] * w[1] + bg[k] * T)); }
  function render() {
    R = blendRender(phi);
    const cols = BLEND.G.map(g => rgbOf(g.c)), bg = rgbOf("--sunk"), line = css("--line"), mut = css("--muted"), ink = css("--ink");
    /* top view */
    let svg = $("#gs9BTop"); svg.innerHTML = "";
    const ph = phi * D2R, o = [BLEND.R * Math.sin(ph), -BLEND.R * Math.cos(ph)], fwd = [-Math.sin(ph), Math.cos(ph)], right = [Math.cos(ph), Math.sin(ph)];
    const P = (x, z) => [X0 + x * SC, Z0 - z * SC];
    const half = Math.tan(BLEND.fov / 2 * D2R);
    [-1, 0, 1].forEach(s => { const d = [fwd[0] + s * half * right[0], fwd[1] + s * half * right[1]], a = P(o[0], o[1]), b = P(o[0] + 4.2 * d[0], o[1] + 4.2 * d[1]); svgEl("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: s ? line : mut, "stroke-dasharray": s ? "none" : "3 3" }, svg); });
    BLEND.G.forEach((g, i) => {
      const c = P(g.mu[0], g.mu[1]);
      [1, 2].forEach(k => svgEl("ellipse", { cx: c[0], cy: c[1], rx: k * g.s[0] * SC, ry: k * g.s[1] * SC, transform: `rotate(${-g.ang} ${c[0]} ${c[1]})`, fill: rgbStr(cols[i], k === 1 ? 0.45 : 0.18), stroke: rgbStr(cols[i]), "stroke-width": k === 1 ? 1.5 : 0.8 }, svg));
      /* the centre's depth: its projection onto the viewing direction */
      const z = R.zc[i], f = P(o[0] + z * fwd[0], o[1] + z * fwd[1]);
      svgEl("line", { x1: c[0], y1: c[1], x2: f[0], y2: f[1], stroke: rgbStr(cols[i]), "stroke-dasharray": "2 2" }, svg);
      svgEl("circle", { cx: c[0], cy: c[1], r: 3, fill: rgbStr(cols[i]) }, svg);
    });
    const cp = P(o[0], o[1]); svgEl("circle", { cx: cp[0], cy: cp[1], r: 6, fill: ink }, svg);
    txt(svg, { x: 6, y: 16, class: "rs-t" }, "top view · camera orbits at 3 m");
    txt(svg, { x: 6, y: 292, class: "rs-n" }, `centre depths: ${R.zc[0].toFixed(3)} m and ${R.zc[1].toFixed(3)} m`);
    /* the two renderings as colour strips, one pixel per column */
    svg = $("#gs9BStrip"); svg.innerHTML = "";
    const N = BLEND.N, x0 = 10, w = 340 / N;
    [["global sort by centre depth (3DGS)", "global", 24], ["per-pixel sort along each ray", "pixel", 92]].forEach(([lab, key, y]) => {
      txt(svg, { x: x0, y: y - 6, class: "rs-t" }, lab);
      R[key].forEach((px, p) => { const c = pixColour(px.w, px.T, cols, bg); svgEl("rect", { x: x0 + p * w, y, width: w + 0.4, height: 30, fill: `rgb(${c[0]},${c[1]},${c[2]})` }, svg); });
      svgEl("rect", { x: x0, y, width: 340, height: 30, fill: "none", stroke: line }, svg);
    });
    /* centre-pixel colour against view angle, both modes, as the share of the orange splat */
    const y1 = 250, y0 = 150, X = (a) => x0 + (a + 60) / 120 * 340, Y = (v) => y1 - v * (y1 - y0);
    svgEl("line", { x1: x0, y1: y1, x2: x0 + 340, y2: y1, stroke: line }, svg);
    txt(svg, { x: x0, y: y0 - 8, class: "rs-t" }, "centre pixel: share of the second splat's colour");
    [-60, -30, 0, 30, 60].forEach(a => txt(svg, { x: X(a), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, a + "°"));
    ["global", "pixel"].forEach((key, j) => {
      let d = "";
      for (let a = -60; a <= 60; a += 0.5) { const w = blendRender(a, 1)[key][0].w; d += (a === -60 ? "M" : "L") + X(a).toFixed(1) + " " + Y(w[1] / Math.max(1e-9, w[0] + w[1])).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: j ? mut : ink, "stroke-width": j ? 2 : 1.5, "stroke-dasharray": j ? "5 3" : "none" }, svg);
    });
    svgEl("line", { x1: X(phi), y1: y0, x2: X(phi), y2: y1, stroke: css("--accent"), "stroke-width": 1.5 }, svg);
    let changed = 0; const prevR = blendRender(phi - 0.5);
    R.global.forEach((px, p) => { const q = prevR.global[p]; if (Math.abs(px.w[0] - q.w[0]) + Math.abs(px.w[1] - q.w[1]) > 0.3) changed++; });
    let changedP = 0; R.pixel.forEach((px, p) => { const q = prevR.pixel[p]; if (Math.abs(px.w[0] - q.w[0]) + Math.abs(px.w[1] - q.w[1]) > 0.3) changedP++; });
    $("#gs9BRes").innerHTML = resHTML([
      ["Global order (front first)", R.order.map(i => i ? "second" : "first").join(", "), `${R.swapPix} of ${N} pixels disagree with the per-pixel order`],
      ["Pixels that jumped", `${changed} (global) · ${changedP} (per-pixel)`, "changed by more than 0.3 since 0.5° earlier"]
    ]);
    $("#gs9BPhiO").textContent = phi.toFixed(1) + "°";
  }
  function init() { const r = $("#gs9BPhi"); r.value = phi; r.addEventListener("input", () => { phi = +r.value; render(); }); render(); }
  return { init, render, set: (p) => { phi = p; render(); return R; } };
})();

/* ================= 2D Gaussian splatting lab ================= */
const Lab = (function () {
  let seed = 1, bi = 1, show = 0, F = null, A = null, raf = 0, running = false, done = false, t0 = 0, elapsed = 0;
  function reset() { stop(); F = GS.create(seed, false, GS.BUDGETS[bi]); A = GS.create(seed, true, GS.BUDGETS[bi]); done = false; elapsed = 0; render(); }
  function finishRun() { done = true; running = false; raf = 0; F.final = GS.psnr(GS.render(F), F.target); A.final = GS.psnr(GS.render(A), A.target); $("#gs9Run").textContent = "Train again"; }
  function frame() {
    const s = performance.now();
    while (F.it < GS.ITERS && performance.now() - s < 14) { GS.step(F); GS.step(A); }
    elapsed += performance.now() - s;
    if (F.it >= GS.ITERS) finishRun();
    render();
    if (!done) raf = requestAnimationFrame(frame);
  }
  function run() { if (done) reset(); running = true; $("#gs9Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#gs9Run"); if (b) b.textContent = "Train"; }
  /* train to the end without animation (used by checks) */
  function finish() { stop(); if (done) reset(); while (F.it < GS.ITERS) { GS.step(F); GS.step(A); } finishRun(); render(); return { fixed: F.final, adaptive: A.final, nF: F.n, nA: A.n, hist: A.hist }; }
  function paint(id, img, S) {
    const cv = $(id), g = cv && cv.getContext && cv.getContext("2d"); if (!g) return;
    const W = GS.W, H = GS.H, sc = cv.width / W, paper = rgbOf("--sunk"), inkc = rgbOf("--ink");
    const off = document.createElement("canvas"); off.width = W; off.height = H; const og = off.getContext("2d"); if (!og) return;
    const im = og.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const v = Math.max(0, Math.min(1, img[i])); for (let k = 0; k < 3; k++) im.data[4 * i + k] = Math.round(paper[k] + (inkc[k] - paper[k]) * v); im.data[4 * i + 3] = 255; }
    og.putImageData(im, 0, 0);
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(off, 0, 0, cv.width, cv.height);
    if (S && show === 1) {
      const acc = rgbOf("--accent"); g.lineWidth = 1;
      for (let i = 0; i < S.n; i++) { const q = GS.gauss2(S, i); g.strokeStyle = rgbStr(acc, 0.25 + 0.6 * q.o); g.beginPath(); g.ellipse(q.x * sc, q.y * sc, Math.max(0.5, q.sx * sc), Math.max(0.5, q.sy * sc), q.th, 0, 2 * Math.PI); g.stroke(); }
    }
  }
  function axes(svg, x0, x1, y0, y1, yt, ymax, step, xl) {
    const line = css("--line");
    for (let v = step; v <= ymax + 1e-9; v += step) { const y = y1 - v / ymax * (y1 - y0); svgEl("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end", class: "rs-n" }, v); }
    svgEl("line", { x1: x0, y1: y1, x2: x1, y2: y1, stroke: line }, svg);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, yt);
    [0, 250, 500, 750, 1000].forEach(it => txt(svg, { x: x0 + it / GS.ITERS * (x1 - x0), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, it));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, xl);
  }
  function path(svg, pts, col, dash) { let d = ""; pts.forEach((p, k) => { d += (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "none", "stroke-linejoin": "round" }, svg); }
  function render() {
    const acc = css("--accent"), hot = css("--hot"), mut = css("--muted");
    paint("#gs9CT", F.target, null); paint("#gs9CF", GS.render(F), F); paint("#gs9CA", GS.render(A), A);
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, X = (it) => x0 + it / GS.ITERS * (x1 - x0);
    let svg = $("#gs9Psnr"); svg.innerHTML = "";
    const pmax = 50; axes(svg, x0, x1, y0, y1, "PSNR (dB)", pmax, 10, "iterations");
    const Yp = (v) => y1 - Math.max(0, Math.min(pmax, v)) / pmax * (y1 - y0);
    path(svg, F.hist.map(h => [X(h.it), Yp(h.psnr)]), hot); path(svg, A.hist.map(h => [X(h.it), Yp(h.psnr)]), acc);
    svg = $("#gs9Cnt"); svg.innerHTML = "";
    const B = GS.BUDGETS[bi], cmax = B * 1.25; axes(svg, x0, x1, y0, y1, "Gaussians", cmax, B / 4, "iterations");
    const Yc = (v) => y1 - v / cmax * (y1 - y0);
    const dEnd = X(GS.densifyUntil()); svgEl("rect", { x: x0, y: y0, width: dEnd - x0, height: y1 - y0, fill: css("--accent-soft") || "none", opacity: 0.5 }, svg);
    txt(svg, { x: (x0 + dEnd) / 2, y: y0 + 14, "text-anchor": "middle", class: "rs-n" }, "densify every 100");
    path(svg, F.hist.map(h => [X(h.it), Yc(h.n)]), hot, "5 3"); path(svg, A.hist.map(h => [X(h.it), Yc(h.n)]), acc);
    $("#gs9Leg").innerHTML = [["fixed: " + B + " Gaussians from the start", hot], ["adaptive: " + Math.max(4, Math.round(B / 8)) + " at the start, densify and prune up to " + B, acc]]
      .map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
    const hf = F.hist[F.hist.length - 1], ha = A.hist[A.hist.length - 1];
    const pf = done ? F.final : hf.psnr, pa = done ? A.final : ha.psnr;
    $("#gs9Res").innerHTML = resHTML([
      ["Fixed", pf.toFixed(2) + " dB", `${F.n} Gaussians`],
      ["Adaptive", pa.toFixed(2) + " dB", `${A.n} Gaussians · ${done ? (pa - pf >= 0 ? "+" : "") + (pa - pf).toFixed(2) + " dB" : "training"}`],
      ["Progress", done ? "done" : `iteration ${F.it} of ${GS.ITERS}`, `seed ${seed} · budget ${B}` + (done && elapsed ? ` · ${(elapsed / 1000).toFixed(1)} s here` : "")]
    ]);
  }
  function init() {
    $("#gs9Run").addEventListener("click", () => { if (!running) run(); });
    $("#gs9Seed").addEventListener("click", () => { seed++; reset(); run(); });
    segInit("gs9Bud", 1, (v) => { bi = v; reset(); });
    segInit("gs9Show", 0, (v) => { show = v; render(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render, finish, state: () => ({ F, A }), setSeed: (s) => { seed = s; reset(); }, setBudget: (i) => { bi = i; reset(); } };
})();

/* ================= memory calculator ================= */
const Mem = (function () {
  let lg = 6.5, deg = 3, prec = 0;
  const BYTES = [4, 2, 1], PREC = ["32-bit floats", "16-bit floats", "8-bit values"];
  function render() {
    const N = Math.round(Math.pow(10, lg)), fl = floatsPerGaussian(deg), by = fl * BYTES[prec], tot = N * by;
    const nerf = 2 * nerfParams() * 4, ngp = ngpEntries(16, Math.pow(2, 19), 16, 2048), ngpB = ngp.tot * 2 * 2;
    const bars = [
      ["Your Gaussians", tot, "--accent"],
      ["3DGS, Mip-NeRF 360 average (published)", 734e6, "--muted"],
      ["Instant-NGP grid, T = 2¹⁹ (computed)", ngpB, "--good"],
      ["INGP-Big (published)", 48e6, "--muted"],
      ["NeRF coarse + fine MLPs (computed)", nerf, "--hot"],
      ["Mip-NeRF 360 (published)", 8.6e6, "--muted"]
    ];
    const svg = $("#gs9MSvg"); svg.innerHTML = "";
    const x0 = 10, x1 = 350, lo = 6, hi = 10.3, X = (b) => x0 + (Math.log10(Math.max(b, 1e6)) - lo) / (hi - lo) * (x1 - x0);
    bars.forEach(([l, b, c], i) => {
      const y = 14 + i * 40;
      txt(svg, { x: x0, y: y + 8, class: "rs-t" }, l);
      svgEl("rect", { x: x0, y: y + 13, width: Math.max(2, X(b) - x0), height: 14, rx: 3, fill: css(c), opacity: i === 0 ? 1 : 0.75 }, svg);
      txt(svg, { x: Math.min(X(b) + 5, x1 - 62), y: y + 25, class: "rs-n" }, bytes(b));
    });
    [[1e6, "1 MB"], [1e7, "10 MB"], [1e8, "100 MB"], [1e9, "1 GB"], [1e10, "10 GB"]].forEach(([b, l]) => { svgEl("line", { x1: X(b), y1: 250, x2: X(b), y2: 256, stroke: css("--line") }, svg); txt(svg, { x: X(b), y: 268, "text-anchor": "middle", class: "rs-n" }, l); });
    $("#gs9MRes").innerHTML = resHTML([
      ["Per Gaussian", `${fl} values · ${by} bytes`, `3 position + 3 scale + 4 rotation + 1 opacity + ${3 * (deg + 1) * (deg + 1)} colour (degree ${deg})`],
      ["Scene", bytes(tot), `${comma(N)} Gaussians in ${PREC[prec]}`],
      ["Colour share", (100 * 3 * (deg + 1) * (deg + 1) / fl).toFixed(0) + "%", `against the NeRF MLPs: ${(tot / nerf).toFixed(0)}× · the hash grid: ${(tot / ngpB).toFixed(1)}×`]
    ]);
    $("#gs9MNo").textContent = comma(N);
  }
  function init() {
    const r = $("#gs9MN"); r.value = lg; r.addEventListener("input", () => { lg = +r.value; render(); });
    segInit("gs9MDeg", 3, (v) => { deg = v; render(); });
    segInit("gs9MPrec", 0, (v) => { prec = v; render(); });
    render();
  }
  return { init, render, set: (o) => { if ("lg" in o) lg = o.lg; if ("deg" in o) deg = o.deg; if ("prec" in o) prec = o.prec; render(); } };
})();

/* ================= cards, quiz, open-ended ================= */
const CARDS = [
  ["What does one 3DGS Gaussian store, and how many numbers is that?", "Mean (3), scale (3), rotation quaternion (4), opacity (1) and spherical-harmonic colour (16 per channel at degree 3, so 48): 59 numbers, 236 bytes in 32-bit floats. In general 11 + 3(L+1)²."],
  ["Why is the covariance stored as R S Sᵀ Rᵀ?", "xᵀΣx = ‖SᵀRᵀx‖² ≥ 0 for any rotation and scales, so every parameter value gives a valid (PSD) covariance. The quaternion is normalized and scales are exp(log-scale); a raw 3×3 update could leave the PSD cone."],
  ["How does a 3D Gaussian become a 2D ellipse?", "Mean: projected exactly. Covariance: Σ′ = J W Σ Wᵀ Jᵀ, with W the world-to-camera rotation and J the Jacobian of the perspective map at the mean (rows (f/t_z, 0, −f t_x/t_z²) and (0, f/t_z, −f t_y/t_z²)). First-order, from EWA splatting (Zwicker et al. 2001)."],
  ["What is the 0.3 px² dilation?", "The reference code adds 0.3 to the diagonal of Σ′ so every Gaussian is about a pixel wide (a fixed screen-space low-pass filter). It stabilizes tiny splats but does not rescale opacity, so zooming out thickens and brightens thin structures; Mip-Splatting replaces it."],
  ["How does the rasterizer order the Gaussians?", "16 × 16 pixel tiles; one 64-bit key per (Gaussian, tile) pair: tile ID in the upper 32 bits, view-space centre depth in the lower 32. One GPU radix sort; each tile then blends its list front to back. Approximate per pixel, hence popping."],
  ["Alpha blending and NeRF's quadrature: same or different?", "The same sum: C = Σ cᵢ αᵢ Tᵢ with Tᵢ = Π(1 − αⱼ). NeRF gets αᵢ = 1 − exp(−σᵢδᵢ) from samples along the ray; 3DGS gets αᵢ = oᵢ·G′ᵢ(pixel) from each Gaussian it passes near."],
  ["Gradient of a pixel's colour with respect to one Gaussian's α?", "∂C/∂α_k = T_k (c_k − B_k), where B_k is the colour of everything behind k as seen from just behind it. The backward pass walks the list back to front and recovers T_k = T_{k+1}/(1 − α_k), hence the 0.99 clamp."],
  ["Adaptive density control in the reference code?", "Every 100 iterations from 500 to 15,000: if the mean view-space positional gradient exceeds 0.0002, clone (small) or split (large: two samples from the parent, scales / 1.6); prune opacity below 0.005; reset opacities to at most 0.01 every 3,000 iterations."],
  ["3DGS against Mip-NeRF 360 in the 3DGS paper's Table 1?", "Mip-NeRF 360 scenes, A6000: 3DGS-30K PSNR 27.21 / SSIM 0.815 / LPIPS 0.214, 41 min training, 134 fps, 734 MB. Mip-NeRF 360: 27.69 / 0.792 / 0.237 (from its paper), 48 h, 0.06 fps, 8.6 MB."],
  ["Why so much memory, and how is it compressed?", "An explicit list: a few million records of 236 bytes. 81% is SH colour. Compress by pruning, lower SH degree (degree 0 is 14 numbers), half precision and vector quantization; LightGaussian reports 15× on average."],
  ["What do Mip-Splatting's two filters do?", "A 3D smoothing filter bounds each Gaussian's size by the highest sampling rate (f/depth) of the training cameras that see it (fixes zoom-in artefacts); a 2D Mip filter approximates the pixel's box filter instead of the 0.3 px dilation (fixes zoom-out aliasing)."],
  ["Name the fix: popping, surfaces, budgetless densification, distorted lenses.", "Popping: StopThePop (per-pixel hierarchical sorting, about 4% slower). Surfaces: 2DGS (flat discs, DTU Chamfer 0.80 against 1.96) or SuGaR. Densification: 3DGS-MCMC (relocation, fixed budget). Distorted lenses and rolling shutter: 3DGUT (unscented transform)."]
];

const QS = [
  { id: "floats", type: "numeric", diff: 1, stem: "<p>How many numbers does one Gaussian store if its colour uses spherical harmonics up to degree 2 (instead of the usual 3)? Count position, scale, a quaternion rotation, opacity and RGB colour.</p>",
    answer: 38, tol: 0, unit: "numbers",
    mistakes: { 59: "That is degree 3: 11 + 3 × 16.", 20: "Degree 2 has 9 functions per colour channel, and there are three channels: 27 colour numbers, not 9.", 37: "You left out opacity (1 number).", 47: "Colour at degree 2 is 3 × 9 = 27, not 36: degrees 0 to 2 have 1 + 3 + 5 = 9 functions." },
    explain: "<p>11 + 3(L+1)² with L = 2: 3 + 3 + 4 + 1 + 3 × 9 = 38. At degree 3 it is 59, at degree 0 it is 14.</p>" },
  { id: "rsform", type: "single", diff: 1, stem: "<p>Why does 3DGS optimize a quaternion and three log-scales instead of the six entries of each covariance matrix?</p>",
    options: [
      ["Because six numbers cannot describe a 3D ellipsoid.", "They can: a symmetric 3×3 matrix has exactly six free entries, the same as three scales plus three rotation angles."],
      ["Because R S Sᵀ Rᵀ is positive semi-definite for any parameter values, so gradient steps always give a valid covariance.", "Correct. xᵀΣx = ‖SᵀRᵀx‖² ≥ 0; a free update of the matrix entries can create a negative variance."],
      ["Because the rasterizer needs the inverse covariance, and R S is easier to invert on the GPU.", "The rasterizer inverts the 2×2 projected covariance, which it computes either way; inversion cost is not the reason."],
      ["Because quaternions are required by the SH colour model.", "The colour model uses only the viewing direction; it does not depend on how the rotation is stored."]
    ], correct: [1], explain: "<p>Validity by construction is the point; interpretability (eigenvalues are squared scales, eigenvectors are R's columns) and clean splitting in density control are bonuses.</p>" },
  { id: "exact", type: "single", diff: 1, stem: "<p>In the projection of a 3D Gaussian to the image, what is exact and what is approximate?</p>",
    options: [
      ["Both the mean and the covariance are exact.", "The covariance is not: perspective division bends the Gaussian, so its image is not exactly Gaussian."],
      ["The mean is exact; the 2D covariance comes from a first-order (affine) approximation of the projection.", "Correct. The mean is a single point and projects exactly; the shape uses the Jacobian at the mean."],
      ["The covariance is exact; the mean is approximated by the centre of the 3σ box.", "The mean is projected exactly, and it is the centre of the footprint by definition."],
      ["Both are approximate, because the image is sampled at pixel centres.", "Sampling does not change what the projection formula computes; the approximation is in the Taylor expansion, not the sampling."]
    ], correct: [1], explain: "<p>Σ′ = J W Σ Wᵀ Jᵀ is exact only if the projection were affine. The error grows when a Gaussian is large relative to its depth, elongated along the ray, or seen through a distorted lens.</p>" },
  { id: "memory", type: "numeric", diff: 1, stem: "<p>A scene has 2 million Gaussians at SH degree 3, stored in 16-bit floats. How many megabytes (10⁶ bytes) is that?</p>",
    answer: 236, tol: 1, unit: "MB",
    mistakes: { 472: "That is 32-bit floats (4 bytes per number).", 118: "That is 1 million Gaussians, or 8-bit values.", 96: "You counted only the 48 colour numbers, not all 59.", 56: "That is degree 0 only (14 numbers per Gaussian)." },
    explain: "<p>59 numbers × 2 bytes = 118 bytes per Gaussian; × 2,000,000 = 236 MB.</p>" },
  { id: "shlimit", type: "single", diff: 1, stem: "<p>Which effect can degree-3 spherical-harmonic colour <i>not</i> represent well?</p>",
    options: [
      ["A surface that looks slightly brighter from one side.", "That is a low-frequency variation over directions; degree 1 already does it."],
      ["A sharp mirror reflection of a window in a glossy table.", "Correct. A sharp reflection varies quickly with direction; degree 3 can form only broad lobes (roughly 60° wide)."],
      ["A red object that is red from every direction.", "That is the degree-0 (constant) term alone."],
      ["A Gaussian that is fully transparent.", "Transparency is the opacity parameter, not the colour."]
    ], correct: [1], explain: "<p>16 functions per channel describe only slowly varying colour over directions. Glossy and mirror-like surfaces need spherical Gaussians, environment maps or ray tracing.</p>" },
  { id: "radius", type: "numeric", diff: 2, stem: "<p>A spherical Gaussian with 1σ = 0.1 m sits on the optical axis, 5 m in front of a camera with f = 554.26 px (the shared room's cameras). What is its projected 1σ radius in pixels, without dilation?</p>",
    answer: 11.09, tol: 0.05, unit: "px",
    mistakes: { 55.4: "You forgot to divide by the depth: the Jacobian's entries are f/t_z.", 0.02: "That is the angle in radians (0.1/5); multiply by f to get pixels.", 22.2: "That is 2σ, the diameter, not the 1σ radius.", 2771: "You multiplied by depth instead of dividing." },
    explain: "<p>On the axis, t_x = t_y = 0, so J = diag(f/t_z, f/t_z) in the first two columns and Σ′ = (f/t_z)² σ² I: radius = 554.26 × 0.1 / 5 = 11.09 px. With the 0.3 px² dilation it would be √(11.09² + 0.3) = 11.10 px.</p>" },
  { id: "breaks", type: "multi", diff: 2, stem: "<p>In which cases is the affine (Jacobian) projection of a Gaussian noticeably wrong? Select all that apply.</p>",
    options: [
      ["A Gaussian whose size is a large fraction of its depth, close to the camera.", "Correct. The second-order term of the Taylor expansion grows with (extent / depth)²."],
      ["A long thin Gaussian pointing away from the camera, along the viewing ray.", "Correct. Its near end is magnified more than its far end; in the widget, EWA gives 60.5 px where the unscented transform gives 82.3 px."],
      ["Any Gaussian seen through a fisheye lens.", "Correct. One Jacobian cannot describe a strongly nonlinear lens model; 3DGUT uses an unscented transform for this."],
      ["A tiny Gaussian far away, at the image centre.", "Wrong. Small relative to its depth means the linear approximation is excellent; its problem is being sub-pixel, which the dilation addresses."],
      ["A flat disc seen nearly edge-on at moderate distance.", "Wrong. Edge-on makes the 2D ellipse thin, but the approximation is still accurate (0.1% in the widget's box B example)."]
    ], correct: [0, 1, 2], explain: "<p>The approximation is good exactly when the Gaussian is small compared with its distance along the ray and the camera model is close to a pinhole.</p>" },
  { id: "order", type: "order", diff: 2, stem: "<p>Put the steps of rendering one frame of 3D Gaussians in order.</p>",
    items: ["Cull Gaussians outside the view and project the rest (mean, 2D covariance, colour, radius)", "List each Gaussian in every 16 × 16 tile its 3σ box overlaps", "Radix-sort all (tile, depth) keys", "For each tile, blend its sorted Gaussians front to back per pixel", "Stop a pixel once its transmittance falls below 0.0001"],
    start: [2, 4, 0, 3, 1], explain: "<p>Projection produces what tile assignment needs (the radius); the sort needs the (tile, depth) keys; blending needs the sorted per-tile lists; early stopping happens inside the blending loop.</p>" },
  { id: "densify", type: "single", diff: 2, stem: "<p>During training, a Gaussian has a mean view-space positional gradient above the threshold, and its largest scale is well above 1% of the scene extent. What does the reference implementation do with it?</p>",
    options: [
      ["Clone it: add an identical copy at the same position.", "Cloning is for small Gaussians (under-reconstruction)."],
      ["Split it into two Gaussians sampled from it, with scales divided by 1.6.", "Correct. A large Gaussian with a large positional gradient is covering detail it cannot represent (over-reconstruction)."],
      ["Prune it, because a large gradient means it is a floater.", "Pruning is by low opacity (below 0.005) or excessive size, not by gradient."],
      ["Reset its opacity to 0.01.", "The opacity reset applies to all Gaussians every 3,000 iterations, not to individual ones by gradient."]
    ], correct: [1], explain: "<p>Both cases start from the same signal, a large averaged positional gradient; the scale decides between clone (small) and split (large).</p>" },
  { id: "blendcode", type: "code", diff: 3, stem: "<p>This per-pixel blending loop renders images that are too dark. What is the bug?</p><pre><code>T, C = 1.0, 0.0\nfor g in sorted_front_to_back:\n    a = min(0.99, g.o * exp(-0.5 * maha2(g, pixel)))\n    if a &lt; 1/255: continue\n    T = T * (1 - a)\n    C = C + g.c * a * T\n    if T &lt; 1e-4: break</code></pre>",
    options: [
      ["The clamp at 0.99 should be at 1.0.", "The clamp only limits very opaque Gaussians; it does not darken every pixel."],
      ["T is updated before it is used: each Gaussian's weight becomes α(1 − α)·T instead of α·T.", "Correct. Swap the two lines: accumulate with the transmittance in front of the Gaussian, then attenuate. The front Gaussian's weight should be α, not α(1 − α)."],
      ["The loop must go back to front.", "Front to back is correct and allows early stopping; back to front would also be correct with a different update, but it is not the bug."],
      ["The 1/255 threshold skips too many Gaussians.", "It skips only contributions an 8-bit image cannot show."]
    ], correct: [1], explain: "<p>With the swap, an opaque Gaussian (α = 0.99) in front would contribute 0.99 × 0.01 = 0.0099 of its colour instead of 0.99: images come out much too dark.</p>" },
  { id: "grad", type: "numeric", diff: 3, stem: "<p>A pixel blends two Gaussians front to back over a black background: c₁ = 0.8, α₁ = 0.5 in front, c₂ = 0.2, α₂ = 0.5 behind. What is ∂C/∂α₁?</p>",
    answer: 0.7, tol: 0.005, unit: "",
    mistakes: { 0.8: "That ignores what is behind: raising α₁ also hides the second Gaussian. ∂C/∂α₁ = T₁(c₁ − B₁).", 0.35: "You multiplied by α₁; the gradient with respect to α₁ has no α₁ factor in front.", 0.75: "B₁ is the colour behind as seen from just behind Gaussian 1: α₂c₂ + (1 − α₂)·0 = 0.1, not 0.05.", 0.6: "c₁ − c₂ ignores that the second Gaussian covers only half of what is behind." },
    explain: "<p>T₁ = 1. Behind Gaussian 1 the colour is B₁ = α₂c₂ + (1 − α₂)·0 = 0.1. So ∂C/∂α₁ = 1 × (0.8 − 0.1) = 0.7. Check: C = 0.8α₁ + 0.2 × 0.5 × (1 − α₁) = 0.1 + 0.7α₁.</p>" },
  { id: "mip", type: "multi", diff: 3, stem: "<p>Which statements about Mip-Splatting are correct? Select all that apply.</p>",
    options: [
      ["Its 3D smoothing filter bounds each Gaussian's size by the highest sampling rate of the training cameras that see it.", "Correct. Detail finer than the training images could resolve is removed in 3D, independent of the test camera."],
      ["Its 2D Mip filter replaces the fixed 0.3 px² dilation with an approximation of the pixel's box filter.", "Correct. Variance 0.1 in its implementation."],
      ["At the training resolution it scores about the same as 3DGS; its gains appear at other scales.", "Correct. Its Table 2 (Blender): 33.33 against 33.36 dB at full resolution, 17.69 against 28.67 at 1/8."],
      ["It removes the need for adaptive density control.", "Wrong. It changes the filtering, not how Gaussians are created and pruned."],
      ["It sorts Gaussians per pixel to remove popping.", "Wrong. That is StopThePop."]
    ], correct: [0, 1, 2], explain: "<p>Zoom-out aliasing is a screen-space sampling problem (2D filter); zoom-in artefacts come from Gaussians finer than the training views resolved (3D filter).</p>" },
  { id: "lab50", type: "single", diff: 3, stem: "<p>In this lesson's 2D lab at a budget of 50 Gaussians, the adaptive model loses to the fixed one on seed 4 (22.1 against 26.2 dB), although it wins at a budget of 100 on every seed. What is the best explanation?</p>",
    options: [
      ["Densification is always worse than a fixed set at small budgets.", "Over seeds 1–5 at budget 50, adaptive wins on four seeds; it is not always worse."],
      ["The budget filled before the thin ring was covered, and the rule cannot move Gaussians once the budget is full: it only adds, and removes only transparent ones.", "Correct. On seed 4 the PSNR stays at 22.0 dB from iteration 500 on. Relocation (3DGS-MCMC) addresses this."],
      ["The adaptive model has fewer Gaussians at the end.", "Both end with exactly 50."],
      ["The learning rate is too high for small budgets.", "Both models use the same optimizer settings; the difference is allocation."]
    ], correct: [1], explain: "<p>Adaptive density control is an allocation rule with no way to reallocate once capped. At 100 Gaussians there is enough room; at 50, one unlucky early allocation is permanent.</p>" },
  { id: "popping", type: "single", diff: 3, stem: "<p>A 3DGS scene \"pops\": when the camera turns slowly, a region suddenly changes colour in one frame. What is the most likely cause in the standard renderer?</p>",
    options: [
      ["The SH colour is evaluated at the wrong degree.", "SH colour changes smoothly with direction; it does not jump."],
      ["Gaussians are sorted once by their centre depth, so when two overlapping Gaussians' centre depths swap, the blending order flips for every pixel at once.", "Correct. The per-pixel order along each ray is not what the global sort uses; StopThePop sorts per pixel to fix it."],
      ["Early stopping at T &lt; 0.0001 cuts off Gaussians at random.", "The cut-off is deterministic and removes contributions below 10⁻⁴; it cannot cause a visible jump."],
      ["The 0.3 px² dilation changes with the view.", "It is constant; its problems are with zoom, not with small rotations."]
    ], correct: [1], explain: "<p>In the blending widget, 57 of 96 pixels change at once between 11.5° and 12° with the global sort, and at most 4 per half degree with a per-pixel sort.</p>" }
];

const OES = [
  { id: "realtime", code: "W", label: "Why / mechanism", diff: 1, prompt: "Why does 3D Gaussian Splatting render in real time while NeRF, trained on the same photos, takes seconds per frame?",
    model: "<p>Both compute the same per-pixel sum, C = Σ cᵢαᵢTᵢ. NeRF obtains the α's by sampling a neural field along each ray: the original uses 64 coarse and 128 fine samples, and every sample is a full MLP evaluation of about 0.6 million multiply-adds, most of them in empty space or behind the surface. 3DGS has an explicit list of primitives: each Gaussian is projected once per frame to a 2D ellipse in closed form (EWA), the (tile, depth) keys are sorted once with a GPU radix sort, and each pixel blends only the few Gaussians that overlap it, at about a dozen operations each, with early stopping once the pixel is opaque. No network is evaluated and empty space costs nothing. The price is memory: hundreds of megabytes for a few million Gaussians against a few megabytes of MLP weights. In the 3DGS paper's Table 1 on the Mip-NeRF 360 scenes: 134 fps against 0.06 fps, 734 MB against 8.6 MB.</p>",
    must: ["Same blending/quadrature sum; difference is how α's are obtained", "NeRF: many samples per ray, each an MLP evaluation", "3DGS: project once, sort once, blend few Gaussians per pixel, no network"],
    nice: ["Cites Table 1 numbers (fps and memory)"],
    senior: ["Explains where each cost grows (samples per ray vs Gaussians per pixel and tiles touched) and that Instant-NGP sits in between"],
    flags: ["Says 3DGS is fast because it uses a smaller network", "Claims 3DGS does not use alpha blending or transparency"],
    follow: ["What makes a 3DGS scene slow to render?", "Why does 3DGS need more memory?"] },
  { id: "project", code: "M", label: "Derivation", diff: 2, prompt: "Derive the 2D covariance of a projected 3D Gaussian used by 3DGS. What is approximated, and when does it fail?",
    model: "<p>World to camera is affine: t = Wx + b, so the covariance in camera space is WΣWᵀ and the mean Wμ + b, exactly. The pinhole projection π(t) = (f_x t_x/t_z + c_x, f_y t_y/t_z + c_y) is not affine. Expand it to first order at the mean t₀: π(t₀ + δ) ≈ π(t₀) + Jδ with J = [[f_x/t_z, 0, −f_x t_x/t_z²], [0, f_y/t_z, −f_y t_y/t_z²]]. A Gaussian through a linear map has covariance JCJᵀ, so Σ′ = J W Σ Wᵀ Jᵀ (2×2), and the mean pixel is π(t₀), exact. The reference code adds 0.3 px² to the diagonal as a low-pass filter. The approximation is the Taylor truncation: its error grows with (extent/depth)², so it fails for large Gaussians near the camera, Gaussians elongated along the viewing ray (the footprint becomes lopsided), and strongly nonlinear cameras such as fisheye lenses or rolling shutter. Fixes: keep Gaussians small (density control), or replace the Jacobian with an unscented transform (3DGUT) or exact ray–primitive intersection (2DGS, ray tracing).</p>",
    must: ["Affine world-to-camera transform gives WΣWᵀ exactly", "Jacobian of the perspective map, written out", "Σ′ = JWΣWᵀJᵀ; mean projected exactly"],
    nice: ["Mentions the 0.3 px² dilation and the clamp of t_x/t_z"],
    senior: ["Names failure cases (size vs depth, elongated along ray, distorted lenses) and fixes (3DGUT, 2DGS)"],
    flags: ["Projects the covariance with the full 3×4 camera matrix as if it were linear", "Claims the projection is exact"],
    follow: ["What happens to a Gaussian that crosses the near plane?", "How does the dilation interact with zooming out?"] },
  { id: "versus", code: "X", label: "Compare & contrast", diff: 2, prompt: "A product team asks whether to build their real-estate walk-through viewer on NeRF or on 3D Gaussian Splatting. Compare them and recommend.",
    model: "<p>Both are fitted per scene to posed photos and reach similar quality on standard benchmarks (3DGS paper Table 1, Mip-NeRF 360 scenes: 3DGS 27.21 PSNR / 0.815 SSIM / 0.214 LPIPS against Mip-NeRF 360's 27.69 / 0.792 / 0.237). The differences are operational. Speed: 3DGS renders at 100+ fps on a desktop GPU and can run in browsers and on phones when compressed; the best NeRFs take seconds per frame unless baked. Training: tens of minutes for 3DGS against hours for the best NeRFs. Memory: 3DGS scenes are hundreds of MB raw (734 MB average in Table 1), so for the web they must be compressed (pruning, lower SH degree, quantization, 10–20×); NeRF weights are a few MB but need heavy compute on the client. Editing: Gaussians can be selected, removed and moved (hide furniture, fix a floater); NeRF editing is harder. Anti-aliasing: plain 3DGS aliases when zooming, so use Mip-Splatting-style filters. For a walk-through viewer on consumer devices, I would choose 3DGS with compression, anti-aliasing and a standard format (glTF KHR_gaussian_splatting), evaluate on views off the capture path, and budget the Gaussian count by target device memory and frame time.</p>",
    must: ["Similar quality, with numbers from one table", "Speed and memory trade-off stated correctly", "A recommendation tied to the product (consumer devices, interactivity)"],
    nice: ["Mentions compression and the glTF standard"],
    senior: ["Evaluation on novel viewpoints, device-based Gaussian budget, anti-aliasing for zoom"],
    flags: ["Claims one is strictly better on every axis", "Ignores memory and download size for a web product"],
    follow: ["How would you get the scene under 50 MB?", "What would you measure before launch?"] },
  { id: "floaters", code: "D", label: "Debug scenario", diff: 3, prompt: "After training 3DGS on a phone capture of a room, test views look good near the capture path but show semi-transparent blobs floating in front of the camera and a blurry background. What do you check and change?",
    model: "<p>First capture and poses: check COLMAP's reprojection error and the number of registered images; a bad pose makes Gaussians compensate with floaters, and motion blur or exposure changes are fitted as view-specific blobs. Check coverage: floaters near cameras are typical where few views constrain the space. Then the initialization: few SfM points in textureless areas or the background means density control must build them from scratch; consider denser points (MVS, or a feed-forward pointmap from 15.10). Training: make sure the opacity reset runs (every 3,000 iterations) and pruning of low-opacity and oversized Gaussians is active; add an opacity regularizer or use 3DGS-MCMC with a fixed budget; add depth supervision from LiDAR or monocular depth, which pins floaters to surfaces. Appearance: per-image appearance embeddings absorb exposure differences. Evaluate on held-out views off the capture path, and visualize Gaussians by opacity and size to see where floaters sit. The blurry background usually means too few Gaussians far away (weak positional gradients there) or far-field content the SfM did not reconstruct; a skybox or background model, or a lower densification threshold in that region, helps.</p>",
    must: ["Checks poses and capture quality first", "Understands floaters fit few views; uses opacity reset/pruning/regularization", "Adds geometric supervision or better initialization"],
    nice: ["Appearance embeddings for exposure changes"],
    senior: ["Diagnoses with views-per-region and off-path held-out views; relates background blur to weak gradients and SfM coverage"],
    flags: ["Only proposes training longer", "Tunes the learning rate without looking at capture and poses"],
    follow: ["How would you tell a pose error from a floater?", "What does 3DGS-MCMC change about this failure?"] },
  { id: "drivesim", code: "S", label: "System design", diff: 3, prompt: "Design a pipeline that turns driving logs from a fleet (six cameras, one LiDAR, tracked boxes) into Gaussian scenes used to test a perception stack in simulation.",
    model: "<p>Ingest: select log segments (20–30 s) with good calibration; undistort or model each camera properly (wide lenses and rolling shutter: an unscented-transform projection as in 3DGUT); per-camera exposure handling. Poses: start from the vehicle's localization, refine with SfM/bundle adjustment (15.2) and LiDAR alignment. Scene model: a static background set of Gaussians initialized from aggregated LiDAR points; one set per tracked actor attached to its (refined) box pose, as in Street Gaussians; a sky or far-field model. Losses: photometric (L1 + D-SSIM), LiDAR depth, optional semantic masks for dynamic objects. Budget and storage: cap Gaussians per segment, compress for the render cluster, store in a standard format. Rendering: cameras and LiDAR from new trajectories, with actors moved, removed or inserted. Validation: render the recorded trajectory and held-out cameras (PSNR/LPIPS), then offset trajectories (1, 2, 3 m lateral) where no ground truth exists, measured by the perception stack's detections against the reconstructed boxes, and the real-to-sim gap: run perception on real and re-rendered frames of the same log and compare metrics. Define validity limits (lateral offset, speed change) from these curves and tag every simulated result with them (16.4's evaluation logic). Scale: parallel per-segment reconstruction, automated quality gates (pose residuals, coverage maps, rendered-depth error against LiDAR), and human review of failures. Product examples exist: NVIDIA's NuRec documentation describes this kind of log-to-Gaussian-scene service for CARLA and Isaac Sim.</p>",
    must: ["Static background plus per-actor Gaussians tied to tracked boxes", "Camera model, poses and LiDAR depth handled explicitly", "Validation including off-trajectory views and the real-to-sim gap"],
    nice: ["Quality gates and compression at fleet scale"],
    senior: ["States the validity envelope of reconstructed simulation and ties results to it"],
    flags: ["Treats a reconstruction as valid for arbitrary scenarios", "Ignores dynamic objects or camera distortion"],
    follow: ["How far can the simulated car deviate before results are meaningless?", "How do you insert a new pedestrian that was never recorded?"] }
];

Course.lesson({
  id: "m15-l09",
  setup() {
    Proj.init(); Blend.init(); Lab.init(); Mem.init();
    Course.onTheme(() => { Proj.render(); Blend.render(); Lab.render(); Mem.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
