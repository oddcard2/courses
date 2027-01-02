/* Lesson 15.10 · Feed-forward 3D reconstruction */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const fx = (v, d) => Number(v).toFixed(d);
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };
const median = (a) => { const b = a.slice().sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : 0.5 * (b[n / 2 - 1] + b[n / 2]); };

/* seeded random numbers: uniform and Gaussian (as in lessons 3.7 and 15.1) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= 3-vectors, 3×3 matrices (rows), SVD and Umeyama (as in lesson 15.2, plus weights) ================= */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.sqrt(dot(a, a));
const unit = (a) => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
const det3 = (M) => dot(M[0], cross(M[1], M[2]));
const rotAngle = (R) => Math.acos(Math.max(-1, Math.min(1, (R[0][0] + R[1][1] + R[2][2] - 1) / 2))) / D2R;
const angBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (norm(a) * norm(b))))) / D2R;
function rotExp(w) {
  const th = norm(w);
  if (th < 1e-12) return [[1, -w[2], w[1]], [w[2], 1, -w[0]], [-w[1], w[0], 1]];
  const k = [w[0] / th, w[1] / th, w[2] / th], c = Math.cos(th), s = Math.sin(th), v = 1 - c;
  return [[c + k[0] * k[0] * v, k[0] * k[1] * v - k[2] * s, k[0] * k[2] * v + k[1] * s],
          [k[1] * k[0] * v + k[2] * s, c + k[1] * k[1] * v, k[1] * k[2] * v - k[0] * s],
          [k[2] * k[0] * v - k[1] * s, k[2] * k[1] * v + k[0] * s, c + k[2] * k[2] * v]];
}
/* SVD of a 3×3 matrix by one-sided Jacobi: A = U diag(S) Vᵀ, S descending */
function svd3(A) {
  const B = A.map(r => r.slice()); const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 40; sweep++) {
    let rot = 0;
    for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) {
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < 3; i++) { a += B[i][p] * B[i][p]; b += B[i][q] * B[i][q]; c += B[i][p] * B[i][q]; }
      if (Math.abs(c) <= 1e-15 * Math.sqrt(a * b)) continue;
      rot++;
      const z = (b - a) / (2 * c), t = Math.sign(z || 1) / (Math.abs(z) + Math.sqrt(1 + z * z)), cs = 1 / Math.sqrt(1 + t * t), sn = cs * t;
      for (let i = 0; i < 3; i++) { const bp = B[i][p], bq = B[i][q]; B[i][p] = cs * bp - sn * bq; B[i][q] = sn * bp + cs * bq; }
      for (let i = 0; i < 3; i++) { const vp = V[i][p], vq = V[i][q]; V[i][p] = cs * vp - sn * vq; V[i][q] = sn * vp + cs * vq; }
    }
    if (!rot) break;
  }
  const cols = [0, 1, 2].map(j => ({ s: Math.hypot(B[0][j], B[1][j], B[2][j]), j })).sort((x, y) => y.s - x.s);
  const S = cols.map(c => c.s), Vs = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Uc = [];
  cols.forEach((c, k) => { for (let i = 0; i < 3; i++) Vs[i][k] = V[i][c.j]; Uc.push(c.s > 1e-12 * (S[0] || 1) ? [B[0][c.j] / c.s, B[1][c.j] / c.s, B[2][c.j] / c.s] : null); });
  if (!Uc[1]) { const a = Uc[0], e = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; Uc[1] = unit(cross(a, e)); }
  if (!Uc[2]) Uc[2] = cross(Uc[0], Uc[1]);
  return { U: [[Uc[0][0], Uc[1][0], Uc[2][0]], [Uc[0][1], Uc[1][1], Uc[2][1]], [Uc[0][2], Uc[1][2], Uc[2][2]]], S, V: Vs };
}
/* weighted Umeyama (1991; derivation in lesson 15.2, M5): s, R, t minimizing Σ wᵢ |yᵢ − (s R xᵢ + t)|² */
function umeyama(X, Y, withScale, w) {
  const n = X.length; let W = 0; const mx = [0, 0, 0], my = [0, 0, 0];
  for (let i = 0; i < n; i++) { const wi = w ? w[i] : 1; W += wi; for (let k = 0; k < 3; k++) { mx[k] += wi * X[i][k]; my[k] += wi * Y[i][k]; } }
  for (let k = 0; k < 3; k++) { mx[k] /= W; my[k] /= W; }
  const Sxy = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let vx = 0;
  for (let i = 0; i < n; i++) {
    const wi = (w ? w[i] : 1) / W, a = sub(X[i], mx), b = sub(Y[i], my); vx += wi * dot(a, a);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) Sxy[r][c] += wi * b[r] * a[c];
  }
  const { U, S, V } = svd3(Sxy), d = det3(U) * det3(V) < 0 ? -1 : 1, Dg = [1, 1, d];
  const R = [0, 1, 2].map(r => [0, 1, 2].map(c => U[r][0] * V[c][0] + U[r][1] * V[c][1] + Dg[2] * U[r][2] * V[c][2]));
  const s = withScale ? (S[0] + S[1] + d * S[2]) / vx : 1;
  const Rmx = mv(R, mx);
  return { s, R, t: [my[0] - s * Rmx[0], my[1] - s * Rmx[1], my[2] - s * Rmx[2]] };
}
const applySim = (T, p) => add(scl(mv(T.R, p), T.s), T.t);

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
const F_ROOM = focalFromFov(ROOM.W, ROOM.hfov);
function arcCenter(azDeg, h = ROOM.camH, r = ROOM.radius) { const a = azDeg * D2R, T = ROOM.target; return [T[0] - r * Math.sin(a), h, T[2] - r * Math.cos(a)]; }
/* look-at in OpenCV axes: the rows of R are the camera's x (right), y (down), z (forward) axes in world coordinates; t = −R C */
function lookAt(C, target) {
  const z = unit(sub(target, C)), x = unit(cross([0, -1, 0], z)), y = cross(z, x);
  const R = [x, y, z]; return { R, t: mv(R, C).map(v => -v), C };
}
/* end of the copied shared room */

/* ray casting into the shared room (this lesson's helper). The floor is the plane y = 0 limited to a 10 m × 13 m patch
   (|x| ≤ 5, −1 ≤ z ≤ 12) so that rays grazing the horizon do not return points 100 m away; a ray that hits nothing is "sky"
   and has no ground-truth point, as sky pixels have none in real training data. */
const FLOOR = { x: 5, z0: -1, z1: 12 };
function castRoom(O, d) {
  let best = { t: Infinity, k: "sky" };
  if (d[1] < -1e-9) { const t = -O[1] / d[1], px = O[0] + t * d[0], pz = O[2] + t * d[2]; if (t > 0 && Math.abs(px) <= FLOOR.x && pz >= FLOOR.z0 && pz <= FLOOR.z1) best = { t, k: "floor" }; }
  for (const b of ROOM.boxes) {
    const lo = [b.x - b.w / 2, 0, b.z - b.d / 2], hi = [b.x + b.w / 2, b.h, b.z + b.d / 2];
    let t0 = -Infinity, t1 = Infinity, ok = true;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-12) { if (O[i] < lo[i] || O[i] > hi[i]) { ok = false; break; } continue; }
      let a = (lo[i] - O[i]) / d[i], c = (hi[i] - O[i]) / d[i];
      if (a > c) { const tmp = a; a = c; c = tmp; }
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
    }
    if (ok && t0 <= t1 && t0 > 1e-6 && t0 < best.t) best = { t: t0, k: b.n };
  }
  return best;
}
/* ground-truth pointmap of one camera on a pixel grid: camera-frame points (OpenCV axes) and world points.
   The ray in camera coordinates is ((u − cx)/f, (v − cy)/f, 1), so the hit distance along it is the depth z. */
function pointmap(cam, stride) {
  const out = [], Rt = tr(cam.R);
  for (let v = stride / 2; v < ROOM.H; v += stride) for (let u = stride / 2; u < ROOM.W; u += stride) {
    const dc = [(u - 320) / F_ROOM, (v - 240) / F_ROOM, 1], h = castRoom(cam.C, mv(Rt, dc));
    if (h.k === "sky") { out.push({ u, v, sky: true }); continue; }
    const Xc = scl(dc, h.t), Xw = add(cam.C, scl(mv(Rt, dc), h.t));
    out.push({ u, v, Xc, Xw, k: h.k });
  }
  return out;
}
const CAMS = ROOM.azimuths.map(a => lookAt(arcCenter(a), ROOM.target));
const camByAz = (a) => CAMS[ROOM.azimuths.indexOf(a)];

/* ================= M1: focal length from a pointmap =================
   u' = u − cx, v' = v − cy; model u' ≈ f x/z, v' ≈ f y/z. Least squares: f = Σ w (u'a + v'b) / Σ w (a² + b²), a = x/z, b = y/z.
   Robust (DUSt3R's choice): minimize Σ w |(u', v') − f (a, b)| (unsquared norm) by Weiszfeld / IRLS. */
function focalLS(obs, w) {
  let num = 0, den = 0;
  obs.forEach((o, i) => { const a = o.X[0] / o.X[2], b = o.X[1] / o.X[2], wi = w ? w[i] : 1; num += wi * ((o.u - 320) * a + (o.v - 240) * b); den += wi * (a * a + b * b); });
  return num / den;
}
function focalRobust(obs, w, iters = 30) {
  let f = focalLS(obs, w);
  for (let it = 0; it < iters; it++) {
    let num = 0, den = 0;
    obs.forEach((o, i) => {
      const a = o.X[0] / o.X[2], b = o.X[1] / o.X[2], up = o.u - 320, vp = o.v - 240;
      const r = Math.max(1e-6, Math.hypot(up - f * a, vp - f * b)), wi = (w ? w[i] : 1) / r;
      num += wi * (up * a + vp * b); den += wi * (a * a + b * b);
    });
    f = num / den;
  }
  return f;
}
/* robust pose: iteratively reweighted Umeyama, weights w / max(residual, ε) (the same idea as Weiszfeld) */
function umeyamaRobust(X, Y, w, iters = 20) {
  let T = umeyama(X, Y, true, w);
  for (let it = 0; it < iters; it++) {
    const res = X.map((x, i) => norm(sub(applySim(T, x), Y[i])));
    const eps = 1e-3 * (median(res) + 1e-9);
    T = umeyama(X, Y, true, X.map((x, i) => (w ? w[i] : 1) / Math.max(eps, res[i])));
  }
  return T;
}

/* Simulated network output for a pair (view 1 = the 0° camera, view 2 chosen): X11, X21 in camera 1's frame,
   X22 in camera 2's frame (from the swapped pair), all divided by one normalizer as DUSt3R's outputs are.
   Noise: an isotropic 3D error of σ·z on every valid pixel; a share p of pixels are outliers with error 0.3·z.
   Confidence (simplified): 10 on good pixels, 1 on outliers (the network is assumed to flag them). */
function simulatePair(az2, sigma, pOut, seed, stride = 20) {
  const u = rngU(seed), g = gauss(u), c1 = camByAz(0), c2 = camByAz(az2);
  const pm1 = pointmap(c1, stride).filter(o => !o.sky), pm2 = pointmap(c2, stride).filter(o => !o.sky);
  const noisy = (P) => { const out = u() < pOut, s = (out ? 0.3 : sigma) * P[2]; return { X: [P[0] + s * g(), P[1] + s * g(), P[2] + s * g()], out }; };
  const X11 = pm1.map(o => { const n = noisy(o.Xc); return { u: o.u, v: o.v, X: n.X, out: n.out }; });
  const X22 = pm2.map(o => { const n = noisy(o.Xc); return { u: o.u, v: o.v, X: n.X, out: n.out }; });
  const X21 = pm2.map(o => { const P1 = add(mv(c1.R, o.Xw), c1.t), n = noisy(P1); return { X: n.X, out: n.out }; });
  /* DUSt3R-style normalization: divide by the mean distance of all camera-1-frame points to the origin */
  let zs = 0, cnt = 0; X11.concat(X21).forEach(o => { zs += norm(o.X); cnt++; }); const z = zs / cnt;
  [X11, X21, X22].forEach(A => A.forEach(o => { o.X = scl(o.X, 1 / z); }));
  /* ground truth relative pose: camera 2 → camera 1 rotation and camera 2's centre in camera 1's frame */
  const Rtrue = mm(c1.R, tr(c2.R)), Ctrue = add(mv(c1.R, c2.C), c1.t);
  return { X11, X21, X22, z, Rtrue, Ctrue, c1, c2 };
}
function solvePair(sim, robust, useConf) {
  const w1 = useConf ? sim.X11.map(o => (o.out ? 1 : 10)) : null;
  const w2 = useConf ? sim.X22.map(o => (o.out ? 1 : 10)) : null;
  const wp = useConf ? sim.X22.map((o, i) => (o.out || sim.X21[i].out ? 1 : 10)) : null;
  const f1 = robust ? focalRobust(sim.X11, w1) : focalLS(sim.X11, w1);
  const f2 = robust ? focalRobust(sim.X22, w2) : focalLS(sim.X22, w2);
  const A = sim.X22.map(o => o.X), B = sim.X21.map(o => o.X);
  const T = robust ? umeyamaRobust(A, B, wp) : umeyama(A, B, true, wp);
  /* X21 ≈ s R X22 + t: R is camera 2 → camera 1, t is camera 2's centre in camera 1's frame (normalized units) */
  return { f1, f2, T, rotErr: rotAngle(mm(T.R, tr(sim.Rtrue))), tErr: angBetween(T.t, sim.Ctrue),
    fErr1: 100 * Math.abs(f1 - F_ROOM) / F_ROOM, fErr2: 100 * Math.abs(f2 - F_ROOM) / F_ROOM, scaleM: norm(T.t) * sim.z };
}

/* ================= pointmap-to-camera widget ================= */
const Pm = (function () {
  let az = 15, robust = 0, seed = 1, sweepCache = null;
  function init() {
    segInit("ffrPmAz", 2, v => { az = [-30, -15, 15, 30][v]; sweepCache = null; render(); });
    segInit("ffrPmSv", 0, v => { robust = v; render(); });
    ["ffrPmSg", "ffrPmOut"].forEach(id => $("#" + id).addEventListener("input", () => { if (id === "ffrPmOut") sweepCache = null; render(); }));
    $("#ffrPmConf").addEventListener("change", () => { sweepCache = null; render(); });
    $("#ffrPmSeed").addEventListener("click", () => { seed = seed % 999 + 1; render(); });
    render();
  }
  function sweep(pOut, conf) {
    const key = az + "|" + pOut + "|" + conf;
    if (sweepCache && sweepCache.key === key) return sweepCache;
    const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8], rows = { ls: [], rb: [] };
    for (const L of levels) {
      const r = { ls: { f: [], r: [] }, rb: { f: [], r: [] } };
      for (let s = 1; s <= 6; s++) {
        const sim = simulatePair(az, L / 100, pOut, 1000 * L + s, 40);
        const a = solvePair(sim, false, conf), b = solvePair(sim, true, conf);
        r.ls.f.push(a.fErr1); r.ls.r.push(a.rotErr); r.rb.f.push(b.fErr1); r.rb.r.push(b.rotErr);
      }
      rows.ls.push({ L, f: median(r.ls.f), r: median(r.ls.r) }); rows.rb.push({ L, f: median(r.rb.f), r: median(r.rb.r) });
    }
    sweepCache = { key, rows };
    return sweepCache;
  }
  function render() {
    const sg = +$("#ffrPmSg").value, po = +$("#ffrPmOut").value, conf = $("#ffrPmConf").checked;
    $("#ffrPmSgO").textContent = sg + "%"; $("#ffrPmOutO").textContent = po + "%";
    const t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
    const sim = simulatePair(az, sg / 100, po / 100, seed), r = solvePair(sim, robust === 1, conf);
    const ms = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
    drawTop(sim, r);
    drawSweep(sweep(po / 100, conf), sg);
    const base = norm(sim.Ctrue);
    $("#ffrPmRes").innerHTML = resHTML([
      ["Focal, view 1", fx(r.f1, 1) + " px", `true ${fx(F_ROOM, 2)} px · error ${fx(r.fErr1, 2)}%`],
      ["Focal, view 2", fx(r.f2, 1) + " px", `error ${fx(r.fErr2, 2)}%`],
      ["Rotation error", fx(r.rotErr, 2) + "°", "angle of R̂ Rᵀ"],
      ["Translation direction", fx(r.tErr, 2) + "°", `baseline ${fx(r.scaleM, 3)} m vs true ${fx(base, 3)} m (scale from the true normalizer)`],
      ["Points used", comma(sim.X11.length) + " + " + comma(sim.X22.length), `${comma(sim.X11.filter(o => o.out).length + sim.X22.filter(o => o.out).length)} outliers · seed ${seed}`],
      ["Time", fx(ms, 1) + " ms", "simulate and solve, in this browser"]
    ]);
  }
  /* top view of the room: x is flipped so the picture matches what the 0° camera sees (world +x is on its left) */
  function drawTop(sim, r) {
    const svg = $("#ffrPmTop"); clear(svg);
    const W = 360, H = 330, X = (x) => W / 2 - x * 40, Z = (z) => H - 20 - z * 36;
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk"), stroke: css("--line") }, svg);
    const ink = css("--ink"), mut = css("--muted");
    for (const b of ROOM.boxes) {
      svgEl("rect", { x: X(b.x + b.w / 2), y: Z(b.z + b.d / 2), width: b.w * 40, height: b.d * 36, fill: css(b.c), "fill-opacity": 0.55, stroke: ink, "stroke-width": 1 }, svg);
      txt(svg, { x: X(b.x), y: Z(b.z) + 5, "text-anchor": "middle" }, b.n, `fill:${ink};font-size:13px;font-weight:600`);
    }
    /* predicted points of view 2 placed in the world with the estimated pose (scale fixed by the true normalizer) */
    const c1 = sim.c1, R1t = tr(c1.R), toW = (p) => mv(R1t, sub(scl(p, sim.z), c1.t));
    sim.X22.forEach((o, i) => { if (i % 2) return; const P = toW(applySim(r.T, o.X)); svgEl("circle", { cx: X(P[0]), cy: Z(P[2]), r: 1.6, fill: o.out ? css("--bad") : css("--accent"), "fill-opacity": 0.7 }, svg); });
    const cam = (C, Rw, col, dash, label) => {
      const f = mv(tr(Rw), [0, 0, 1]), l = mv(tr(Rw), [-0.577, 0, 1]), rr = mv(tr(Rw), [0.577, 0, 1]);
      const p = [X(C[0]), Z(C[2])];
      [l, rr].forEach(d => svgEl("line", { x1: p[0], y1: p[1], x2: X(C[0] + 0.9 * d[0]), y2: Z(C[2] + 0.9 * d[2]), stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "none" }, svg));
      svgEl("line", { x1: p[0], y1: p[1], x2: X(C[0] + 1.4 * f[0]), y2: Z(C[2] + 1.4 * f[2]), stroke: col, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
      svgEl("circle", { cx: p[0], cy: p[1], r: 4, fill: col }, svg);
      if (label) txt(svg, { x: p[0] + 8, y: p[1] + 14 }, label, `fill:${col};font-size:12px`);
    };
    cam(sim.c1.C, sim.c1.R, ink, null, "view 1");
    cam(sim.c2.C, sim.c2.R, mut, null, "true view 2");
    const Cest = toW(r.T.t), Rest = mm(tr(r.T.R), c1.R); /* world-to-camera rotation of the estimated camera 2 */
    cam(Cest, Rest, css("--hot"), "5 3", "estimated");
    txt(svg, { x: 8, y: 16 }, "top view · blue dots: view 2's points placed by the estimated pose", `fill:${mut};font-size:11px`);
  }
  function drawSweep(sw, sg) {
    const svg = $("#ffrPmSweep"); clear(svg);
    const W = 360, H = 330, ink = css("--ink"), mut = css("--muted"), ln = css("--line");
    const panels = [{ key: "f", y0: 30, lab: "focal error, view 1 (%)" }, { key: "r", y0: 185, lab: "rotation error (°)" }];
    const x = (L) => 46 + L * 36;
    for (const p of panels) {
      const all = sw.rows.ls.concat(sw.rows.rb).map(o => o[p.key]), mx = Math.max(0.5, ...all) * 1.1, y = (v) => p.y0 + 110 - v / mx * 110;
      svgEl("line", { x1: 46, y1: p.y0 + 110, x2: x(8), y2: p.y0 + 110, stroke: ln }, svg);
      svgEl("line", { x1: 46, y1: p.y0, x2: 46, y2: p.y0 + 110, stroke: ln }, svg);
      txt(svg, { x: 46, y: p.y0 - 8 }, p.lab, `fill:${ink};font-size:12px`);
      txt(svg, { x: 40, y: p.y0 + 6, "text-anchor": "end" }, fx(mx, mx < 5 ? 1 : 0), `fill:${mut};font-size:11px`);
      txt(svg, { x: 40, y: p.y0 + 113, "text-anchor": "end" }, "0", `fill:${mut};font-size:11px`);
      [["ls", ink, "none"], ["rb", css("--hot"), "6 4"]].forEach(([k, col, dash]) => {
        const d = sw.rows[k].map((o, i) => (i ? "L" : "M") + fx(x(o.L), 1) + " " + fx(y(o[p.key]), 1)).join(" ");
        svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg);
      });
      svgEl("line", { x1: x(Math.min(8, sg)), y1: p.y0, x2: x(Math.min(8, sg)), y2: p.y0 + 110, stroke: css("--accent"), "stroke-dasharray": "2 3" }, svg);
    }
    for (let L = 0; L <= 8; L += 2) txt(svg, { x: x(L), y: 312, "text-anchor": "middle" }, L + "%", `fill:${mut};font-size:11px`);
    txt(svg, { x: 200, y: 328, "text-anchor": "middle" }, "noise σ (share of depth) · median of 6 draws", `fill:${mut};font-size:11px`);
    txt(svg, { x: 250, y: 30 }, "— least squares", `fill:${ink};font-size:11px`);
    txt(svg, { x: 250, y: 44 }, "- - robust", `fill:${css("--hot")};font-size:11px`);
  }
  return { init, render };
})();

/* ================= attention cost (M5) =================
   Per transformer layer with N views of T tokens and width d: attention scores and weighted sum cost 4·n²·d FLOPs for a
   sequence of n tokens (two matrix products, 2 FLOPs per multiply-add); the linear layers (QKV, output, 4× MLP) cost 24·n·d².
   Frame attention: N sequences of T tokens. Global attention: one sequence of N·T tokens. */
const ATT = { d: 1024, blocks: 24, reg: 16 };
function attCost(N, T, d = ATT.d) {
  const frame = 4 * N * T * T * d, glob = 4 * (N * T) * (N * T) * d, lin = 24 * N * T * d * d;
  const alt = ATT.blocks * (frame + glob + 2 * lin);                       /* VGGT: each block = one frame layer + one global layer */
  const regGlob = 4 * (N * ATT.reg) * (N * ATT.reg) * d;                   /* register attention: only the registers talk across frames */
  const omega = ATT.blocks * (frame + 0.75 * glob + 0.25 * regGlob + 2 * lin); /* VGGT-Ω's default: 25% of global layers replaced */
  const pairs = N * (N - 1);                                               /* DUSt3R on all ordered pairs, 2T tokens per pair, 2·24 layers */
  const pair = pairs * 2 * ATT.blocks * (4 * (2 * T) * (2 * T) * d + 24 * 2 * T * d * d) / 2;
  return { frame, glob, lin, alt, omega, pair, ratioAttLin: (4 * N * T * N * T * d) / (24 * N * T * d * d) };
}
const VGGT_TIME = [[1, 0.04, 1.88], [10, 0.14, 3.63], [50, 1.04, 11.41], [100, 3.12, 21.15], [200, 8.75, 40.63]]; /* VGGT paper, runtime table (H100) */
const At = (function () {
  const NS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000], TS = [256, 1036, 1369];
  let ti = 1;
  function init() {
    $("#ffrAtN").addEventListener("input", render);
    segInit("ffrAtT", 1, v => { ti = v; render(); });
    render();
  }
  function render() {
    const N = NS[+$("#ffrAtN").value], T = TS[ti]; $("#ffrAtNO").textContent = N;
    const c = attCost(N, T), svg = $("#ffrAtSvg"); clear(svg);
    const bars = [
      ["Frame-wise only (no cross-view talk)", ATT.blocks * 2 * (c.frame + c.lin), css("--muted")],
      ["Alternating, VGGT (24 frame + 24 global)", c.alt, css("--accent")],
      ["Global only (48 global layers)", ATT.blocks * 2 * (c.glob + c.lin), css("--bad")],
      ["Register attention in 25% of global (VGGT-Ω)", c.omega, css("--good")],
      ["Pairwise, DUSt3R on all N(N−1) pairs", N > 1 ? c.pair : 0, css("--hot")]
    ];
    const mx = Math.max(...bars.map(b => b[1]));
    const lg = (v) => (v > 0 ? Math.log10(v) : 0), lo = 9;
    const W = 640, ink = css("--ink"), mut = css("--muted");
    bars.forEach((b, i) => {
      const y = 20 + i * 52, w = b[1] > 0 ? Math.max(2, (lg(b[1]) - lo) / (lg(Math.max(mx, 1e10)) - lo) * 320) : 0;
      txt(svg, { x: 0, y: y + 2 }, b[0], `fill:${ink};font-size:14px`);
      svgEl("rect", { x: 0, y: y + 10, width: w, height: 20, fill: b[2], "fill-opacity": 0.85 }, svg);
      txt(svg, { x: w + 8, y: y + 26 }, b[1] > 0 ? sciT(b[1]) : "—", `fill:${mut};font-size:13px`);
    });
    txt(svg, { x: 0, y: 284 }, "bar length: log scale of FLOPs for one forward pass through the 24-block trunk", `fill:${mut};font-size:12px`);
    const vt = VGGT_TIME.find(r => r[0] === N);
    $("#ffrAtRes").innerHTML = resHTML([
      ["Tokens in the global sequence", comma(N * T), `${comma(N)} views × ${comma(T)} tokens`],
      ["Global ÷ frame attention", fx(N, 0) + "×", "per layer, attention part only: (NT)² vs N·T²"],
      ["Attention ÷ linear layers (global layer)", fx(c.ratioAttLin, 2), "= N·T / (6d), d = 1024"],
      ["Alternating trunk", sciT(c.alt), (function () { const q = c.alt / (ATT.blocks * 2 * (c.frame + c.lin)); return `${fx(q, q < 10 ? 2 : 1)}× the frame-only trunk`; })()],
      ["Published VGGT time (H100)", vt ? vt[1] + " s · " + vt[2] + " GB" : "—", vt ? "VGGT paper, feature backbone" : "the paper lists 1, 10, 50, 100, 200 frames"]
    ]);
  }
  const sciT = (v) => { const e = Math.floor(Math.log10(v)), m = v / Math.pow(10, e); return fx(m, 2) + " × 10^" + e + " FLOPs"; };
  return { init, render };
})();

/* ================= alignment for evaluation =================
   Ground truth: the five arc cameras' pointmaps (world frame, 16 × 12 pixels each).
   Prediction: the same points with (a) each view scaled about its own camera centre by 1 + ε·kᵥ, kᵥ = −1, −½, 0, ½, 1
   (scale inconsistency between views), (b) isotropic noise σ·depth, then expressed in camera 0's frame and divided
   by the mean distance to its origin (an arbitrary gauge, as a feed-forward model outputs). */
function alignSim(eps, sigma, seed) {
  const u = rngU(seed), g = gauss(u), c0 = camByAz(0), K = [-1, -0.5, 0, 0.5, 1];
  const gt = [], pr = [], view = [];
  CAMS.forEach((cam, vi) => {
    pointmap(cam, 40).filter(o => !o.sky).forEach(o => {
      const s = 1 + eps * K[vi], P = add(cam.C, scl(sub(o.Xw, cam.C), s)), z = o.Xc[2];
      const Pn = [P[0] + sigma * z * g(), P[1] + sigma * z * g(), P[2] + sigma * z * g()];
      gt.push(o.Xw); pr.push(add(mv(c0.R, Pn), c0.t)); view.push(vi);
    });
  });
  let m = 0; pr.forEach(p => { m += norm(p); }); m /= pr.length;
  return { gt, pr: pr.map(p => scl(p, 1 / m)), view };
}
function alignScores(S, tau = 0.05) {
  const I = { s: 1, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] };
  const score = (est, gt) => { let s2 = 0, ok = 0; est.forEach((p, i) => { const e = norm(sub(p, gt[i])); s2 += e * e; if (e < tau) ok++; }); return { rmse: Math.sqrt(s2 / est.length), acc: 100 * ok / est.length }; };
  const out = {};
  out.none = score(S.pr.map(p => applySim(I, p)), S.gt);
  const Tr = umeyama(S.pr, S.gt, false); out.se3 = score(S.pr.map(p => applySim(Tr, p)), S.gt);
  const Ts = umeyama(S.pr, S.gt, true); out.sim3 = Object.assign(score(S.pr.map(p => applySim(Ts, p)), S.gt), { s: Ts.s });
  const est = new Array(S.pr.length);
  for (let v = 0; v < 5; v++) {
    const idx = S.view.map((vv, i) => (vv === v ? i : -1)).filter(i => i >= 0);
    const Tv = umeyama(idx.map(i => S.pr[i]), idx.map(i => S.gt[i]), true);
    idx.forEach(i => { est[i] = applySim(Tv, S.pr[i]); });
  }
  out.view = score(est, S.gt);
  out.n = S.pr.length;
  return out;
}
const Al = (function () {
  let seed = 1;
  function init() {
    ["ffrAlEps", "ffrAlSg"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#ffrAlSeed").addEventListener("click", () => { seed = seed % 999 + 1; render(); });
    render();
  }
  function render() {
    const eps = +$("#ffrAlEps").value, sg = +$("#ffrAlSg").value;
    $("#ffrAlEpsO").textContent = "±" + eps + "%"; $("#ffrAlSgO").textContent = fx(sg, 1) + "%";
    const sc = alignScores(alignSim(eps / 100, sg / 100, seed)), svg = $("#ffrAlSvg"); clear(svg);
    const rows = [["No alignment", sc.none, css("--muted")], ["SE(3): rotation + translation", sc.se3, css("--bad")], ["Sim(3): + one global scale", sc.sim3, css("--accent")], ["Sim(3) per view", sc.view, css("--good")]];
    const ink = css("--ink"), mut = css("--muted");
    txt(svg, { x: 0, y: 14 }, "share of points within 5 cm after alignment", `fill:${mut};font-size:12px`);
    rows.forEach((r, i) => {
      const y = 30 + i * 50;
      txt(svg, { x: 0, y: y + 12 }, r[0], `fill:${ink};font-size:14px`);
      svgEl("rect", { x: 0, y: y + 18, width: 400, height: 18, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: 0, y: y + 18, width: 4 * r[1].acc, height: 18, fill: r[2], "fill-opacity": 0.85 }, svg);
      txt(svg, { x: 410, y: y + 32 }, fx(r[1].acc, 1) + "% · RMSE " + (r[1].rmse < 1 ? fx(100 * r[1].rmse, 1) + " cm" : fx(r[1].rmse, 2) + " m"), `fill:${ink};font-size:13px`);
    });
    $("#ffrAlRes").innerHTML = resHTML([
      ["Sim(3) scale found", fx(sc.sim3.s, 3), "metres per predicted unit"],
      ["What Sim(3) still sees", fx(100 * sc.sim3.rmse, 1) + " cm RMSE", "noise + the views disagreeing in scale"],
      ["What per-view alignment hides", fx(100 * (sc.sim3.rmse - sc.view.rmse), 1) + " cm", "RMSE difference: the inconsistency between views"],
      ["Points", comma(sc.n), "5 views, 16 × 12 pixel grid each, sky removed · seed " + seed]
    ]);
  }
  return { init, render };
})();

/* ================= confidence loss (M3) =================
   Per pixel: L(c) = c·e − α log c with c = 1 + exp(x) > 1. dL/dc = e − α/c → c* = max(1, α/e).
   Loss at the optimum: ℓ(e) = α(1 + ln(e/α)) for e &lt; α, and e for e ≥ α. */
const confOpt = (e, a) => Math.max(1, a / e);
const confLoss = (c, e, a) => c * e - a * Math.log(c);
const effLoss = (e, a) => (e < a ? a * (1 + Math.log(e / a)) : e);
const PIX = [["Textured box face, near", 0.005], ["Floor, 8 m away", 0.03], ["Thin chair leg", 0.12], ["Glass door, reflection", 0.5], ["Window onto the street", 1.5]];
const Cf = (function () {
  function init() { ["ffrCfA", "ffrCfE"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  const eOf = (v) => Math.pow(10, -3 + v / 100 * 3.5);   /* slider 0–100 → e from 0.001 to ≈ 3.2 */
  function render() {
    const a = +$("#ffrCfA").value / 100, e = eOf(+$("#ffrCfE").value);
    $("#ffrCfAO").textContent = fx(a, 2); $("#ffrCfEO").textContent = e < 0.01 ? fx(e, 4) : fx(e, 3);
    const svg = $("#ffrCfSvgL"), sv2 = $("#ffrCfSvgR"); clear(svg); clear(sv2);
    const ink = css("--ink"), mut = css("--muted"), ln = css("--line"), acc = css("--accent"), hot = css("--hot");
    /* left panel: L(c) for c in [1, 60] (log axis) */
    const cMax = 60, X = (c) => 40 + Math.log(c) / Math.log(cMax) * 260, cs = [];
    for (let i = 0; i <= 120; i++) cs.push(Math.exp(i / 120 * Math.log(cMax)));
    const Ls = cs.map(c => confLoss(c, e, a)), lo = Math.min(...Ls), hi = Math.max(...Ls), Y = (v) => 250 - (v - lo) / ((hi - lo) || 1) * 200;
    svgEl("line", { x1: 40, y1: 250, x2: 300, y2: 250, stroke: ln }, svg); svgEl("line", { x1: 40, y1: 50, x2: 40, y2: 250, stroke: ln }, svg);
    svgEl("path", { d: cs.map((c, i) => (i ? "L" : "M") + fx(X(c), 1) + " " + fx(Y(Ls[i]), 1)).join(" "), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    const cs0 = confOpt(e, a), cx = X(Math.min(cMax, cs0));
    svgEl("circle", { cx, cy: Y(confLoss(Math.min(cMax, cs0), e, a)), r: 5, fill: hot }, svg);
    txt(svg, { x: 10, y: 30 }, "loss of one pixel against its confidence c", `fill:${ink};font-size:14px`);
    [1, 2, 5, 10, 20, 50].forEach(c => txt(svg, { x: X(c), y: 268, "text-anchor": "middle" }, String(c), `fill:${mut};font-size:13px`));
    txt(svg, { x: 170, y: 286, "text-anchor": "middle" }, "c (log scale)", `fill:${mut};font-size:13px`);
    /* right panel: effective loss against error, with plain error */
    const E = (v) => 40 + (Math.log10(v) + 3) / 3.5 * 260, es = []; for (let i = 0; i <= 140; i++) es.push(Math.pow(10, -3 + i / 140 * 3.5));
    const Ym = Math.max(...es.map(v => Math.max(v, effLoss(v, a)))), Ymin = Math.min(...es.map(v => effLoss(v, a)), 0), Y2 = (v) => 250 - (v - Ymin) / (Ym - Ymin) * 200;
    svgEl("line", { x1: 40, y1: 250, x2: 300, y2: 250, stroke: ln }, sv2); svgEl("line", { x1: 40, y1: 50, x2: 40, y2: 250, stroke: ln }, sv2);
    svgEl("line", { x1: 40, y1: Y2(0), x2: 300, y2: Y2(0), stroke: ln, "stroke-dasharray": "1 3" }, sv2);
    svgEl("path", { d: es.map((v, i) => (i ? "L" : "M") + fx(E(v), 1) + " " + fx(Y2(v), 1)).join(" "), fill: "none", stroke: mut, "stroke-width": 1.6, "stroke-dasharray": "5 4" }, sv2);
    svgEl("path", { d: es.map((v, i) => (i ? "L" : "M") + fx(E(v), 1) + " " + fx(Y2(effLoss(v, a)), 1)).join(" "), fill: "none", stroke: acc, "stroke-width": 2.2 }, sv2);
    svgEl("line", { x1: E(a), y1: 50, x2: E(a), y2: 250, stroke: ln, "stroke-dasharray": "2 3" }, sv2);
    svgEl("circle", { cx: E(e), cy: Y2(effLoss(e, a)), r: 5, fill: hot }, sv2);
    txt(sv2, { x: 10, y: 30 }, "loss after the best c, against error", `fill:${ink};font-size:14px`);
    [0.001, 0.01, 0.1, 1].forEach(v => txt(sv2, { x: E(v), y: 268, "text-anchor": "middle" }, String(v), `fill:${mut};font-size:13px`));
    txt(sv2, { x: 170, y: 286, "text-anchor": "middle" }, "error e (log scale) · dashed: plain e", `fill:${mut};font-size:13px`);
    txt(sv2, { x: E(a) + 4, y: 64 }, "e = α", `fill:${mut};font-size:13px`);
    txt(sv2, { x: 296, y: Y2(0) - 4, "text-anchor": "end" }, "0", `fill:${mut};font-size:12px`);
    $("#ffrCfRes").innerHTML = resHTML([
      ["Best confidence c*", fx(cs0, cs0 < 10 ? 2 : 1), e < a ? "= α / e" : "clamped at 1 (e ≥ α)"],
      ["Loss at c*", fx(effLoss(e, a), 3), e < a ? "α(1 + ln(e/α))" : "= e"],
      ["Gradient weight on e", fx(cs0, cs0 < 10 ? 2 : 1), "∂ℓ/∂e = c*: good pixels pull hardest"]
    ]);
    $("#ffrCfTab").innerHTML = "<thead><tr><th>Pixel (illustrative error)</th><th class=\"num\">e</th><th class=\"num\">c*</th><th class=\"num\">share of weight</th></tr></thead><tbody>" +
      (function () { const cw = PIX.map(p => confOpt(p[1], a)), tot = cw.reduce((s, v) => s + v, 0); return PIX.map((p, i) => `<tr><td>${p[0]}</td><td class="num">${p[1]}</td><td class="num">${fx(cw[i], cw[i] < 10 ? 2 : 1)}</td><td class="num">${fx(100 * cw[i] / tot, 1)}%</td></tr>`).join(""); })() + "</tbody>";
  }
  return { init, render };
})();

/* ================= classical against feed-forward chooser =================
   Rules written for this lesson from the published numbers quoted in its text. */
const Ch = (function () {
  const NV = [2, 10, 100, 1000, 10000];
  let n = 1, ov = 1, goal = 0;
  function init() {
    segInit("ffrChN", 1, v => { n = v; render(); }); segInit("ffrChOv", 1, v => { ov = v; render(); }); segInit("ffrChGoal", 0, v => { goal = v; render(); });
    ["ffrChMetric", "ffrChMove"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  function decide(N, overlap, g, metric, moving) {
    const pick = [], why = [];
    if (N >= 1000) {
      pick.push("COLMAP or GLOMAP (lesson 15.2), possibly initialized by a feed-forward model on chunks");
      why.push("One pass over thousands of views is at the edge of today's memory: VGGT needs 40.63 GB for 200 frames on an H100 (its runtime table); VGGT-Ω reports more than 1,000 frames on one 80 GB A100.");
      why.push("Classical SfM has reconstructed 150,000 images (Building Rome in a Day, lesson 15.2); accuracy at that scale comes from bundle adjustment over millions of observations.");
    } else if (g === 2) {
      pick.push(overlap === 0 ? "A feed-forward model for the initial cameras and points, then bundle adjustment (VGGT + BA, MASt3R-SfM)" : "COLMAP, or a feed-forward initialization followed by bundle adjustment");
      why.push("For survey accuracy keep the geometric refinement: VGGT's camera AUC@30 on RealEstate10K rises from 85.3 feed-forward to 93.5 with bundle adjustment (its Table 1), at about 1.8 s instead of 0.2 s.");
    } else if (g === 1) {
      pick.push("A streaming model (CUT3R) or learned SLAM on a two-view prior (MASt3R-SLAM, lesson 15.2)");
      why.push("Online use needs a per-frame update, not a batch pass: CUT3R keeps a recurrent state; MASt3R-SLAM runs at about 15 FPS on one RTX 4090 with a classical backend.");
    } else {
      pick.push(N === 2 ? "A two-view pointmap model (MASt3R, or DUSt3R)" : "One feed-forward pass (VGGT, π³, Depth Anything 3, MapAnything)");
      why.push(N === 2 ? "Two images are where classical pipelines are weakest: on the Map-free benchmark MASt3R reaches 93.3% VCRE AUC against 69.7% for DUSt3R (MASt3R's Table 2)." : "Seconds, not minutes: VGGT's runtime table gives 0.14 s for 10 frames and 3.12 s for 100 on an H100 (feature backbone), with no per-scene optimization.");
    }
    if (overlap === 0 && N < 1000) why.push("Low overlap: few feature matches survive geometric verification, so incremental SfM fails to register images; learned priors still place them, but check the result (part 2's failure modes).");
    if (overlap === 2 && N >= 100 && g !== 1) why.push("High overlap and many views: classical SfM is reliable here and its error shrinks with more views; a feed-forward pass is still useful as a fast preview or initialization.");
    if (metric) why.push("Metric scale: use a model trained for it (MASt3R's metric pointmaps, MapAnything's scale factor, CUT3R's metric outputs) or add a known length, IMU or depth sensor; otherwise evaluate and use the result up to scale (Sim(3)).");
    if (moving) why.push("Moving objects break the static-scene assumption of SfM and of most feed-forward training data: mask them, or use a model trained on dynamic scenes (CUT3R, VGGT-Ω).");
    return { pick, why };
  }
  function render() {
    const r = decide(NV[n], ov, goal, $("#ffrChMetric").checked, $("#ffrChMove").checked);
    $("#ffrChOut").innerHTML = `<p><b>Choose:</b> ${r.pick.join("; ")}.</p><ul>${r.why.map(w => `<li>${w}</li>`).join("")}</ul>`;
  }
  return { init, render, decide };
})();

/* ================= static diagram: pairwise against one-pass designs ================= */
const Arch = {
  render() {
    const svg = $("#ffrArch"); if (!svg) return; clear(svg);
    const ink = css("--ink"), mut = css("--muted"), ln = css("--line"), acc = css("--accent"), sf = css("--surface");
    const box = (x, y, w, h, s, col) => { svgEl("rect", { x, y, width: w, height: h, rx: 6, fill: sf, stroke: col || ln, "stroke-width": 1.5 }, svg); txt(svg, { x: x + w / 2, y: y + h / 2 + 5, "text-anchor": "middle" }, s, `fill:${ink};font-size:13px`); };
    const arr = (x1, y1, x2, y2) => svgEl("line", { x1, y1, x2, y2, stroke: mut, "stroke-width": 1.5, "marker-end": "url(#ffrArrow)" }, svg);
    const defs = svgEl("defs", {}, svg), mk = svgEl("marker", { id: "ffrArrow", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, defs);
    svgEl("path", { d: "M0 0 L10 5 L0 10 z", fill: mut }, mk);
    txt(svg, { x: 0, y: 16 }, "DUSt3R (2024): one pair at a time", `fill:${ink};font-size:14px;font-weight:600`);
    box(0, 30, 70, 30, "image 1"); box(0, 80, 70, 30, "image 2");
    box(95, 30, 80, 30, "ViT enc."); box(95, 80, 80, 30, "ViT enc.");
    box(200, 30, 100, 30, "decoder 1", acc); box(200, 80, 100, 30, "decoder 2", acc);
    box(325, 25, 120, 40, "X¹·¹, C¹ (frame 1)"); box(325, 75, 120, 40, "X²·¹, C² (frame 1)");
    arr(70, 45, 95, 45); arr(70, 95, 95, 95); arr(175, 45, 200, 45); arr(175, 95, 200, 95); arr(300, 45, 325, 45); arr(300, 95, 325, 95);
    svgEl("line", { x1: 250, y1: 60, x2: 250, y2: 80, stroke: acc, "stroke-width": 2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: 256, y: 74 }, "cross-attn", `fill:${mut};font-size:11px`);
    txt(svg, { x: 0, y: 136 }, "shared weights; N images → many pairs → global alignment (seconds of optimization)", `fill:${mut};font-size:12px`);
    txt(svg, { x: 0, y: 176 }, "VGGT (2025): all views in one pass", `fill:${ink};font-size:14px;font-weight:600`);
    ["image 1", "image 2", "image N"].forEach((s, i) => { box(0, 190 + i * 38, 70, 28, s); arr(70, 204 + i * 38, 95, 204 + i * 38); });
    box(95, 190, 80, 104, "DINO patches");
    for (let k = 0; k < 4; k++) box(195 + k * 40, 190, 34, 104, k % 2 ? "G" : "F", k % 2 ? acc : ln);
    arr(175, 242, 195, 242);
    box(370, 190, 90, 28, "cameras"); box(370, 228, 90, 28, "depth, points"); box(370, 266, 90, 28, "track feats");
    arr(355, 242, 370, 204); arr(355, 242, 370, 242); arr(355, 242, 370, 280);
    txt(svg, { x: 0, y: 316 }, "F: attention within each frame · G: attention across all frames · 24 F/G pairs", `fill:${mut};font-size:12px`);
  }
};

/* ================= practice data ================= */
const CARDS = [
  ["What is a pointmap, and what does DUSt3R's X<sup>2,1</sup> hold?", "An image-shaped array with one 3D point per pixel. X<sup>2,1</sup> holds the points seen by image 2's pixels, expressed in camera 1's frame; X<sup>1,1</sup> holds image 1's in its own frame."],
  ["DUSt3R's regression loss and its normalization?", "‖X/z − X̄/z̄‖ per valid pixel, with z and z̄ the mean distance of all valid points of both views to the origin (camera 1's centre). Invariant to the scale of prediction and target; metric scale is not learned."],
  ["Confidence loss and its optimum?", "c·e − α log c with c = 1 + exp(x) > 1. Optimum c* = max(1, α/e); loss at optimum α(1 + ln(e/α)) for e &lt; α, else e. A Laplace likelihood with c as inverse scale."],
  ["Focal length from a pointmap?", "Principal point at the centre, square pixels: f* = Σ w(u′a + v′b) / Σ w(a² + b²), a = x/z, b = y/z. DUSt3R uses the unsquared residual with Weiszfeld (IRLS). Noise across rays biases least squares low."],
  ["Relative pose from two pointmaps?", "Run the swapped pair for X<sup>2,2</sup>; fit X<sup>2,1</sup> ≈ sRX<sup>2,2</sup> + t by weighted Umeyama: R = R₁R₂ᵀ, t = camera 2's centre in camera 1's frame (normalized units). Robust alternative: PnP + RANSAC."],
  ["DUSt3R global alignment?", "Pair graph (all pairs or retrieval); per edge a pose P<sub>e</sub> and scale σ<sub>e</sub>; world pointmaps χ; minimize Σ C‖χ − σ<sub>e</sub>P<sub>e</sub>X‖ with Πσ<sub>e</sub> = 1; a few hundred gradient steps."],
  ["What MASt3R adds?", "A 24-dim matching head trained with InfoNCE (τ = 0.07), metric pointmaps on metric data, fast reciprocal matching O(kWH) (64× at k = 3,000). Map-free VCRE AUC 0.933 vs 0.697 for DUSt3R."],
  ["VGGT in one breath?", "DINOv2 patches (14 px, 518 px images), camera + 4 register tokens per frame, first frame's special tokens set the world frame, 24 blocks of frame-wise + global attention, ≈ 1.2 B parameters; outputs cameras (quaternion, translation, FoV), depth, points, uncertainties, track features."],
  ["Attention cost of frame-wise vs global layers?", "Frame: 4NT²d; global: 4N²T²d (N× more). Global attention equals the linear layers (24NTd²) at NT = 6d, about 6 views of 1,036 tokens with d = 1,024."],
  ["π³, MapAnything, Depth Anything 3, VGGT-Ω: one line each?", "π³: no reference view, permutation-equivariant, relative-pose loss. MapAnything: rays × depth × pose × one metric scale, optional K/poses/depth. DA3: depth + ray per pixel, plain ViT, synthetic teacher. VGGT-Ω: one head, register attention, 0.2–10 B, dynamic data."],
  ["How to evaluate a feed-forward reconstruction?", "Pose AUC on relative rotation and translation direction (no alignment); points after one Sim(3) Umeyama alignment (accuracy, completeness, Chamfer, F-score); depth after per-sequence alignment. SE(3) for metric claims. Per-view alignment hides inconsistency."],
  ["Cue-conflict study (Dec 2026 preprint) in one line?", "Anamorphic pictures: 10 models gave parallax a weight of 0.01–0.16 at about one patch of parallax (plane sweep 0.97); camera translation error +33° to +56°; context around the picture fixed cameras but not depth."]
];
const QS = [
  { id: "pmframe", type: "single", diff: 1,
    stem: "<p>DUSt3R outputs two pointmaps for an image pair, X<sup>1,1</sup> and X<sup>2,1</sup>. In which coordinate frame is X<sup>2,1</sup>?</p>",
    options: [
      ["Camera 2's frame, since it describes image 2's pixels", "That would be X<sup>2,2</sup>, which DUSt3R obtains only by running the swapped pair. The second superscript names the frame."],
      ["Camera 1's frame", "Correct. Both outputs of one forward pass are in the first image's camera frame, so decoder 2 must implicitly solve for the relative pose."],
      ["A world frame chosen by global alignment", "Global alignment comes later and only for more than two images. A single pass has no world frame other than camera 1's."],
      ["A canonical frame centred on the scene's centroid", "The origin is camera 1's centre; the normalization divides by the mean distance to that origin without moving it."]
    ], correct: [1],
    explain: "<p>X<sup>n,m</sup> reads \"pixels of image n, in camera m's frame\". Putting both pointmaps in camera 1's frame is what makes relative pose, matches and focal length recoverable by simple fits.</p>" },
  { id: "normscale", type: "single", diff: 1,
    stem: "<p>Why is DUSt3R's regression loss unchanged if the ground-truth scene is given in millimetres instead of metres?</p>",
    options: [
      ["Both prediction and ground truth are divided by their own mean distance to the origin before comparison", "Correct. The normalizer is homogeneous of degree one, so any scale factor cancels (M4)."],
      ["The loss is computed on depth ratios between neighbouring pixels", "That would also be scale-free, but it is not DUSt3R's loss, which compares 3D points directly."],
      ["Training data are converted to metres before training", "Many datasets (MVS reconstructions, Internet photos) have no metric scale to convert to; normalization avoids needing one."],
      ["The confidence term absorbs the scale difference", "Confidence weights pixels relative to each other; it cannot undo a global factor of 1,000 in the error."]
    ], correct: [0],
    explain: "<p>Normalizing both sides makes the loss blind to global scale: good for mixing datasets, but the network then learns no metric scale. MASt3R drops the prediction's normalization on metric data to learn metres.</p>" },
  { id: "confopt", type: "numeric", diff: 2,
    stem: "<p>A pixel's normalized regression error is e = 0.05 and the loss uses α = 0.2 in \\(c\\,e - \\alpha \\log c\\) with \\(c > 1\\). What confidence minimizes this pixel's loss?</p>",
    answer: 4, tol: 0.01, unit: "",
    mistakes: { "0.25": "That is e/α, the inverse of the optimum. Set the derivative e − α/c to zero: c = α/e.", "1": "The clamp at 1 applies only when e ≥ α; here e = 0.05 &lt; 0.2.", "0.01": "That is α·e, not α/e." },
    explain: "<p>\\(dL/dc = e - \\alpha/c = 0 \\Rightarrow c^* = \\alpha/e = 0.2/0.05 = 4\\), above the bound 1, so it is allowed. The loss there is \\(0.2(1 + \\ln 0.25) \\approx -0.077\\).</p>" },
  { id: "focalls", type: "numeric", diff: 2,
    stem: "<p>Two pixels of a pointmap, with the principal point at the image centre, have offsets \\((u', v') = (100, 50)\\) and \\((-200, 0)\\) px, and predicted ray slopes \\((x/z, y/z) = (0.18, 0.09)\\) and \\((-0.35, 0.01)\\). What focal length does unweighted least squares give (M1)? Round to 0.1 px.</p>",
    answer: 567.1, tol: 0.3, unit: "px",
    mistakes: { "563.5": "That averages the per-pixel ratios u′/a (555.6 and 571.4). Least squares weights each equation by its slope: Σ(u′a + v′b)/Σ(a² + b²).", "568.1": "That uses only the u equations. The v equations count too: add 50 × 0.09 and 0 × 0.01 to the numerator and 0.09² + 0.01² to the denominator.", "555.6": "That is pixel 1 alone." },
    explain: "<p>Numerator \\(100 \\cdot 0.18 + 50 \\cdot 0.09 + (-200)(-0.35) + 0 \\cdot 0.01 = 18 + 4.5 + 70 = 92.5\\); denominator \\(0.0324 + 0.0081 + 0.1225 + 0.0001 = 0.1631\\); \\(f = 567.1\\) px. The two pixels disagree slightly (555.6 against 571.4 from their u equations), as noisy predictions do.</p>" },
  { id: "recover", type: "multi", diff: 1,
    stem: "<p>From one DUSt3R forward pass on an uncalibrated pair (and the swapped pass), which of these can be recovered by simple fits? Select all that apply.</p>",
    options: [
      ["Focal length of each camera (principal point assumed central)", "Yes: ray slopes against pixel offsets, M1."],
      ["Relative rotation and translation direction", "Yes: Procrustes between X<sup>2,2</sup> and X<sup>2,1</sup>, or PnP with RANSAC (M2)."],
      ["Dense correspondences", "Yes: mutual nearest neighbours of X<sup>1,1</sup> and X<sup>2,1</sup> in 3D."],
      ["Metric distance between the cameras in metres", "No: DUSt3R's loss normalizes scale away, so the translation's length is in arbitrary units. MASt3R's metric variant addresses this."],
      ["Per-pixel depth for image 1, up to scale", "Yes: the z coordinate of X<sup>1,1</sup>."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>The pointmaps carry everything classical geometry would estimate except metric scale, which no loss in DUSt3R supervises.</p>" },
  { id: "alternate", type: "single", diff: 2,
    stem: "<p>In VGGT's ablation on ETH3D (pointmap overall error, lower is better), how did alternating frame-wise and global attention compare?</p>",
    options: [
      ["Alternating 0.709, global-only 0.827, cross-attention 1.061: alternating was best", "Correct (VGGT's Table 5). Frame-wise layers build per-image structure cheaply; global layers align views."],
      ["Global-only was best, since every token can see every other in every layer", "Global-only scored 0.827, worse than alternating's 0.709 at comparable size. More mixing is not automatically better."],
      ["Cross-attention between frames was best, as in DUSt3R's decoder", "Cross-attention scored worst, 1.061."],
      ["All three were within noise of each other", "The gaps (0.709, 0.827, 1.061) are large relative to the differences between competing methods in the same paper."]
    ], correct: [0],
    explain: "<p>Alternating is also cheaper than global-only: a frame-wise layer's attention costs N times less than a global layer's.</p>" },
  { id: "attratio", type: "numeric", diff: 3,
    stem: "<p>In a global attention layer over N = 20 views of T = 1,036 tokens with width d = 1,024, what is the ratio of attention FLOPs \\(4(NT)^2 d\\) to linear-layer FLOPs \\(24\\,NT\\,d^2\\)? Give two decimals.</p>",
    answer: 3.37, tol: 0.02, unit: "",
    mistakes: { "0.17": "That is the ratio for one view (N = 1). Global attention concatenates all 20 views.", "20": "That is the ratio of global to frame-wise attention, not of attention to linear layers.", "0.84": "That is N = 5." },
    explain: "<p>The ratio simplifies to \\(NT/(6d) = 20 \\cdot 1{,}036 / 6{,}144 = 3.37\\): attention is already more than three times the MLP and projection cost.</p>" },
  { id: "pi3", type: "single", diff: 1,
    stem: "<p>What is the main architectural change of π³ relative to VGGT?</p>",
    options: [
      ["It removes the privileged reference view: no frame-index embeddings or special first-frame tokens, so it is permutation-equivariant", "Correct. Each view gets a pose and a pointmap in its own frame, and the loss supervises relative poses."],
      ["It replaces attention with a recurrent state", "That describes CUT3R."],
      ["It predicts one metric scale factor from optional sensor inputs", "That describes MapAnything."],
      ["It predicts depth plus a ray per pixel", "That describes Depth Anything 3."]
    ], correct: [0],
    explain: "<p>π³ reports a standard deviation over choices of first frame of 0.003 on DTU against 0.033 for VGGT.</p>" },
  { id: "evalorder", type: "order", diff: 2,
    stem: "<p>Put the steps of scoring an up-to-scale pointmap prediction against ground truth in order.</p>",
    items: ["Collect the predicted and ground-truth points with valid masks", "Fit one Sim(3) transform with Umeyama (scale, rotation, translation)", "Apply the transform to all predicted points", "Compute nearest-neighbour distances in both directions (accuracy and completeness)", "Threshold the distances and report precision, recall and F-score, or average them as Chamfer"],
    start: [3, 1, 4, 0, 2],
    explain: "<p>One transform per scene, with exactly the 7 gauge degrees of freedom. A metric model would be aligned in SE(3) instead, so that scale errors stay visible.</p>" },
  { id: "perview", type: "single", diff: 3,
    stem: "<p>A team reports 85% of points within 5 cm for a multi-view model, after aligning each view's prediction separately in Sim(3). When they fuse the views into one map, walls appear doubled. What is the most likely explanation?</p>",
    options: [
      ["The views disagree in scale; per-view alignment absorbed each view's scale error, which shows up only when the views are used together", "Correct. In the lesson's widget, ±5% per-view scale error scores 84–86% with per-view alignment but 9–11% with one Sim(3)."],
      ["The ground truth is wrong", "Possible in principle, but doubled walls in the fused prediction point to the prediction's inconsistency; check with one global alignment first."],
      ["5 cm is too loose a threshold", "A tighter threshold would lower both scores but would not explain why the same prediction looks good per view and bad fused."],
      ["Umeyama cannot handle more than one view", "Umeyama aligns any point sets; the issue is using a separate transform per view."]
    ], correct: [0],
    explain: "<p>Align with exactly the gauge freedom of the scene: one Sim(3) (or SE(3) for metric claims). Extra free parameters absorb real errors.</p>" },
  { id: "cueconf", type: "multi", diff: 3,
    stem: "<p>Which statements match the December 2026 cue-conflict study of feed-forward models? Select all that apply.</p>",
    options: [
      ["At about one patch of parallax, the ten models gave parallax a weight between 0.01 and 0.16", "Correct; a classical plane sweep with true cameras gave 0.97."],
      ["The conflict increased camera translation direction error by 33° to 56° across the seven models tested for cameras", "Correct: cameras were biased too, not only depth, compared with a matched scene without the conflict."],
      ["When the scene around the picture was visible, both cameras and depth inside the picture were corrected", "No: the surrounding scene corrected the cameras but not the depth inside the picture."],
      ["Further training VGGT on images whose appearance predicts shape poorly raised its parallax weight", "Correct, by 0.61 relative to a matched control."],
      ["It is a peer-reviewed CVPR paper", "It was an arXiv preprint (3 December 2026) when this lesson was written."]
    ], correct: [0, 1, 3],
    explain: "<p>The lesson: accurate cameras do not guarantee accurate depth inside pictures, screens or posters, and evaluations should score those regions separately.</p>" },
  { id: "focalcode", type: "code", diff: 3,
    stem: "<p>This function should estimate focal length from a pointmap of a 640 × 480 image. What is wrong?</p><pre><code>function focal(pts) {          // pts: [{u, v, X: [x, y, z]}]\n  let num = 0, den = 0;\n  for (const p of pts) {\n    const a = p.X[0] / p.X[2], b = p.X[1] / p.X[2];\n    num += p.u * a + p.v * b;\n    den += a * a + b * b;\n  }\n  return num / den;\n}</code></pre>",
    options: [
      ["It uses raw pixel coordinates instead of offsets from the principal point, so the centre (320, 240) leaks into the estimate", "Correct. The model is u − c<sub>x</sub> = f·x/z; without subtracting (320, 240), the fit is biased by how the slopes correlate with the principal point offset."],
      ["It should divide by z², not z", "The ray slope is x/z; the pinhole model has no z² here."],
      ["Least squares needs a square root of den", "The closed form is num/den exactly (M1)."],
      ["It must use only pixels on the image diagonal", "All valid pixels contribute; more pixels give a better estimate."]
    ], correct: [0],
    explain: "<p>Use u − 320 and v − 240 (for a centred principal point). Also weight by confidence and skip invalid pixels; with noisy points, a robust (Weiszfeld) or total-least-squares variant avoids the low bias.</p>" },
  { id: "aucdir", type: "single", diff: 2,
    stem: "<p>Why does camera pose AUC compare translation <i>directions</i> between pairs of frames rather than camera positions in metres?</p>",
    options: [
      ["Most models output geometry only up to scale and in their own frame; angles between relative translations are invariant to both, so no alignment is needed", "Correct. It is the same reason the essential matrix gives translation only up to scale."],
      ["Directions are easier to compute than positions", "Both are trivial to compute; the reason is invariance."],
      ["Position errors are always small for these models", "Without alignment they are meaningless, not small."],
      ["Benchmarks have no ground-truth positions", "They do; positions are used for ATE after alignment."]
    ], correct: [0],
    explain: "<p>Complement pose AUC with Sim(3)-aligned ATE, which sees whether distances between cameras are consistent.</p>" },
  { id: "metricloss", type: "single", diff: 3,
    stem: "<p>How does MASt3R's regression loss change, relative to DUSt3R's, when the ground truth is metric?</p>",
    options: [
      ["The prediction is no longer divided by its own normalizer; both sides are divided by the ground truth's, so the prediction's scale is supervised and the network learns metres", "Correct (M4). Errors stay relative to scene size, but scale errors now count."],
      ["Normalization is kept and a separate scale head is added", "That is closer to MapAnything's factored design."],
      ["The loss switches to log depth", "MapAnything uses log-space losses; MASt3R's change is dropping the prediction's normalization."],
      ["The confidence term is removed for metric data", "Confidence weighting is kept; the matching loss is added on top."]
    ], correct: [0],
    explain: "<p>Metric supervision needs metric data: 10 of MASt3R's 14 training datasets provide it.</p>" }
];
const OES = [
  { id: "oederiv", code: "M", label: "Derivation", diff: 2,
    prompt: "You are given DUSt3R's two pointmaps for an uncalibrated pair (and the swapped pass). Derive how to recover each camera's focal length and the relative pose. State the assumptions and when each step breaks.",
    model: "<p><b>Focal length.</b> Assume square pixels, no skew, no distortion and the principal point at the centre. For pixel i with offsets (u′, v′) and predicted point (x, y, z), the pinhole model says u′ = f·x/z and v′ = f·y/z. Least squares with confidence weights w: minimize Σw[(u′ − fa)² + (v′ − fb)²], a = x/z, b = y/z; the derivative gives f = Σw(u′a + v′b)/Σw(a² + b²). DUSt3R minimizes the unsquared residual instead, solved by Weiszfeld iterations (weights w/r), which is robust to outliers. Camera 2's focal length comes from X<sup>2,2</sup> of the swapped pass. Breaks with an off-centre principal point (crops), distortion, or noisy rays: noise in a, b biases least squares low (errors in variables), so weight by confidence.</p><p><b>Pose.</b> With world-to-camera poses, X<sup>2,2</sup> = R₂X + t₂ and X<sup>2,1</sup> = R₁X + t₁ for the same pixels; eliminating X gives X<sup>2,1</sup> = R₁R₂ᵀX<sup>2,2</sup> + (t₁ − R₁R₂ᵀt₂), so the rotation is camera-2-to-camera-1 and the translation is camera 2's centre in camera 1's frame. The two passes are normalized separately, so fit a similarity: weighted Umeyama (SVD of the cross-covariance, determinant fix, scale from the trace). Breaks with outliers (squared cost), near-degenerate point sets, and the translation length is arbitrary without metric training. A robust alternative is PnP with RANSAC on (pixel of image 2, its point in X<sup>2,1</sup>) once f is known.</p>",
    must: ["Pinhole assumptions and the closed-form least-squares f", "Eliminating the world point to get R = R₁R₂ᵀ and t = camera 2's centre in camera 1's frame", "A scale is needed because each pass is normalized; Umeyama solves the similarity"],
    nice: ["Weiszfeld / IRLS for robustness and the low bias of least squares under ray noise"],
    senior: ["Prefers PnP + RANSAC or confidence weighting in practice, and states that translation length is meaningless without metric supervision"],
    flags: ["Tries to get focal length from a depth map alone", "Forgets the swapped pass or the scale between passes"],
    follow: ["How would you recover the full K when the principal point is unknown?", "What changes for a fisheye camera?"] },
  { id: "oecomp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare DUSt3R, VGGT and π³ with each other and with COLMAP: what each takes as input, what it outputs, how it handles many views, frame and scale, and what it costs.",
    model: "<p><b>COLMAP</b>: many calibrated or uncalibrated images; features, verification, incremental registration, triangulation, bundle adjustment; sparse points and cameras; accuracy improves with views; minutes to hours; fails with few views, low overlap or no texture; scale arbitrary (Sim(3) gauge).</p><p><b>DUSt3R</b> (CVPR 2024): two images, no calibration; two pointmaps in camera 1's frame with confidences; cameras, matches and depth by fitting; many views by all pairs or retrieved pairs plus global alignment with per-edge scales (seconds to minutes, quadratic pairs); normalized scale.</p><p><b>VGGT</b> (CVPR 2025): one to hundreds of images in one pass; 24 blocks of frame-wise and global attention on DINOv2 tokens; cameras, depth, points, uncertainties and tracks; first view defines the frame via special tokens; target-only normalization; 0.2 s for a 10-frame scene against about 7 s for DUSt3R with alignment, and camera AUC@30 of 88.2 against 76.7 on CO3Dv2 (VGGT's Table 1); memory 40.63 GB at 200 frames; adding BA raises AUC further.</p><p><b>π³</b> (ICLR 2026): like VGGT but permutation-equivariant, no reference view, local pointmaps per view, relative-pose loss after an optimal scale; 959 M parameters, faster (57.4 against 43.2 FPS in its Table 4) and robust to input order.</p>",
    must: ["Inputs and outputs of each", "Pairs + global alignment vs one pass vs incremental SfM", "Reference frame and scale handling"],
    nice: ["Cites the AUC and time numbers from one table"],
    senior: ["Explains when COLMAP still wins (many views, accuracy at scale) and the hybrid (feed-forward init + BA)"],
    flags: ["Claims feed-forward models are strictly better than SfM", "Mixes numbers from different papers' protocols"],
    follow: ["Why does π³ supervise relative rather than absolute poses?", "How would you scale VGGT to 5,000 images?"] },
  { id: "oedebug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team uses a VGGT-style model to reconstruct shop interiors from 15 phone photos. Reported accuracy is good, but customers complain that (a) a large poster wall looks like a real corridor receding, and (b) the fused point cloud has doubled shelves. How do you investigate?",
    model: "<p><b>(a) Poster wall.</b> This is the cue-conflict failure: the model reads depth from the picture's content rather than parallax (the December 2026 study measured parallax weights of 0.01–0.16 at about one patch of parallax). Check how much the views around the poster actually move (parallax in pixels), whether the poster fills the crops, and whether cameras are still right (context corrects cameras but not depth inside the picture). Fixes: verify with geometry (plane sweep or MVS with the predicted cameras in that region; a plane fit where the wall should be flat), ask users to include the poster's edges and surroundings, add a depth sensor where available, fine-tune on data where appearance and shape disagree, and score depth inside pictures separately in evaluation.</p><p><b>(b) Doubled shelves.</b> Views disagree in scale or pose. Check the evaluation first: if accuracy was computed after a separate alignment per view (or per-frame depth scale), it hides exactly this inconsistency; re-score with one Sim(3) per scene. Then check conventions when fusing (camera-to-world vs world-to-camera, quaternion order, whether depths and cameras are in the same normalized units), use depth unprojected with the predicted cameras rather than mixing heads, and add bundle adjustment on predicted tracks to make the views consistent.</p>",
    must: ["Names the cue conflict and checks parallax and context", "Recognizes per-view alignment hiding multi-view inconsistency", "Proposes geometric verification or BA"],
    nice: ["Checks pose conventions and unit consistency between heads"],
    senior: ["Changes the evaluation (global alignment, picture regions scored separately) so the problem cannot recur unseen"],
    flags: ["Blames noise and suggests only more training data", "Trusts confidence maps to flag the poster"],
    follow: ["How would you detect picture-like regions automatically?", "What metric would have caught (b) before release?"] },
  { id: "oesys", code: "S", label: "System design", diff: 3,
    prompt: "Design a service that builds a 3D model and floor dimensions of an apartment from 20–60 phone photos taken by estate agents, returned in under a minute, with room dimensions accurate to about 2%.",
    model: "<p><b>Capture</b>: an app that guides overlap (each photo shares content with the previous), records EXIF focal length and, if available, the phone's VIO poses and depth; reject blurred frames. <b>Reconstruction</b>: one feed-forward pass (VGGT, π³ or a model that accepts the phone's intrinsics and poses such as MapAnything) gives cameras, depth and points in seconds for 20–60 views (VGGT: about 1 s for 50 frames on an H100). Then bundle adjustment on predicted tracks for consistency (VGGT + BA raised AUC@30 from 85.3 to 93.5 on RealEstate10K in about 2 s). <b>Scale</b>: 2% needs metric scale from a measured source, not the prior: phone VIO poses, a depth sensor, or a reference object; a metric model's scale is a fallback with a confidence check. <b>Floor plan</b>: detect floor and walls as planes in the fused cloud, fit a Manhattan layout, measure. <b>Quality gates</b>: reprojection error of tracks, overlap between consecutive photos, coverage of each room, and regions with mirrors, windows or large posters flagged (cue conflict). <b>Evaluation</b>: a test set of apartments with laser-measured dimensions, errors per room and per capture condition, scored with SE(3) alignment when metric scale is claimed.</p>",
    must: ["Feed-forward pass plus BA for speed and consistency", "A measured source of metric scale for 2% accuracy", "Quality gates and a test set with real measurements"],
    nice: ["Uses phone intrinsics/poses as optional inputs; plane-based floor plan"],
    senior: ["Identifies failure modes (mirrors, windows, posters, low overlap) and product behaviour when they occur"],
    flags: ["Relies on the model's inferred scale for 2%", "No evaluation with ground-truth dimensions"],
    follow: ["How would you handle a room captured with only two photos?", "What would you change to run on the phone itself?"] },
  { id: "oepaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss the December 2026 cue-conflict study of feed-forward 3D models: what it measured, how, what it found, its limitations, and what you would change in your own evaluation.",
    model: "<p><b>Question</b>: do feed-forward models use parallax or picture content when they disagree? <b>Method</b>: photographs with measured depth projected anamorphically onto unrelated surfaces, so one view looks like an undistorted photo while the others follow the true surface; predicted log depth regressed on the depicted and the true log depth, giving a picture weight and a parallax weight; camera error compared with a matched consistent scene. <b>Findings</b>: at about one patch of parallax (10° span), 10 models gave parallax 0.01–0.16, a plane sweep 0.97 with true cameras; at 40°, VGGT, π³ and MapAnything reached only 0.15–0.20, Depth Anything 3's large model 0.78 at 60°; camera translation error rose by 33–56° across 7 models; visible context corrected cameras but not depth inside the picture; printed anamorphic sheets filmed with a phone showed the effect when cropped tightly; fine-tuning VGGT on images whose appearance predicts shape poorly raised its parallax weight by 0.61. <b>Limitations</b>: a preprint, not peer reviewed; an adversarial, rare configuration; the regression model is one way to summarize cue use; real-world frequency of the effect unknown. <b>Practice</b>: score depth in pictures, screens, posters and mirrors separately; include cue-conflict cases in test sets; verify safety-relevant depth with geometry or sensors; prefer wider baselines and visible context in capture.</p>",
    must: ["The anamorphic setup and the cue-weight regression", "Main numbers: parallax weights 0.01–0.16 vs 0.97 for plane sweep; camera bias", "Limitations, including preprint status"],
    nice: ["Context fixes cameras but not depth; the fine-tuning result"],
    senior: ["Turns it into evaluation and product changes, and relates it to shortcut learning"],
    flags: ["Concludes that feed-forward models are useless", "Presents preprint numbers as settled"],
    follow: ["How would you design a training set that raises parallax weight without hurting accuracy?", "Would a model with a BA stage show the same depth error?"] }
];

Course.lesson({
  id: "m15-l10",
  setup() {
    Arch.render(); Pm.init(); At.init(); Al.init(); Cf.init(); Ch.init();
    Course.onTheme(() => { Arch.render(); Pm.render(); At.render(); Al.render(); Cf.render(); Ch.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});

if (typeof module === "object" && module.exports) module.exports = { svd3, umeyama, umeyamaRobust, rotExp, rotAngle, ROOM, CAMS, F_ROOM, pointmap, castRoom, focalLS, focalRobust, simulatePair, solvePair, attCost, alignSim, alignScores, confOpt, effLoss, confLoss, PIX, Ch, rngU, gauss, median, norm, sub, mv, mm, tr };
})();
