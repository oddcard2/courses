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
        run.lambda *= 10; run.status = "rejected";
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
  function eigAtStart(P, free) { const map = paramMap(P, free), { H } = normalEq(P, P.init, 0, map); return { ev: jacobiEig(H, map.n), n: map.n }; }
  return { LEVELS, LOSS, KAPPA, makeProblem, startRun, iterate, pointError, eigAtStart, evalCost, paramMap, normalEq };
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

if (typeof module === "object" && module.exports) module.exports = { cholSolve, jacobiEig, svd3, umeyama, ate, rotExp, mm3, mv3, det3, tr3, ROOM, roomCams, roomPoints, project, BAcore, PGcore, TEcore, schurCount, rngU, gauss };
})();
