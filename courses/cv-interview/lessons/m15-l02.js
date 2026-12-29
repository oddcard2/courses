/* Lesson 15.2 · Structure-from-Motion and SLAM */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const comma = (n) => Math.round(n).toLocaleString("en-US");
const D2R = Math.PI / 180;

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= small dense linear algebra (hand-written, tested in Node) ================= */
/* Solve A x = b for symmetric positive definite A (n×n, row-major Float64Array). Returns null if A is not PD. */
function cholSolve(A, b, n) {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      if (i === j) { if (!(s > 1e-12 * Math.max(1, Math.abs(A[i * n + i])))) return null; L[i * n + i] = Math.sqrt(s); }
      else L[i * n + j] = s / L[j * n + j];
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; }
  return x;
}
/* Eigenvalues of a symmetric matrix by cyclic Jacobi rotations (ascending). */
function jacobiEig(A0, n) {
  const A = Float64Array.from(A0);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0, tot = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = A[i * n + j] * A[i * n + j]; tot += v; if (i !== j) off += v; }
    if (off <= 1e-30 * tot) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      const apq = A[p * n + q];
      if (Math.abs(apq) < 1e-300) continue;
      const th = (A[q * n + q] - A[p * n + p]) / (2 * apq);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k * n + p], akq = A[k * n + q]; A[k * n + p] = c * akp - s * akq; A[k * n + q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p * n + k], aqk = A[q * n + k]; A[p * n + k] = c * apk - s * aqk; A[q * n + k] = s * apk + c * aqk; }
    }
  }
  const ev = []; for (let i = 0; i < n; i++) ev.push(A[i * n + i]);
  return ev.sort((a, b) => a - b);
}
/* 3-vectors and 3×3 matrices (arrays of rows) */
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => Math.sqrt(dot3(a, a));
const unit3 = (a) => { const l = norm3(a); return [a[0] / l, a[1] / l, a[2] / l]; };
const mv3 = (M, v) => [dot3(M[0], v), dot3(M[1], v), dot3(M[2], v)];
const tr3 = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
const mm3 = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const det3 = (M) => dot3(M[0], cross3(M[1], M[2]));
/* rotation from an axis-angle vector (Rodrigues) */
function rotExp(w) {
  const th = norm3(w);
  if (th < 1e-12) return [[1, -w[2], w[1]], [w[2], 1, -w[0]], [-w[1], w[0], 1]];
  const k = [w[0] / th, w[1] / th, w[2] / th], c = Math.cos(th), s = Math.sin(th), v = 1 - c;
  return [[c + k[0] * k[0] * v, k[0] * k[1] * v - k[2] * s, k[0] * k[2] * v + k[1] * s],
          [k[1] * k[0] * v + k[2] * s, c + k[1] * k[1] * v, k[1] * k[2] * v - k[0] * s],
          [k[2] * k[0] * v - k[1] * s, k[2] * k[1] * v + k[0] * s, c + k[2] * k[2] * v]];
}
/* SVD of a 3×3 matrix by one-sided Jacobi: A = U diag(S) V^T, S descending, U and V orthogonal */
function svd3(A) {
  const B = A.map(r => r.slice()); let V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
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
  let cols = [0, 1, 2].map(j => ({ s: Math.hypot(B[0][j], B[1][j], B[2][j]), j }));
  cols.sort((x, y) => y.s - x.s);
  const S = cols.map(c => c.s), Vs = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Uc = [];
  cols.forEach((c, k) => { for (let i = 0; i < 3; i++) Vs[i][k] = V[i][c.j]; Uc.push(c.s > 1e-12 * (S[0] || 1) ? [B[0][c.j] / c.s, B[1][c.j] / c.s, B[2][c.j] / c.s] : null); });
  if (!Uc[1]) { const a = Uc[0], e = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]; Uc[1] = unit3(cross3(a, e)); }
  if (!Uc[2]) Uc[2] = cross3(Uc[0], Uc[1]);
  const U = [[Uc[0][0], Uc[1][0], Uc[2][0]], [Uc[0][1], Uc[1][1], Uc[2][1]], [Uc[0][2], Uc[1][2], Uc[2][2]]];
  return { U, S, V: Vs };
}
/* Umeyama (1991): s, R, t minimizing sum |y_i - (s R x_i + t)|^2; withScale = false gives the rigid (SE(3)) fit */
function umeyama(X, Y, withScale) {
  const n = X.length, mx = [0, 0, 0], my = [0, 0, 0];
  X.forEach(p => { mx[0] += p[0] / n; mx[1] += p[1] / n; mx[2] += p[2] / n; });
  Y.forEach(p => { my[0] += p[0] / n; my[1] += p[1] / n; my[2] += p[2] / n; });
  const Sxy = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let vx = 0;
  for (let i = 0; i < n; i++) {
    const a = sub3(X[i], mx), b = sub3(Y[i], my); vx += dot3(a, a) / n;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) Sxy[r][c] += b[r] * a[c] / n;
  }
  const { U, S, V } = svd3(Sxy), d = det3(U) * det3(V) < 0 ? -1 : 1, Dg = [1, 1, d];
  const R = [0, 1, 2].map(r => [0, 1, 2].map(c => U[r][0] * Dg[0] * V[c][0] + U[r][1] * Dg[1] * V[c][1] + U[r][2] * Dg[2] * V[c][2]));
  const s = withScale ? (S[0] * Dg[0] + S[1] * Dg[1] + S[2] * Dg[2]) / vx : 1;
  const Rmx = mv3(R, mx), t = [my[0] - s * Rmx[0], my[1] - s * Rmx[1], my[2] - s * Rmx[2]];
  return { s, R, t };
}
const applySim = (T, p) => { const q = mv3(T.R, p); return [T.s * q[0] + T.t[0], T.s * q[1] + T.t[1], T.s * q[2] + T.t[2]]; };
/* RMS of the distances between aligned estimate and truth */
function ate(est, gt, mode) {
  const T = mode === "none" ? { s: 1, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] } : umeyama(est, gt, mode === "sim3");
  let s2 = 0, mx = 0;
  est.forEach((p, i) => { const e = norm3(sub3(applySim(T, p), gt[i])); s2 += e * e; if (e > mx) mx = e; });
  return { rmse: Math.sqrt(s2 / est.length), max: mx, T };
}

/* ================= shared room (module 15) =================
   Constants copied from the module 15 shared room (brief for module 15; 15.1 defines it in its script).
   World frame in metres, right-handed, y up, ground plane y = 0. Boxes: centre (x, z) on the ground, width (x) × height (y) × depth (z).
   Cameras: 640 × 480, 60° horizontal field of view, f = 320 / tan 30° ≈ 554.26 px, principal point (320, 240), no skew, no distortion,
   centres 1.5 m high on an arc of radius 5 m around (0, 0.5, 5), azimuths −30°, −15°, 0°, 15°, 30° (0° is the camera at (0, 1.5, 0)),
   each looking at (0, 0.5, 5). Projection uses OpenCV camera axes: x right, y down, z forward, x_cam = R X + t (world-to-camera).
   With a right-handed world and y up, a camera looking along +z sees world +x on its LEFT, so world −x appears on the image's right. */
const ROOM = {
  boxes: [
    { n: "A", x: -1.5, z: 4.0, w: 0.8, h: 0.8, d: 0.8, c: "--accent" },
    { n: "B", x: 0.0, z: 5.0, w: 1.0, h: 1.6, d: 0.6, c: "--good" },
    { n: "C", x: 1.6, z: 4.5, w: 0.6, h: 0.4, d: 0.6, c: "--hot" },   /* the brief names --warn, which the theme does not define; --hot is its orange */
    { n: "D", x: -0.4, z: 6.5, w: 1.2, h: 0.6, d: 1.2, c: "--bad" },
    { n: "E", x: 0.9, z: 3.2, w: 0.4, h: 1.0, d: 0.4, c: "--muted" }
  ],
  W: 640, H: 480, f: 320 / Math.tan(30 * D2R), cx: 320, cy: 240,
  camH: 1.5, radius: 5, target: [0, 0.5, 5], az: [-30, -15, 0, 15, 30]
};
function roomCamCentre(azDeg) { const a = azDeg * D2R; return [ROOM.radius * Math.sin(a), ROOM.camH, ROOM.target[2] - ROOM.radius * Math.cos(a)]; }
/* world-to-camera rotation looking from C at the target, OpenCV axes (rows = camera x, y, z axes in world coordinates) */
function lookAt(C, target) {
  const z = unit3(sub3(target, C)), x = unit3(cross3([0, -1, 0], z)), y = cross3(z, x);
  return [x, y, z];
}
function roomCams() { return ROOM.az.map(a => { const C = roomCamCentre(a), R = lookAt(C, ROOM.target); return { R, t: mv3(R, C).map(v => -v), C, az: a }; }); }
function roomPoints() {
  const P = [];
  ROOM.boxes.forEach((b, bi) => { for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) P.push({ X: [b.x + sx * b.w / 2, sy * b.h, b.z + sz * b.d / 2], box: bi }); });
  return P;
}
function project(cam, X) { const p = add3(mv3(cam.R, X), cam.t); return [ROOM.f * p[0] / p[2] + ROOM.cx, ROOM.f * p[1] / p[2] + ROOM.cy, p[2]]; }

/* ================= bundle adjustment core ================= */
const BAcore = (function () {
  const LOSS = ["L2", "Huber", "Cauchy"], KAPPA = 2, LEVELS = [{ r: 1.5, c: 0.12, name: "small" }, { r: 6, c: 0.5, name: "medium" }, { r: 15, c: 1, name: "large" }]; /* robust-loss scale in pixels */
  function robust(e2, loss) {        /* returns [rho(e^2), weight = rho'(e^2)] with rho(s) ≈ s for small s */
    if (loss === 1) { const e = Math.sqrt(e2); return e <= KAPPA ? [e2, 1] : [2 * KAPPA * e - KAPPA * KAPPA, KAPPA / e]; }
    if (loss === 2) { const k2 = KAPPA * KAPPA; return [k2 * Math.log(1 + e2 / k2), 1 / (1 + e2 / k2)]; }
    return [e2, 1];
  }
  /* a problem: true cameras and points, noisy observations with optional outliers, a perturbed start */
  function makeProblem(seed, level, outliers) {
    const u = rngU(seed * 7919 + 13 * level + (outliers ? 101 : 0)), g = gauss(u);
    const cams = roomCams(), pts = roomPoints().map(p => p.X), obs = [];
    cams.forEach((c, i) => pts.forEach((X, j) => {
      const p = project(c, X);
      if (p[2] <= 0 || p[0] < 0 || p[0] > ROOM.W || p[1] < 0 || p[1] > ROOM.H) return;
      let uv = [p[0] + g(), p[1] + g()], out = false;   /* 1 px Gaussian noise */
      if (outliers && u() < 0.1) { const a = 2 * Math.PI * u(), m = 20 + 60 * u(); uv = [uv[0] + m * Math.cos(a), uv[1] + m * Math.sin(a)]; out = true; }
      obs.push({ i, j, uv, out });
    }));
    const Lv = LEVELS[level], sr = Lv.r * D2R, sc = Lv.c, sp = Lv.c;   /* rotation noise (degrees), camera-centre and point noise (metres) */
    const C0 = cams[0].C, C1 = cams[1].C, d01 = mv3(cams[1].R, sub3(C1, C0));
    const gk = [0, 1, 2].reduce((b, k) => Math.abs(d01[k]) > Math.abs(d01[b]) ? k : b, 0);   /* gauge: the coordinate of t_1 that scale changes most */
    const init = { R: [], t: [], X: [] };
    cams.forEach((c, i) => {
      if (i === 0) { init.R.push(c.R.map(r => r.slice())); init.t.push(c.t.slice()); return; }
      const R = mm3(rotExp([g() * sr, g() * sr, g() * sr]), c.R), C = [c.C[0] + g() * sc, c.C[1] + g() * sc, c.C[2] + g() * sc];
      const t = mv3(R, C).map(v => -v);
      if (i === 1) t[gk] = c.t[gk];
      init.R.push(R); init.t.push(t);
    });
    pts.forEach(X => init.X.push([X[0] + g() * sp, X[1] + g() * sp, X[2] + g() * sp]));
    return { cams, pts, obs, init, gk, nc: cams.length, np: pts.length };
  }
  const clone = (s) => ({ R: s.R.map(M => M.map(r => r.slice())), t: s.t.map(v => v.slice()), X: s.X.map(v => v.slice()) });
  /* parameter map: camera i -> 6 params (rotation increment, translation), point j -> 3 params; fixed gauge removes camera 0 and one coordinate of t_1 */
  function paramMap(P, freeGauge) {
    const full = 6 * P.nc + 3 * P.np, idx = new Int32Array(full).fill(-1); let n = 0;
    for (let k = 0; k < full; k++) {
      if (!freeGauge && (k < 6 || k === 6 + 3 + P.gk)) continue;
      idx[k] = n++;
    }
    return { idx, n };
  }
  function evalCost(P, S, loss) {
    let cost = 0, in2 = 0, nin = 0;
    P.obs.forEach(o => {
      const c = { R: S.R[o.i], t: S.t[o.i] }, p = project(c, S.X[o.j]);
      const e2 = (p[0] - o.uv[0]) ** 2 + (p[1] - o.uv[1]) ** 2;
      cost += robust(e2, loss)[0];
      if (!o.out) { in2 += e2; nin++; }
    });
    return { cost, rmsIn: Math.sqrt(in2 / nin) };
  }
  /* Gauss–Newton normal equations H = sum w J^T J, g = sum w J^T r (IRLS weights for robust losses) */
  function normalEq(P, S, loss, map) {
    const n = map.n, H = new Float64Array(n * n), gv = new Float64Array(n), f = ROOM.f;
    P.obs.forEach(o => {
      const R = S.R[o.i], RX = mv3(R, S.X[o.j]), xc = add3(RX, S.t[o.i]), iz = 1 / xc[2];
      const r = [f * xc[0] * iz + ROOM.cx - o.uv[0], f * xc[1] * iz + ROOM.cy - o.uv[1]];
      const w = robust(r[0] * r[0] + r[1] * r[1], loss)[1];
      const Jp = [[f * iz, 0, -f * xc[0] * iz * iz], [0, f * iz, -f * xc[1] * iz * iz]];   /* d(u,v)/d x_cam */
      /* d x_cam / d(rotation increment) = -[R X]_x ; d x_cam / dt = I ; d x_cam / dX = R */
      const Sk = [[0, RX[2], -RX[1]], [-RX[2], 0, RX[0]], [RX[1], -RX[0], 0]];
      const J = [new Float64Array(9), new Float64Array(9)];
      for (let a = 0; a < 2; a++) for (let c = 0; c < 3; c++) {
        let jr = 0, jx = 0;
        for (let k = 0; k < 3; k++) { jr += Jp[a][k] * Sk[k][c]; jx += Jp[a][k] * R[k][c]; }
        J[a][c] = jr; J[a][3 + c] = Jp[a][c]; J[a][6 + c] = jx;
      }
      const ids = []; for (let c = 0; c < 6; c++) ids.push(map.idx[6 * o.i + c]); for (let c = 0; c < 3; c++) ids.push(map.idx[6 * P.nc + 3 * o.j + c]);
      for (let p = 0; p < 9; p++) {
        const ip = ids[p]; if (ip < 0) continue;
        gv[ip] += w * (J[0][p] * r[0] + J[1][p] * r[1]);
        for (let q = 0; q < 9; q++) { const iq = ids[q]; if (iq < 0) continue; H[ip * n + iq] += w * (J[0][p] * J[0][q] + J[1][p] * J[1][q]); }
      }
    });
    return { H, g: gv };
  }
  function applyStep(P, S, d, map) {
    const T = clone(S);
    for (let i = 0; i < P.nc; i++) {
      const v = [0, 1, 2, 3, 4, 5].map(c => { const k = map.idx[6 * i + c]; return k < 0 ? 0 : d[k]; });
      T.R[i] = mm3(rotExp([v[0], v[1], v[2]]), T.R[i]); T.t[i] = add3(T.t[i], [v[3], v[4], v[5]]);
    }
    for (let j = 0; j < P.np; j++) for (let c = 0; c < 3; c++) { const k = map.idx[6 * P.nc + 3 * j + c]; if (k >= 0) T.X[j][c] += d[k]; }
    return T;
  }
  /* one iteration. method 0 = Gauss–Newton (always takes the step), 1 = Levenberg–Marquardt (H + λ diag H, accept only if the cost drops) */
  function iterate(P, run) {
    const map = paramMap(P, run.free), { H, g } = normalEq(P, run.S, run.loss, map), n = map.n, neg = Array.from(g, v => -v);
    if (run.method === 0) {
      const d = cholSolve(H, neg, n);
      if (!d) { run.status = "singular"; run.hist.push(run.rmsIn); run.k++; return run; }
      run.S = applyStep(P, run.S, d, map); run.status = "step";
    } else {
      for (let tries = 0; tries < 12; tries++) {
        const A = Float64Array.from(H); for (let i = 0; i < n; i++) A[i * n + i] += run.lambda * Math.max(H[i * n + i], 1e-9);
        const d = cholSolve(A, neg, n);
        if (d) {
          const T = applyStep(P, run.S, d, map), c = evalCost(P, T, run.loss).cost;
          if (c < run.cost) { run.S = T; run.lambda = Math.max(run.lambda / 10, 1e-9); run.status = "accepted"; break; }
        }
        run.status = "rejected";
        if (run.lambda >= 1e10) break;
        run.lambda = Math.min(run.lambda * 10, 1e10);
      }
    }
    const e = evalCost(P, run.S, run.loss); run.cost = e.cost; run.rmsIn = e.rmsIn; run.hist.push(e.rmsIn); run.k++;
    return run;
  }
  function startRun(P, method, loss, free) {
    const S = clone(P.init), e = evalCost(P, S, loss);
    return { S, method, loss, free, lambda: 1e-3, cost: e.cost, rmsIn: e.rmsIn, hist: [e.rmsIn], k: 0, status: "start" };
  }
  /* 3-D error after a similarity alignment of the estimated points to the true points */
  function pointError(P, S) { const r = ate(S.X, P.pts, "sim3"); return { rmse: r.rmse, scale: 1 / r.T.s }; }
  /* spectrum of J^T J (L2 weights) at the true cameras and points: the structure of the problem, independent of the start */
  function eigAtTruth(P, free) { const map = paramMap(P, free), T = { R: P.cams.map(c => c.R), t: P.cams.map(c => c.t), X: P.pts }, { H } = normalEq(P, T, 0, map); return { ev: jacobiEig(H, map.n), n: map.n }; }
  return { LEVELS, LOSS, KAPPA, makeProblem, startRun, iterate, pointError, eigAtTruth, evalCost, paramMap, normalEq };
})();

/* ================= 2-D pose graph core (SE(2) and Sim(2)) ================= */
const PGcore = (function () {
  const N = 60, RAD = 8;
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  /* truth: a circle of radius 8 m driven counter-clockwise in 60 steps; mono = monocular scale drift (−1% per step, ±0.5%) */
  function makeProblem(seed, headDeg, mono) {
    const u = rngU(seed * 104729 + 7), g = gauss(u), st = 0.02, sth = headDeg * D2R;
    const gt = []; for (let k = 0; k < N; k++) { const ph = 2 * Math.PI * k / N; gt.push([RAD * Math.sin(ph), RAD * (1 - Math.cos(ph)), ph]); }
    const sig = [1]; for (let k = 1; k < N; k++) sig.push(mono ? sig[k - 1] * Math.exp(-0.01 + 0.005 * g()) : 1);
    const rel = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.cos(a[2]), s = Math.sin(a[2]); return [c * dx + s * dy, -s * dx + c * dy, wrap(b[2] - a[2])]; };
    const edges = [];
    for (let k = 0; k < N - 1; k++) { const r = rel(gt[k], gt[k + 1]); edges.push({ i: k, j: k + 1, t: [sig[k] * (r[0] + st * g()), sig[k] * (r[1] + st * g())], th: r[2] + sth * g(), l: 0, loop: false }); }
    const r = rel(gt[N - 1], gt[0]);
    const loopE = { i: N - 1, j: 0, t: [sig[N - 1] * (r[0] + st * g()), sig[N - 1] * (r[1] + st * g())], th: r[2] + 0.5 * D2R * g(), l: Math.log(sig[0] / sig[N - 1]) + 0.01 * g(), loop: true };
    /* dead reckoning: compose the measured steps from the true start */
    const dr = [gt[0].slice()];
    for (let k = 0; k < N - 1; k++) { const p = dr[k], e = edges[k], c = Math.cos(p[2]), s = Math.sin(p[2]); dr.push([p[0] + c * e.t[0] - s * e.t[1], p[1] + s * e.t[0] + c * e.t[1], p[2] + e.th]); }
    return { gt, edges, loopE, dr, sig, st, sth: Math.max(sth, 0.05 * D2R), mono };
  }
  /* Gauss–Newton on the pose graph. sim = Sim(2) nodes (x, y, θ, log s), node 0 fixed (gauge). Returns poses and per-iteration cost. */
  function optimize(P, useLoop, sim, iters) {
    const p = sim ? 4 : 3, n = p * (N - 1), E = useLoop ? P.edges.concat([P.loopE]) : P.edges;
    let X = P.dr.map(q => sim ? [q[0], q[1], q[2], 0] : q.slice());
    const sT = P.st, sTh = P.sth, sL = 0.02, costs = [];
    const resid = (X) => { let c = 0; E.forEach(e => { const r = edgeRes(X[e.i], X[e.j], e, sim); c += (r.rt[0] / sT) ** 2 + (r.rt[1] / sT) ** 2 + (r.rth / sTh) ** 2 + (sim ? (r.rl / sL) ** 2 : 0); }); return c; };
    costs.push(resid(X));
    for (let it = 0; it < iters; it++) {
      const H = new Float64Array(n * n), gv = new Float64Array(n);
      E.forEach(e => {
        const R = edgeRes(X[e.i], X[e.j], e, sim);
        const rows = [[R.rt[0] / sT, R.Ji[0].map(v => v / sT), R.Jj[0].map(v => v / sT)], [R.rt[1] / sT, R.Ji[1].map(v => v / sT), R.Jj[1].map(v => v / sT)], [R.rth / sTh, R.Ji[2].map(v => v / sTh), R.Jj[2].map(v => v / sTh)]];
        if (sim) rows.push([R.rl / sL, R.Ji[3].map(v => v / sL), R.Jj[3].map(v => v / sL)]);
        const ids = []; for (let c = 0; c < p; c++) ids.push(e.i === 0 ? -1 : (e.i - 1) * p + c); for (let c = 0; c < p; c++) ids.push(e.j === 0 ? -1 : (e.j - 1) * p + c);
        rows.forEach(([r, ji, jj]) => {
          const J = ji.concat(jj);
          for (let a = 0; a < 2 * p; a++) { const ia = ids[a]; if (ia < 0) continue; gv[ia] += J[a] * r; for (let b = 0; b < 2 * p; b++) { const ib = ids[b]; if (ib >= 0) H[ia * n + ib] += J[a] * J[b]; } }
        });
      });
      const d = cholSolve(H, Array.from(gv, v => -v), n);
      if (!d) break;
      X = X.map((q, k) => k === 0 ? q : q.map((v, c) => v + d[(k - 1) * p + c]));
      costs.push(resid(X));
      if (costs[costs.length - 2] - costs[costs.length - 1] < 1e-6 * costs[costs.length - 1]) break;
    }
    return { X, costs };
  }
  /* residual of edge i -> j: predicted relative motion minus measured; pred_t = s_i R(-θ_i)(t_j - t_i) */
  function edgeRes(a, b, e, sim) {
    const dx = b[0] - a[0], dy = b[1] - a[1], c = Math.cos(a[2]), s = Math.sin(a[2]), sc = sim ? Math.exp(a[3]) : 1;
    const lx = c * dx + s * dy, ly = -s * dx + c * dy, px = sc * lx, py = sc * ly;
    const rt = [px - e.t[0], py - e.t[1]], rth = wrap(b[2] - a[2] - e.th), rl = sim ? (b[3] - a[3] - e.l) : 0;
    const Ji = [[-sc * c, -sc * s, sc * ly], [sc * s, -sc * c, -sc * lx], [0, 0, -1]], Jj = [[sc * c, sc * s, 0], [-sc * s, sc * c, 0], [0, 0, 1]];
    if (sim) { Ji[0].push(px); Ji[1].push(py); Ji[2].push(0); Jj[0].push(0); Jj[1].push(0); Jj[2].push(0); Ji.push([0, 0, 0, -1]); Jj.push([0, 0, 0, 1]); }
    return { rt, rth, rl, Ji, Jj };
  }
  /* 2-D alignment (rigid or similarity) of estimated positions to the truth, then RMS error */
  function ate2(est, gt, withScale) {
    const n = est.length; let mx = 0, my = 0, gx = 0, gy = 0;
    est.forEach((p, k) => { mx += p[0] / n; my += p[1] / n; gx += gt[k][0] / n; gy += gt[k][1] / n; });
    let a = 0, b = 0, vx = 0;
    est.forEach((p, k) => { const x = p[0] - mx, y = p[1] - my, X = gt[k][0] - gx, Y = gt[k][1] - gy; a += x * X + y * Y; b += x * Y - y * X; vx += x * x + y * y; });
    const th = Math.atan2(b, a), s = withScale ? Math.hypot(a, b) / vx : 1, c = Math.cos(th), sn = Math.sin(th);
    let e2 = 0; const al = est.map((p, k) => { const x = p[0] - mx, y = p[1] - my, q = [s * (c * x - sn * y) + gx, s * (sn * x + c * y) + gy]; e2 += (q[0] - gt[k][0]) ** 2 + (q[1] - gt[k][1]) ** 2; return q; });
    return { rmse: Math.sqrt(e2 / n), al, s };
  }
  /* drift growth: RMS end-point error after k straight 1 m steps, over many random walks */
  function driftCurves(walks, steps, seed) {
    const u = rngU(seed), g = gauss(u), tr = new Float64Array(steps + 1), hd = new Float64Array(steps + 1);
    for (let w = 0; w < walks; w++) {
      let x1 = 0, y1 = 0, x2 = 0, y2 = 0, th = 0;
      for (let k = 1; k <= steps; k++) {
        x1 += 1 + 0.02 * g(); y1 += 0.02 * g();                   /* 2 cm translation noise per step, exact heading */
        th += 1 * D2R * g(); x2 += Math.cos(th); y2 += Math.sin(th); /* exact step length, 1° heading noise per step */
        tr[k] += ((x1 - k) ** 2 + y1 * y1) / walks; hd[k] += ((x2 - k) ** 2 + y2 * y2) / walks;
      }
    }
    return { tr: Array.from(tr, Math.sqrt), hd: Array.from(hd, Math.sqrt) };
  }
  return { N, RAD, makeProblem, optimize, ate2, driftCurves };
})();

/* ================= trajectory-error core: a walk around the shared room ================= */
const TEcore = (function () {
  const N = 200;
  /* truth: the camera arc of the shared room closed into a full circle (radius 5 m around (0, ·, 5)), 1.5 m high with a 5 cm bob */
  function truth() { const P = []; for (let k = 0; k < N; k++) { const a = 2 * Math.PI * k / N; P.push([5 * Math.sin(a), 1.5 + 0.05 * Math.sin(6 * a), 5 - 5 * Math.cos(a)]); } return P; }
  /* estimate: odometry-like drift (heading random walk, step noise), scale drift d over the loop, then an arbitrary frame with scale s0 */
  function estimate(seed, s0, drift, noiseLevel) {
    const u = rngU(seed * 31337 + 3), g = gauss(u), gt = truth(), est = [gt[0].slice()];
    let yaw = 0, pitch = 0;
    for (let k = 1; k < N; k++) {
      yaw += noiseLevel * 0.05 * D2R * g(); pitch += noiseLevel * 0.02 * D2R * g();
      const step = sub3(gt[k], gt[k - 1]), R = mm3(rotExp([0, yaw, 0]), rotExp([pitch, 0, 0]));
      const sc = 1 + drift * k / (N - 1), st = mv3(R, step);
      est.push(add3(est[k - 1], [sc * st[0] + noiseLevel * 0.002 * g(), sc * st[1] + noiseLevel * 0.002 * g(), sc * st[2] + noiseLevel * 0.002 * g()]));
    }
    const F = { s: s0, R: mm3(rotExp([0, 40 * D2R, 0]), rotExp([10 * D2R, 0, 0])), t: [3, -1, 2] };
    return { gt, est: est.map(p => applySim(F, p)) };
  }
  return { N, truth, estimate };
})();

/* ================= Schur-complement counter core ================= */
function schurCount(m, npts, k, pc) {
  const N = pc * m + 3 * npts, obs = npts * k, Nc = pc * m;
  const nnzFull = m * pc * pc + npts * 9 + 2 * obs * 3 * pc;
  return {
    N, obs, Nc,
    denseBytes: 8 * N * N, denseFlops: N * N * N / 3, nnzFull, density: nnzFull / (N * N),
    formFlops: npts * (2 * (pc * k) * (pc * k) * 3 + 27), redBytes: 8 * Nc * Nc, redFlops: Nc * Nc * Nc / 3, backFlops: obs * 2 * 3 * pc + npts * 18
  };
}

/* ================= drawing helpers ================= */
const col = (v) => css(v) || "#888";
function axisFrame(svg, x0, y0, w, h) { svgEl("rect", { x: x0, y: y0, width: w, height: h, fill: "none", stroke: col("--line") }, svg); }
const pathOf = (pts) => pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
const lab = (svg, x, y, s, anchor, colour, size) => txt(svg, { x, y, "text-anchor": anchor || "start" }, s, `fill:${colour || col("--muted")};font-size:${size || 11}px;font-family:var(--font-mono)`);

/* ================= Widget 1: bundle adjustment step by step ================= */
const BaW = (function () {
  let level = 0, out = 0, loss = 0, gaugeFree = 0, seed = 1, P = null, runs = null, eig = null;
  function reset() {
    P = BAcore.makeProblem(seed, level, out === 1);
    runs = [BAcore.startRun(P, 0, loss, gaugeFree === 1), BAcore.startRun(P, 1, loss, gaugeFree === 1)];
    eig = BAcore.eigAtTruth(P, gaugeFree === 1);
    render();
  }
  function step(k) { for (let i = 0; i < k; i++) runs.forEach(r => { if (r.k < 20) BAcore.iterate(P, r); }); render(); }
  function status(r) {
    if (r.k === 0) return "start";
    if (r.method === 0) return r.status === "singular" ? (r.k === 1 && gaugeFree ? "JᵀJ singular: no step" : "diverged (singular system)") : (r.rmsIn > 50 ? "diverging" : "full step taken");
    if (r.status === "rejected") return "no lower cost found: converged";
    return r.status === "start" ? "start" : "step accepted";
  }
  function render() {
    if (!P) return;
    const svg = $("#slmBaPlot"); svg.innerHTML = "";
    const X0 = 46, Y0 = 14, W = 280, H = 190, ymin = -0.3, all = runs[0].hist.concat(runs[1].hist).filter(Number.isFinite);
    const ymax = Math.max(1.5, Math.log10(Math.min(1e4, Math.max(...all)))) + 0.1;
    const xs = (k) => X0 + W * k / 20, ys = (v) => Y0 + H * (1 - (Math.log10(Math.max(0.5, Math.min(1e4, v))) - ymin) / (ymax - ymin));
    axisFrame(svg, X0, Y0, W, H);
    for (let e = 0; e <= 4; e++) { const v = 10 ** e; if (Math.log10(v) > ymax) break; const y = ys(v); svgEl("line", { x1: X0, x2: X0 + W, y1: y, y2: y, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); lab(svg, X0 - 5, y + 4, String(v), "end"); }
    for (let k = 0; k <= 20; k += 5) lab(svg, xs(k), Y0 + H + 14, String(k), "middle");
    lab(svg, X0 + W / 2, Y0 + H + 28, "iteration", "middle");
    lab(svg, 12, Y0 + H / 2, "inlier RMS error (px, log)", "middle").setAttribute("transform", `rotate(-90 12 ${Y0 + H / 2})`);
    const fl = ys(1.13); svgEl("line", { x1: X0, x2: X0 + W, y1: fl, y2: fl, stroke: col("--good"), "stroke-dasharray": "5 4" }, svg);
    lab(svg, X0 + W - 4, fl - 4, "noise floor ≈ 1.13 px", "end", col("--good"));
    [[runs[0], "--hot", "Gauss–Newton"], [runs[1], "--accent", "Levenberg–Marquardt"]].forEach(([r, c, name], i) => {
      const pts = r.hist.map((v, k) => [xs(k), ys(v)]);
      svgEl("path", { d: pathOf(pts), fill: "none", stroke: col(c), "stroke-width": 2, "stroke-dasharray": i ? "" : "6 3" }, svg);
      pts.forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: 2.2, fill: col(c) }, svg));
      lab(svg, X0 + 8, Y0 + 14 + 14 * i, name, "start", col(c));
    });
    /* top-down map: world x to the right, depth z up */
    const m = $("#slmBaMap"); m.innerHTML = "";
    const mx = (x) => 20 + (x + 3.6) * 300 / 7.2, mz = (z) => 228 - (z + 0.6) * 214 / 8.0;
    axisFrame(m, 20, 14, 300, 214);
    ROOM.boxes.forEach(b => { svgEl("rect", { x: mx(b.x - b.w / 2), y: mz(b.z + b.d / 2), width: (b.w) * 300 / 7.2, height: b.d * 214 / 8, fill: col(b.c), "fill-opacity": 0.18, stroke: col(b.c) }, m); lab(m, mx(b.x), mz(b.z) + 4, b.n, "middle", col(b.c)); });
    P.pts.forEach(X => svgEl("circle", { cx: mx(X[0]), cy: mz(X[2]), r: 3.6, fill: "none", stroke: col("--muted") }, m));
    const drawCam = (R, t, c, fill) => { const Rt = tr3(R), C = mv3(Rt, t).map(v => -v), z = Rt.map(r => r[2]); const ang = Math.atan2(-(z[2]), z[0]); const p = [mx(C[0]), mz(C[2])], a1 = ang + 0.45, a2 = ang - 0.45, L = 16; svgEl("path", { d: `M${p[0]} ${p[1]}L${p[0] + L * Math.cos(a1)} ${p[1] + L * Math.sin(a1)}L${p[0] + L * Math.cos(a2)} ${p[1] + L * Math.sin(a2)}Z`, fill: fill ? col(c) : "none", "fill-opacity": fill ? 0.7 : 1, stroke: col(c) }, m); };
    P.cams.forEach(c => drawCam(c.R, c.t, "--muted", false));
    const g = runs[0].S, l = runs[1].S;
    g.X.forEach(X => { const x = mx(X[0]), y = mz(X[2]); if (Math.abs(X[0]) < 20 && Math.abs(X[2]) < 30) svgEl("path", { d: `M${x - 3} ${y - 3}L${x + 3} ${y + 3}M${x - 3} ${y + 3}L${x + 3} ${y - 3}`, stroke: col("--hot"), "stroke-width": 1.4 }, m); });
    l.X.forEach(X => svgEl("circle", { cx: mx(X[0]), cy: mz(X[2]), r: 2.4, fill: col("--accent") }, m));
    l.R.forEach((R, i) => drawCam(R, l.t[i], "--accent", true));
    lab(m, 26, 28, "○ true  × GN  ● LM", "start", col("--ink"));
    lab(m, 314, 222, "x →  (z: depth ↑)", "end");
    /* readout */
    const pe = runs.map(r => BAcore.pointError(P, r.S));
    const nin = P.obs.filter(o => !o.out).length;
    const ev = eig.ev, small = ev.filter(v => Math.abs(v) < 1e-10 * ev[ev.length - 1]).length;
    $("#slmBaOut").innerHTML = resHTML([
      ["Gauss–Newton", runs[0].rmsIn < 1e4 ? runs[0].rmsIn.toFixed(2) + " px" : "> 10,000 px", `${status(runs[0])} · 3-D error ${(pe[0].rmse * 100).toFixed(1)} cm`],
      ["Levenberg–Marquardt", runs[1].rmsIn.toFixed(2) + " px", `${status(runs[1])} · λ = ${runs[1].lambda.toExponential(0)} · 3-D error ${(pe[1].rmse * 100).toFixed(1)} cm`],
      ["Problem", `${eig.n} unknowns`, `${P.obs.length} observations (${P.obs.length - nin} outliers) · iteration ${runs[1].k}`],
      ["JᵀJ at the true solution", `${small} zero eigenvalue${small === 1 ? "" : "s"}`, `smallest ${small ? "non-zero " : ""}${ev[small].toExponential(1)}, largest ${ev[ev.length - 1].toExponential(1)}`],
      ["LM reconstruction scale", pe[1].scale.toFixed(3) + " × true", gaugeFree ? "free gauge: scale and pose of the whole scene can drift" : "fixed gauge: camera 0 and one coordinate of camera 1 held"]
    ]);
  }
  function init() {
    segInit("slmBaInit", level, v => { level = v; reset(); });
    segInit("slmBaOutl", out, v => { out = v; reset(); });
    segInit("slmBaLoss", loss, v => { loss = v; reset(); });
    segInit("slmBaGauge", gaugeFree, v => { gaugeFree = v; reset(); });
    segInit("slmBaSeed", seed, v => { seed = v; reset(); });
    $("#slmBaStep").addEventListener("click", () => step(1));
    $("#slmBaRun").addEventListener("click", () => step(20));
    $("#slmBaReset").addEventListener("click", reset);
    reset();
  }
  return { init, render };
})();

/* ================= Widget 2: sparsity and Schur-complement counter ================= */
const ScW = (function () {
  const PRESETS = [
    { m: 5, n: 40, k: 5, pc: 6, name: "Shared room: 5 cameras, 40 box corners, every corner in every view" },
    { m: 10, n: 2000, k: 4, pc: 6, name: "Illustrative SLAM local window: 10 keyframes, 2,000 points, 4 views each" },
    { m: 1936, n: 649673, k: 5213733 / 649673, pc: 9, name: "BAL Final problem-1936-649673 (Agarwal et al. 2010): 5,213,733 observations" },
    { m: 13682, n: 4456117, k: 28987644 / 4456117, pc: 9, name: "BAL Final problem-13682-4456117: 28,987,644 observations" }
  ];
  let st = Object.assign({}, PRESETS[2]), preset = 2;
  const toLog = (v, lo, hi) => Math.round(1000 * Math.log(v / lo) / Math.log(hi / lo)), fromLog = (s, lo, hi) => lo * Math.pow(hi / lo, s / 1000);
  const bytes = (b) => b >= 1e15 ? (b / 1e15).toFixed(1) + " PB" : b >= 1e12 ? (b / 1e12).toFixed(1) + " TB" : b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(1) + " MB" : b >= 1e3 ? (b / 1e3).toFixed(1) + " kB" : Math.round(b) + " B";
  const fl = (f) => { const e = Math.floor(Math.log10(Math.max(f, 1))); return e < 4 ? comma(f) : (f / 10 ** e).toFixed(1) + "×10" + String(e).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join(""); };
  function syncInputs() {
    $("#slmScM").value = toLog(st.m, 2, 20000); $("#slmScN").value = toLog(st.n, 10, 1e7); $("#slmScK").value = Math.round(st.k * 10);
    $("#slmScMo").textContent = comma(st.m); $("#slmScNo").textContent = comma(st.n); $("#slmScKo").textContent = st.k.toFixed(2);
  }
  function render() {
    const c = schurCount(st.m, st.n, st.k, st.pc);
    $("#slmScNote").textContent = preset >= 0 ? PRESETS[preset].name : "Custom problem";
    $("#slmScOut").innerHTML = resHTML([
      ["Unknowns", comma(c.N), `${st.pc}·${comma(st.m)} camera + 3·${comma(st.n)} point parameters`],
      ["Observations", comma(c.obs), `${comma(2 * c.obs)} residuals`],
      ["Hessian non-zeros", (100 * c.density < 0.01 ? (100 * c.density).toExponential(1) : (100 * c.density).toFixed(2)) + " %", `${comma(c.nnzFull)} of ${fl(c.N * c.N)} entries`],
      ["Dense solve of H", bytes(c.denseBytes), `${fl(c.denseFlops)} flops (Cholesky, N³/3)`],
      ["Reduced camera system S", comma(c.Nc) + " × " + comma(c.Nc), `${bytes(c.redBytes)} if stored dense`],
      ["Schur route", fl(c.formFlops + c.redFlops + c.backFlops) + " flops", `form S ${fl(c.formFlops)} · factor ${fl(c.redFlops)} · back-substitute ${fl(c.backFlops)}`],
      ["Saving", fl(c.denseFlops / (c.formFlops + c.redFlops + c.backFlops)) + " ×", "fewer flops than the dense solve of H"]
    ]);
    drawPattern();
  }
  /* illustration: 8 cameras, 24 points, each point seen by 3 consecutive cameras */
  function drawPattern() {
    const svg = $("#slmScSvg"); svg.innerHTML = "";
    const mC = 8, nP = 24, cpar = 6, N = cpar * mC + 3 * nP, cell = 2, X0 = 24, Y0 = 18, sz = N * cell;
    const see = (j, i) => { const c0 = Math.floor(j * (mC - 2) / nP); return i >= c0 && i < c0 + 3; };
    const fillA = col("--accent"), fillH = col("--hot"), fillG = col("--good");
    svgEl("rect", { x: X0, y: Y0, width: sz, height: sz, fill: col("--sunk"), stroke: col("--line") }, svg);
    const blk = (r, c, h, w, f) => svgEl("rect", { x: X0 + c * cell, y: Y0 + r * cell, width: w * cell, height: h * cell, fill: f }, svg);
    for (let i = 0; i < mC; i++) blk(i * cpar, i * cpar, cpar, cpar, fillA);
    for (let j = 0; j < nP; j++) { const o = cpar * mC + 3 * j; blk(o, o, 3, 3, fillG); for (let i = 0; i < mC; i++) if (see(j, i)) { blk(i * cpar, o, cpar, 3, fillH); blk(o, i * cpar, 3, cpar, fillH); } }
    const e = Y0 + cpar * mC * cell; svgEl("line", { x1: X0, x2: X0 + sz, y1: e, y2: e, stroke: col("--ink"), "stroke-width": 0.6 }, svg); svgEl("line", { x1: X0 + cpar * mC * cell, x2: X0 + cpar * mC * cell, y1: Y0, y2: Y0 + sz, stroke: col("--ink"), "stroke-width": 0.6 }, svg);
    lab(svg, X0 + 48, Y0 - 5, "cameras", "middle", col("--ink")); lab(svg, X0 + 96 + 72, Y0 - 5, "points", "middle", col("--ink"));
    lab(svg, X0 + 48, Y0 + 52, "U", "middle", col("--ink"), 13); lab(svg, X0 + 96 + 72, Y0 + 52, "W", "middle", col("--ink"), 13); lab(svg, X0 + 48, Y0 + 96 + 76, "Wᵀ", "middle", col("--ink"), 13); lab(svg, X0 + 96 + 72, Y0 + 96 + 76, "V (block-diagonal)", "middle", col("--ink"), 12);
    /* reduced camera system pattern */
    const X1 = X0 + sz + 34, c2 = 10;
    lab(svg, X1 + mC * c2 / 2, Y0 - 5, "S = U − W V⁻¹ Wᵀ", "middle", col("--ink"));
    svgEl("rect", { x: X1, y: Y0, width: mC * c2, height: mC * c2, fill: col("--sunk"), stroke: col("--line") }, svg);
    for (let a = 0; a < mC; a++) for (let b = 0; b < mC; b++) { let share = a === b; for (let j = 0; j < nP && !share; j++) if (see(j, a) && see(j, b)) share = true; if (share) svgEl("rect", { x: X1 + b * c2 + 0.5, y: Y0 + a * c2 + 0.5, width: c2 - 1, height: c2 - 1, fill: fillA }, svg); }
    lab(svg, X1, Y0 + mC * c2 + 16, "8×8 camera blocks:", "start", col("--muted"), 10.5);
    lab(svg, X1, Y0 + mC * c2 + 30, "non-zero where two", "start", col("--muted"), 10.5);
    lab(svg, X1, Y0 + mC * c2 + 44, "cameras share a point", "start", col("--muted"), 10.5);
  }
  function init() {
    segInit("slmScPre", preset, v => { preset = v; st = Object.assign({}, PRESETS[v]); segPc(st.pc); syncInputs(); render(); });
    const segPc = segInit("slmScPc", st.pc, v => { st.pc = v; preset = -1; segPre(-1); render(); });
    const segPre = (v) => $("#slmScPre").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
    $("#slmScM").addEventListener("input", e => { st.m = Math.round(fromLog(+e.target.value, 2, 20000)); preset = -1; segPre(-1); $("#slmScMo").textContent = comma(st.m); render(); });
    $("#slmScN").addEventListener("input", e => { st.n = Math.round(fromLog(+e.target.value, 10, 1e7)); preset = -1; segPre(-1); $("#slmScNo").textContent = comma(st.n); render(); });
    $("#slmScK").addEventListener("input", e => { st.k = +e.target.value / 10; preset = -1; segPre(-1); $("#slmScKo").textContent = st.k.toFixed(2); render(); });
    syncInputs(); render();
  }
  return { init, render };
})();

/* ================= Widget 3: loop closure on a 2-D pose graph ================= */
const PgW = (function () {
  const HEADS = [0, 0.5, 1, 2];
  let mono = 0, head = 2, sim = 0, loop = true, seed = 1, summary = null, drift = null;
  function solve(P) { return PGcore.optimize(P, loop, sim === 1, 8); }
  function render() {
    const P = PGcore.makeProblem(seed, HEADS[head], mono === 1), r = solve(P), withS = mono === 1;
    const aDR = PGcore.ate2(P.dr, P.gt, withS), aOpt = PGcore.ate2(r.X, P.gt, withS);
    const svg = $("#slmPgMap"); svg.innerHTML = "";
    const all = P.gt.concat(P.dr, r.X), xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, y0 = Math.min(...ys) - 1, y1 = Math.max(...ys) + 1, sc = Math.min(300 / (x1 - x0), 230 / (y1 - y0));
    const X = (x) => 20 + (x - x0) * sc + (300 - (x1 - x0) * sc) / 2, Y = (y) => 244 - (y - y0) * sc - (230 - (y1 - y0) * sc) / 2;
    const tr = (arr) => arr.map(p => [X(p[0]), Y(p[1])]);
    svgEl("path", { d: pathOf(tr(P.gt)) + "Z", fill: "none", stroke: col("--muted"), "stroke-dasharray": "4 4", "stroke-width": 1.5 }, svg);
    svgEl("path", { d: pathOf(tr(P.dr)), fill: "none", stroke: col("--hot"), "stroke-width": 1.8 }, svg);
    svgEl("path", { d: pathOf(tr(r.X)), fill: "none", stroke: col("--accent"), "stroke-width": 2.2 }, svg);
    tr(r.X).forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: 1.8, fill: col("--accent") }, svg));
    if (loop) { const a = r.X[PGcore.N - 1], b = r.X[0]; svgEl("line", { x1: X(a[0]), y1: Y(a[1]), x2: X(b[0]), y2: Y(b[1]), stroke: col("--good"), "stroke-width": 3 }, svg); }
    svgEl("circle", { cx: X(P.gt[0][0]), cy: Y(P.gt[0][1]), r: 4, fill: col("--ink") }, svg);
    lab(svg, 24, 22, "- - truth", "start", col("--muted")); lab(svg, 24, 36, "— dead reckoning", "start", col("--hot")); lab(svg, 24, 50, "— optimized graph", "start", col("--accent"));
    if (loop) lab(svg, 24, 64, "▬ loop edge", "start", col("--good"));
    const gap = Math.hypot(P.dr[PGcore.N - 1][0] - P.gt[PGcore.N - 1][0], P.dr[PGcore.N - 1][1] - P.gt[PGcore.N - 1][1]);
    $("#slmPgOut").innerHTML = resHTML([
      ["Dead reckoning", aDR.rmse.toFixed(2) + " m", `ATE after ${withS ? "Sim(2)" : "SE(2)"} alignment · end ${gap.toFixed(2)} m from the truth`],
      [`${sim ? "Sim(2)" : "SE(2)"} graph${loop ? "" : ", no loop"}`, aOpt.rmse.toFixed(2) + " m", `ATE · cost ${r.costs[0].toFixed(0)} → ${r.costs[r.costs.length - 1].toFixed(1)} in ${r.costs.length - 1} Gauss–Newton step${r.costs.length === 2 ? "" : "s"}`],
      ["Odometry", mono ? "monocular" : "wheel or stereo", mono ? `scale shrinks to ${P.sig[PGcore.N - 1].toFixed(2)} × by the last pose` : "metric steps, no scale drift"]
    ]);
    $("#slmPgSum").innerHTML = summary ? summary : "";
  }
  function runSeeds() {
    const med = (a) => { const b = a.slice().sort((x, y) => x - y); return (b[4] + b[5]) / 2; };
    const d = [], s2 = [], s3 = [], withS = mono === 1;
    for (let s = 1; s <= 10; s++) { const P = PGcore.makeProblem(s, HEADS[head], mono === 1); d.push(PGcore.ate2(P.dr, P.gt, withS).rmse); s2.push(PGcore.ate2(PGcore.optimize(P, true, false, 8).X, P.gt, withS).rmse); s3.push(PGcore.ate2(PGcore.optimize(P, true, true, 8).X, P.gt, withS).rmse); }
    const f = (a) => `${med(a).toFixed(2)} m (${Math.min(...a).toFixed(2)}–${Math.max(...a).toFixed(2)})`;
    summary = `Seeds 1–10, ${mono ? "monocular" : "metric"} odometry, ${HEADS[head]}° heading noise, loop edge on. Median ATE: dead reckoning ${f(d)} · SE(2) graph ${f(s2)} · Sim(2) graph ${f(s3)}.`;
    render();
  }
  function renderDrift() {
    if (!drift) drift = PGcore.driftCurves(400, 100, 9);
    const svg = $("#slmPgDrift"); svg.innerHTML = "";
    const X0 = 50, Y0 = 12, W = 270, H = 150, lx = (k) => X0 + W * Math.log10(k) / 2, ly = (v) => Y0 + H * (1 - (Math.log10(v) + 2) / 3.2);
    axisFrame(svg, X0, Y0, W, H);
    [1, 10, 100].forEach(k => lab(svg, lx(k), Y0 + H + 14, String(k), "middle"));
    [0.01, 0.1, 1, 10].forEach(v => { const y = ly(v); svgEl("line", { x1: X0, x2: X0 + W, y1: y, y2: y, stroke: col("--line"), "stroke-dasharray": "2 3" }, svg); lab(svg, X0 - 5, y + 4, v + " m", "end"); });
    lab(svg, X0 + W / 2, Y0 + H + 28, "steps of 1 m (log)", "middle");
    [[drift.tr, "--accent", "2 cm step noise: ∝ √n"], [drift.hd, "--hot", "1° heading noise: ∝ n^1.5"]].forEach(([a, c, name], i) => {
      const pts = []; for (let k = 1; k <= 100; k++) pts.push([lx(k), ly(a[k])]);
      svgEl("path", { d: pathOf(pts), fill: "none", stroke: col(c), "stroke-width": 2 }, svg);
      lab(svg, X0 + 8, Y0 + 16 + 14 * i, name, "start", col(c));
    });
  }
  function init() {
    segInit("slmPgMono", mono, v => { mono = v; summary = null; render(); });
    segInit("slmPgHead", head, v => { head = v; summary = null; render(); });
    segInit("slmPgSim", sim, v => { sim = v; render(); });
    segInit("slmPgSeed", seed, v => { seed = v; render(); });
    $("#slmPgLoop").checked = loop;
    $("#slmPgLoop").addEventListener("change", e => { loop = e.target.checked; render(); });
    $("#slmPgRun").addEventListener("click", runSeeds);
    render(); renderDrift();
  }
  return { init, render: () => { render(); renderDrift(); } };
})();

/* ================= Widget 4: trajectory error with SE(3) and Sim(3) alignment ================= */
const AtW = (function () {
  const SCALES = [0.4, 1, 2.5], DRIFTS = [0, 0.1, 0.3], NOISE = [0, 1, 3];
  let si = 2, di = 0, ni = 1, al = 1, seed = 1;
  function render() {
    const { gt, est } = TEcore.estimate(seed, SCALES[si], DRIFTS[di], NOISE[ni]);
    const mode = ["none", "se3", "sim3"][al], r = ate(est, gt, mode), rs = ate(est, gt, "se3"), rm = ate(est, gt, "sim3");
    const shown = est.map(p => applySim(r.T, p));
    const svg = $("#slmAtSvg"); svg.innerHTML = "";
    const pts = gt.concat(shown), xs = pts.map(p => p[0]), zs = pts.map(p => p[2]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), sc = Math.min(300 / (x1 - x0 + 1), 230 / (z1 - z0 + 1));
    const X = (x) => 170 + (x - (x0 + x1) / 2) * sc, Z = (z) => 130 - (z - (z0 + z1) / 2) * sc;
    for (let k = 0; k < gt.length; k += 10) svgEl("line", { x1: X(gt[k][0]), y1: Z(gt[k][2]), x2: X(shown[k][0]), y2: Z(shown[k][2]), stroke: col("--bad"), "stroke-width": 1 }, svg);
    svgEl("path", { d: pathOf(gt.map(p => [X(p[0]), Z(p[2])])) + "Z", fill: "none", stroke: col("--muted"), "stroke-width": 2, "stroke-dasharray": "5 4" }, svg);
    svgEl("path", { d: pathOf(shown.map(p => [X(p[0]), Z(p[2])])), fill: "none", stroke: col("--accent"), "stroke-width": 2 }, svg);
    ROOM.boxes.forEach(b => svgEl("rect", { x: X(b.x - b.w / 2), y: Z(b.z + b.d / 2), width: b.w * sc, height: b.d * sc, fill: col(b.c), "fill-opacity": 0.25, stroke: col(b.c) }, svg));
    lab(svg, 12, 18, "- - truth (walk around the room)", "start", col("--muted")); lab(svg, 12, 32, "— estimate after " + ["no", "SE(3)", "Sim(3)"][al] + " alignment", "start", col("--accent")); lab(svg, 12, 46, "| error every 10th pose", "start", col("--bad"));
    $("#slmAtOut").innerHTML = resHTML([
      ["ATE (RMSE)", r.rmse < 10 ? r.rmse.toFixed(3) + " m" : r.rmse.toFixed(1) + " m", `max ${r.max.toFixed(2)} m over ${gt.length} poses`],
      ["SE(3) alignment", rs.rmse.toFixed(3) + " m", "rotation and translation only"],
      ["Sim(3) alignment", rm.rmse.toFixed(3) + " m", `recovered scale ${rm.T.s.toFixed(3)} (true ${(1 / SCALES[si]).toFixed(3)})`]
    ]);
  }
  function init() {
    segInit("slmAtScale", si, v => { si = v; render(); });
    segInit("slmAtDrift", di, v => { di = v; render(); });
    segInit("slmAtNoise", ni, v => { ni = v; render(); });
    segInit("slmAtAlign", al, v => { al = v; render(); });
    segInit("slmAtSeed", seed, v => { seed = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= static diagram: the incremental SfM pipeline ================= */
const Flow = {
  render() {
    const svg = $("#slmFlow"); if (!svg) return; svg.innerHTML = "";
    const box = (x, y, w, h, l1, l2, c) => {
      svgEl("rect", { x, y, width: w, height: h, rx: 8, fill: col(c + "-soft"), stroke: col(c) }, svg);
      lab(svg, x + w / 2, y + (l2 ? 19 : 26), l1, "middle", col("--ink"), 11.5);
      if (l2) lab(svg, x + w / 2, y + 35, l2, "middle", col("--muted"), 10.5);
    };
    const arrow = (x1, y1, x2, y2, c) => {
      svgEl("line", { x1, y1, x2, y2, stroke: col(c || "--muted"), "stroke-width": 1.6 }, svg);
      const a = Math.atan2(y2 - y1, x2 - x1), L = 7;
      svgEl("path", { d: `M${x2} ${y2}L${x2 - L * Math.cos(a - 0.4)} ${y2 - L * Math.sin(a - 0.4)}L${x2 - L * Math.cos(a + 0.4)} ${y2 - L * Math.sin(a + 0.4)}Z`, fill: col(c || "--muted") }, svg);
    };
    lab(svg, 85, 16, "Correspondence search", "middle", col("--ink"), 12);
    lab(svg, 261, 16, "Incremental reconstruction", "middle", col("--ink"), 12);
    const L = [["Images", "unordered, any camera"], ["Features + matching", "[8.5, 15.1]"], ["Geometric verification", "F/E/H + RANSAC [15.1]"], ["View graph + tracks", "pairs, inlier counts"]];
    L.forEach((t, k) => { box(8, 28 + 88 * k, 155, 46, t[0], t[1], "--accent"); if (k) arrow(85, 28 + 88 * k - 42, 85, 28 + 88 * k - 2); });
    const R = [["Initial pair", "5-point solver [15.1]"], ["Register next image", "PnP + RANSAC [15.1]"], ["Triangulate new points", "angle check"], ["Bundle adjustment", "local, then global"], ["Filter, re-triangulate", "reprojection error"]];
    R.forEach((t, k) => { box(186, 28 + 72 * k, 150, 46, t[0], t[1], k === 3 ? "--good" : "--hot"); if (k) arrow(261, 28 + 72 * k - 26, 261, 28 + 72 * k - 2); });
    arrow(163, 51 + 88 * 3, 186, 51, "--muted");
    svgEl("path", { d: `M336 ${28 + 72 * 4 + 23}C 358 ${28 + 72 * 4 + 23} 358 ${28 + 72 + 23} 344 ${28 + 72 + 23}`, fill: "none", stroke: col("--hot"), "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
    arrow(346, 28 + 72 + 23, 337, 28 + 72 + 23, "--hot");
    lab(svg, 261, 392, "repeat until no image can be added", "middle", col("--hot"), 11);
  }
};

/* ================= flashcards ================= */
const CARDS = [
  ["What does bundle adjustment minimize, and why that quantity?", "The sum of (robust) squared reprojection errors over all observations, jointly over cameras and points. Under Gaussian pixel noise it is maximum likelihood: the measurements are pixels."],
  ["Incremental SfM loop, in order", "Initial pair (5-point + triangulate) → register next image by PnP + RANSAC → triangulate new points → bundle adjustment (local, periodically global) → filter outliers, re-triangulate → repeat."],
  ["Gauss–Newton vs Levenberg–Marquardt", "GN solves JᵀJ δ = −Jᵀr and always steps; fast near the solution, can diverge far away. LM solves (JᵀJ + λ diag JᵀJ) δ = −Jᵀr, accepts only cost-reducing steps, raises λ otherwise: a trust region."],
  ["Robust losses in BA", "IRLS weights w = ρ′(‖r‖²). Huber: convex, caps an outlier's pull. Cauchy: redescending, rejects outliers fully but is non-convex, so use it from a good start."],
  ["Gauge freedom of monocular BA", "7: rotation (3), translation (3), scale (1). JᵀJ has a 7-D null space. Fix by holding one camera and one distance, priors, or inner constraints. Stereo: 6. Visual-inertial: 4 (position, yaw)."],
  ["Schur complement in BA", "Order points last; V is block-diagonal (3×3 per point). Solve S δc = bc − W V⁻¹ bp with S = U − W V⁻¹ Wᵀ (cameras only), then back-substitute each point."],
  ["When does the reduced camera system get dense, and what then?", "When many cameras share points (Internet collections). Use conjugate gradients on S without forming it, with a block-Jacobi preconditioner (Agarwal et al. 2010); COLMAP switches to PCG beyond a few hundred cameras."],
  ["Global SfM in three steps", "Rotation averaging → positions (translation averaging, or GLOMAP's joint camera-and-point global positioning) → one global BA. Translation directions fail on collinear motion."],
  ["Why keyframe BA beat EKF SLAM", "Filters linearize once and densify when marginalizing old poses (cost grows with points²). BA keeps measurements, relinearizes, stays sparse; more points per keyframe help more than more frames (Strasdat et al.)."],
  ["Drift growth", "Position noise: error ∝ √n. Heading noise: error ∝ n^{3/2} (Var = σθ² n(n+1)(2n+1)/6 per unit step²). A loop closure on a pose graph spreads the error; in 1-D it cuts RMS by √(1/3)."],
  ["Why Sim(3) for monocular loop closure", "Scale is a gauge freedom of a single camera, so it drifts. SE(3) cannot undo a shrunken map; Sim(3) gives each keyframe a scale and the loop edge carries the measured scale change."],
  ["ATE vs RPE, and the alignment rule", "ATE: RMS position error after one least-squares alignment (global consistency). RPE: error of relative motion over Δ (local drift). Align monocular with Sim(3), stereo/RGB-D/VIO with SE(3); report failures."]
];

/* ================= quiz ================= */
const QS = [
  { id: "baobj", type: "single", diff: 1,
    stem: "<p>What does bundle adjustment minimize?</p>",
    options: [
      ["The sum of squared distances between triangulated points and their true 3-D positions", "The true 3-D positions are unknown; nothing measures them. Bundle adjustment works only with what is observed: pixels."],
      ["The sum of (robust) squared differences between observed pixels and the projections of the estimated points through the estimated cameras, over all cameras and points jointly", "Correct. This is reprojection error, minimized jointly over all poses and points; with Gaussian pixel noise it is maximum likelihood."],
      ["The algebraic error of the eight-point algorithm summed over all image pairs", "That is a linear initialization for one pair (15.1). It has no physical unit and is not what bundle adjustment refines."],
      ["The photometric difference between each image and its neighbours warped by the estimated depth", "That is the objective of direct methods such as DSO, not of classical bundle adjustment on keypoints."]
    ], correct: [1],
    explain: "<p>Bundle adjustment adjusts the bundles of rays from every camera until they meet at the points: the measured quantity is a pixel, so the error is measured in pixels.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the steps of incremental SfM in order (after correspondence search).</p>",
    items: ["Pick an initial pair, estimate relative pose with the five-point solver and triangulate", "Register the next image by PnP with RANSAC against existing 3-D points", "Triangulate the new image's matches that are not yet points", "Run bundle adjustment on the affected cameras and points", "Filter observations with large reprojection error and re-triangulate"],
    start: [3, 1, 4, 0, 2],
    explain: "<p>Seed the model, add a camera against the model's points (which fixes its scale), add points, refine everything, clean up, and loop back to registration. COLMAP repeats bundle adjustment, re-triangulation and filtering until nothing changes.</p>" },
  { id: "gauge", type: "numeric", diff: 2,
    stem: "<p>Bundle adjustment with calibrated cameras, monocular images and no other sensors. How many dimensions does the null space of JᵀJ have (the gauge freedom)?</p>",
    answer: 7, tol: 0, unit: "",
    mistakes: { "6": "That is a rigid transform: rotation and translation. A monocular reconstruction can also be scaled without changing any image, which adds one more.", "3": "Rotation alone (or translation alone) misses the other freedoms.", "4": "4 is what remains with an IMU (position and yaw), not with vision alone." },
    explain: "<p>Any similarity transform of the world, with cameras transformed accordingly, leaves every projection unchanged: 3 rotation + 3 translation + 1 scale = 7. The lesson's widget finds exactly 7 eigenvalues of JᵀJ below 10⁻¹⁰ on the shared room.</p>" },
  { id: "schur", type: "numeric", diff: 2,
    stem: "<p>BAL's largest problem has 13,682 cameras with 9 parameters each (rotation, translation, focal length, two distortion terms) and 4,456,117 points. How many unknowns does the reduced camera system (after the Schur complement eliminates the points) have?</p>",
    answer: 123138, tol: 0, unit: "unknowns",
    mistakes: { "13491489": "That is the full system, cameras plus points. The Schur complement eliminates the 3 × 4,456,117 point unknowns.", "82092": "That uses 6 parameters per camera; these cameras also have a focal length and two distortion coefficients.", "13368351": "That is the number of point unknowns, the part that is eliminated." },
    explain: "<p>9 × 13,682 = 123,138. The full system would have 13,491,489 unknowns and a dense matrix of about 1.46 PB; the reduced one would be 121 GB if stored dense, which is why such problems use conjugate gradients without forming it.</p>" },
  { id: "elim", type: "single", diff: 2,
    stem: "<p>Why does the Schur complement eliminate the points rather than the cameras?</p>",
    options: [
      ["Cameras have more parameters each, so they are harder to invert", "A camera block is larger (6–9 versus 3), but that is not the reason; the structure of the coupling is."],
      ["Points are far more numerous and never share a residual with each other, so their block is block-diagonal and is inverted point by point; what remains is a system the size of the cameras", "Correct. Both facts matter: the eliminated block must be cheap to invert (block-diagonal), and the remaining system must be small."],
      ["Eliminating cameras would remove the gauge freedom, which must be kept", "The gauge has nothing to do with which block is eliminated; it is fixed separately."],
      ["Points are more accurate than cameras, so they can be solved afterwards", "Accuracy plays no role; it is an exact algebraic elimination."]
    ], correct: [1],
    explain: "<p>Each residual involves one camera and one point, so V (points) is block-diagonal while cameras couple through shared points. Eliminating V costs only n tiny inversions and leaves a camera-sized system S = U − W V⁻¹ Wᵀ.</p>" },
  { id: "lm", type: "multi", diff: 2,
    stem: "<p>Which statements about Levenberg–Marquardt in bundle adjustment are true? Select all that apply.</p>",
    options: [
      ["As λ → 0 its step becomes the Gauss–Newton step", "True: the damping term vanishes."],
      ["As λ grows, its step becomes shorter and turns towards the (scaled) negative gradient", "True: (H + λD)δ = −g tends to δ ≈ −(λD)⁻¹g."],
      ["It accepts a step only if the real cost decreases, otherwise it raises λ and retries", "True: this check is what makes it robust to a poor linearization."],
      ["Because of the damping it converges to the global minimum from any start", "False. It is still local optimization; a bad initialization can end in a wrong local minimum (the widget's Cauchy runs from the large start)."],
      ["With a free gauge its normal equations are still solvable, but the solution can drift along the gauge directions", "True: λ·diag(H) makes the matrix positive definite; the widget shows the scene's scale wandering to 1.009–1.025."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>LM is a trust-region version of Gauss–Newton: it interpolates between a Gauss–Newton step and a short gradient step and checks the true cost. It is more robust than Gauss–Newton, not global.</p>" },
  { id: "cauchy", type: "single", diff: 3,
    stem: "<p>A bundle adjustment with 10% outliers uses the Cauchy loss. From a good initialization it converges to about 1 px; from a poor one, on some runs, it converges to 10+ px with many inliers down-weighted. What is the best explanation and fix?</p>",
    options: [
      ["Cauchy's influence function redescends, so the cost is non-convex; from a poor start, true inliers with large residuals get treated as outliers. Start with L2 or Huber (convex) and switch to Cauchy near convergence", "Correct. This is the standard schedule; COLMAP uses Cauchy in local bundle adjustments, which start from good poses."],
      ["The Cauchy scale is too large; set it to 0.1 px so that outliers are ignored sooner", "A tiny scale makes even inliers look like outliers and makes the non-convexity worse."],
      ["Gauss–Newton cannot handle robust losses; only gradient descent can", "Robust losses are handled by IRLS weights inside Gauss–Newton or LM; that is how every solver does it."],
      ["Outliers must be removed before bundle adjustment; robust losses never work", "Robust losses work well from a good start (the widget's small-start runs end at 1.0–1.2 px on four of five seeds); they are not a substitute for initialization."]
    ], correct: [0],
    explain: "<p>Huber's pull is capped but never zero (convex); Cauchy's pull falls to zero for large residuals (redescending), which rejects outliers fully but creates local minima.</p>" },
  { id: "monodrift", type: "single", diff: 1,
    stem: "<p>Why does monocular SLAM need Sim(3), not SE(3), to close loops?</p>",
    options: [
      ["Because a monocular camera has no rotation sensor", "Rotation is observed well by vision; the missing quantity is scale."],
      ["Because scale is unobservable from one camera, it drifts along the trajectory like position does; correcting a shrunken map needs a scale per keyframe, which SE(3) does not have", "Correct. Strasdat et al. (2010) showed SE(3) corrections leave the trajectory distorted, while Sim(3) removes the scale drift."],
      ["Because Sim(3) is faster to optimize than SE(3)", "It has one more parameter per pose, so it is slightly larger, not faster."],
      ["Because ORB features are not scale-invariant", "ORB has a scale pyramid, and feature scale invariance is unrelated to the map's metric scale."]
    ], correct: [1],
    explain: "<p>With a single camera, scale is a gauge freedom: it is set arbitrarily at the start and propagated, with noise, through triangulation. Sequential edges carry unit relative scale; the loop edge carries the measured scale change.</p>" },
  { id: "drift", type: "numeric", diff: 3,
    stem: "<p>Dead reckoning with heading noise only: after 10 steps the RMS position error is 0.34 m. Using the leading-order growth law for heading noise, what is it after 40 steps (in metres)?</p>",
    answer: 2.72, tol: 0.25, unit: "m",
    mistakes: { "0.68": "That is √n growth (×2), the law for independent position noise. A heading error rotates every later step, so error grows faster.", "1.36": "That is linear growth (×4). Heading errors accumulate into a random walk in heading, which then integrates into position: n^{3/2}.", "5.44": "That is n² growth (×16), too fast for a random-walk heading error." },
    explain: "<p>Var ∝ Σm² ≈ n³/3, so RMS ∝ n^{3/2}: 0.34 × 4^{1.5} = 0.34 × 8 = 2.72 m. The exact sum n(n+1)(2n+1)/6 gives a ratio of 7.58 and 2.58 m; both are inside the tolerance.</p>" },
  { id: "atecode", type: "code", diff: 2,
    stem: "<p>A colleague evaluates a monocular SLAM system on TUM RGB-D with this code and reports an ATE of 1.9 m, while the paper reports 0.03 m. What is the most likely bug?</p><pre><code>T = umeyama(est_xyz, gt_xyz, with_scale=False)\naligned = T.apply(est_xyz)\nate = sqrt(mean(sum((aligned - gt_xyz)**2, axis=1)))</code></pre>",
    options: [
      ["The trajectories must be aligned with scale for a monocular system (with_scale=True, Sim(3)); its scale is arbitrary, so a rigid alignment leaves a large error", "Correct. The widget shows the same effect: at scale 2.5 ×, SE(3) leaves 7.5 m and Sim(3) 0.018 m."],
      ["ATE should use the median, not the mean", "ATE is defined as an RMSE (Sturm et al.); the median would not explain a 60× difference."],
      ["Umeyama cannot be used for trajectories; Horn's method must be used", "Horn's and Umeyama's methods give the same rigid alignment; Umeyama additionally estimates scale."],
      ["The ground truth should be aligned to the estimate, not the other way round", "Direction changes the units of the error but not a 60× gap; the missing scale does."]
    ], correct: [0],
    explain: "<p>Monocular results are scored after Sim(3) alignment (MASt3R-SLAM's and ORB-SLAM3's tables say so). The flip side: such numbers are not comparable with SE(3)-aligned stereo or inertial results.</p>" },
  { id: "imu", type: "multi", diff: 3,
    stem: "<p>Adding an IMU to a monocular camera makes which quantities observable (given enough motion)? Select all that apply.</p>",
    options: [
      ["Metric scale", "Observable: the accelerometer measures metric acceleration, which must match the visual trajectory's second derivative."],
      ["Roll and pitch (the direction of gravity)", "Observable: averaged accelerometer readings point opposite to gravity in the device frame."],
      ["Yaw (rotation about gravity)", "Not observable: rotating the world about the gravity axis changes no image and no IMU reading."],
      ["Absolute position", "Not observable: translating the whole world changes nothing either."]
    ], correct: [0, 1],
    explain: "<p>Of the 7 monocular gauge freedoms, 4 remain (x, y, z, yaw). That is why VINS-Mono's loop closure optimizes a 4-DoF pose graph. Constant-velocity motion leaves scale unobserved, so initialization needs acceleration.</p>" },
  { id: "orb3", type: "single", diff: 2,
    stem: "<p>ORB-SLAM3's Table II reports average EuRoC ATE of 0.041 m for monocular and 0.084 m for stereo. What is the right conclusion?</p>",
    options: [
      ["A single camera is twice as accurate as a stereo pair", "The numbers are not comparable, so this conclusion does not follow."],
      ["The two are not directly comparable: the monocular results are aligned with Sim(3) (a free scale per sequence) and its average excludes a failed sequence, while stereo is aligned with SE(3)", "Correct. Ask for the alignment and the failure count before comparing trajectory numbers."],
      ["Stereo matching on EuRoC is broken", "Nothing in the table supports this; stereo is simply scored without a scale correction."],
      ["EuRoC ground truth is only accurate to 10 cm, so the difference is noise", "EuRoC's ground truth comes from a Vicon system and a laser tracker; the difference is in the evaluation protocol."]
    ], correct: [1],
    explain: "<p>Sim(3) alignment can only lower ATE relative to SE(3), and averaging over successful runs hides failures. The inertial modes, aligned rigidly, are the honest comparison: 0.043 m mono-inertial and 0.035 m stereo-inertial.</p>" },
  { id: "dba", type: "single", diff: 3,
    stem: "<p>DROID-SLAM's dense bundle adjustment layer updates camera poses and a per-pixel inverse depth for every frame: hundreds of thousands of depth unknowns. Why is each iteration still fast?</p>",
    options: [
      ["Each residual depends on a single depth value, so the depth block of the Hessian is diagonal; the Schur complement eliminates all depths cheaply and leaves a small system over poses", "Correct. It is the same structure as classical bundle adjustment, with a per-pixel depth playing the role of a 3-D point."],
      ["It solves for depths with a neural network and only optimizes poses", "The update operator predicts flow corrections and confidences; depths are still solved inside the BA layer."],
      ["It uses only 8 keypoints per frame", "It is dense: every pixel of the (downsampled) frame has a depth."],
      ["It skips the Gauss–Newton step and uses gradient descent", "It solves a Gauss–Newton system, with damping on the depth block."]
    ], correct: [0],
    explain: "<p>Diagonal depth block → invert elementwise → Schur complement over poses → back-substitute depths. The pose system is small because only a window of keyframes is optimized.</p>" },
  { id: "loc", type: "single", diff: 1,
    stem: "<p>A phone must find its exact 6-DoF pose in a mapped city. Which pipeline does lesson 15.2 describe?</p>",
    options: [
      ["Run full SfM again on the new photo together with all map images", "Far too slow; the map is already built and only one pose is unknown."],
      ["Retrieve the most similar map images with a global descriptor, match local features to their 3-D points, and solve PnP with RANSAC", "Correct. Coarse to fine (hloc): retrieval narrows the city to a few places, 2-D–3-D matches give the pose."],
      ["Use GPS alone", "GPS gives metres of error and no orientation; ARCore's documentation describes VPS as more accurate than GPS alone."],
      ["Estimate an essential matrix between the photo and the nearest map image", "That gives relative pose only up to scale; matching to the map's 3-D points gives a metric absolute pose via PnP."]
    ], correct: [1],
    explain: "<p>This is 8.5's promise kept: retrieval finds the place, local features and PnP find the pose. Retrieval first keeps matching cheap and unambiguous.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oescale", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A monocular SLAM system maps a long outdoor loop. When it returns to the start, it recognizes the place, but after loop closure the trajectory looks bent and the far side of the loop is too small. Explain what happened and how to fix it.",
    model: "<p>A single camera cannot observe metric scale; scale is a gauge freedom fixed arbitrarily at initialization and propagated from keyframe to keyframe through triangulated points. Each propagation adds noise, so scale drifts like position and rotation do; Strasdat et al. found a scale change of about 1 : 0.37 on a 6,000-frame outdoor loop. At loop closure, the system estimated a rigid SE(3) correction and distributed it over an SE(3) pose graph. A rigid correction can move and rotate the end of the loop onto its start but cannot make a shrunken part of the map larger, so the optimizer bends edges to compromise: the bent, partly shrunken loop. The fix is to estimate the loop transformation as Sim(3), including the scale change measured from matched 3-D points on both sides, and optimize a Sim(3) pose graph where every keyframe has its own scale; sequential edges carry unit relative scale and the loop edge carries the measured ratio. Then run bundle adjustment. In the lesson's 2-D version, a Sim(2) graph cuts median ATE from 0.90 m (SE(2)) to 0.13 m. Long term, add a sensor that makes scale observable: stereo, depth, wheel odometry or an IMU, after which SE(3) is the right group.</p>",
    must: ["Scale is unobservable for a single camera and drifts", "An SE(3) correction cannot remove scale drift, so the error is pushed into distortion", "Fix: Sim(3) loop transform and Sim(3) pose graph, then BA"],
    nice: ["Sequential edges unit scale, loop edge with the measured scale ratio (from matched 3-D points)"],
    senior: ["Adds the sensor-level fix (stereo, IMU, wheels) and says SE(3) is then correct; mentions evaluating with Sim(3) alignment for monocular"],
    flags: ["Blames the place recognizer or the feature detector", "Says more keyframes or more BA iterations would fix it"],
    follow: ["How is the scale change at the loop estimated?", "With an IMU, which degrees of freedom remain in the loop-closure pose graph?", "What would an RPE plot of this trajectory look like before the loop?"] },
  { id: "oeschur", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the reduced camera system of bundle adjustment and estimate its cost for 2,000 cameras with 6 parameters, 1 million points, each seen in 5 images. When would you not factor it directly?",
    model: "<p>Order unknowns as cameras then points. Each residual depends on one camera and one point, so H = JᵀJ = [[U, W], [Wᵀ, V]] with U block-diagonal (6×6 per camera), V block-diagonal (3×3 per point) and W non-zero where a camera sees a point. From the second block row, δp = V⁻¹(bp − Wᵀδc). Substituting into the first: (U − W V⁻¹ Wᵀ) δc = bc − W V⁻¹ bp. S = U − W V⁻¹ Wᵀ is 12,000 × 12,000 here; its block (a, b) is non-zero when cameras a and b share a point. Cost: inverting V is 10⁶ tiny inversions; forming S is about Σ 2(6k)²·3 = 10⁶ · 2 · 900 · 3 ≈ 5.4 × 10⁹ flops; dense Cholesky of S is 12,000³/3 ≈ 5.8 × 10¹¹ flops and 1.15 GB in doubles; back-substitution is linear in the 5 million observations. The full system would have 3,012,000 unknowns, a 72.6 TB dense matrix. I would not factor S directly when it is large and dense, typically many thousands of cameras sharing points (Internet collections): then use conjugate gradients on S without forming it, computing Sv = Uv − W(V⁻¹(Wᵀv)) per iteration with a block-Jacobi preconditioner, as Agarwal et al. did and as COLMAP does beyond a few hundred cameras. For sequential data S is banded and sparse Cholesky is efficient.</p>",
    must: ["Block structure from one camera and one point per residual", "Correct elimination formula S = U − W V⁻¹ Wᵀ and back-substitution", "Cost of factoring S scales with cameras, not points"],
    nice: ["Numerical estimate for the given sizes (12,000 unknowns, ~10¹¹–10¹² flops, ~1 GB)"],
    senior: ["Knows when to switch to iterative Schur/PCG, why S fills in, and that S is positive definite if H is"],
    flags: ["Eliminates cameras instead of points", "Claims S stays block-diagonal"],
    follow: ["What is the sparsity of S for a video sequence?", "How does the gauge freedom show up in S?", "How does marginalization in a sliding-window VIO relate to this?"] },
  { id: "oedebug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your incremental SfM on 800 photos of a building converges, but the final reprojection error is 6 px (your detector's noise is about 0.7 px), and the model shows a duplicated facade. How do you investigate?",
    model: "<p>A converged error far above the keypoint noise means the model does not explain the data: outliers, a wrong camera model or a wrong structure. I would first look at the distribution of residuals per observation, per image and per track rather than the mean: a heavy tail points to outliers, a few bad images to wrong registrations or wrong intrinsics, a radial pattern within images to unmodelled lens distortion. The duplicated facade suggests symmetric or repeated structure: some image pairs passed geometric verification with consistent but wrong matches, and part of the model was registered onto the wrong copy. Checks: cycle consistency of relative rotations in the view graph around the building; images whose matches concentrate on the repeated element; tracks that link the two copies. Fixes: remove the suspect pairs and re-run, require more distinctive context (background, GPS or time priors), use the Cauchy loss in local BAs from good poses and filter large residuals, and verify intrinsics (shared camera model if the photos come from one camera, a distortion model if the residual pattern is radial). Finally confirm that the error drops to about the detector noise, slightly below it because BA absorbs some degrees of freedom.</p>",
    must: ["Residual far above detector noise means model or data problem", "Duplicated structure: repeated or symmetric elements passing pairwise verification", "Look at residual distributions per image and track, not only the mean"],
    nice: ["Cycle consistency in the view graph; priors to break symmetry"],
    senior: ["Distinguishes outliers, intrinsics and distortion by residual patterns, and knows the expected floor is slightly below the noise"],
    flags: ["Raises the RANSAC threshold to get more inliers", "Accepts 6 px as normal"],
    follow: ["How would you detect a wrong focal length from residuals?", "What does COLMAP's verification label as panoramic or planar, and why does it matter?"] },
  { id: "oesys", code: "S", label: "System design", diff: 3,
    prompt: "Design the localization system for a fleet of sidewalk delivery robots in a city: they must know their pose to about 10 cm along routes that change with seasons and construction.",
    model: "<p>Split it into a map built offline and localization online. Map: drive each route with a mapping rig (stereo cameras, IMU, wheel odometry, GNSS), run SfM or offline SLAM with loop closures and bundle adjustment, anchor the result to the world with GNSS priors, and store keyframe images, global descriptors, local features and their 3-D points per area. Online: on each robot, visual-inertial odometry with wheel speed gives smooth metric relative motion at high rate (good RPE; IMU makes scale and gravity observable, wheels help when vision is poor). Every few seconds, or when uncertainty grows, localize against the map: retrieve candidate keyframes with a global descriptor using the current pose as a prior, match local features, PnP with RANSAC, and fuse the absolute pose into the odometry as a constraint (a pose-graph or filter update), rejecting results with few inliers. Appearance change is the main risk: keep multiple map sessions per area (day, night, seasons), use learned features robust to lighting, update the map from robots' own observations with quality checks, and flag areas where localization recall drops. Evaluate with ATE and RPE against surveyed ground truth per condition and per area, recall at 10 cm / 1°, and failure rate, never one average. Fall back to GNSS plus odometry and slow down when localization fails.</p>",
    must: ["Offline map (SfM/SLAM + BA, anchored) and online localization (retrieve, match, PnP-RANSAC)", "Local odometry (VIO + wheels) fused with absolute map fixes", "Appearance change handled (multiple sessions, robust features, map updates)"],
    nice: ["Evaluation per condition with ATE, RPE, recall at thresholds, failure rate"],
    senior: ["Observability and sensor fusion reasoning, verification and safe fallback when localization fails"],
    flags: ["Monocular-only SLAM with no scale source", "One global accuracy number"],
    follow: ["How would you detect a false localization before it reaches the planner?", "How do you keep the map fresh without corrupting it?"] },
  { id: "oepaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Compare DROID-SLAM and MASt3R-SLAM: what each learns, what each keeps from classical SLAM, and how you would read their benchmark numbers.",
    model: "<p>DROID-SLAM (NeurIPS 2021) learns correspondence: a ConvGRU update operator in the style of RAFT predicts dense flow corrections and per-pixel confidences on the edges of a frame graph. It keeps classical geometry in a dense bundle adjustment layer over poses and per-pixel inverse depths, solved by Gauss–Newton with the Schur complement (the depth block is diagonal). It needs camera intrinsics, was trained only on synthetic TartanAir video, and generalizes to real benchmarks: 0.022 m average ATE on EuRoC monocular and 0.038 m on TUM RGB-D, where ORB-SLAM3 fails on some sequences. MASt3R-SLAM (CVPR 2025) learns 3-D geometry itself: MASt3R predicts pointmaps and matches for image pairs. It keeps the SLAM skeleton (keyframes, Sim(3) poses, retrieval-based loop closure, a second-order Gauss–Newton backend with sparse Cholesky and a fixed first pose) and needs only a central-camera assumption, so it runs uncalibrated. Its calibrated results beat DROID-SLAM on TUM RGB-D (0.030 vs 0.038 m) but not on EuRoC (0.041 vs 0.022 m); uncalibrated it gets 0.060 and 0.164 m. Reading the numbers: all are monocular and scale-aligned (Sim(3)), so they say nothing about metric scale; averages hide per-sequence failures, so check the per-sequence tables; and compute differs (MASt3R-SLAM reports about 15 FPS on an RTX 4090). Neither dominates: DROID for calibrated accuracy on fast drone motion, MASt3R-SLAM when calibration is unknown or dense geometry is the goal.</p>",
    must: ["DROID learns flow and confidence, keeps a differentiable dense BA", "MASt3R-SLAM uses learned pointmaps, Sim(3) poses, classical backend, no calibration needed", "Benchmarks are Sim(3)-aligned monocular ATE; neither wins everywhere"],
    nice: ["Cites the TUM and EuRoC numbers and the failure behaviour of ORB-SLAM3"],
    senior: ["Discusses compute, calibration and generalization as deployment criteria, and why BA stays in both"],
    flags: ["Claims learned SLAM regresses poses directly", "Compares Sim(3)-aligned monocular numbers with metric systems"],
    follow: ["Why train DROID only on synthetic data, and what does it imply?", "How would you add an IMU to either system?"] }
];

Course.lesson({
  id: "m15-l02",
  setup() {
    Flow.render(); BaW.init(); ScW.init(); PgW.init(); AtW.init();
    Course.onTheme(() => { Flow.render(); BaW.render(); ScW.render(); PgW.render(); AtW.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});


if (typeof module === "object" && module.exports) module.exports = { cholSolve, jacobiEig, svd3, umeyama, ate, rotExp, mm3, mv3, det3, tr3, ROOM, roomCams, roomPoints, project, BAcore, PGcore, TEcore, schurCount, rngU, gauss };
})();
