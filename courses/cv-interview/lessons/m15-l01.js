/* Lesson 15.1 · Multi-view geometry essentials */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const fx = (v, d) => Number(v).toFixed(d);
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };

/* seeded random numbers: uniform and Gaussian (as in lesson 3.7) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= small linear algebra (hand-written, tested in Node) ================= */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr = (A) => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);
const skew = (t) => [[0, -t[2], t[1]], [t[2], 0, -t[0]], [-t[1], t[0], 0]];
const inv3 = (M) => { const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2]; const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g; const det = a * A + b * B + c * C; return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; };

/* one-sided Jacobi SVD of an m×n matrix (m ≥ n): singular values (descending), V and U (columns) */
function svd(Ain) {
  const m = Ain.length, n = Ain[0].length, A = Ain.map(r => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  let fro = 0; for (const r of A) for (const v of r) fro += v * v;
  const tiny = 1e-30 * fro;   /* columns this small are numerically zero: rotating them never converges */
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      let a = 0, b = 0, g = 0;
      for (let i = 0; i < m; i++) { a += A[i][p] * A[i][p]; b += A[i][q] * A[i][q]; g += A[i][p] * A[i][q]; }
      if (a < tiny && a > 0) { for (let i = 0; i < m; i++) A[i][p] = 0; continue; }   /* flush: avoids slow subnormal arithmetic */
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
   Defined here first; later module-15 lessons copy these constants unchanged.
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
/* relative pose of camera 2 w.r.t. camera 1 (X2 = R X1 + t), E = [t]× R, F = K2^−T E K1^−1 */
function relPose(c1, c2) { const R = mm(c2.R, tr(c1.R)); const Rt1 = mv(R, c1.t); return { R, t: [c2.t[0] - Rt1[0], c2.t[1] - Rt1[1], c2.t[2] - Rt1[2]] }; }
const fundamental = (K1, K2, E) => mm(mm(tr(inv3(K2)), E), inv3(K1));
const Pmat = (K, R, t) => { const KR = mm(K, R), Kt = mv(K, t); return KR.map((r, i) => [r[0], r[1], r[2], Kt[i]]); };

/* for a tall matrix, Householder QR first (A = QR keeps the singular values and V), then Jacobi on the n×n R */
function qrR(Ain) {
  const m = Ain.length, n = Ain[0].length, A = Ain.map(r => r.slice());
  for (let k = 0; k < n; k++) {
    let nrm = 0; for (let i = k; i < m; i++) nrm += A[i][k] * A[i][k]; nrm = Math.sqrt(nrm);
    if (nrm === 0) continue;
    const alpha = A[k][k] > 0 ? -nrm : nrm, v = new Array(m).fill(0);
    v[k] = A[k][k] - alpha; for (let i = k + 1; i < m; i++) v[i] = A[i][k];
    let vv = 0; for (let i = k; i < m; i++) vv += v[i] * v[i];
    if (vv === 0) continue;
    for (let j = k; j < n; j++) { let s = 0; for (let i = k; i < m; i++) s += v[i] * A[i][j]; s = 2 * s / vv; for (let i = k; i < m; i++) A[i][j] -= s * v[i]; }
  }
  return A.slice(0, n).map((r, i) => r.map((v, j) => (j < i ? 0 : v)));
}
const svdTall = (A) => (A.length > 2 * A[0].length ? svd(qrR(A)) : svd(A));

/* Hartley normalization: centroid to the origin, average distance √2 */
function normT(pts) {
  const n = pts.length; let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
  let d = 0; for (const p of pts) d += Math.hypot(p[0] - mx, p[1] - my); d /= n; const s = Math.SQRT2 / d;
  return [[s, 0, -s * mx], [0, s, -s * my], [0, 0, 1]];
}
/* the eight-point algorithm: x2ᵀ F x1 = 0, least squares by SVD, rank 2 enforced by a second SVD */
function eightPoint(p1, p2, normalize) {
  let T1 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], T2 = T1;
  if (normalize) { T1 = normT(p1); T2 = normT(p2); }
  const q1 = p1.map(p => mv(T1, [p[0], p[1], 1])), q2 = p2.map(p => mv(T2, [p[0], p[1], 1]));
  const A = q1.map((a, i) => { const b = q2[i]; return [b[0] * a[0], b[0] * a[1], b[0], b[1] * a[0], b[1] * a[1], b[1], a[0], a[1], 1]; });
  const s = svdTall(A), f = s.V.map(r => r[8]);
  let F = [[f[0], f[1], f[2]], [f[3], f[4], f[5]], [f[6], f[7], f[8]]];
  const g = svd(F);
  F = [0, 1, 2].map(i => [0, 1, 2].map(j => g.U[i][0] * g.S[0] * g.V[j][0] + g.U[i][1] * g.S[1] * g.V[j][1]));
  F = mm(mm(tr(T2), F), T1);
  const nF = Math.hypot(...F.flat()); F = F.map(r => r.map(v => v / nF));
  return { F, cond: s.S[0] / s.S[7], sv: s.S };
}
/* symmetric epipolar distance in pixels, averaged over the two images */
function epiDist(F, a, b) {
  const l2x = F[0][0] * a[0] + F[0][1] * a[1] + F[0][2], l2y = F[1][0] * a[0] + F[1][1] * a[1] + F[1][2], l2z = F[2][0] * a[0] + F[2][1] * a[1] + F[2][2];
  const l1x = F[0][0] * b[0] + F[1][0] * b[1] + F[2][0], l1y = F[0][1] * b[0] + F[1][1] * b[1] + F[2][1];
  const e = Math.abs(b[0] * l2x + b[1] * l2y + l2z);
  return 0.5 * (e / Math.hypot(l2x, l2y) + e / Math.hypot(l1x, l1y));
}
/* linear (DLT) triangulation from two 3×4 projection matrices */
function triangulate(P1, P2, a, b) {
  const rows = [
    [0, 1, 2, 3].map(j => a[0] * P1[2][j] - P1[0][j]), [0, 1, 2, 3].map(j => a[1] * P1[2][j] - P1[1][j]),
    [0, 1, 2, 3].map(j => b[0] * P2[2][j] - P2[0][j]), [0, 1, 2, 3].map(j => b[1] * P2[2][j] - P2[1][j])
  ];
  const X = svd(rows).V.map(r => r[3]);
  return [X[0] / X[3], X[1] / X[3], X[2] / X[3]];
}
/* RANSAC iterations for confidence z, inlier share w, sample size s (lesson 8.5, M4) */
const ransacIters = (w, s, z) => (w >= 1 ? 1 : w <= 0 ? Infinity : Math.ceil(Math.log(1 - z) / Math.log(1 - Math.pow(w, s))));

/* homogeneous line l (au + bv + c = 0) clipped to the image rectangle: two end points or null */
function clipLine(l, W, H) {
  const pts = [], [a, b, c] = l, eps = 1e-9;
  if (Math.abs(b) > eps) { for (const u of [0, W]) { const v = -(a * u + c) / b; if (v >= -eps && v <= H + eps) pts.push([u, v]); } }
  if (Math.abs(a) > eps) { for (const v of [0, H]) { const u = -(b * v + c) / a; if (u >= -eps && u <= W + eps) pts.push([u, v]); } }
  const uniq = []; for (const p of pts) if (!uniq.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6)) uniq.push(p);
  return uniq.length >= 2 ? [uniq[0], uniq[1]] : null;
}
/* a world segment clipped to the half-space in front of the camera (z_cam ≥ near) */
function clipSeg(cam, A, B, near) {
  let a = toCam(cam, A), b = toCam(cam, B);
  if (a[2] < near && b[2] < near) return null;
  if (a[2] < near) { const s = (near - a[2]) / (b[2] - a[2]); a = a.map((v, i) => v + s * (b[i] - v)); }
  if (b[2] < near) { const s = (near - b[2]) / (a[2] - b[2]); b = b.map((v, i) => v + s * (a[i] - v)); }
  return [a, b];
}

/* draw the shared room as seen by a camera. proj(X) → {u, v, z} in pixels; mode "ok" culls z ≤ near,
   "ghost" draws everything dashed (to show what a wrong convention does) */
function drawRoom(svg, K, cam, proj, mode) {
  const W = ROOM.W, H = ROOM.H;
  svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk"), stroke: css("--line") }, svg);
  if (mode === "ok") {
    const g = svgEl("g", { stroke: css("--line"), "stroke-width": 1.5 }, svg);
    const seg = (A, B) => { const c = clipSeg(cam, A, B, 0.1); if (!c) return; const p = pix(K, c[0]), q = pix(K, c[1]); svgEl("line", { x1: p.u, y1: p.v, x2: q.u, y2: q.v }, g); };
    for (let x = -3; x <= 3; x++) seg([x, 0, 1], [x, 0, 9]);
    for (let z = 1; z <= 9; z++) seg([-3, 0, z], [3, 0, z]);
  }
  const faces = [];
  for (const b of ROOM.boxes) for (const f of boxFaces(b)) {
    const ps = f.map(proj);
    const zc = ps.reduce((s, p) => s + p.z, 0) / 4;
    if (mode === "ok" && ps.some(p => p.z <= 0.05)) continue;
    faces.push({ b, ps, zc: Math.abs(zc) });
  }
  faces.sort((p, q) => q.zc - p.zc);
  const ink = css("--ink");
  for (const f of faces) {
    const d = f.ps.map((p, i) => (i ? "L" : "M") + fx(p.u, 1) + " " + fx(p.v, 1)).join(" ") + "Z";
    if (mode === "ok") svgEl("path", { d, fill: css(f.b.c), "fill-opacity": 0.75, stroke: ink, "stroke-width": 1.4, "stroke-linejoin": "round" }, svg);
    else svgEl("path", { d, fill: "none", stroke: css(f.b.c), "stroke-width": 2.2, "stroke-dasharray": "7 5" }, svg);
  }
  if (mode === "ok") for (const b of ROOM.boxes) {
    const p = proj([b.x, b.h + 0.12, b.z - b.d / 2]);
    if (p.z > 0.05 && p.u > 0 && p.u < W && p.v > 0 && p.v < H) txt(svg, { x: p.u, y: p.v, "text-anchor": "middle" }, b.n, `fill:${ink};font-size:22px;font-weight:600`);
  }
}
const inImg = (p) => p.u >= 0 && p.u <= ROOM.W && p.v >= 0 && p.v <= ROOM.H;

/* ================= projection playground ================= */
const Pj = (function () {
  let mode = 0;
  const KEY = [0.5, 1.6, 4.7]; /* top front corner of box B on the 0° camera's left */
  function init() {
    ["mv1PjAz", "mv1PjH", "mv1PjF"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mv1PjHz").addEventListener("change", render);
    segInit("mv1PjC", 0, v => { mode = v; render(); });
    render();
  }
  function render() {
    const az = +$("#mv1PjAz").value, h = +$("#mv1PjH").value, hf = +$("#mv1PjF").value;
    $("#mv1PjAzo").textContent = az + "°"; $("#mv1PjHo").textContent = fx(h, 1) + " m"; $("#mv1PjFo").textContent = hf + "°";
    const f = focalFromFov(ROOM.W, hf), K = Kmat(f, 320, 240);
    const cam = lookAt(arcCenter(az, h), ROOM.target);
    /* the three ways of handling the pose */
    const GL = [[1, 0, 0], [0, -1, 0], [0, 0, -1]];
    const camGL = { R: mm(GL, cam.R), t: mv(GL, cam.t) };          /* OpenGL camera axes, projected with OpenCV's formula */
    const camInv = { R: tr(cam.R), t: cam.C };                       /* camera-to-world used as if it were world-to-camera */
    const use = [cam, camGL, camInv][mode];
    const proj = (X) => project(K, use, X);
    const svg = $("#mv1PjImg"); clear(svg);
    drawRoom(svg, K, use, proj, mode === 1 ? "ghost" : "ok");
    let front = 0, inside = 0;
    for (const b of ROOM.boxes) for (const X of boxCorners(b)) { const p = proj(X); if (p.z > 0) { front++; if (inImg(p)) inside++; } }
    let hzText = "–";
    if ($("#mv1PjHz").checked && mode === 0) {
      const l = mv(tr(inv3(K)), mv(cam.R, [0, 1, 0]));  /* horizon: l ~ K^−T R n, n = floor normal */
      const c = clipLine(l, ROOM.W, ROOM.H);
      if (c) { svgEl("line", { x1: c[0][0], y1: c[0][1], x2: c[1][0], y2: c[1][1], stroke: css("--ink"), "stroke-width": 2, "stroke-dasharray": "10 7" }, svg); }
      const vp = mv(K, mv(cam.R, [0, 0, 1]));
      hzText = Math.abs(vp[2]) > 1e-9 ? "v = " + fx(vp[1] / vp[2], 1) : "at infinity";
    }
    const kp = proj(KEY);
    if (mode === 0 && kp.z > 0 && inImg(kp)) { svgEl("circle", { cx: kp.u, cy: kp.v, r: 7, fill: "none", stroke: css("--ink"), "stroke-width": 2.5 }, svg); }
    if (mode === 1) txt(svg, { x: 320, y: 40, "text-anchor": "middle" }, "every corner has z < 0: a z-test draws nothing", `fill:${css("--bad")};font-size:22px`);
    drawTop(cam, hf);
    $("#mv1PjRes").innerHTML = resHTML([
      ["Focal length f", fx(f, 2) + " px", "320 / tan(" + fx(hf / 2, 1) + "°)"],
      ["Camera centre C", "(" + cam.C.map(v => fx(v, 2)).join(", ") + ")", "world, metres; t = −RC = (" + cam.t.map(v => fx(v, 2)).join(", ") + ")"],
      ["Corner of B (0.5, 1.6, 4.7)", kp.z > 0 ? "(" + fx(kp.u, 1) + ", " + fx(kp.v, 1) + ")" : "behind the camera", "pixel; depth " + fx(kp.z, 2) + " m"],
      ["Box corners", front + " of 40 in front", inside + " inside the image"],
      ["Horizon", hzText, mode === 0 ? "vanishing point of the floor's forward direction" : "shown only for the correct pose"]
    ]);
  }
  function drawTop(cam, hf) {
    const svg = $("#mv1PjTop"); clear(svg);
    const S = 26, ox = 160, oz = 300;   /* page x = ox − x·S (x points left), page y = oz − z·S */
    const P = (x, z) => [ox - x * S, oz - z * S];
    svgEl("rect", { x: 0, y: 0, width: 320, height: 320, fill: css("--sunk"), stroke: css("--line") }, svg);
    for (let z = 0; z <= 11; z++) { const a = P(-6, z), b = P(6, z); svgEl("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: css("--line"), "stroke-width": 0.6 }, svg); }
    for (const b of ROOM.boxes) {
      const a = P(b.x + b.w / 2, b.z + b.d / 2);
      svgEl("rect", { x: a[0], y: a[1], width: b.w * S, height: b.d * S, fill: css(b.c), "fill-opacity": 0.8, stroke: css("--ink") }, svg);
      txt(svg, { x: a[0] + b.w * S / 2, y: a[1] + b.d * S / 2 + 4, "text-anchor": "middle" }, b.n, `fill:${css("--ink")};font-size:11px`);
    }
    for (const az of ROOM.azimuths) { const c = arcCenter(az), p = P(c[0], c[2]); svgEl("circle", { cx: p[0], cy: p[1], r: 3, fill: css("--muted") }, svg); }
    const c = P(cam.C[0], cam.C[2]); const tg = P(ROOM.target[0], ROOM.target[2]);
    const fwd = unit([cam.R[2][0], 0, cam.R[2][2]]), half = hf / 2 * D2R, L = 9;
    for (const s of [-1, 1]) { const ca = Math.cos(s * half), sa = Math.sin(s * half); const d = [fwd[0] * ca + fwd[2] * sa, fwd[2] * ca - fwd[0] * sa]; const e = P(cam.C[0] + d[0] * L, cam.C[2] + d[1] * L); svgEl("line", { x1: c[0], y1: c[1], x2: e[0], y2: e[1], stroke: css("--accent"), "stroke-width": 1.5 }, svg); }
    svgEl("line", { x1: c[0], y1: c[1], x2: tg[0], y2: tg[1], stroke: css("--accent"), "stroke-width": 1, "stroke-dasharray": "4 3" }, svg);
    svgEl("circle", { cx: c[0], cy: c[1], r: 5.5, fill: css("--accent"), stroke: css("--ink") }, svg);
    svgEl("circle", { cx: tg[0], cy: tg[1], r: 3, fill: css("--ink") }, svg);
    txt(svg, { x: 8, y: 16 }, "← x", `fill:${css("--muted")};font-size:12px`);
    txt(svg, { x: 312, y: 16, "text-anchor": "end" }, "z ↑", `fill:${css("--muted")};font-size:12px`);
  }
  return { init, render };
})();

/* ================= static diagrams: homography cases and epipolar geometry ================= */
function drawHg() {
  const svg = $("#mv1HgSvg"); if (!svg) return; clear(svg);
  const ink = css("--ink"), mu = css("--muted"), ac = css("--accent"), bad = css("--bad"), good = css("--good");
  const L = (x1, y1, x2, y2, st, w, da) => svgEl("line", { x1, y1, x2, y2, stroke: st, "stroke-width": w || 1.5, "stroke-dasharray": da || "none" }, svg);
  const cam = (x, y, ang) => { const g = svgEl("g", { transform: `translate(${x} ${y}) rotate(${ang})` }, svg); svgEl("path", { d: "M0 0 L-12 -9 L-12 9 Z", fill: ac, stroke: ink }, g); svgEl("circle", { cx: 0, cy: 0, r: 3, fill: ink }, g); };
  const T = (x, y, s, c) => txt(svg, { x, y, "text-anchor": "middle" }, s, `fill:${c || ink};font-size:13px`);
  /* 1: plane */
  L(20, 60, 180, 60, good, 4); cam(50, 190, -90); cam(150, 190, -90);
  for (const px of [45, 100, 160]) { L(50, 190, px, 60, mu, 1, "3 3"); L(150, 190, px, 60, mu, 1, "3 3"); }
  T(100, 40, "plane: one H fits all"); T(100, 222, "x′ ~ K′(R − t nᵀ/d)K⁻¹x", mu);
  /* 2: rotation */
  cam(300, 160, -60); cam(300, 160, -120);
  for (const a of [-110, -90, -70]) { const r = a * D2R; L(300, 160, 300 + 120 * Math.cos(r), 160 + 120 * Math.sin(r), mu, 1, "3 3"); }
  T(300, 40, "rotation only: one H fits all"); T(300, 222, "x′ ~ K R K⁻¹x", mu);
  /* 3: 3D scene, parallax */
  cam(445, 190, -90); cam(555, 190, -90);
  svgEl("circle", { cx: 500, cy: 120, r: 6, fill: bad }, svg); svgEl("circle", { cx: 500, cy: 55, r: 6, fill: good }, svg);
  for (const cx of [445, 555]) { L(cx, 190, 500, 120, bad, 1.2); L(cx, 190, 500, 55, good, 1.2); }
  T(500, 40, "3D scene, moving camera"); T(500, 222, "near moves more: parallax", mu);
  T(530, 124, "near", bad); T(530, 59, "far", good);
}
function drawEg() {
  const svg = $("#mv1EgSvg"); if (!svg) return; clear(svg);
  const ink = css("--ink"), mu = css("--muted"), ac = css("--accent"), bad = css("--bad"), good = css("--good"), line = css("--line");
  const C1 = [90, 225], C2 = [510, 225], X = [300, 40];
  svgEl("path", { d: `M${C1[0]} ${C1[1]} L${X[0]} ${X[1]} L${C2[0]} ${C2[1]} Z`, fill: css("--accent-soft"), stroke: "none" }, svg);
  /* image planes as tilted quadrilaterals */
  const im1 = [[120, 120], [215, 150], [215, 235], [120, 205]], im2 = [[385, 150], [480, 120], [480, 205], [385, 235]];
  for (const q of [im1, im2]) svgEl("path", { d: q.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ") + "Z", fill: css("--surface"), "fill-opacity": 0.85, stroke: ink, "stroke-width": 1.2 }, svg);
  const lerp = (a, b, s) => [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1])];
  /* rays and the baseline */
  svgEl("line", { x1: C1[0], y1: C1[1], x2: X[0], y2: X[1], stroke: ink, "stroke-width": 1.4 }, svg);
  svgEl("line", { x1: C2[0], y1: C2[1], x2: X[0], y2: X[1], stroke: ink, "stroke-width": 1.4 }, svg);
  svgEl("line", { x1: C1[0], y1: C1[1], x2: C2[0], y2: C2[1], stroke: mu, "stroke-width": 1.4, "stroke-dasharray": "6 4" }, svg);
  const x1 = lerp(C1, X, 0.36), x2 = lerp(C2, X, 0.36), e1 = lerp(C1, C2, 0.30), e2 = lerp(C1, C2, 0.70);
  /* points at other depths on ray 1 and their images on l' */
  const Xa = lerp(C1, X, 0.62), Xb = lerp(C1, X, 0.82);
  for (const P of [Xa, Xb]) { svgEl("line", { x1: C2[0], y1: C2[1], x2: P[0], y2: P[1], stroke: mu, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg); svgEl("circle", { cx: P[0], cy: P[1], r: 3.5, fill: mu }, svg); }
  /* epipolar lines from the epipole through the image point */
  svgEl("line", { x1: e1[0], y1: e1[1], x2: x1[0] + (x1[0] - e1[0]) * 0.25, y2: x1[1] + (x1[1] - e1[1]) * 0.25, stroke: bad, "stroke-width": 2.2 }, svg);
  svgEl("line", { x1: e2[0], y1: e2[1], x2: x2[0] + (x2[0] - e2[0]) * 0.25, y2: x2[1] + (x2[1] - e2[1]) * 0.25, stroke: bad, "stroke-width": 2.2 }, svg);
  for (const [P, c] of [[x1, ac], [x2, ac], [e1, good], [e2, good]]) svgEl("circle", { cx: P[0], cy: P[1], r: 4.5, fill: c, stroke: ink }, svg);
  svgEl("circle", { cx: X[0], cy: X[1], r: 6, fill: ac, stroke: ink }, svg);
  for (const C of [C1, C2]) svgEl("circle", { cx: C[0], cy: C[1], r: 5, fill: ink }, svg);
  const T = (x, y, s, c, a) => txt(svg, { x, y, "text-anchor": a || "middle" }, s, `fill:${c || ink};font-size:13px`);
  T(300, 28, "X", ink); T(C1[0], C1[1] + 20, "C", ink); T(C2[0], C2[1] + 20, "C′", ink);
  T(x1[0] - 12, x1[1] - 4, "x", ac, "end"); T(x2[0] + 12, x2[1] - 4, "x′", ac, "start");
  T(e1[0] - 4, e1[1] + 18, "e", good); T(e2[0] + 4, e2[1] + 18, "e′", good);
  T(150, 112, "l", bad); T(452, 112, "l′", bad);
  T(Xa[0] - 10, Xa[1] + 2, "X₁", mu, "end"); T(Xb[0] - 10, Xb[1] + 2, "X₂", mu, "end");
  T(300, 248, "baseline", mu); T(300, 150, "epipolar plane", mu);
  svgEl("line", { x1: 0, y1: 0, x2: 0, y2: 0, stroke: line }, svg);
}

/* ================= epipolar line explorer ================= */
const Ep = (function () {
  let cands = [], sel = 0;
  const K = K_ROOM, cam1 = lookAt(arcCenter(0), ROOM.target);
  function camera2() {
    const az = +$("#mv1EpAz").value;
    if ($("#mv1EpRot").checked) {
      /* same centre as camera 1, turned by the same azimuth about the vertical */
      const a = az * D2R, d = sub(ROOM.target, cam1.C);
      const dr = [d[0] * Math.cos(a) - d[2] * Math.sin(a), d[1], d[0] * Math.sin(a) + d[2] * Math.cos(a)];
      return lookAt(cam1.C, [cam1.C[0] + dr[0], cam1.C[1] + dr[1], cam1.C[2] + dr[2]]);
    }
    return lookAt(arcCenter(az), ROOM.target);
  }
  function init() {
    for (const b of ROOM.boxes) for (const X of boxCorners(b)) { const p = project(K, cam1, X); if (p.z > 0 && inImg(p)) cands.push({ X, b: b.n, p }); }
    sel = Math.max(0, cands.findIndex(c => c.X[0] === 0.5 && c.X[1] === 1.6 && c.X[2] === 4.7));
    $("#mv1EpAz").addEventListener("input", render); $("#mv1EpRot").addEventListener("change", render);
    $("#mv1EpPrev").addEventListener("click", () => { sel = (sel + cands.length - 1) % cands.length; render(); });
    $("#mv1EpNext").addEventListener("click", () => { sel = (sel + 1) % cands.length; render(); });
    $("#mv1EpV1").addEventListener("click", (e) => {
      const svg = $("#mv1EpV1"), r = svg.getBoundingClientRect(); if (!r.width) return;
      const u = (e.clientX - r.left) / r.width * ROOM.W, v = (e.clientY - r.top) / r.height * ROOM.H;
      let best = 0, bd = Infinity; cands.forEach((c, i) => { const d = Math.hypot(c.p.u - u, c.p.v - v); if (d < bd) { bd = d; best = i; } });
      sel = best; render();
    });
    render();
  }
  function state() {
    const cam2 = camera2(), rp = relPose(cam1, cam2), E = mm(skew(rp.t), rp.R), F = fundamental(K, K, E);
    const c = cands[sel], x1 = [c.p.u, c.p.v, 1], m = project(K, cam2, c.X);
    return { cam2, rp, E, F, c, x1, m };
  }
  function render() {
    $("#mv1EpAzo").textContent = $("#mv1EpAz").value + "°";
    const { cam2, rp, F, c, x1, m } = state();
    const B = norm(rp.t), ink = css("--ink"), bad = css("--bad"), ac = css("--accent"), mu = css("--muted");
    const v1 = $("#mv1EpV1"), v2 = $("#mv1EpV2"); clear(v1); clear(v2);
    drawRoom(v1, K, cam1, X => project(K, cam1, X), "ok");
    drawRoom(v2, K, cam2, X => project(K, cam2, X), "ok");
    for (const cd of cands) svgEl("circle", { cx: cd.p.u, cy: cd.p.v, r: 4, fill: css("--surface"), stroke: ink, "stroke-width": 1 }, v1);
    const Fn = Math.hypot(...F.flat());
    let dLine = null, resid = null, epi2 = "–";
    if (B > 1e-9 && Fn > 1e-12) {
      const l2 = mv(F, x1), seg2 = clipLine(l2, ROOM.W, ROOM.H);
      if (seg2) svgEl("line", { x1: seg2[0][0], y1: seg2[0][1], x2: seg2[1][0], y2: seg2[1][1], stroke: bad, "stroke-width": 3 }, v2);
      const x2 = [m.u, m.v, 1], l1 = mv(tr(F), x2), seg1 = clipLine(l1, ROOM.W, ROOM.H);
      if (seg1) svgEl("line", { x1: seg1[0][0], y1: seg1[0][1], x2: seg1[1][0], y2: seg1[1][1], stroke: bad, "stroke-width": 2.5, "stroke-dasharray": "9 6" }, v1);
      dLine = Math.abs(dot(x2, l2)) / Math.hypot(l2[0], l2[1]);
      const Fu = F.map(r => r.map(v => v / Fn)); resid = dot(x2, mv(Fu, x1));
      const e2 = mv(K, rp.t);
      epi2 = Math.abs(e2[2]) > 1e-9 ? "(" + comma(e2[0] / e2[2]) + ", " + comma(e2[1] / e2[2]) + ")" : "at infinity";
    }
    /* points along the ray of x1 at camera-1 depths, and the vanishing point */
    const ray = mv(inv3(K), x1); /* z-component 1, so Z·ray has camera-1 depth Z */
    const Xw = (Z) => mv(tr(cam1.R), sub(ray.map(v => v * Z), cam1.t));
    const ticks = [1, 2, 4, 8, 16].map(Z => ({ Z, p: project(K, cam2, Xw(Z)) }));
    const dW = mv(tr(cam1.R), ray), vinf = mv(K, mv(cam2.R, dW));
    if (Math.abs(vinf[2]) > 1e-12 && vinf[2] > 0) ticks.push({ Z: Infinity, p: { u: vinf[0] / vinf[2], v: vinf[1] / vinf[2], z: 1 } });
    for (const tk of ticks) if (tk.p.z > 0 && inImg(tk.p)) {
      svgEl("circle", { cx: tk.p.u, cy: tk.p.v, r: 6, fill: mu, stroke: ink }, v2);
      txt(v2, { x: tk.p.u + 9, y: tk.p.v - 9 }, tk.Z === Infinity ? "∞" : tk.Z + " m", `fill:${ink};font-size:20px`);
    }
    svgEl("circle", { cx: c.p.u, cy: c.p.v, r: 9, fill: ac, stroke: ink, "stroke-width": 2.5 }, v1);
    if (m.z > 0 && inImg(m)) svgEl("circle", { cx: m.u, cy: m.v, r: 9, fill: ac, stroke: ink, "stroke-width": 2.5 }, v2);
    const spread = ticks.filter(tk => tk.p.z > 0).map(tk => tk.p);
    let sp = 0; for (const a of spread) for (const b of spread) sp = Math.max(sp, Math.hypot(a.u - b.u, a.v - b.v));
    $("#mv1EpRes").innerHTML = resHTML([
      ["Selected corner", "box " + c.b + " (" + c.X.map(v => fx(v, 1)).join(", ") + ")", "pixel (" + fx(c.p.u, 1) + ", " + fx(c.p.v, 1) + "), depth " + fx(c.p.z, 2) + " m"],
      ["Baseline", fx(B, 3) + " m", B > 1e-9 ? "relative rotation " + fx(Math.acos(Math.min(1, (rp.R[0][0] + rp.R[1][1] + rp.R[2][2] - 1) / 2)) / D2R, 1) + "°" : "E = [t]×R = 0: no epipolar constraint"],
      ["True match in view 2", "(" + fx(m.u, 1) + ", " + fx(m.v, 1) + ")", dLine === null ? "fixed by the homography KRK⁻¹" : "distance from the line " + dLine.toExponential(1) + " px"],
      ["Epipole e′ = K t", epi2, "image of camera 1's centre in view 2"],
      ["Depth ticks, 1 m to ∞", fx(sp, 1) + " px apart", B > 1e-9 ? "unknown depth slides the match along l′" : "all depths give the same pixel"]
    ]);
  }
  return { init, render, _state: state };
})();

/* ================= eight-point with and without normalization ================= */
const Ei = (function () {
  const NS = [8, 12, 20, 50, 100, 200], DRAWS = 40;
  let N = 50, scene = 0, az2 = 15, seed = 1, cache = {};
  const K = K_ROOM, cam1 = lookAt(arcCenter(0), ROOM.target);
  function inBoth(c2, X) { const a = project(K, cam1, X), b = project(K, c2, X); return a.z > 0 && b.z > 0 && inImg(a) && inImg(b) && a.u < ROOM.W && a.v < ROOM.H && b.u < ROOM.W && b.v < ROOM.H ? { a: [a.u, a.v], b: [b.u, b.v] } : null; }
  /* random points on box surfaces (no bottoms) or on the floor, visible in both views; occlusion ignored */
  function sample(r, n, c2, sc) {
    const out = [], bx = ROOM.boxes, areas = bx.map(b => 2 * (b.w * b.h + b.d * b.h) + b.w * b.d), tot = areas.reduce((a, v) => a + v, 0);
    let guard = 0;
    while (out.length < n && guard++ < 100000) {
      let X;
      if (sc === 1) X = [-2.5 + 5 * r(), 0, 3 + 4 * r()];
      else {
        let u = r() * tot, k = 0; while (u > areas[k]) { u -= areas[k]; k++; }
        const b = bx[k], fa = [b.w * b.h, b.w * b.h, b.d * b.h, b.d * b.h, b.w * b.d];
        let v = r() * areas[k], fi = 0; while (v > fa[fi]) { v -= fa[fi]; fi++; }
        const a = r() - 0.5, c = r();
        if (fi < 2) X = [b.x + a * b.w, c * b.h, b.z + (fi ? 1 : -1) * b.d / 2];
        else if (fi < 4) X = [b.x + (fi === 3 ? 1 : -1) * b.w / 2, c * b.h, b.z + a * b.d];
        else X = [b.x + a * b.w, b.h, b.z + (c - 0.5) * b.d];
      }
      const m = inBoth(c2, X); if (m) out.push({ X, a: m.a, b: m.b });
    }
    return out;
  }
  function draw(r, g, n, sig, c2, sc) {
    const pts = sample(r, n, c2, sc);
    const p1 = pts.map(p => [p.a[0] + sig * g(), p.a[1] + sig * g()]), p2 = pts.map(p => [p.b[0] + sig * g(), p.b[1] + sig * g()]);
    return { nrm: eightPoint(p1, p2, true), raw: eightPoint(p1, p2, false) };
  }
  const meanErr = (F, test) => test.reduce((s, t) => s + epiDist(F, t.a, t.b), 0) / test.length;
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : 0.5 * (s[s.length / 2 - 1] + s[s.length / 2]); };
  function curve(sig, c2, sc, test) {
    const key = [sig, az2, sc].join("|"); if (cache[key]) return cache[key];
    const out = NS.map((n, k) => {
      const r = rngU(1000 + 37 * k), g = gauss(r), eN = [], eR = [];
      for (let d = 0; d < DRAWS; d++) { const e = draw(r, g, n, sig, c2, sc); eN.push(meanErr(e.nrm.F, test)); eR.push(meanErr(e.raw.F, test)); }
      return { n, nrm: median(eN), raw: median(eR) };
    });
    cache[key] = out; return out;
  }
  function init() {
    segInit("mv1EiN", N, v => { N = v; render(); });
    segInit("mv1EiSc", scene, v => { scene = v; render(); });
    segInit("mv1EiV", az2, v => { az2 = v; render(); });
    $("#mv1EiS").addEventListener("input", () => { $("#mv1EiSo").textContent = fx(+$("#mv1EiS").value, 2) + " px"; });
    $("#mv1EiS").addEventListener("change", render);   /* the 6 × 40-draw curve is recomputed on release, not while dragging */
    $("#mv1EiNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  function compute() {
    const sig = +$("#mv1EiS").value, c2 = lookAt(arcCenter(az2), ROOM.target);
    const test = sample(rngU(999), 200, c2, 0);
    const r = rngU(seed * 7919 + N), g = gauss(r), one = draw(r, g, N, sig, c2, scene);
    const cv = curve(sig, c2, scene, test);
    return { sig, c2, test, one, cv, eN: meanErr(one.nrm.F, test), eR: meanErr(one.raw.F, test) };
  }
  function render() {
    const S = compute();
    $("#mv1EiSo").textContent = fx(S.sig, 2) + " px";
    const svg = $("#mv1EiImg"); clear(svg);
    drawRoom(svg, K, S.c2, X => project(K, S.c2, X), "ok");
    const show = [0, 40, 80, 120, 160].map(i => S.test[i]);
    for (const t of show) {
      const x1 = [t.a[0], t.a[1], 1];
      for (const [F, col, w, da] of [[S.one.raw.F, css("--bad"), 3, "10 6"], [S.one.nrm.F, css("--accent"), 3, "none"]]) {
        const sg = clipLine(mv(F, x1), ROOM.W, ROOM.H);
        if (sg) svgEl("line", { x1: sg[0][0], y1: sg[0][1], x2: sg[1][0], y2: sg[1][1], stroke: col, "stroke-width": w, "stroke-dasharray": da }, svg);
      }
      svgEl("circle", { cx: t.b[0], cy: t.b[1], r: 7, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 2.5 }, svg);
    }
    txt(svg, { x: 14, y: 30 }, "— normalized", `fill:${css("--accent")};font-size:22px;font-weight:600`);
    txt(svg, { x: 14, y: 58 }, "- - unnormalized", `fill:${css("--bad")};font-size:22px;font-weight:600`);
    drawChart(S.cv);
    const cur = S.cv.find(c => c.n === N), sv = S.one.nrm.sv;
    $("#mv1EiRes").innerHTML = resHTML([
      ["Error, normalized", fx(S.eN, 2) + " px", "this draw; median of " + DRAWS + ": " + fx(cur.nrm, 2) + " px"],
      ["Error, unnormalized", fx(S.eR, 2) + " px", "this draw; median of " + DRAWS + ": " + fx(cur.raw, 2) + " px"],
      ["Condition σ₁/σ₈, normalized", S.one.nrm.cond.toExponential(1), "entries of A of order 1"],
      ["Condition σ₁/σ₈, unnormalized", S.one.raw.cond.toExponential(1), "entries from ~10⁵ down to 1"],
      ["σ₇ : σ₈ : σ₉ (normalized)", [sv[6], sv[7], sv[8]].map(v => v.toExponential(1)).join(" : "), scene === 1 ? "three at noise level: F is undetermined" : "one small value: F is determined"]
    ]);
  }
  function drawChart(cv) {
    const svg = $("#mv1EiChart"); clear(svg);
    const x0 = 52, x1 = 344, y0 = 226, y1 = 16;
    const lx = (n) => x0 + (Math.log(n) - Math.log(8)) / (Math.log(200) - Math.log(8)) * (x1 - x0);
    const vals = cv.flatMap(c => [c.nrm, c.raw]).filter(v => v > 0);
    const lo = Math.max(1e-3, Math.pow(10, Math.floor(Math.log10(Math.min(...vals))))), hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...vals, lo * 10))));
    const ly = (v) => y0 - (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (y0 - y1);
    const mu = css("--muted"), ink = css("--ink");
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: mu }, svg); svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: mu }, svg);
    for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e++) { const y = ly(Math.pow(10, e)); svgEl("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end" }, String(Math.pow(10, e) >= 1 ? Math.pow(10, e) : Math.pow(10, e).toFixed(-e)), `font-size:11px`); }
    for (const c of cv) { const x = lx(c.n); txt(svg, { x, y: y0 + 16, "text-anchor": "middle" }, String(c.n), c.n === N ? `fill:${ink};font-size:12px;font-weight:700` : "font-size:11px"); }
    txt(svg, { x: (x0 + x1) / 2, y: 262, "text-anchor": "middle" }, "matches (log scale)", "font-size:11px");
    txt(svg, { x: 12, y: 120, "text-anchor": "middle", transform: "rotate(-90 12 120)" }, "median error (px)", "font-size:11px");
    for (const [k, col, da] of [["raw", css("--bad"), "6 4"], ["nrm", css("--accent"), "none"]]) {
      svgEl("path", { d: cv.map((c, i) => (i ? "L" : "M") + fx(lx(c.n), 1) + " " + fx(ly(c[k]), 1)).join(" "), fill: "none", stroke: col, "stroke-width": 2.5, "stroke-dasharray": da }, svg);
      for (const c of cv) svgEl("circle", { cx: lx(c.n), cy: ly(c[k]), r: c.n === N ? 5.5 : 3.5, fill: col, stroke: c.n === N ? ink : "none" }, svg);
    }
  }
  return { init, render, _compute: compute, _setN(v) { N = v; }, _setScene(v) { scene = v; }, _setAz(v) { az2 = v; } };
})();

/* ================= RANSAC planner ================= */
const Rp = (function () {
  let z = 0.99, nM = 200;
  const SOLVERS = [
    { name: "P3P (pose from 3D points)", s: 3, m: 4 },
    { name: "Homography (4 points)", s: 4, m: 1 },
    { name: "Five-point (E)", s: 5, m: 10 },
    { name: "Seven-point (F)", s: 7, m: 3 },
    { name: "Eight-point (F)", s: 8, m: 1 }
  ];
  /* probability that a sample of s drawn without replacement from n matches (k correct) is all correct */
  const pNoRep = (k, n, s) => { let p = 1; for (let i = 0; i < s; i++) p *= Math.max(0, k - i) / (n - i); return p; };
  function init() {
    $("#mv1RpE").addEventListener("input", render);
    segInit("mv1RpZ", z, v => { z = v; render(); });
    segInit("mv1RpN", nM, v => { nM = v; render(); });
    render();
  }
  function rows() {
    const eps = +$("#mv1RpE").value / 100, w = 1 - eps, k = Math.round(w * nM);
    return SOLVERS.map(S => {
      const T = ransacIters(w, S.s, z), p = pNoRep(k, nM, S.s);
      const succ = isFinite(T) ? 1 - Math.pow(1 - p, T) : 0;
      return { ...S, T, models: T * S.m, succ };
    });
  }
  function render() {
    $("#mv1RpEo").textContent = $("#mv1RpE").value + "%";
    const R = rows(), maxT = Math.max(...R.map(r => r.T));
    const lmax = Math.log10(Math.max(10, maxT));
    $("#mv1RpBars").innerHTML = R.map(r => {
      const wd = Math.max(1, Math.log10(Math.max(1, r.T)) / lmax * 100);
      return `<div class="mv1-rprow"><span class="mv1-rpname">${r.name}</span><span class="mv1-rptrack"><span class="mv1-rpbar" style="width:${fx(wd, 1)}%;background:${css("--accent")}"></span></span><span class="mv1-rpval">${comma(r.T)}</span></div>`;
    }).join("");
    $("#mv1RpTab").innerHTML = `<thead><tr><th>Solver</th><th class="num">s</th><th class="num">Iterations T</th><th class="num">Models to score (max)</th><th class="num">Success with ${comma(nM)} matches</th></tr></thead><tbody>` +
      R.map(r => `<tr><td>${r.name}</td><td class="num">${r.s}</td><td class="num">${comma(r.T)}</td><td class="num">${comma(r.models)}</td><td class="num">${(100 * r.succ).toFixed(1)}%</td></tr>`).join("") + "</tbody>";
  }
  return { init, render, _rows: rows };
})();

/* ================= triangulation uncertainty ================= */
const Tr = (function () {
  const NDRAW = 500, ZS = [2, 5, 10, 20, 40], K = K_ROOM, f = F_ROOM, I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let seed = 1;
  function trial(B, Z, sig, sd) {
    const P1 = Pmat(K, I3, [0, 0, 0]), P2 = Pmat(K, I3, [-B, 0, 0]);
    const X = [B / 2, 0, Z], a = pix(K, X), b = pix(K, [X[0] - B, X[1], X[2]]);
    const r = rngU(sd), g = gauss(r), pts = [];
    for (let i = 0; i < NDRAW; i++) pts.push(triangulate(P1, P2, [a.u + sig * g(), a.v + sig * g()], [b.u + sig * g(), b.v + sig * g()]));
    const zs = pts.map(p => p[2]), xs = pts.map(p => p[0]);
    const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length, sdv = (v) => { const m = mean(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / (v.length - 1)); };
    return { pts, disp: a.u - b.u, mZ: mean(zs), sZ: sdv(zs), sX: sdv(xs), pred: Z * Z * Math.SQRT2 * sig / (f * B), ang: 2 * Math.atan(B / 2 / Z) / D2R };
  }
  function init() {
    ["mv1TrB", "mv1TrZ", "mv1TrS"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mv1TrNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  function compute() {
    const B = +$("#mv1TrB").value, Z = +$("#mv1TrZ").value, sig = +$("#mv1TrS").value;
    return { B, Z, sig, cur: trial(B, Z, sig, seed), dots: ZS.map(z => ({ z, s: trial(B, z, sig, seed).sZ })) };
  }
  function render() {
    const S = compute(), { B, Z, sig, cur } = S;
    $("#mv1TrBo").textContent = fx(B, 2) + " m"; $("#mv1TrZo").textContent = Z + " m"; $("#mv1TrSo").textContent = fx(sig, 1) + " px";
    const mu = css("--muted"), ink = css("--ink"), ac = css("--accent"), bad = css("--bad");
    /* scatter: lateral (horizontal) and depth (vertical) at the same scale */
    const sv = $("#mv1TrScat"); clear(sv);
    svgEl("rect", { x: 0, y: 0, width: 320, height: 300, fill: css("--sunk"), stroke: css("--line") }, sv);
    const half = Math.max(4 * cur.sZ, 4 * cur.pred, 1e-3), sc = 130 / half, cx = 160, cy = 150;
    for (const p of cur.pts) { const x = cx + (p[0] - B / 2) * sc, y = cy - (p[2] - Z) * sc; if (y > 2 && y < 298) svgEl("circle", { cx: fx(x, 1), cy: fx(y, 1), r: 1.6, fill: ac, "fill-opacity": 0.55 }, sv); }
    svgEl("line", { x1: cx - 8, y1: cy, x2: cx + 8, y2: cy, stroke: ink, "stroke-width": 2 }, sv); svgEl("line", { x1: cx, y1: cy - 8, x2: cx, y2: cy + 8, stroke: ink, "stroke-width": 2 }, sv);
    const bar = cur.pred * sc;
    svgEl("line", { x1: 300, y1: cy - bar, x2: 300, y2: cy + bar, stroke: bad, "stroke-width": 3 }, sv);
    txt(sv, { x: 294, y: Math.max(14, cy - bar - 6), "text-anchor": "end" }, "±σ formula", `fill:${bad};font-size:12px`);
    txt(sv, { x: 10, y: 18 }, "depth ↑ (far)", `fill:${mu};font-size:12px`);
    txt(sv, { x: 10, y: 292 }, "box ±" + fx(half, half < 0.1 ? 3 : 2) + " m", `fill:${mu};font-size:12px`);
    /* curve: σ_Z against Z, log-log */
    const cv = $("#mv1TrCurve"); clear(cv);
    const x0 = 56, x1 = 344, y0 = 252, y1 = 16;
    const lx = (z) => x0 + (Math.log(z) - Math.log(1)) / (Math.log(40) - Math.log(1)) * (x1 - x0);
    const fz = (z) => z * z * Math.SQRT2 * sig / (f * B);
    const vals = [fz(1), fz(40), ...S.dots.map(d => d.s), cur.sZ];
    const lo = Math.pow(10, Math.floor(Math.log10(Math.min(...vals)))), hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...vals))));
    const ly = (v) => y0 - (Math.log10(v) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: mu }, cv); svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: mu }, cv);
    for (let e = Math.log10(lo); e <= Math.log10(hi) + 1e-9; e++) { const v = Math.pow(10, e), y = ly(v); svgEl("line", { x1: x0, y1: y, x2: x1, y2: y, stroke: css("--line"), "stroke-width": 0.6 }, cv); txt(cv, { x: x0 - 5, y: y + 4, "text-anchor": "end" }, v >= 1 ? String(v) : v.toFixed(Math.round(-e)), "font-size:11px"); }
    for (const z of [1, 2, 5, 10, 20, 40]) txt(cv, { x: lx(z), y: y0 + 16, "text-anchor": "middle" }, String(z), "font-size:11px");
    txt(cv, { x: (x0 + x1) / 2, y: 292, "text-anchor": "middle" }, "depth Z (m, log scale)", "font-size:11px");
    txt(cv, { x: 13, y: 134, "text-anchor": "middle", transform: "rotate(-90 13 134)" }, "σ_Z (m)", "font-size:11px");
    let d = ""; for (let i = 0; i <= 60; i++) { const z = Math.exp(Math.log(40) * i / 60); d += (i ? "L" : "M") + fx(lx(z), 1) + " " + fx(ly(fz(z)), 1); }
    svgEl("path", { d, fill: "none", stroke: bad, "stroke-width": 2.5 }, cv);
    for (const dt of S.dots) svgEl("circle", { cx: lx(dt.z), cy: ly(dt.s), r: 5, fill: ac, stroke: ink }, cv);
    svgEl("circle", { cx: lx(Z), cy: ly(cur.sZ), r: 7, fill: "none", stroke: ink, "stroke-width": 2.5 }, cv);
    $("#mv1TrRes").innerHTML = resHTML([
      ["Disparity", fx(cur.disp, 2) + " px", "fB/Z; triangulation angle " + fx(cur.ang, 2) + "°"],
      ["σ_Z measured", fx(cur.sZ, 3) + " m", NDRAW + " DLT triangulations"],
      ["σ_Z formula", fx(cur.pred, 3) + " m", "Z²·√2σ/(fB)"],
      ["Mean depth", fx(cur.mZ, 3) + " m", "bias " + (cur.mZ - Z >= 0 ? "+" : "") + fx(cur.mZ - Z, 3) + " m"],
      ["Lateral σ_X", fx(cur.sX * 1000, 1) + " mm", "depth error is " + comma(cur.sZ / cur.sX) + "× larger"]
    ]);
  }
  return { init, render, _compute: compute };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["The projection equation", "\\(\\lambda x = K[R \\mid t]X\\): world point to camera frame (\\(X_c = RX + t\\)), divide by depth \\(\\lambda = Z_c\\), map to pixels with \\(K\\). \\(P = K[R \\mid t]\\) has 11 degrees of freedom."],
  ["Focal length from field of view", "\\(f = (W/2)/\\tan(\\mathrm{HFOV}/2)\\). 640 px at 60°: 554.26 px. Resize by s: f and c scale by s. Crop: c shifts, f stays."],
  ["World-to-camera vs camera-to-world", "\\(X_c = RX + t\\) is world-to-camera (COLMAP). Camera-to-world is \\((R^\\top, C)\\) with \\(C = -R^\\top t\\) (NeRF, nerfstudio, with OpenGL axes). Convert: invert, then flip y and z."],
  ["OpenCV vs OpenGL camera axes", "OpenCV/COLMAP: x right, y down, z forward. OpenGL/Blender/NeRF: x right, y up, z backward (looks along −z). They differ by diag(1, −1, −1)."],
  ["When is a homography exact?", "When the scene is a plane (\\(H = K'(R - tn^\\top/d)K^{-1}\\)) or the camera only rotates (\\(H = K'RK^{-1}\\)). 8 DOF, 4 matches."],
  ["Epipolar constraint", "\\(x'^\\top F x = 0\\), \\(F = K'^{-\\top}EK^{-1}\\), \\(E = [t]_\\times R\\). From coplanarity of \\(t\\), \\(X_2\\) and \\(RX_1\\). Epipolar line \\(l' = Fx\\); epipoles are F's null vectors."],
  ["DOF and rank of E and F", "E: 5 DOF, rank 2, two equal singular values. F: 7 DOF, rank 2. Minimal solvers: five points for E, seven for F; eight for the linear algorithm."],
  ["Hartley normalization", "Translate each image's points to zero mean and scale to average distance √2; solve; undo with \\(F = T'^\\top \\tilde F T\\). Fixes the conditioning of the eight-point system."],
  ["Pose from E", "SVD \\(E = U\\,\\mathrm{diag}(1,1,0)V^\\top\\): \\(R \\in \\{UWV^\\top, UW^\\top V^\\top\\}\\), \\(t = \\pm u_3\\). Four candidates; cheirality (points in front of both cameras) picks one. t has no scale."],
  ["RANSAC iterations", "\\(T = \\lceil \\ln(1-z)/\\ln(1-w^s)\\rceil\\). At 50% outliers, 99%: 35 (s = 3), 72 (4), 146 (5), 588 (7), 1,177 (8)."],
  ["Degeneracies of F", "All points on a plane (3-dimensional family of F) and pure rotation (E = 0). Fit H and F and compare (ORB-SLAM: choose H if \\(S_H/(S_H+S_F) > 0.45\\))."],
  ["Depth error of triangulation", "\\(Z = fB/d\\), \\(\\sigma_Z \\approx Z^2\\sigma_d/(fB)\\): quadratic in range, inverse in baseline and focal length; biased far at long range."],
  ["PnP", "Pose from 2D–3D matches. P3P: 3 points, up to 4 solutions, used in RANSAC. EPnP: n ≥ 4 points, linear in n. Then refine on reprojection error."]
];

/* ================= quiz ================= */
const QS = [
  { id: "focal", type: "numeric", diff: 1,
    stem: "<p>A camera is 1920 pixels wide with a 90° horizontal field of view and a centred principal point. What is its focal length in pixels?</p>",
    answer: 960, tol: 1, unit: "px",
    mistakes: { 1663: "That is 960/tan 30°, which uses a 60° field of view: half of 90° is 45°.", 1920: "That is the full width divided by tan 45°: use half the width.", 480: "That divides by 2 twice: f = (W/2)/tan(45°) = 960/1." },
    explain: "<p>\\(f = (W/2)/\\tan(\\mathrm{HFOV}/2) = 960/\\tan 45° = 960\\) px. A 90° lens has \\(f\\) equal to half the width.</p>" },
  { id: "resize", type: "single", diff: 1,
    stem: "<p>You resize images from 1280 × 960 to 640 × 480 before feeding them to a 3D model, and keep the original intrinsics. Which statement is right?</p>",
    options: [
      ["Nothing changes: intrinsics describe the lens, not the image.", "Intrinsics describe the pixel grid. Halving the resolution halves the number of pixels per radian."],
      ["\\(f\\), \\(c_x\\) and \\(c_y\\) must all be halved; otherwise every projection is off by a factor of 2 about the corner.", "Correct. Resizing by s scales f and c by s. With the old K, predicted pixels land at twice the right coordinates."],
      ["Only \\(c_x\\) and \\(c_y\\) change; \\(f\\) is fixed by the lens.", "That describes a crop. A resize scales both."],
      ["Only \\(f\\) changes; the principal point stays at the centre automatically.", "The principal point is in pixel coordinates too; it moves from (640, 480) to (320, 240)."]
    ], correct: [1],
    explain: "<p>Resize by s: \\(f' = sf\\), \\(c' = sc\\). Crop by an offset: \\(c' = c - \\text{offset}\\), \\(f\\) unchanged. Mismatched intrinsics are one of the most common silent bugs in 3D pipelines.</p>" },
  { id: "conv", type: "multi", diff: 2,
    stem: "<p>You load COLMAP poses into a NeRF codebase that expects nerfstudio's convention. Which steps are needed? (Select all.)</p>",
    options: [
      ["Invert each pose: COLMAP stores world-to-camera, nerfstudio expects camera-to-world.", "Correct. COLMAP's quaternion and translation map world to camera; the camera centre is \\(-R^\\top t\\)."],
      ["Flip the camera's y and z axes (OpenCV to OpenGL).", "Correct. Multiply the rotation's second and third columns by −1 after inverting."],
      ["Negate the camera centre.", "No: inverting gives the correct centre; negating it would mirror the scene through the origin."],
      ["Transpose the intrinsics matrix.", "K is not affected by the pose convention; transposing it would put the principal point in the bottom row."]
    ], correct: [0, 1],
    explain: "<p>Two steps: invert \\((R, t) \\to (R^\\top, -R^\\top t)\\), then change the camera axes with \\(\\mathrm{diag}(1, -1, -1)\\) on the right of the rotation. Test by projecting a known point.</p>" },
  { id: "homog", type: "multi", diff: 2,
    stem: "<p>In which situations does one homography map every pixel of image 1 to its match in image 2 exactly? (Select all.)</p>",
    options: [
      ["The camera rotates about its optical centre and the scene is 3D.", "Correct. \\(H = K'RK^{-1}\\); depth cancels."],
      ["The camera translates and the scene is a single plane.", "Correct. \\(H = K'(R - tn^\\top/d)K^{-1}\\)."],
      ["The camera translates and the scene is a room with furniture.", "Points at different depths show different parallax; no single 3 × 3 map fits them."],
      ["The camera translates sideways and the scene is very far away compared with the baseline.", "Approximately, not exactly: parallax \\(fB/Z\\) becomes small but is not zero. Panorama tools exploit this approximation."]
    ], correct: [0, 1],
    explain: "<p>Exact for a plane or pure rotation. For distant scenes the homography is a good approximation, which is why handheld panoramas of landscapes work while interiors ghost.</p>" },
  { id: "dof", type: "single", diff: 1,
    stem: "<p>How many degrees of freedom do the essential and fundamental matrices have?</p>",
    options: [
      ["E: 5, F: 7", "Correct. E: rotation (3) + translation direction (2). F: 9 − 1 (scale) − 1 (det F = 0)."],
      ["E: 6, F: 8", "E loses the scale of t and F loses both scale and the rank constraint."],
      ["E: 5, F: 8", "F also satisfies det F = 0, which removes one more degree of freedom."],
      ["E: 8, F: 8", "Eight is the number of matches for the linear algorithm, not the degrees of freedom."]
    ], correct: [0],
    explain: "<p>That is why five-point solvers exist for E and seven-point solvers for F, while the linear algorithm needs eight matches (it ignores the nonlinear constraints).</p>" },
  { id: "norm", type: "single", diff: 2,
    stem: "<p>Why does Hartley normalization improve the eight-point algorithm?</p>",
    options: [
      ["It removes outliers before the fit.", "Normalization is a fixed similarity transform; it does nothing about outliers. That is RANSAC's job."],
      ["It makes the entries of the linear system comparable in size, so the system is well conditioned and the algebraic least-squares fit weights all coefficients of F evenly.", "Correct. In pixels the entries range from about 10⁵ (x′x) to 1; after normalization all are of order 1."],
      ["It enforces the rank-2 constraint.", "Rank 2 is enforced by a separate SVD step after solving."],
      ["It converts pixel coordinates to calibrated coordinates, turning F into E.", "That would need K. Hartley normalization uses only the points' own centroid and spread."]
    ], correct: [1],
    explain: "<p>In the widget, \\(\\sigma_1/\\sigma_8\\) of the system drops from about \\(10^5\\) to about 40, and the median epipolar error at 1 px noise and 50 matches drops from 9.1 px to 0.51 px.</p>" },
  { id: "ransac5", type: "numeric", diff: 2,
    stem: "<p>Half of your matches are outliers. How many RANSAC iterations does the five-point solver need for 99% confidence, using \\(T = \\lceil \\ln(1-z)/\\ln(1-w^s)\\rceil\\)?</p>",
    answer: 146, tol: 1, unit: "iterations",
    mistakes: { 1177: "That is for the eight-point solver (s = 8).", 588: "That is the seven-point solver (s = 7).", 147: "Close: 4.605/0.03175 = 145.04, and the ceiling is 146. Did you use the approximation 4.6/w^s = 147.2?", 72: "That is the 4-point homography." },
    explain: "<p>\\(w^5 = 1/32\\); \\(\\ln 0.01/\\ln(31/32) = -4.605/-0.0317 = 145.04\\), so 146. The eight-point solver needs 1,177: eight times more.</p>" },
  { id: "cheir", type: "single", diff: 2,
    stem: "<p>Decomposing an essential matrix gives four candidate poses. What selects the right one?</p>",
    options: [
      ["The candidate with the smallest reprojection error on the inliers.", "All four explain the epipolar constraint equally well; the reprojection errors of the triangulated points are the same up to the depth sign."],
      ["The candidate for which triangulated points lie in front of both cameras.", "Correct. This is the cheirality test; only one configuration is physical."],
      ["The candidate whose rotation is closest to the identity.", "There is no reason the true rotation is the smallest one; a camera can turn a lot between views."],
      ["The candidate with positive translation along z.", "The camera can move backward; the sign of t alone does not decide."]
    ], correct: [1],
    explain: "<p>Triangulate the inliers with each candidate and count positive depths in both views. In the lesson's example only one of the four gives (3.52, 3.62) in front of both cameras.</p>" },
  { id: "scale", type: "single", diff: 1,
    stem: "<p>From two calibrated images alone, which quantity cannot be recovered?</p>",
    options: [
      ["The relative rotation", "Recovered exactly (up to noise) from E."],
      ["The direction of translation", "Recovered up to sign, which cheirality resolves."],
      ["The length of the baseline in metres", "Correct. Scaling the scene and the translation together leaves every image unchanged."],
      ["The shape of the scene up to scale", "Recovered: the reconstruction is correct up to one global similarity."]
    ], correct: [2],
    explain: "<p>Metric scale needs external information: a calibrated stereo baseline, an IMU, a known object size, GPS, or a learned metric-depth prior.</p>" },
  { id: "planar", type: "single", diff: 3,
    stem: "<p>Your SLAM system initializes from two frames of a robot facing a large flat wall. RANSAC for F reports 95% inliers, but the recovered motion is nonsense. Most likely cause?</p>",
    options: [
      ["Too few RANSAC iterations.", "With 95% inliers, a few dozen iterations reach 99.9% confidence even for eight points."],
      ["The points are coplanar, so F is undetermined: many F fit the plane perfectly and their decompositions are arbitrary.", "Correct. Coplanar points leave a 3-dimensional family of F. Fit a homography too and select the model, as ORB-SLAM does."],
      ["The intrinsics are wrong.", "Wrong intrinsics bias E and the pose, but the F fit itself does not depend on K, and the inlier ratio would not explain arbitrary motion."],
      ["The baseline is too large.", "A larger baseline improves conditioning; it does not cause arbitrary motion."]
    ], correct: [1],
    explain: "<p>A high inlier count is not evidence of a correct model when the model is too general for the data. Compare H and F scores; on a plane, choose H (and decompose it) or wait for off-plane structure.</p>" },
  { id: "depth", type: "numeric", diff: 3,
    stem: "<p>A stereo pair has \\(f = 1{,}000\\) px and baseline \\(B = 0.2\\) m. Disparity noise is \\(\\sigma_d = 0.5\\) px. What is the approximate depth standard deviation at \\(Z = 20\\) m, in metres?</p>",
    answer: 1, tol: 0.05, unit: "m",
    mistakes: { 0.05: "That is \\(Z\\sigma_d/(fB)\\): depth error grows with Z², not Z.", 2: "That uses \\(\\sigma_d = 1\\) px; the noise is 0.5 px.", 0.25: "That uses Z = 10 m." },
    explain: "<p>\\(\\sigma_Z = Z^2\\sigma_d/(fB) = 400 \\times 0.5/200 = 1.0\\) m. At 40 m it would be 4 m: four times worse for twice the range.</p>" },
  { id: "code8", type: "code", diff: 3,
    stem: "<p>This eight-point implementation returns poor epipolar lines on real data. What is the most important fix?</p><pre><code>def eight_point(p1, p2):           # p1, p2: (n, 2) pixel coordinates\n    A = np.stack([p2[:,0]*p1[:,0], p2[:,0]*p1[:,1], p2[:,0],\n                  p2[:,1]*p1[:,0], p2[:,1]*p1[:,1], p2[:,1],\n                  p1[:,0], p1[:,1], np.ones(len(p1))], 1)\n    _, _, Vt = np.linalg.svd(A)\n    return Vt[-1].reshape(3, 3)</code></pre>",
    options: [
      ["Use <code>Vt[0]</code>: the first singular vector has the most information.", "The solution is the right singular vector of the smallest singular value: the last row of Vt is correct."],
      ["Normalize the points (centroid to the origin, average distance √2) before building A, undo it after, and enforce rank 2 with a second SVD.", "Correct. Both are missing: raw pixels make A badly conditioned, and without rank 2 the epipolar lines do not meet at an epipole."],
      ["Swap p1 and p2 in the products.", "The rows match the convention x2ᵀ F x1 = 0; swapping would give Fᵀ, not fix anything."],
      ["Use <code>np.linalg.lstsq(A, 0)</code> instead of the SVD.", "The right-hand side is zero; least squares returns f = 0. The constraint ‖f‖ = 1 needs the SVD."]
    ], correct: [1],
    explain: "<p>A correct linear F needs three things: Hartley normalization, the smallest singular vector, and rank-2 projection. Then refine with a geometric error.</p>" },
  { id: "order", type: "order", diff: 2,
    stem: "<p>Put the steps of estimating relative pose from two calibrated images in order.</p>",
    items: [
      "Detect and match features (for example SuperPoint and LightGlue)",
      "Undistort the keypoints and convert to normalized coordinates with K",
      "Five-point RANSAC to find E and its inliers",
      "Decompose E into four poses and keep the one passing the cheirality test",
      "Refine the pose (and points) by minimizing reprojection error on the inliers"
    ], start: [3, 0, 4, 2, 1],
    explain: "<p>Matching, undistortion, robust minimal-solver estimation, decomposition with cheirality, nonlinear refinement. Learned matchers change the first step only.</p>" },
  { id: "estim", type: "single", diff: 3,
    stem: "<p>In LightGlue's Table 2 (MegaDepth-1500, AUC at 5°), LoFTR scores 52.8 with RANSAC and 66.4 with LO-RANSAC, while SuperPoint+LightGlue scores 49.9 and 66.7. What is the right conclusion?</p>",
    options: [
      ["LoFTR is better than LightGlue.", "Under RANSAC yes, under LO-RANSAC no: the ranking depends on the estimator."],
      ["The robust estimator changes the pose accuracy more than the choice between these matchers, so comparisons must fix the estimator.", "Correct. A 14 to 17 point jump from the estimator, against a gap of about 3 points between matchers."],
      ["LO-RANSAC is only useful for dense matchers.", "Sparse SuperPoint+LightGlue gains 16.8 points, as much as LoFTR."],
      ["The differences are noise and mean nothing.", "A 14-point AUC jump on 1,500 pairs is far beyond run-to-run noise."]
    ], correct: [1],
    explain: "<p>Report the estimator, its threshold and its budget with any matcher comparison; better local optimization recovers much of what a weaker matcher loses.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the epipolar constraint and show that the fundamental matrix has rank 2 and 7 degrees of freedom.",
    model: `<p><b>Set-up.</b> Camera 1 at the origin; a point is \\(X_1\\) in camera 1 and \\(X_2 = RX_1 + t\\) in camera 2.</p>
<p><b>Coplanarity.</b> In camera 2's frame, \\(X_2\\), \\(t\\) (camera 1's centre) and \\(RX_1 = X_2 - t\\) lie in one plane, so \\(X_2^\\top(t \\times RX_1) = 0\\), i.e. \\(X_2^\\top [t]_\\times R X_1 = 0\\). Dividing by the depths gives \\(\\hat x'^\\top E \\hat x = 0\\) with \\(E = [t]_\\times R\\); with \\(\\hat x = K^{-1}x\\), \\(x'^\\top F x = 0\\), \\(F = K'^{-\\top}EK^{-1}\\).</p>
<p><b>Rank 2.</b> \\([t]_\\times\\) has rank 2 (its null vector is t), and K and R are invertible. Equivalently, the epipole \\(e' = K't\\) satisfies \\(e'^\\top F = 0\\): all epipolar lines pass through it.</p>
<p><b>Degrees of freedom.</b> 9 entries, minus 1 for scale (the equation is homogeneous), minus 1 for \\(\\det F = 0\\): 7. E has 5 (rotation 3, translation direction 2) and two equal singular values.</p>`,
    must: ["Coplanarity of the two rays and the baseline as the starting point", "E = [t]×R and F = K′^−T E K^−1", "Rank 2 from the skew matrix; 9 − 1 − 1 = 7"],
    nice: ["Epipoles as null vectors; epipolar lines l′ = Fx"],
    senior: ["Contrasts with E's 5 DOF and equal singular values, and links to the minimal solvers (5, 7, 8)"],
    flags: ["Writes x′ᵀFx = 0 without explaining where it comes from", "Claims F has 8 DOF"],
    follow: ["What happens to F when t = 0?", "How do you get E from F?", "Why does the eight-point algorithm need a separate rank-2 step?"] },
  { id: "planebug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A NeRF trained on poses from your SfM pipeline is blurry and its depth maps are nonsense, although COLMAP's reprojection error is 0.6 px. Walk through how you would debug it.",
    model: `<p><b>First suspect: conventions.</b> COLMAP's reprojection error is low, so the SfM is probably right; the conversion is suspect. Check (1) direction: COLMAP stores world-to-camera; the NeRF code may expect camera-to-world. (2) Axes: OpenCV (y down, z forward) against OpenGL (y up, z back). (3) Quaternion order (w first or last). (4) Intrinsics at the resolution the NeRF actually trains on (resized images need scaled f and c).</p>
<p><b>Tests.</b> Project a few COLMAP 3D points with the converted poses and intrinsics into the training images at training resolution: they should land on the same features. Plot camera centres and viewing directions: they should point at the scene. Compare \\(-R^\\top t\\) from COLMAP with the converted positions.</p>
<p><b>Then scene normalization.</b> NeRF codes rescale and recentre the scene; check the near and far bounds after rescaling. Then image-level issues: distortion (did the NeRF get undistorted images?), exposure changes, moving objects.</p>`,
    must: ["Names world-to-camera vs camera-to-world and OpenCV vs OpenGL axes", "Checks intrinsics against the training resolution", "Proposes projecting known 3D points as a test"],
    nice: ["Quaternion order and scene normalization", "Undistortion"],
    senior: ["Starts from the evidence (low reprojection error localizes the bug to the conversion) and writes a unit test so it cannot recur"],
    flags: ["Starts by tuning NeRF hyperparameters", "Re-runs SfM with different settings first"],
    follow: ["How would a left-handed world frame show up?", "What if only the far half of the scene is blurry?", "How do you check the principal point?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the five-, seven- and eight-point algorithms. Which would you use inside RANSAC, and when?",
    model: `<p><b>What they estimate.</b> Five-point: E, calibrated cameras, minimal (5 DOF); up to 10 solutions from a tenth-degree polynomial. Seven-point: F, uncalibrated, minimal (7 DOF); a cubic from det F = 0, 1 or 3 solutions. Eight-point: F, linear least squares plus rank-2 projection; needs Hartley normalization.</p>
<p><b>RANSAC cost.</b> Iterations scale as \\(1/w^s\\). At 50% outliers and 99% confidence: 146, 588 and 1,177. At 70%: 1,893, 21,055 and 70,188.</p>
<p><b>Degeneracies.</b> Coplanar points leave F undetermined (a 3-parameter family); five-point has at most a two-fold ambiguity.</p>
<p><b>Choice.</b> Calibrated: five-point RANSAC, then refine on all inliers. Unknown intrinsics: seven-point RANSAC, then the normalized eight-point on all inliers and a Sampson refinement. Eight-point alone as the RANSAC hypothesis generator only if simplicity matters more than speed.</p>`,
    must: ["Correct model and calibration requirement for each", "Iteration counts scale as 1/w^s with a number", "Five-point for calibrated cameras"],
    nice: ["Number of solutions per sample", "Behaviour on planar scenes"],
    senior: ["Pipeline: minimal solver in RANSAC, linear refit on inliers, nonlinear geometric refinement"],
    flags: ["Says eight-point is always best because it is linear", "Forgets normalization"],
    follow: ["How does a learned matcher change the choice?", "What about a camera with known focal length but unknown principal point?", "How do you handle 10 candidate solutions?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design the geometric back end that localizes a warehouse robot's camera against a prebuilt 3D map in real time.",
    model: `<p><b>Map.</b> 3D points with descriptors (from SfM, lesson 15.2), and keyframe images with global descriptors for retrieval (lesson 8.5).</p>
<p><b>Per frame.</b> (1) Undistort keypoints with calibrated intrinsics. (2) Retrieve the top few map keyframes, or use the predicted pose from the last frame and the IMU to select visible map points. (3) Match 2D keypoints to 3D map points (learned matcher or descriptor matching). (4) P3P in RANSAC (s = 3: 35 iterations at 50% outliers; adaptively fewer), score with reprojection error, threshold about 2 px. (5) Refine on all inliers by Gauss–Newton with a robust loss. (6) Sanity checks: inlier count, reprojection error, pose jump against odometry.</p>
<p><b>Robustness.</b> Fuse with wheel odometry and IMU in a filter; fall back to odometry when inliers drop. Detect calibration drift (persistent reprojection bias). Handle repetitive racks (many look-alike matches) with priors from the predicted pose.</p>
<p><b>Budget.</b> Feature extraction and matching dominate; P3P RANSAC is cheap. Monitor latency per stage.</p>`,
    must: ["2D–3D matching then P3P inside RANSAC", "Nonlinear refinement on inliers", "Uses calibrated, undistorted measurements"],
    nice: ["Retrieval or pose prediction to limit candidate map points", "Fusion with odometry/IMU"],
    senior: ["Failure handling: repetitive structure, calibration drift, low-inlier fallback, monitoring"],
    flags: ["Re-runs full SfM each frame", "No outlier handling"],
    follow: ["What changes if the intrinsics are unknown?", "How do you detect that the map is out of date?", "How many iterations at 80% outliers?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Hartley's 1997 paper argued that the eight-point algorithm was unfairly dismissed. Summarize the argument and say what it teaches beyond epipolar geometry.",
    model: `<p><b>Context.</b> The linear eight-point algorithm (Longuet-Higgins, 1981) was seen as too noise-sensitive and used only to initialize iterative methods.</p>
<p><b>Argument.</b> The instability is numerical: in pixel coordinates the linear system mixes entries of order \\(10^4\\)–\\(10^5\\) with entries of order 1, so it is badly conditioned and the algebraic least squares weights F's coefficients very unevenly. Translating each image's points to zero mean and scaling to average distance √2 equalizes the entries. Hartley showed experimentally that the normalized algorithm performs comparably with the best iterative methods of the time.</p>
<p><b>Lessons.</b> (1) Condition your linear systems: the same trick applies to the DLT for homographies, camera matrices and triangulation. (2) Distinguish algebraic from geometric error. (3) Before discarding a method, check whether its failure is in the method or in the numerics. This lesson's widget shows the effect: 0.51 px against 9.1 px median error at 1 px noise and 50 matches, and the unnormalized error does not fall with more data.</p>`,
    must: ["Normalization procedure (centroid, √2 scaling, undo)", "Conditioning argument with magnitudes", "Result: comparable to iterative methods"],
    nice: ["Generalizes to DLT for H and P"],
    senior: ["Algebraic vs geometric error and the follow-up refinement (Sampson, reprojection)"],
    flags: ["Says normalization removes outliers", "Confuses normalization with using calibrated coordinates"],
    follow: ["Why not use isotropic scaling to unit variance instead?", "Does normalization matter in double precision?", "What error would you minimize after the linear step?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m15-l01",
  setup() {
    Pj.init(); drawHg(); drawEg(); Ep.init(); Ei.init(); Rp.init(); Tr.init();
    Course.onTheme(() => { Pj.render(); drawHg(); drawEg(); Ep.render(); Ei.render(); Rp.render(); Tr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
