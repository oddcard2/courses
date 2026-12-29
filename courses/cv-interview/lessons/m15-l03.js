/* Lesson 15.3 · Learned stereo and multi-view stereo */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* ===== formulas BEGIN (pure functions, also run in Node by the checks) ===== */
const D2R = Math.PI / 180;
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ---------- M1: depth from disparity and its uncertainty ---------- */
const STEREO_PRESETS = [
  /* phone: illustrative values, not a specific phone */
  { key: "phone", f: 1400, B: 0.012, sd: 0.25, zmax: 5, zsel: 1.5 },
  /* Intel RealSense D435 at 848×480: HFOV ≈ 90° (Intel's tuning paper), baseline 50 mm, subpixel RMS 0.08 */
  { key: "robot", f: 424, B: 0.050, sd: 0.08, zmax: 6, zsel: 2 },
  /* KITTI odometry calibration: f = 718.856 px, baseline 386.1448 / 718.856 = 0.537 m */
  { key: "kitti", f: 718.856, B: 0.537, sd: 0.5, zmax: 80, zsel: 30 },
  /* shared street front camera, f = 800 / tan 35° (lesson 16.7), with a hypothetical 0.54 m baseline */
  { key: "street", f: 800 / Math.tan(35 * D2R), B: 0.54, sd: 0.5, zmax: 150, zsel: 128.4 }
];
function depthErr(f, B, sd, Z, dmax) {
  const fB = f * B, d = fB / Z;
  const sZ = Z * Z * sd / fB;                 /* first-order: |dZ/dd| σ_d */
  return {
    d, sZ, rel: sZ / Z,
    bias: Z * sd * sd / (d * d),               /* second-order upward bias E[Z] − Z ≈ Z σ_d² / d² */
    z5: 0.05 * fB / sd,                        /* range where σ_Z / Z reaches 5% */
    zmin: fB / (dmax || 192)                   /* nearest depth inside a search of dmax pixels */
  };
}

/* ---------- scanline matcher on a synthetic rectified pair ---------- */
const SL = { N: 200, DMAX: 32, FG: [70, 110], DBG: 8, DFG: 20, FLAT: [140, 175] };
/* texture on the background plane (u = left-image x of a background point) and on the foreground object */
function slTextures(seed) {
  const u = rngU(seed), n = 260;
  const bg = new Float64Array(n), fg = new Float64Array(n);
  /* smooth random texture: sum of a few random sinusoids plus fine noise, values in [0, 1] */
  const waves = (k) => Array.from({ length: k }, () => [0.05 + 0.5 * u(), 2 * Math.PI * u(), 0.3 + 0.7 * u()]);
  const wb = waves(6), wf = waves(6);
  const fine = Array.from({ length: n }, () => u() - 0.5);
  for (let i = 0; i < n; i++) {
    let s = 0, t = 0;
    for (const [w, p, a] of wb) s += a * Math.sin(w * i + p);
    for (const [w, p, a] of wf) t += a * Math.sin(w * i + p + 1.3);
    bg[i] = 0.45 + 0.06 * s + 0.3 * fine[i];
    fg[i] = 0.6 + 0.06 * t + 0.3 * fine[(i * 7 + 3) % n];
  }
  for (let i = SL.FLAT[0]; i < SL.FLAT[1]; i++) bg[i] = 0.47;   /* a textureless stretch of wall */
  return { bg, fg };
}
function slPair(seed, noise) {
  const { bg, fg } = slTextures(seed), g = gauss(rngU(seed * 7919 + 11));
  const N = SL.N, L = new Float64Array(N), R = new Float64Array(N), gt = new Float64Array(N), region = new Array(N);
  for (let x = 0; x < N; x++) {
    const inFg = x >= SL.FG[0] && x < SL.FG[1];
    L[x] = inFg ? fg[x - SL.FG[0]] : bg[x];
    gt[x] = inFg ? SL.DFG : SL.DBG;
    /* right image: the object shifts by 20 px, the background by 8; the object hides what is behind it */
    const xf = x + SL.DFG;
    R[x] = (xf >= SL.FG[0] && xf < SL.FG[1]) ? fg[xf - SL.FG[0]] : bg[Math.min(bg.length - 1, x + SL.DBG)];
  }
  for (let x = 0; x < N; x++) {
    const inFg = x >= SL.FG[0] && x < SL.FG[1];
    /* background pixels whose match x − 8 lands on the object in the right image are occluded */
    const xr = x - SL.DBG, xf = xr + SL.DFG;
    const occ = !inFg && xf >= SL.FG[0] && xf < SL.FG[1];
    region[x] = occ ? "occ" : (!inFg && x >= SL.FLAT[0] && x < SL.FLAT[1] ? "flat" : (x < SL.DMAX ? "edge" : "tex"));
  }
  for (let x = 0; x < N; x++) { L[x] += noise * g(); R[x] += noise * g(); }
  return { L, R, gt, region };
}
/* SAD cost over a 1-D window of half-width h; columns that fall off the right image get a fixed large cost */
function slCost(L, R, h) {
  const N = L.length, D = SL.DMAX, C = Array.from({ length: N }, () => new Float64Array(D));
  for (let x = 0; x < N; x++) for (let d = 0; d < D; d++) {
    let s = 0, n = 0;
    for (let k = -h; k <= h; k++) {
      const xl = x + k, xr = xl - d;
      if (xl < 0 || xl >= N) continue;
      if (xr < 0) { s += 0.5; n++; continue; }
      s += Math.abs(L[xl] - R[xr]); n++;
    }
    C[x][d] = s / Math.max(1, n);
  }
  return C;
}
const slWTA = (C) => C.map(row => { let b = 0; for (let d = 1; d < row.length; d++) if (row[d] < row[b]) b = d; return b; });
/* soft-argmin over the cost row: softmax of −cost / τ, then the expectation */
function softArgmin(row, tau) {
  let m = Infinity; for (const c of row) m = Math.min(m, c);
  let z = 0, s = 0; for (let d = 0; d < row.length; d++) { const p = Math.exp(-(row[d] - m) / tau); z += p; s += p * d; }
  return s / z;
}
/* semi-global smoothing along one scanline: SGM's recurrence on the left-to-right and right-to-left paths, summed */
function slSGM(C, P1, P2) {
  const N = C.length, D = C[0].length;
  const pass = (dir) => {
    const Lr = Array.from({ length: N }, () => new Float64Array(D));
    const start = dir > 0 ? 0 : N - 1;
    for (let d = 0; d < D; d++) Lr[start][d] = C[start][d];
    for (let i = 1; i < N; i++) {
      const x = dir > 0 ? i : N - 1 - i, p = Lr[x - dir];
      let mn = Infinity; for (let d = 0; d < D; d++) mn = Math.min(mn, p[d]);
      for (let d = 0; d < D; d++) {
        let best = p[d];
        if (d > 0) best = Math.min(best, p[d - 1] + P1);
        if (d < D - 1) best = Math.min(best, p[d + 1] + P1);
        best = Math.min(best, mn + P2);
        Lr[x][d] = C[x][d] + best - mn;
      }
    }
    return Lr;
  };
  const a = pass(1), b = pass(-1);
  return C.map((row, x) => row.map((_, d) => a[x][d] + b[x][d]));
}
/* right-reference disparities for the left-right check, computed the same way with the images swapped */
function slCostRight(L, R, h) {
  const N = L.length, D = SL.DMAX, C = Array.from({ length: N }, () => new Float64Array(D));
  for (let x = 0; x < N; x++) for (let d = 0; d < D; d++) {
    let s = 0, n = 0;
    for (let k = -h; k <= h; k++) {
      const xr = x + k, xl = xr + d;
      if (xr < 0 || xr >= N) continue;
      if (xl >= N) { s += 0.5; n++; continue; }
      s += Math.abs(R[xr] - L[xl]); n++;
    }
    C[x][d] = s / Math.max(1, n);
  }
  return C;
}
function slRun(p) {
  const pair = slPair(p.seed, p.noise), h = p.h;
  const C = slCost(pair.L, pair.R, h);
  const Cs = p.method === "sgm" ? slSGM(C, p.P1, p.P2) : C;
  let est;
  if (p.method === "soft") est = C.map(r => softArgmin(r, p.tau));
  else est = slWTA(Cs);
  let bad = null;
  if (p.lr) {
    const CR = slCostRight(pair.L, pair.R, h), CRs = p.method === "sgm" ? slSGM(CR, p.P1, p.P2) : CR;
    const dR = p.method === "soft" ? CR.map(r => softArgmin(r, p.tau)) : slWTA(CRs);
    bad = est.map((d, x) => { const xr = Math.round(x - d); return xr < 0 || Math.abs(dR[xr] - d) > 1; });
  }
  /* metrics per region; edge = the first DMAX columns, where a match can fall off the right image */
  const regs = ["tex", "flat", "occ"], m = {};
  for (const r of regs.concat(["all"])) m[r] = { n: 0, err: 0, bad1: 0, flag: 0 };
  est.forEach((d, x) => {
    const r = pair.region[x]; if (r === "edge") return;
    const e = Math.abs(d - pair.gt[x]);
    for (const k of [r, "all"]) { m[k].n++; m[k].err += e; if (e > 1) m[k].bad1++; if (bad && bad[x]) m[k].flag++; }
  });
  for (const k in m) { const o = m[k]; o.epe = o.err / Math.max(1, o.n); o.bad = o.bad1 / Math.max(1, o.n); o.flagged = o.flag / Math.max(1, o.n); }
  return { pair, C, Cs, est, bad, m };
}

/* ---------- M3: soft-argmin on a two-peaked distribution ---------- */
/* probabilities over D disparities: a true peak at mu1, a second peak at mu2 with weight w2, plus a flat floor */
function twoPeak(p) {
  const D = p.D, pr = new Float64Array(D);
  const g = (d, mu) => Math.exp(-0.5 * ((d - mu) / p.sig) ** 2);
  let z1 = 0, z2 = 0; for (let d = 0; d < D; d++) { z1 += g(d, p.mu1); z2 += g(d, p.mu2); }
  for (let d = 0; d < D; d++) pr[d] = (1 - p.w2 - p.floor) * g(d, p.mu1) / z1 + p.w2 * g(d, p.mu2) / z2 + p.floor / D;
  return pr;
}
function estimators(pr, delta) {
  let am = 0, mean = 0; for (let d = 0; d < pr.length; d++) { mean += d * pr[d]; if (pr[d] > pr[am]) am = d; }
  let s = 0, z = 0; for (let d = Math.max(0, am - delta); d <= Math.min(pr.length - 1, am + delta); d++) { s += d * pr[d]; z += pr[d]; }
  return { argmax: am, soft: mean, win: s / z };
}
/* gradient of the soft-argmin with respect to each cost: ∂d̂/∂c_j = −p_j (j − d̂) (M3) */
const softGrad = (pr, dhat) => Array.from(pr, (p, j) => -p * (j - dhat));
/* AcfNet's unimodal target: softmax of −|d − d_gt| / σ */
function unimodalTarget(D, dgt, sigma) { const pr = new Float64Array(D); let z = 0; for (let d = 0; d < D; d++) { pr[d] = Math.exp(-Math.abs(d - dgt) / sigma); z += pr[d]; } return pr.map(v => v / z); }

/* ---------- M5: cost-volume memory ---------- */
const MEM_PRESETS = [
  /* GC-Net, Scene Flow: 960×540 input, volume at 1/2 in H, W and D, 2F = 64 channels (Table 1), D = 192 */
  { key: "gcnet", mode: "one", W: 960, H: 540, s: 2, D: 192, C: 64 },
  /* PSMNet: 1/4 resolution, D/4, 64 channels (Table 1); KITTI-size input */
  { key: "psm", mode: "one", W: 1248, H: 384, s: 4, D: 192, C: 64 },
  /* MVSNet, DTU test: 1600×1184, features at 1/4, D = 256 depth planes at feature resolution, 32 channels */
  { key: "mvsnet", mode: "mvs", W: 1600, H: 1184, s: 4, D: 256, C: 32 },
  /* CasMVSNet: three stages with 48, 32, 8 hypotheses at 1/4, 1/2 and full image width */
  { key: "cas", mode: "cas", W: 1600, H: 1184, s: 4, D: 256, C: 32 }
];
const CAS_STAGES = [{ s: 4, D: 48 }, { s: 2, D: 32 }, { s: 1, D: 8 }];
function costMem(p) {
  const bytes = p.bytes || 4;
  if (p.mode === "cas") {
    const st = CAS_STAGES.map(q => { const el = Math.ceil(p.W / q.s) * Math.ceil(p.H / q.s) * q.D; return { s: q.s, D: q.D, el, gb: el * p.C * bytes / 1e9 }; });
    const el = st.reduce((a, q) => a + q.el, 0);
    const fullEl = p.W * p.H * p.D;                      /* one stage at full resolution with all D planes */
    const oneEl = Math.ceil(p.W / p.s) * Math.ceil(p.H / p.s) * p.D;
    return { stages: st, el, gb: el * p.C * bytes / 1e9, fullEl, fullGb: fullEl * p.C * bytes / 1e9, oneEl, oneGb: oneEl * p.C * bytes / 1e9, ratio: fullEl / el };
  }
  const dz = p.mode === "one" ? Math.ceil(p.D / p.s) : p.D;   /* stereo volumes also subsample disparity; MVSNet keeps D planes */
  const el = Math.ceil(p.W / p.s) * Math.ceil(p.H / p.s) * dz;
  return { el, dz, gb: el * p.C * bytes / 1e9, macs3: el * p.C * p.C * 27 };
}

/* ---------- shared room (module 15) ---------- */
/* Copied from the module 15 shared room (lesson 15.1 writes the definition; constants from the module brief):
   world frame in metres, right-handed, y up, ground plane y = 0, z from the 0° camera into the room, so x points
   to that camera's LEFT. Boxes: centre x, z on the ground; w (along x) × h × d (along z). Cameras 640 × 480, 60° HFOV,
   f = 320 / tan 30° ≈ 554.26 px, principal point (320, 240), no skew, no distortion, height 1.5 m, on an arc of
   radius 5 m around (0, 0.5, 5.0), looking at it, azimuths −30°, −15°, 0°, 15°, 30° (0° is the camera at (0, 1.5, 0)).
   The brief names box C's colour --warn; the course theme has no --warn, so its orange, --hot, is used. */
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
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a) => { const n = Math.hypot(a[0], a[1], a[2]); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv3 = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const mm3 = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const tr3 = (A) => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);
/* camera centre on the arc; positive azimuth moves the camera to the 0° camera's right (as in 15.1) */
function arcCenter(azDeg) { const a = azDeg * D2R, T = ROOM.target; return [T[0] - ROOM.radius * Math.sin(a), ROOM.camH, T[2] - ROOM.radius * Math.cos(a)]; }
/* world-to-camera pose in OpenCV axes (x right, y down, z forward): rows of R are the camera axes in world
   coordinates; X_cam = R X_world + t with t = −R C. The world's y is up, so the camera's y axis points to −y. */
function lookAt(C, target) {
  const z = unit3(sub3(target, C)), x = unit3(cross3([0, -1, 0], z)), y = cross3(z, x);
  const R = [x, y, z]; return { R, t: mv3(R, C).map(v => -v), C };
}
/* a camera of the room at a reduced image size (same 60° field of view) */
function roomCam(az, W, H) {
  const f = (W / 2) / Math.tan(ROOM.hfov / 2 * D2R);
  const pose = lookAt(arcCenter(az), ROOM.target);
  return { az, W, H, f, cx: W / 2, cy: H / 2, R: pose.R, t: pose.t, C: pose.C };
}
/* intensity of a surface point: base gray per object times a procedural pattern fixed to the world (Lambertian,
   so every camera sees the same value). Box D is painted plain to show what a textureless surface does. */
function hash2(i, j, k) { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function valueNoise(a, b, k) {
  const i = Math.floor(a), j = Math.floor(b), fa = a - i, fb = b - j;
  const s = (t) => t * t * (3 - 2 * t), u = s(fa), v = s(fb);
  const h00 = hash2(i, j, k), h10 = hash2(i + 1, j, k), h01 = hash2(i, j + 1, k), h11 = hash2(i + 1, j + 1, k);
  return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
}
const BASE = [0.75, 0.6, 0.85, 0.5, 0.4];
function shade(obj, X, faceAxis) {
  if (obj === 5) { /* ground: 0.5 m checker blended with noise */
    const ch = ((Math.floor(X[0] / 0.5) + Math.floor(X[2] / 0.5)) & 1) ? 0.62 : 0.38;
    return 0.6 * ch + 0.4 * valueNoise(X[0] / 0.15, X[2] / 0.15, 9);
  }
  if (obj === 3) return BASE[3];                          /* box D: plain, textureless */
  /* box faces: pattern on the two coordinates spanning the face */
  const [a, b] = faceAxis === 0 ? [X[2], X[1]] : faceAxis === 1 ? [X[0], X[2]] : [X[0], X[1]];
  return BASE[obj] * (0.55 + 0.45 * valueNoise(a / 0.12, b / 0.12, obj + 1));
}
/* ray–scene intersection: returns the nearest hit (distance along the ray, object index, face axis) */
function castRay(o, dir) {
  let best = { s: Infinity, obj: -1, ax: -1 };
  ROOM.boxes.forEach((b, k) => {
    const lo = [b.x - b.w / 2, 0, b.z - b.d / 2], hi = [b.x + b.w / 2, b.h, b.z + b.d / 2];
    let t0 = -Infinity, t1 = Infinity, ax = -1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(dir[i]) < 1e-12) { if (o[i] < lo[i] || o[i] > hi[i]) return; continue; }
      let a = (lo[i] - o[i]) / dir[i], c = (hi[i] - o[i]) / dir[i];
      if (a > c) { const tt = a; a = c; c = tt; }
      if (a > t0) { t0 = a; ax = i; }
      t1 = Math.min(t1, c);
    }
    if (t0 <= t1 && t0 > 1e-6 && t0 < best.s) best = { s: t0, obj: k, ax };
  });
  if (dir[1] < -1e-9) { const s = -o[1] / dir[1]; if (s < best.s) best = { s, obj: 5, ax: 1 }; }
  return best;
}
/* render a camera: intensity, object id and depth (z in camera coordinates) per pixel; NaN where the ray hits nothing */
function renderRoom(cam) {
  const { W, H } = cam, I = new Float32Array(W * H), Z = new Float32Array(W * H), O = new Int8Array(W * H);
  const Rt = tr3(cam.R), SS = [0.25, 0.75];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x;
    /* depth and object from the pixel centre; intensity averaged over 2 × 2 samples (less aliasing) */
    const dc = [(x + 0.5 - cam.cx) / cam.f, (y + 0.5 - cam.cy) / cam.f, 1];   /* ray in camera coordinates, z = 1 */
    const dw = mv3(Rt, dc), hit = castRay(cam.C, dw);
    if (hit.obj < 0) { I[k] = NaN; Z[k] = NaN; O[k] = -1; continue; }
    Z[k] = hit.s; O[k] = hit.obj;                                              /* s = depth because dc has z = 1 */
    let sum = 0, n = 0;
    for (const sy of SS) for (const sx of SS) {
      const d2 = mv3(Rt, [(x + sx - cam.cx) / cam.f, (y + sy - cam.cy) / cam.f, 1]), h2 = castRay(cam.C, d2);
      if (h2.obj < 0) continue;
      sum += shade(h2.obj, [cam.C[0] + h2.s * d2[0], cam.C[1] + h2.s * d2[1], cam.C[2] + h2.s * d2[2]], h2.ax); n++;
    }
    I[k] = sum / n;
  }
  return { I, Z, O };
}
/* M4: homography induced by the plane z = z0 in the reference camera (n = (0, 0, 1)):
   x_s ~ K_s (R + t nᵀ / z0) K_r⁻¹ x_r, with X_s = R X_r + t the reference-to-source motion */
function relPose(cr, cs) { const R = mm3(cs.R, tr3(cr.R)); const Rt = mv3(R, cr.t); return { R, t: [cs.t[0] - Rt[0], cs.t[1] - Rt[1], cs.t[2] - Rt[2]] }; }
function planeH(cr, cs, z0) {
  const { R, t } = relPose(cr, cs);
  const M = R.map((r, i) => [r[0], r[1], r[2] + t[i] / z0]);
  const Kr_inv = [[1 / cr.f, 0, -cr.cx / cr.f], [0, 1 / cr.f, -cr.cy / cr.f], [0, 0, 1]];
  const Ks = [[cs.f, 0, cs.cx], [0, cs.f, cs.cy], [0, 0, 1]];
  return mm3(mm3(Ks, M), Kr_inv);
}
function bilinear(img, W, H, u, v) {
  /* pixel centres at integer + 0.5 */
  const x = u - 0.5, y = v - 0.5, i = Math.floor(x), j = Math.floor(y);
  if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return NaN;
  const a = x - i, b = y - j, k = j * W + i;
  const v00 = img[k], v10 = img[k + 1], v01 = img[k + W], v11 = img[k + W + 1];
  return (v00 * (1 - a) + v10 * a) * (1 - b) + (v01 * (1 - a) + v11 * a) * b;
}
/* plane-sweep cost for one plane: variance of the intensities that the plane maps each reference pixel to,
   over the reference and every source view that sees it (MVSNet's variance metric on raw intensities),
   then averaged over a (2r+1)² window */
function sweepSlice(ref, srcs, z0, r, best) {
  const { W, H } = ref.cam, raw = new Float32Array(W * H);
  const Hs = srcs.map(s => planeH(ref.cam, s.cam, z0));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, v0 = ref.img.I[k];
    if (!(v0 === v0)) { raw[k] = NaN; continue; }
    const vals = [];
    for (let q = 0; q < srcs.length; q++) {
      const h = Hs[q], X = x + 0.5, Y = y + 0.5;
      const w = h[2][0] * X + h[2][1] * Y + h[2][2];
      if (w <= 0) continue;
      const u = (h[0][0] * X + h[0][1] * Y + h[0][2]) / w, v = (h[1][0] * X + h[1][1] * Y + h[1][2]) / w;
      const val = bilinear(srcs[q].img.I, W, H, u, v);
      if (val === val) vals.push(val);
    }
    /* "best half": keep only the source views closest to the reference value (a simple guard against occlusion) */
    if (best && vals.length > 1) { vals.sort((a, b) => Math.abs(a - v0) - Math.abs(b - v0)); vals.length = Math.ceil(vals.length / 2); }
    let s = v0, s2 = v0 * v0; for (const val of vals) { s += val; s2 += val * val; }
    const n = vals.length + 1;
    raw[k] = n > 1 ? Math.max(0, s2 / n - (s / n) * (s / n)) : NaN;
  }
  if (!r) return raw;
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const yy = y + j, xx = x + i; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue;
      const v = raw[yy * W + xx]; if (v === v) { s += v; n++; }
    }
    out[y * W + x] = (raw[y * W + x] === raw[y * W + x]) && n ? s / n : NaN;
  }
  return out;
}
/* depth planes uniform in inverse depth between zNear and zFar */
function sweepPlanes(n, zNear, zFar) { const a = 1 / zNear, b = 1 / zFar; return Array.from({ length: n }, (_, i) => 1 / (a + (b - a) * i / (n - 1))); }
/* winner-take-all depth over all planes and its accuracy against the rendered depth, per object */
function sweepAll(ref, srcs, planes, r, bestHalf) {
  const { W, H } = ref.cam, best = new Float32Array(W * H).fill(Infinity), dep = new Float32Array(W * H).fill(NaN);
  for (const z0 of planes) {
    const c = sweepSlice(ref, srcs, z0, r, bestHalf);
    for (let k = 0; k < W * H; k++) if (c[k] < best[k]) { best[k] = c[k]; dep[k] = z0; }
  }
  const stats = Array.from({ length: 7 }, () => ({ n: 0, ok: 0, err: 0 }));
  for (let k = 0; k < W * H; k++) {
    const o = ref.img.O[k], zt = ref.img.Z[k];
    /* score only surfaces inside the swept depth range (far ground near the horizon is beyond the last plane) */
    if (o < 0 || !(dep[k] === dep[k]) || zt < planes[0] * 0.999 || zt > planes[planes.length - 1] * 1.001) continue;
    const rel = Math.abs(dep[k] - ref.img.Z[k]) / ref.img.Z[k];
    for (const s of [stats[o], stats[6]]) { s.n++; s.err += rel; if (rel < 0.05) s.ok++; }
  }
  return { dep, stats: stats.map(s => ({ n: s.n, ok: s.ok / Math.max(1, s.n), mre: s.err / Math.max(1, s.n) })) };
}
/* ===== formulas END ===== */

/* ================= helpers for drawing ================= */
const comma = (n) => Math.round(n).toLocaleString("en-US");
const fx = (n, d) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const lenStr = (m) => m >= 1 ? fx(m, m >= 10 ? 1 : 2) + " m" : m >= 0.01 ? fx(m * 100, 1) + " cm" : fx(m * 1000, 1) + " mm";
const gbStr = (g) => g >= 10 ? fx(g, 1) + " GB" : g >= 0.1 ? fx(g, 2) + " GB" : fx(g * 1000, 0) + " MB";
const bigStr = (n) => n >= 1e12 ? fx(n / 1e12, 2) + " T" : n >= 1e9 ? fx(n / 1e9, 2) + " G" : n >= 1e6 ? fx(n / 1e6, 1) + " M" : n >= 1e3 ? fx(n / 1e3, 1) + " K" : String(Math.round(n));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };
/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) { const cv = document.createElement("canvas"); c = cv.getContext && cv.getContext("2d"); }
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (typeof v === "string" && v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t));
/* a plain line chart frame: returns scale functions */
function frame(svg, o) {
  const W = o.W, H = o.H, L = o.L || 52, R = o.R || 14, T = o.T || 14, B = o.B || 34;
  const X = (v) => L + (v - o.x0) / (o.x1 - o.x0) * (W - L - R);
  const Y = (v) => H - B - (v - o.y0) / (o.y1 - o.y0) * (H - T - B);
  const ink = css("--muted");
  svgEl("line", { x1: L, y1: H - B, x2: W - R, y2: H - B, stroke: ink, "stroke-width": 1 }, svg);
  svgEl("line", { x1: L, y1: T, x2: L, y2: H - B, stroke: ink, "stroke-width": 1 }, svg);
  (o.xt || []).forEach(v => { svgEl("line", { x1: X(v), y1: H - B, x2: X(v), y2: H - B + 4, stroke: ink }, svg); txt(svg, { x: X(v), y: H - B + 16, "text-anchor": "middle", "font-size": 11, style: `fill:${ink}` }, o.xf ? o.xf(v) : String(v)); });
  (o.yt || []).forEach(v => { svgEl("line", { x1: L - 4, y1: Y(v), x2: L, y2: Y(v), stroke: ink }, svg); svgEl("line", { x1: L, y1: Y(v), x2: W - R, y2: Y(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: L - 7, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, style: `fill:${ink}` }, o.yf ? o.yf(v) : String(v)); });
  if (o.xl) txt(svg, { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle", "font-size": 11, style: `fill:${ink}` }, o.xl);
  if (o.yl) txt(svg, { x: 12, y: (T + H - B) / 2, "text-anchor": "middle", "font-size": 11, transform: `rotate(-90 12 ${(T + H - B) / 2})`, style: `fill:${ink}` }, o.yl);
  return { X, Y, L, R, T, B };
}
const niceStep = (span, n) => { const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const ticks = (a, b, n) => { const s = niceStep(b - a, n), out = []; for (let v = Math.ceil(a / s) * s; v <= b + 1e-9; v += s) out.push(+v.toPrecision(10)); return out; };

/* ================= W1: depth error from disparity noise ================= */
const Derr = (function () {
  let pre = 3, f = 0, Bmm = 0, sd = 0, z = 0;
  const NAMES = ["Phone (illustrative)", "Robot: RealSense D435", "KITTI stereo rig", "Shared street front camera"];
  function load(i) {
    const P = STEREO_PRESETS[i]; pre = i; f = P.f; Bmm = P.B * 1000; sd = P.sd; z = P.zsel;
    $("#ls3F").value = Math.round(f); $("#ls3B").value = Math.round(Bmm); $("#ls3S").value = sd;
    const zr = $("#ls3Z"); zr.min = P.zmax / 100; zr.max = P.zmax; zr.step = P.zmax / 1000; zr.value = z;
  }
  function render() {
    $("#ls3Fo").textContent = comma(f) + " px"; $("#ls3Bo").textContent = Bmm >= 100 ? fx(Bmm / 1000, 2) + " m" : comma(Bmm) + " mm";
    $("#ls3So").textContent = fx(sd, 2) + " px"; $("#ls3Zo").textContent = lenStr(z);
    const B = Bmm / 1000, P = STEREO_PRESETS[pre], zmax = P.zmax, r = depthErr(f, B, sd, z, 192);
    const svg = $("#ls3Svg"); clear(svg);
    const pts = []; for (let i = 1; i <= 120; i++) { const Z = zmax * i / 120; pts.push([Z, depthErr(f, B, sd, Z).sZ]); }
    let ymax = Math.max(...pts.map(p => p[1])); ymax = ymax > 0 ? ymax : 1;
    const yt = ticks(0, ymax, 4), y1 = Math.max(ymax, yt[yt.length - 1]);
    const fr = frame(svg, { W: 640, H: 260, x0: 0, x1: zmax, y0: 0, y1, xt: ticks(0, zmax, 6), yt, xl: "range Z", yl: "depth spread σ_Z", xf: (v) => lenStr(v).replace(".0 ", " "), yf: (v) => lenStr(v) });
    svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + fr.X(p[0]).toFixed(1) + " " + fr.Y(p[1]).toFixed(1)).join(" "), fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    /* the 5% relative-error line σ_Z = 0.05 Z */
    const L5 = []; for (let i = 0; i <= 60; i++) { const Z = zmax * i / 60, s = 0.05 * Z; if (s <= y1) L5.push([Z, s]); }
    svgEl("path", { d: L5.map((p, i) => (i ? "L" : "M") + fr.X(p[0]).toFixed(1) + " " + fr.Y(p[1]).toFixed(1)).join(" "), fill: "none", stroke: css("--muted"), "stroke-width": 1.2, "stroke-dasharray": "5 4" }, svg);
    if (L5.length) { const q = L5[L5.length - 1]; txt(svg, { x: fr.X(q[0]) - 4, y: fr.Y(q[1]) - 6, "text-anchor": "end", "font-size": 11, style: `fill:${css("--muted")}` }, "5% of range"); }
    const cx = fr.X(z), cy = fr.Y(Math.min(r.sZ, y1));
    svgEl("line", { x1: cx, y1: fr.Y(0), x2: cx, y2: cy, stroke: css("--hot"), "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx, cy, r: 5, fill: css("--hot") }, svg);
    const rows = [
      ["Disparity at Z", fx(r.d, 2) + " px", "d = fB / Z, with fB = " + fx(f * B, 1) + " px·m"],
      ["Depth spread σ_Z", lenStr(r.sZ), "Z² σ_d / (f B): " + fx(100 * r.rel, 1) + "% of the range"],
      ["Upward bias", lenStr(r.bias), "E[Z] − Z ≈ Z σ_d² / d² (M1, second order)"],
      ["Range at 5% error", lenStr(r.z5), "Z = 0.05 f B / σ_d"],
      ["Nearest depth, 192 px search", lenStr(r.zmin), "Z_min = f B / 192"]
    ];
    $("#ls3Res").innerHTML = resHTML(rows);
    $("#ls3Cap").textContent = NAMES[pre] + ": f = " + comma(f) + " px, B = " + (Bmm >= 100 ? fx(B, 2) + " m" : comma(Bmm) + " mm") + ", σ_d = " + fx(sd, 2) + " px.";
  }
  function init() {
    segInit("ls3Pre", pre, v => { load(+v); render(); });
    load(pre);
    $("#ls3F").addEventListener("input", e => { f = +e.target.value; render(); });
    $("#ls3B").addEventListener("input", e => { Bmm = +e.target.value; render(); });
    $("#ls3S").addEventListener("input", e => { sd = +e.target.value; render(); });
    $("#ls3Z").addEventListener("input", e => { z = +e.target.value; render(); });
    render();
  }
  return { init, render };
})();

/* ================= W2: scanline matcher ================= */
const Scan = (function () {
  let method = "wta", h = 2, noise = 0.02, tau = 0.003, P2 = 0.12, lr = false, res = null;
  const SCALE = 3;                                 /* canvas pixels per scanline pixel */
  function compute() { res = slRun({ seed: 1, noise, h, method, tau, P1: P2 / 4, P2, lr }); }
  function render() {
    $("#ls3Ho").textContent = String(2 * h + 1) + " px"; $("#ls3No").textContent = fx(noise, 3);
    $("#ls3To").textContent = fx(tau, 3); $("#ls3Po").textContent = fx(P2, 2);
    $("#ls3TauRow").style.display = method === "soft" ? "" : "none";
    $("#ls3P2Row").style.display = method === "sgm" ? "" : "none";
    const cv = $("#ls3Cv"), g = cv.getContext && cv.getContext("2d"); if (!g || !res) return;
    const N = SL.N, D = SL.DMAX, W = N * SCALE, top = 6, strip = 18, gap = 18, ch = D * 5, y0 = top + 2 * strip + 2 * gap;
    cv.width = W; cv.height = y0 + ch + 24;
    const bg = rgbOf("--bg"), ink = rgbOf("--ink"), sunk = rgbOf("--sunk"), acc = rgbOf("--accent"), warn = rgbOf("--hot"), bad = rgbOf("--bad"), good = rgbOf("--good"), mut = rgbOf("--muted");
    g.fillStyle = `rgb(${bg})`; g.fillRect(0, 0, cv.width, cv.height);
    const grey = (v) => { const t = Math.max(0, Math.min(1, v)); return `rgb(${mix(sunk, ink, t)})`; };
    const lab = (s, y) => { g.fillStyle = `rgb(${mut})`; g.font = "12px sans-serif"; g.fillText(s, 2, y); };
    lab("left image (reference)", top + 10 - 2 + 0);
    for (let x = 0; x < N; x++) { g.fillStyle = grey(res.pair.L[x]); g.fillRect(x * SCALE, top + 12, SCALE, strip - 6); }
    lab("right image", top + strip + gap + 4);
    for (let x = 0; x < N; x++) { g.fillStyle = grey(res.pair.R[x]); g.fillRect(x * SCALE, top + strip + gap + 6, SCALE, strip - 6); }
    /* cost volume: x across, disparity down; dark = low cost (normalized per column) */
    const C = method === "sgm" ? res.Cs : res.C;
    for (let x = 0; x < N; x++) {
      let mn = Infinity, mx = -Infinity; for (let d = 0; d < D; d++) { mn = Math.min(mn, C[x][d]); mx = Math.max(mx, C[x][d]); }
      for (let d = 0; d < D; d++) { const t = mx > mn ? (C[x][d] - mn) / (mx - mn) : 1; g.fillStyle = `rgb(${mix(acc, sunk, Math.pow(t, 0.5))})`; g.fillRect(x * SCALE, y0 + d * 5, SCALE, 5); }
    }
    /* regions */
    const mark = (a, b, col, s) => { g.fillStyle = `rgba(${col},0.18)`; g.fillRect(a * SCALE, y0, (b - a) * SCALE, ch); g.fillStyle = `rgb(${col})`; g.font = "11px sans-serif"; g.fillText(s, a * SCALE + 2, y0 + ch + 14); };
    mark(0, SL.DMAX, mut, "edge");
    mark(SL.FLAT[0], SL.FLAT[1], warn, "textureless");
    mark(SL.FG[0] - (SL.DFG - SL.DBG), SL.FG[0], bad, "occluded");
    mark(SL.FG[0], SL.FG[1], good, "object, d = 20");
    /* ground truth (line) and estimate (dots); flagged pixels hollow */
    g.strokeStyle = `rgb(${ink})`; g.lineWidth = 1.5; g.beginPath();
    for (let x = 0; x < N; x++) { const yy = y0 + res.pair.gt[x] * 5 + 2.5; if (x) g.lineTo(x * SCALE + 1.5, yy); else g.moveTo(1.5, yy); }
    g.stroke();
    for (let x = 0; x < N; x++) {
      const yy = y0 + Math.max(0, Math.min(D - 1, res.est[x])) * 5 + 2.5, flagged = res.bad && res.bad[x];
      g.beginPath(); g.arc(x * SCALE + 1.5, yy, 1.8, 0, 2 * Math.PI);
      if (flagged) { g.strokeStyle = `rgb(${warn})`; g.lineWidth = 1; g.stroke(); } else { g.fillStyle = `rgb(${bad})`; g.fill(); }
    }
    const m = res.m, cell = (o) => fx(o.epe, 2) + " px · " + fx(100 * o.bad, 0) + "% wrong";
    const rows = [["Textured", cell(m.tex), "mean error · share off by more than 1 px"], ["Textureless stretch", cell(m.flat), "35 px of plain wall"], ["Occluded strip", cell(m.occ), "12 px hidden in the right image"]];
    if (lr) rows.push(["Left-right check", fx(100 * m.occ.flagged, 0) + "% of occluded, " + fx(100 * m.tex.flagged, 0) + "% of textured flagged", "hollow dots: left and right disparities disagree by more than 1 px"]);
    $("#ls3SRes").innerHTML = resHTML(rows);
  }
  function update() { compute(); render(); }
  function init() {
    segInit("ls3Meth", method, v => { method = v; update(); });
    const bind = (id, fn) => $(id).addEventListener("input", e => { fn(+e.target.value); update(); });
    bind("#ls3H", v => h = v); bind("#ls3N", v => noise = v); bind("#ls3T", v => tau = v); bind("#ls3P", v => P2 = v);
    $("#ls3LR").addEventListener("change", e => { lr = e.target.checked; update(); });
    update();
  }
  return { init, render };
})();

/* ================= W3: soft-argmin bias ================= */
const Soft = (function () {
  const D = 64, MU1 = 20;
  let mu2 = 44, w2 = 0.3, floor = 0, sig = 1.5, delta = 4, tgt = false;
  function render() {
    $("#ls3M2o").textContent = String(mu2); $("#ls3W2o").textContent = fx(w2, 2); $("#ls3Flo").textContent = fx(floor, 2);
    $("#ls3Sgo").textContent = fx(sig, 1) + " px"; $("#ls3Dlo").textContent = "±" + delta;
    const pr = twoPeak({ D, mu1: MU1, mu2, sig, w2, floor }), e = estimators(pr, delta);
    const svg = $("#ls3SoSvg"); clear(svg);
    const ymax = Math.max(0.05, ...pr) * 1.12;
    const fr = frame(svg, { W: 640, H: 250, x0: -0.5, x1: D - 0.5, y0: 0, y1: ymax, xt: [0, 10, 20, 30, 40, 50, 60], yt: ticks(0, ymax, 4), xl: "disparity d (px)", yl: "probability", yf: (v) => fx(v, 2) });
    const bw = (fr.X(1) - fr.X(0)) * 0.8;
    for (let d = 0; d < D; d++) svgEl("rect", { x: fr.X(d) - bw / 2, y: fr.Y(pr[d]), width: bw, height: fr.Y(0) - fr.Y(pr[d]), fill: css("--accent"), opacity: Math.abs(d - e.argmax) <= delta ? 0.9 : 0.45 }, svg);
    if (tgt) {
      const u = unimodalTarget(D, MU1, 1);
      svgEl("path", { d: Array.from(u, (v, d) => (d ? "L" : "M") + fr.X(d).toFixed(1) + " " + fr.Y(Math.min(v, ymax)).toFixed(1)).join(" "), fill: "none", stroke: css("--good"), "stroke-width": 1.8 }, svg);
    }
    const vline = (x, col, lab, dy) => { svgEl("line", { x1: fr.X(x), y1: fr.T, x2: fr.X(x), y2: fr.Y(0), stroke: col, "stroke-width": 2, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: fr.X(x) + 4, y: fr.T + 12 + dy, "font-size": 11, style: `fill:${col}` }, lab); };
    vline(MU1, css("--ink"), "true 20", 0);
    vline(e.soft, css("--bad"), "soft-argmin " + fx(e.soft, 1), 14);
    vline(e.win, css("--good"), "window " + fx(e.win, 1), 28);
    $("#ls3SoRes").innerHTML = resHTML([
      ["Argmax", String(e.argmax), "most probable disparity; not differentiable"],
      ["Soft-argmin (expectation)", fx(e.soft, 2) + " px", "error " + fx(e.soft - MU1, 2) + " px"],
      ["Window around the argmax", fx(e.win, 2) + " px", "expectation over argmax ± " + delta + ", renormalized; error " + fx(e.win - MU1, 2) + " px"]
    ]);
  }
  function init() {
    const bind = (id, fn) => $(id).addEventListener("input", e => { fn(+e.target.value); render(); });
    bind("#ls3M2", v => mu2 = v); bind("#ls3W2", v => w2 = v); bind("#ls3Fl", v => floor = v); bind("#ls3Sg", v => sig = v); bind("#ls3Dl", v => delta = v);
    $("#ls3Tgt").addEventListener("change", e => { tgt = e.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= W4: cost-volume memory ================= */
const Mem = (function () {
  let pre = 2, p = null, bytes = 4, setS = null;
  const NAMES = ["GC-Net (Scene Flow)", "PSMNet (KITTI size)", "MVSNet (DTU test)", "CasMVSNet (DTU test)"];
  function load(i) {
    pre = i; p = Object.assign({}, MEM_PRESETS[i]);
    $("#ls3MW").value = p.W; $("#ls3MH").value = p.H; $("#ls3MD").value = p.D; $("#ls3MC").value = p.C;
    if (setS) setS(p.s);
  }
  function render() {
    $("#ls3MDo").textContent = String(p.D); $("#ls3MCo").textContent = String(p.C);
    const r = costMem(Object.assign({ bytes }, p)), out = $("#ls3MRes"), tb = $("#ls3MTab");
    $("#ls3MSRow").style.opacity = p.mode === "cas" ? 0.5 : 1;
    if (p.mode === "cas") {
      out.innerHTML = resHTML([
        ["Cascade, all three stages", comma(r.el) + " cells", gbStr(r.gb) + " at " + p.C + " channels, depth at full resolution"],
        ["One stage at full resolution", comma(r.fullEl) + " cells", gbStr(r.fullGb) + ": " + fx(r.ratio, 1) + "× the cascade"],
        ["One stage at 1/4 (MVSNet)", comma(r.oneEl) + " cells", gbStr(r.oneGb) + ", but depth only at 1/4 resolution"]
      ]);
      tb.innerHTML = "<thead><tr><th>Stage</th><th class=\"num\">Resolution</th><th class=\"num\">Hypotheses</th><th class=\"num\">Cells</th><th class=\"num\">Memory</th></tr></thead><tbody>" +
        r.stages.map((q, i) => `<tr><td>${i + 1}</td><td class="num">${Math.ceil(p.W / q.s)}×${Math.ceil(p.H / q.s)}</td><td class="num">${q.D}</td><td class="num">${comma(q.el)}</td><td class="num">${gbStr(q.gb)}</td></tr>`).join("") +
        `<tr class="tot"><td>Total</td><td></td><td></td><td class="num">${comma(r.el)}</td><td class="num">${gbStr(r.gb)}</td></tr></tbody>`;
      tb.style.display = "";
    } else {
      out.innerHTML = resHTML([
        ["Volume shape", `${Math.ceil(p.W / p.s)} × ${Math.ceil(p.H / p.s)} × ${r.dz} × ${p.C}`, p.mode === "one" ? "W/s × H/s × D/s × C (stereo subsamples disparity too)" : "W/s × H/s × D × C (one plane per depth hypothesis)"],
        ["One volume", gbStr(r.gb), (bytes === 4 ? "float32" : "float16") + "; training keeps several for backprop"],
        ["One 3×3×3 convolution, C → C", bigStr(r.macs3) + " MACs", "cells × C × C × 27"]
      ]);
      tb.style.display = "none";
    }
    $("#ls3MCap").textContent = NAMES[pre] + " preset; change any input to explore.";
  }
  function init() {
    segInit("ls3MPre", pre, v => { load(+v); render(); });
    setS = segInit("ls3MS", MEM_PRESETS[pre].s, v => { p.s = +v; render(); });
    segInit("ls3MB", bytes, v => { bytes = +v; render(); });
    load(pre);
    const bindN = (id, k) => $(id).addEventListener("input", e => { const v = Math.round(+e.target.value); if (v > 0) { p[k] = v; render(); } });
    bindN("#ls3MW", "W"); bindN("#ls3MH", "H"); bindN("#ls3MD", "D"); bindN("#ls3MC", "C");
    render();
  }
  return { init, render };
})();

/* ================= W5: plane sweep on the shared room ================= */
const Sweep = (function () {
  const W = 240, H = 180, NP = 64, Z0 = 2, Z1 = 14;
  const PIX = [[120, 80, "B front"], [198, 106, "A"], [62, 112, "E"], [38, 108, "C behind E"], [148, 88, "D plain"], [120, 160, "ground"]];
  let views = null, planes = null, pi = 43, nv = 3, rad = 1, bestHalf = false, sel = 0, px = PIX[0].slice(0, 2), depthRes = null, slice = null;
  const SRC = { 2: [3], 3: [1, 3], 5: [0, 1, 3, 4] };
  function ensure() {
    if (views) return;
    views = ROOM.azimuths.map(a => { const cam = roomCam(a, W, H); return { cam, img: renderRoom(cam) }; });
    planes = sweepPlanes(NP, Z0, Z1);
  }
  const ref = () => views[2], srcs = () => SRC[nv].map(i => views[i]);
  function curve() {
    /* cost of the selected pixel at every plane (window as chosen) */
    const k = px[1] * W + px[0];
    return planes.map(z0 => sweepSlice(ref(), srcs(), z0, rad, bestHalf)[k]);
  }
  function paintRef() {
    const cv = $("#ls3Ref"), g = cv.getContext && cv.getContext("2d"); if (!g) return;
    cv.width = W; cv.height = H;
    const img = g.createImageData(W, H), R = ref().img, cols = ROOM.boxes.map(b => rgbOf(b.c)), gr = rgbOf("--line"), sky = rgbOf("--bg"), acc = rgbOf("--hot");
    const lit = slice;
    for (let k = 0; k < W * H; k++) {
      const o = R.O[k]; let c;
      if (o < 0) c = sky; else { const base = o === 5 ? gr : cols[o], t = R.I[k]; c = mix([0, 0, 0], base, 0.35 + 0.9 * t).map(v => Math.min(255, v)); }
      if (lit && lit[k] === lit[k] && lit[k] < 4e-4) c = mix(c, acc, 0.75);
      img.data[4 * k] = c[0]; img.data[4 * k + 1] = c[1]; img.data[4 * k + 2] = c[2]; img.data[4 * k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = css("--ink"); g.lineWidth = 1.5; g.beginPath(); g.arc(px[0] + 0.5, px[1] + 0.5, 5, 0, 2 * Math.PI); g.stroke();
  }
  function paintDepth() {
    const cv = $("#ls3Dep"), g = cv.getContext && cv.getContext("2d"); if (!g) return;
    cv.width = W; cv.height = H;
    const img = g.createImageData(W, H), near = rgbOf("--accent"), far = rgbOf("--sunk"), none = rgbOf("--bg"), badc = rgbOf("--bad");
    const R = ref().img;
    for (let k = 0; k < W * H; k++) {
      let c;
      const z = depthRes ? depthRes.dep[k] : R.Z[k];
      if (!(z === z)) c = none;
      else {
        const t = (1 / z - 1 / Z1) / (1 / Z0 - 1 / Z1);
        c = mix(far, near, Math.max(0, Math.min(1, t)));
        if (depthRes && Math.abs(z - R.Z[k]) / R.Z[k] >= 0.05) c = mix(c, badc, 0.6);
      }
      img.data[4 * k] = c[0]; img.data[4 * k + 1] = c[1]; img.data[4 * k + 2] = c[2]; img.data[4 * k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  function plot() {
    const svg = $("#ls3SwSvg"); clear(svg);
    const c = curve(), finite = c.filter(v => v === v), ymax = Math.max(1e-4, ...finite) * 1.1;
    const fr = frame(svg, { W: 640, H: 220, x0: 1 / Z0, x1: 1 / Z1, y0: 0, y1: ymax, xt: [2, 3, 4, 5, 7, 10, 14].map(z => 1 / z), xf: (v) => fx(1 / v, 0) + " m", yt: ticks(0, ymax, 4), yf: (v) => fx(v * 1000, 1), xl: "plane depth z (spaced evenly in 1/z)", yl: "variance ×1000" });
    svgEl("path", { d: c.map((v, i) => v === v ? (i && c[i - 1] === c[i - 1] ? "L" : "M") + fr.X(1 / planes[i]).toFixed(1) + " " + fr.Y(v).toFixed(1) : "").join(" "), fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    const k = px[1] * W + px[0], zt = ref().img.Z[k];
    let bi = -1; c.forEach((v, i) => { if (v === v && (bi < 0 || v < c[bi])) bi = i; });
    if (zt === zt) { svgEl("line", { x1: fr.X(1 / zt), y1: fr.T, x2: fr.X(1 / zt), y2: fr.Y(0), stroke: css("--ink"), "stroke-dasharray": "4 3" }, svg); txt(svg, { x: fr.X(1 / zt) + 4, y: fr.T + 12, "font-size": 11, style: `fill:${css("--ink")}` }, "true " + fx(zt, 2) + " m"); }
    svgEl("line", { x1: fr.X(1 / planes[pi]), y1: fr.T, x2: fr.X(1 / planes[pi]), y2: fr.Y(0), stroke: css("--hot"), "stroke-width": 1.5 }, svg);
    if (bi >= 0) { svgEl("circle", { cx: fr.X(1 / planes[bi]), cy: fr.Y(c[bi]), r: 4.5, fill: css("--bad") }, svg); }
    const name = PIX.find(q => q[0] === px[0] && q[1] === px[1]);
    $("#ls3SwRes").innerHTML = resHTML([
      ["Pixel", "(" + px[0] + ", " + px[1] + ")" + (name ? " · " + name[2] : ""), zt === zt ? "true depth " + fx(zt, 2) + " m" : "no surface"],
      ["Lowest cost", bi >= 0 ? fx(planes[bi], 2) + " m" : "–", bi >= 0 && zt === zt ? "error " + fx(100 * Math.abs(planes[bi] - zt) / zt, 1) + "% of depth" : ""],
      ["Current plane", fx(planes[pi], 2) + " m", "lit pixels: variance below 0.4 × 10⁻³"]
    ]);
  }
  function statsHTML() {
    if (!depthRes) return "";
    const n = ["A", "B", "C", "D (plain)", "E", "ground", "all"];
    return "<thead><tr><th>Surface</th><th class=\"num\">Pixels</th><th class=\"num\">Within 5%</th><th class=\"num\">Mean error</th></tr></thead><tbody>" +
      depthRes.stats.map((s, i) => `<tr${i === 6 ? " class=\"tot\"" : ""}><td>${n[i]}</td><td class="num">${comma(s.n)}</td><td class="num">${fx(100 * s.ok, 0)}%</td><td class="num">${fx(100 * s.mre, 1)}%</td></tr>`).join("") + "</tbody>";
  }
  function render() {
    ensure();
    $("#ls3PZo").textContent = fx(planes[pi], 2) + " m";
    slice = sweepSlice(ref(), srcs(), planes[pi], rad, bestHalf);
    paintRef(); paintDepth(); plot();
    const tb = $("#ls3SwTab"); tb.innerHTML = statsHTML(); tb.style.display = depthRes ? "" : "none";
    $("#ls3DepCap").textContent = depthRes ? "Plane-sweep depth (" + nv + " views, " + (2 * rad + 1) + "×" + (2 * rad + 1) + " window" + (bestHalf ? ", best half" : "") + "); red tint: more than 5% off" : "True depth of the reference view (press Compute to replace it with the plane-sweep result)";
  }
  function settingsChanged() { depthRes = null; render(); }
  function init() {
    segInit("ls3SwV", nv, v => { nv = +v; settingsChanged(); });
    segInit("ls3SwR", rad, v => { rad = +v; settingsChanged(); });
    segInit("ls3SwP", sel, v => { sel = +v; px = PIX[sel].slice(0, 2); render(); });
    $("#ls3PZ").value = pi;
    $("#ls3PZ").addEventListener("input", e => { pi = +e.target.value; render(); });
    $("#ls3BH").addEventListener("change", e => { bestHalf = e.target.checked; settingsChanged(); });
    $("#ls3Run").addEventListener("click", () => {
      /* up to a few seconds on a phone for 5 views and a 5×5 window: show that it is working */
      const b = $("#ls3Run"); b.disabled = true; b.textContent = "Computing…";
      setTimeout(() => { ensure(); depthRes = sweepAll(ref(), srcs(), planes, rad, bestHalf); b.disabled = false; b.textContent = "Compute the full depth map"; render(); }, 30);
    });
    $("#ls3Ref").addEventListener("click", e => {
      const r = e.target.getBoundingClientRect(); if (!r.width) return;
      px = [Math.max(0, Math.min(W - 1, Math.floor((e.clientX - r.left) / r.width * W))), Math.max(0, Math.min(H - 1, Math.floor((e.clientY - r.top) / r.height * H)))];
      render();
    });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Depth from disparity?", "Rectified pair, focal length f (px), baseline B (m): d = x<sub>L</sub> − x<sub>R</sub> = fB/Z, so Z = fB/d. Same row in both images; Y drops out. KITTI: f = 718.9 px, B = 0.537 m, so 12.87 px is 30 m."],
  ["How does depth error grow with range?", "σ<sub>Z</sub> ≈ Z²σ<sub>d</sub>/(fB); relative error Zσ<sub>d</sub>/(fB). Convexity adds an upward bias Zσ<sub>d</sub>²/d². Shared street front camera with a 0.54 m baseline, σ<sub>d</sub> = 0.5 px: 13.4 m spread at 128.4 m (4.8 px of disparity)."],
  ["The four steps of classical stereo (Scharstein and Szeliski 2002)?", "Matching cost per pixel and disparity (SAD, NCC, census) → aggregation over a support region → disparity choice (winner-take-all or global energy) → refinement (sub-pixel fit, left-right check, filtering)."],
  ["Semi-global matching in one line?", "L<sub>r</sub>(p,d) = C(p,d) + min(L<sub>r</sub>(p−r,d), L<sub>r</sub>(p−r,d±1) + P<sub>1</sub>, min<sub>k</sub> L<sub>r</sub>(p−r,k) + P<sub>2</sub>) − min<sub>k</sub> L<sub>r</sub>(p−r,k), summed over 8 (better 16) directions, then winner-take-all. P<sub>1</sub>: slopes; P<sub>2</sub>: jumps. O(WHD) per direction."],
  ["Why census in hardware matchers?", "Bit string of 'neighbour darker than centre', compared by Hamming distance: invariant to monotonic gain and exposure differences between the cameras, robust to outlier pixels, and needs only comparisons and popcounts. Weak on low contrast."],
  ["What does the left-right check catch?", "Disparities computed with each image as reference must agree: D<sub>R</sub>(x − D<sub>L</sub>(x)) ≈ D<sub>L</sub>(x). Occluded pixels (left of foreground objects, width = disparity difference) and mismatches fail; fill them from the background side."],
  ["Soft-argmin and its gradient?", "p = softmax(−c), d̂ = Σ d p<sub>d</sub> (GC-Net 2017). Differentiable and sub-pixel; ∂d̂/∂c<sub>j</sub> = −p<sub>j</sub>(j − d̂). Correct only for a unimodal, symmetric distribution."],
  ["Soft-argmin bias and its fixes?", "Two peaks: d̂ − d* = w(d₂ − d*) (0.3 × 24 = 7.2 px). Flat floor ε: ε((D−1)/2 − d*). Fixes: train the distribution to be unimodal (AcfNet), average only in a window around the mode (PDS, δ = 4), refine iteratively near the current estimate."],
  ["Correlation, concatenation, group-wise volumes?", "Correlation (DispNetC): one dot product per disparity, cheap, lossy. Concatenation (GC-Net, PSMNet): 2F channels, complete, the 3D CNN must learn similarity. Group-wise (GwcNet): G dot products per cell (40 groups of 8 channels), explicit and richer."],
  ["RAFT-Stereo in three parts?", "All-pairs correlation along rows (H × W × W) with a 4-level pyramid; a current disparity and hidden state; repeated GRU updates that look up the correlation near the estimate and add a correction (22 iterations in training, 32 at test; loss weights γ<sup>N−i</sup>, γ = 0.9). No 3D convolutions."],
  ["Plane-induced homography?", "Plane n<sup>T</sup>X<sub>r</sub> = z₀ in the reference camera, X<sub>s</sub> = RX<sub>r</sub> + t: x<sub>s</sub> ∼ K<sub>s</sub>(R + t n<sup>T</sup>/z₀)K<sub>r</sub><sup>−1</sup>x<sub>r</sub>. With n<sup>T</sup>X + d = 0 the sign is minus (Hartley and Zisserman). Sample planes evenly in 1/z."],
  ["MVSNet and CasMVSNet in numbers?", "MVSNet: 32-ch features at ¼, D = 256 planes, variance over views, 3D U-Net, expectation over depth; DTU 0.462 mm overall; one DTU volume 3.88 GB. CasMVSNet: 48/32/8 hypotheses at ¼/½/1 with intervals 4×/2×/1×; 0.355 mm, 5,345 MB vs 10,823 MB."],
  ["Fusing and scoring MVS?", "Keep pixels confirmed by other views (geometric consistency), back-project and merge; or average truncated signed distances per voxel (Curless and Levoy 1996, KinectFusion 2011) and run marching cubes. DTU: accuracy and completeness in mm; Tanks and Temples: precision, recall and F at a threshold τ."]
];

/* ================= quiz ================= */
const QS = [
  { id: "zfbd", type: "numeric", diff: 1,
    stem: "<p>A rectified stereo pair has f = 700 px and a baseline of 0.5 m. A pixel has a disparity of 7 px. How far away is the point, in metres?</p>",
    answer: 50, tol: 0.5, unit: "m",
    mistakes: { "0.02": "That is d/(fB), the inverse. Depth is fB/d = 700 × 0.5 / 7.", "2450": "That multiplies f, B and d. Depth falls with disparity: Z = fB/d.", "5": "Check the units: fB = 350 px·m, and 350 / 7 = 50 m." },
    explain: "<p>Z = fB/d = 700 × 0.5 / 7 = 50 m. Disparity and depth are inversely proportional: 14 px would be 25 m.</p>" },
  { id: "rect", type: "single", diff: 1,
    stem: "<p>What is the main reason stereo pipelines rectify the two images before matching?</p>",
    options: [
      ["It removes lens distortion, which is the main source of matching errors.", "Undistortion is usually done in the same warp, but it is not the point of rectification; an undistorted, unrectified pair still has slanted epipolar lines."],
      ["It makes every epipolar line a horizontal row, so the match of pixel (x, y) is searched only among (x − d, y).", "Correct. With both cameras rotated to a common orientation along the baseline, E = [t]<sub>×</sub> with t along x, and the constraint reduces to y′ = y (M2). The search becomes one-dimensional and regular, which makes cost volumes simple."],
      ["It equalizes the brightness of the two images so SAD costs work.", "Rectification is a geometric warp; brightness differences are handled by the cost (census, NCC) or by learned features."],
      ["It increases the baseline, which lowers the depth error.", "A warp cannot change where the cameras are; the baseline is fixed by the rig."]
    ], correct: [1],
    explain: "<p>Rectification is a pair of rotation homographies H = K R<sub>rect</sub> R<sub>i</sub><sup>T</sup> K<sup>−1</sup> (15.1) that make the epipolar lines rows. It breaks down when the epipole is inside the image, as for a camera moving forward.</p>" },
  { id: "hard", type: "multi", diff: 1,
    stem: "<p>Where does local window matching (winner-take-all over SAD or census) typically fail? Select all that apply.</p>",
    options: [
      ["Textureless surfaces such as a plain wall", "Correct. Every patch along the row looks the same, so the cost curve is flat and noise picks the winner (94% wrong on the plain stretch in the scanline widget)."],
      ["Strips that are occluded in the other image", "Correct. There is no correct match at all; the left-right check flags them."],
      ["Repeated patterns such as fences or tiles", "Correct. Several disparities fit equally well, one per period of the pattern."],
      ["Well-textured surfaces facing the cameras", "Wrong. That is the easy case: with a 5-pixel window the textured background in the widget was 97% right."]
    ], correct: [0, 1, 2],
    explain: "<p>Local matching needs a unique signature inside the window. Propagation (SGM), learned context (3D convolutions, iterations) and monocular priors address the first and third cases; occlusions need detection and filling.</p>" },
  { id: "acccomp", type: "single", diff: 1,
    stem: "<p>A multi-view stereo method outputs only the 10% of points it is most confident about. On DTU, what happens to its accuracy and completeness?</p>",
    options: [
      ["Both improve, because the remaining points are more accurate.", "Completeness measures distances from the reference points to the reconstruction; large unreconstructed areas make those distances large."],
      ["Accuracy improves or stays good; completeness gets much worse.", "Correct. Accuracy is the mean distance from reconstructed points to the reference, so dropping doubtful points helps it; completeness is the mean distance from reference points to the reconstruction, and missing regions hurt it. That is why both are reported."],
      ["Accuracy gets worse; completeness improves.", "Reversed: fewer, better points help accuracy and hurt completeness."],
      ["Neither changes, because DTU only scores the overall mean.", "DTU reports accuracy and completeness separately, and 'overall' is their average."]
    ], correct: [1],
    explain: "<p>The same trade-off appears as precision and recall on Tanks and Temples, combined in an F-score at a distance threshold τ.</p>" },
  { id: "sigz", type: "numeric", diff: 2,
    stem: "<p>A stereo rig has f = 1,000 px and B = 0.3 m, and its matcher has a disparity error of σ<sub>d</sub> = 0.25 px. What is the depth spread σ<sub>Z</sub> at 30 m, in metres (first-order formula)?</p>",
    answer: 0.75, tol: 0.01, unit: "m",
    mistakes: { "0.025": "That is Zσ<sub>d</sub>/(fB), the relative error (2.5%). The spread in metres needs one more factor of Z: Z²σ<sub>d</sub>/(fB) = 900 × 0.25 / 300.", "2.5": "Check: Z²σ<sub>d</sub>/(fB) = 900 × 0.25 / 300 = 0.75, not 900 × 0.25 / 90.", "0.0083": "Inverted: depth error grows with Z², it does not shrink." },
    explain: "<p>σ<sub>Z</sub> = Z²σ<sub>d</sub>/(fB) = 30² × 0.25 / (1000 × 0.3) = 0.75 m, 2.5% of the range. The disparity at 30 m is 10 px. At 60 m the spread would be 3 m.</p>" },
  { id: "p1p2", type: "single", diff: 2,
    stem: "<p>In semi-global matching, what do the two penalties P<sub>1</sub> and P<sub>2</sub> (P<sub>2</sub> ≥ P<sub>1</sub>) encode?</p>",
    options: [
      ["P<sub>1</sub> penalizes a change of one disparity level between neighbours (slanted surfaces), P<sub>2</sub> any larger jump (depth discontinuities).", "Correct. Keeping the disparity is free, a one-level step costs P<sub>1</sub>, a larger jump P<sub>2</sub>; Hirschmüller lowers P<sub>2</sub> at strong intensity edges so that jumps are cheaper where objects end."],
      ["P<sub>1</sub> weights the matching cost and P<sub>2</sub> the occlusion cost.", "SGM has no explicit occlusion term; occlusions are found afterwards by the left-right check."],
      ["P<sub>1</sub> is used on horizontal paths and P<sub>2</sub> on vertical ones.", "Both penalties apply on every path direction."],
      ["P<sub>1</sub> and P<sub>2</sub> are the thresholds of the left-right check.", "The left-right check uses a disagreement threshold of about one pixel, unrelated to the path penalties."]
    ], correct: [0],
    explain: "<p>The penalty structure is a truncated smoothness prior: small slopes are cheap, all large jumps cost the same, so depth edges are not smeared. In the scanline widget, raising P<sub>2</sub> carries the disparity across the plain stretch.</p>" },
  { id: "softbug", type: "code", diff: 2,
    stem: "<p>A colleague's disparity head always predicts disparities near the <i>worst</i> match. What is wrong?</p><pre><code>def soft_argmin(cost):          # cost: [D, H, W], low = good match\n    p = softmax(cost, dim=0)\n    d = arange(D).view(D, 1, 1)\n    return (p * d).sum(dim=0)</code></pre>",
    options: [
      ["The softmax should be over −cost, so that low costs get high probability.", "Correct. softmax(cost) gives the most weight to the highest cost, the worst match. GC-Net's soft-argmin is Σ d·σ(−c<sub>d</sub>). (A network can learn around a sign error by negating its costs, but a hand-made or pretrained cost will not.)"],
      ["The softmax should be over the spatial dimensions, not over disparity.", "The probability must be a distribution over disparities at each pixel, so dim = 0 (the D axis) is right."],
      ["arange(D) must start at 1, because disparity 0 is invalid.", "Disparity 0 is a valid hypothesis (a point at infinity)."],
      ["The sum should be a max: the expectation is not differentiable.", "The expectation is the differentiable part; a max (argmax) has zero gradient almost everywhere."]
    ], correct: [0],
    explain: "<p>Low cost should mean high probability: p = softmax(−c). Also check that the costs are scaled so the distribution is peaked; flat distributions pull the estimate towards the middle of the range.</p>" },
  { id: "mvsorder", type: "order", diff: 2,
    stem: "<p>Put MVSNet's steps in order, from images to depth map.</p>",
    items: ["2D CNN features for the reference and source images (¼ resolution, 32 channels)", "Warp each source feature map onto D fronto-parallel planes of the reference frustum by homographies", "Combine the N feature volumes by their element-wise variance", "Regularize the cost volume with a 3D U-Net and apply a softmax along depth", "Take the expected depth over the planes (soft-argmin)", "Refine the depth map with the reference image and filter it by photometric and geometric consistency"],
    start: [2, 0, 4, 1, 5, 3],
    explain: "<p>Features → differentiable homography warping → variance cost volume → 3D regularization and softmax → depth regression → refinement and filtering, then fusion of all views' depth maps.</p>" },
  { id: "memq", type: "numeric", diff: 2,
    stem: "<p>An MVS network builds one cost volume for a 1280 × 960 image with features at ¼ resolution, 192 depth planes and 32 channels, stored in float32. How many gigabytes (10⁹ bytes) is that one volume?</p>",
    answer: 1.887, tol: 0.02, unit: "GB",
    mistakes: { "0.472": "That is the number of values (472 M) without the 4 bytes of float32.", "30.2": "That forgets the downsampling: features are 320 × 240, not 1280 × 960.", "7.55": "That applies the ¼ to only one dimension; both width and height are divided by 4.", "0.944": "That is float16 (2 bytes); the question says float32." },
    explain: "<p>320 × 240 × 192 × 32 = 471.9 M values × 4 bytes = 1.887 GB, for one tensor; the 3D network's intermediate volumes multiply it during training.</p>" },
  { id: "twopk", type: "numeric", diff: 3,
    stem: "<p>A pixel's disparity distribution puts 75% of its mass in a narrow symmetric peak at the true disparity 30 and 25% in a narrow peak at 70 (a repeated pattern). By how many pixels does the soft-argmin miss the true disparity?</p>",
    answer: 10, tol: 0.2, unit: "px",
    mistakes: { "40": "40 is the soft-argmin's estimate; the question asks for the error, 40 − 30.", "0": "The argmax would be exact; the soft-argmin is the mean of the whole distribution.", "17.5": "That is 0.25 × 70; the error is w(d₂ − d*) = 0.25 × (70 − 30)." },
    explain: "<p>The mean of a mixture is the mixture of means: 0.75 × 30 + 0.25 × 70 = 40, an error of w(d₂ − d*) = 10 px (M3). A window of ±4 around the mode would return 30.</p>" },
  { id: "grad", type: "single", diff: 3,
    stem: "<p>With p = softmax(−c) and d̂ = Σ<sub>d</sub> d·p<sub>d</sub>, what is ∂d̂/∂c<sub>j</sub>?</p>",
    options: [
      ["−p<sub>j</sub>(j − d̂)", "Correct. Using ∂p<sub>d</sub>/∂c<sub>j</sub> = −p<sub>d</sub>(δ<sub>dj</sub> − p<sub>j</sub>): Σ d·(−p<sub>d</sub>δ<sub>dj</sub> + p<sub>d</sub>p<sub>j</sub>) = −j p<sub>j</sub> + p<sub>j</sub>d̂. Lowering the cost of a disparity above the estimate raises d̂."],
      ["−j·p<sub>j</sub>", "This drops the normalization term p<sub>j</sub>d̂ that comes from the softmax denominator."],
      ["p<sub>j</sub>(1 − p<sub>j</sub>)", "That is the derivative of a softmax output with respect to its own logit, not of the expectation."],
      ["0 except at the argmin", "That describes the hard argmin, whose gradient is zero almost everywhere; the soft-argmin's is non-zero for every disparity with probability."]
    ], correct: [0],
    explain: "<p>The gradient is the probability times the signed distance from the current estimate (M3). It explains both the trainability and the bias: far disparities with small probability still pull the estimate.</p>" },
  { id: "cas", type: "multi", diff: 3,
    stem: "<p>Which statements about CasMVSNet are correct? Select all that apply.</p>",
    options: [
      ["It sweeps 48, 32 and 8 depth hypotheses in three stages, with intervals of 4×, 2× and 1× MVSNet's.", "Correct, as in the paper's design section."],
      ["Each stage searches only around the previous stage's estimate, so an early error larger than the next band cannot be recovered.", "Correct. That is the cascade's failure mode, for example on thin structures that disappear at quarter resolution."],
      ["On DTU it used about half of MVSNet's GPU memory (5,345 MB against 10,823 MB) and was more accurate (0.355 mm against 0.551 mm overall).", "Correct, from its table 1 (the MVSNet row is the cascade paper's own evaluation, not MVSNet's 0.462 mm)."],
      ["Its final stage runs at a quarter of the image resolution, like MVSNet.", "Wrong. The stages run at ¼, ½ and full width; the final depth map is at full resolution."]
    ], correct: [0, 1, 2],
    explain: "<p>At 1600 × 1184 the three stages hold 36.0 M cells, against 485 M for one full-resolution sweep with 256 planes: 13.5 times fewer (M5).</p>" },
  { id: "hsign", type: "single", diff: 3,
    stem: "<p>Reference and source cameras are related by X<sub>s</sub> = R X<sub>r</sub> + t (column vectors, world-to-camera poses). For the fronto-parallel plane z = z₀ in the reference camera, n = (0, 0, 1), which map sends reference pixels to source pixels?</p>",
    options: [
      ["x<sub>s</sub> ∼ K<sub>s</sub>(R + t n<sup>T</sup>/z₀)K<sub>r</sub><sup>−1</sup>x<sub>r</sub>", "Correct. On the plane n<sup>T</sup>X<sub>r</sub>/z₀ = 1, so X<sub>s</sub> = RX<sub>r</sub> + t·n<sup>T</sup>X<sub>r</sub>/z₀ = (R + tn<sup>T</sup>/z₀)X<sub>r</sub> (M4)."],
      ["x<sub>s</sub> ∼ K<sub>s</sub>(R − t n<sup>T</sup>/z₀)K<sub>r</sub><sup>−1</sup>x<sub>r</sub>", "This is the Hartley–Zisserman form for a plane written n<sup>T</sup>X + d = 0 (so d = −z₀ here); with the plane n<sup>T</sup>X = z₀ the sign is plus. Check by projecting one 3D point."],
      ["x<sub>s</sub> ∼ K<sub>s</sub>R K<sub>r</sub><sup>−1</sup>x<sub>r</sub>", "That is the pure-rotation homography; it is right only for planes at infinity or t = 0."],
      ["x<sub>s</sub> ∼ K<sub>r</sub>(R<sup>T</sup> + t n<sup>T</sup> z₀)K<sub>s</sub><sup>−1</sup>x<sub>r</sub>", "The direction and the scaling are wrong: this maps source to reference with z₀ multiplied instead of divided."]
    ], correct: [0],
    explain: "<p>The sign depends on how the plane is written, not on the geometry. As z₀ → ∞ the map tends to the rotation homography, as it must.</p>" },
  { id: "fs", type: "single", diff: 3,
    stem: "<p>FoundationStereo's table 2 reports Middlebury BP-2 of 5.5% when trained on Scene Flow only and 1.1% when trained on any data except the four test sets (including its 1 M-pair synthetic FSD). RAFT-Stereo trained on Scene Flow only has 12.6%. Which conclusion does the table support best?</p>",
    options: [
      ["The architecture and the training data both help, and on Middlebury the data accounts for the larger part of the gain.", "Correct. Same data (Scene Flow): 12.6% → 5.5% from the model; same model: 5.5% → 1.1% from the data. Both are zero-shot, so neither saw Middlebury."],
      ["FoundationStereo beats every fine-tuned model on Middlebury.", "The table is zero-shot only; fine-tuned leaderboard results are a different setting and must not be mixed in."],
      ["Synthetic data is enough; real data would not help.", "The table does not test adding real target-domain data; it only shows zero-shot generalization."],
      ["RAFT-Stereo's architecture is obsolete because 12.6% is worse than 5.5%.", "The comparison is one setting on one benchmark; RAFT-style iterative refinement is part of FoundationStereo itself (GRU updates after a soft-argmin initialization)."]
    ], correct: [0],
    explain: "<p>Read ablation-style tables by holding one factor fixed at a time, and keep zero-shot and fine-tuned settings apart.</p>" }
];

/* ================= interview practice ================= */
const OES = [
  { id: "rig", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the depth of a point from its disparity in a rectified stereo pair, then its uncertainty. A customer needs 5% depth error at 40 m from a stereo camera on a truck. Size the rig and say what else you would check.",
    model: `<p><b>Derivation.</b> OpenCV axes, left camera at the origin, right camera at (B, 0, 0) with the same rotation and intrinsics. x<sub>L</sub> = fX/Z + c<sub>x</sub>, x<sub>R</sub> = f(X − B)/Z + c<sub>x</sub>, so d = x<sub>L</sub> − x<sub>R</sub> = fB/Z and Z = fB/d; the rows agree, so the search is along a row. Linearizing, |dZ/dd| = fB/d² = Z²/(fB), so σ<sub>Z</sub> ≈ Z²σ<sub>d</sub>/(fB) and σ<sub>Z</sub>/Z ≈ Zσ<sub>d</sub>/(fB). Second order: E[Z] − Z ≈ Zσ<sub>d</sub>²/d², an upward bias.</p>
<p><b>Sizing.</b> 5% at 40 m: fB ≥ Zσ<sub>d</sub>/0.05 = 40σ<sub>d</sub>/0.05 = 800σ<sub>d</sub>. With σ<sub>d</sub> = 0.5 px, fB ≥ 400 px·m, e.g. f = 1,000 px (a 1920-px sensor with a 88° lens is about 1,000 px) and B = 0.4 m; with σ<sub>d</sub> = 0.25 px, B = 0.2 m suffices. The disparity at 40 m is then 10 px.</p>
<p><b>Other checks.</b> Near limit: fB/D<sub>max</sub> = 400/192 ≈ 2.1 m with a 192 px search; does the customer need closer? Compute: D<sub>max</sub> sets the cost-volume size. Calibration: a 0.1 px drift in rectification is a 1% error at 40 m and grows with range; a wide rig on a truck flexes, so plan online recalibration. Measure σ<sub>d</sub> on the customer's data (rain, night, low texture), not on Scene Flow. Report error by range bin with confidence.</p>`,
    must: ["Derives d = fB/Z from the two projections", "Derives σ<sub>Z</sub> ≈ Z²σ<sub>d</sub>/(fB)", "Inverts it to size fB for the requirement"],
    nice: ["Mentions the second-order bias", "Checks the near limit fB/D<sub>max</sub>"],
    senior: ["Raises calibration stability and measuring σ<sub>d</sub> on target data"],
    flags: ["Says depth error grows linearly with range", "Treats baseline as free"],
    follow: ["How does a constant rectification error of 0.1 px affect depth at 10 m and at 80 m?", "Why is the error lopsided between under- and over-estimated disparity?", "What changes if the cameras have different principal points?"] },
  { id: "softw", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why did GC-Net introduce the soft-argmin, what does it compute, and when does it give the wrong answer? How do modern networks deal with that?",
    model: `<p><b>Why.</b> Argmin over the cost is piecewise constant: zero gradient almost everywhere, integer outputs. To train end to end with a disparity loss, GC-Net turns costs into probabilities p = softmax(−c) and outputs the expectation d̂ = Σ d p<sub>d</sub>. It is differentiable (∂d̂/∂c<sub>j</sub> = −p<sub>j</sub>(j − d̂)), gives sub-pixel values, and trains with L1.</p>
<p><b>When it fails.</b> It is a mean. For a two-peaked distribution (repeated texture, the background behind a thin object) it lands between the peaks: error w(d₂ − d*), e.g. 0.3 × 24 = 7.2 px, at a disparity the network itself thinks unlikely. A flat floor of uncertainty pulls uncertain pixels towards the middle of the disparity range, which is a large depth error for far, textureless pixels near d = 0. GC-Net's paper notes the multi-modal weakness and relies on the regularization to make distributions unimodal.</p>
<p><b>Fixes.</b> (1) Supervise the distribution, not only its mean: AcfNet pulls it towards softmax(−|d − d<sub>gt</sub>|/σ) with σ from a predicted confidence. (2) Read out locally: PDS averages in a window of ±δ (δ = 4) around the mode; top-k variants do the same. (3) Iterative refinement (RAFT-Stereo, IGEV, FoundationStereo's GRU stage) looks up the cost only near the current estimate, so a far peak stops mattering. Also: temperature or learned cost scaling to keep distributions peaked, and reporting the entropy as a confidence.</p>`,
    must: ["States the expectation formula and why argmin cannot be trained", "Explains the bias between peaks", "Names at least one fix"],
    nice: ["Gives the gradient", "Mentions the flat-floor pull towards mid-range"],
    senior: ["Connects to uncertainty output and downstream use (confidence, entropy)"],
    flags: ["Calls soft-argmin a mode estimator", "Claims it is always unbiased because it is sub-pixel"],
    follow: ["What is the soft-argmin's gradient when the distribution is one-hot?", "Why does the windowed estimator keep sub-pixel accuracy?", "How would you detect two-peaked pixels at inference?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A stereo network fine-tuned on KITTI is deployed on a new vehicle with 1920 × 1080 cameras 0.30 m apart. Far objects come out too far and noisy, white walls and the sky get depths of a few tens of metres, and the left edge of every obstacle has a band of wrong depth. Diagnose and fix.",
    model: `<p><b>Different disparity geometry.</b> KITTI's fB is 386 px·m; the new rig's fB depends on its focal length, and a 1920-px image changes the disparity range. If the model's D<sub>max</sub> and training distribution do not match, near objects may exceed the search range and far ones have tiny disparities. Recompute fB from the calibration, convert depth with the new fB, and resize inputs or retrain the disparity range accordingly.</p>
<p><b>Too far and noisy at range.</b> Expected from σ<sub>Z</sub> = Z²σ<sub>d</sub>/(fB) with a shorter baseline (0.30 m vs 0.54 m) and the convexity bias Zσ<sub>d</sub>²/d², which overestimates depth when d is small. Also check rectification: a vertical misalignment or a small rotation error shifts disparities by a constant, which dominates far away. Verify on a target at known range; recalibrate.</p>
<p><b>Walls and sky at mid-range.</b> Textureless pixels with flat distributions are pulled by the soft-argmin towards the middle of the disparity range (ε((D−1)/2 − d*)), which maps to tens of metres. Fixes: confidence (entropy, left-right check) to mask them, a windowed or iterative readout, models with monocular priors (FoundationStereo-style) that know sky is far and walls are planar.</p>
<p><b>Band at the left edge of obstacles.</b> The occlusion strip: background pixels the right camera cannot see, width = disparity difference. Detect with the left-right check, fill from the background side, and do not use those pixels for obstacle extent.</p>
<p><b>Process.</b> Evaluate on a labelled set from the new vehicle by range bin and region type before and after each fix; consider zero-shot foundation models as a baseline before fine-tuning on new data.</p>`,
    must: ["Recomputes fB for the new rig and checks the disparity range", "Explains far-range error and bias from the formula", "Identifies the occlusion band and the left-right check"],
    nice: ["Soft-argmin pull towards mid-range on textureless pixels", "Rectification and calibration errors"],
    senior: ["Proposes per-range, per-region evaluation and a zero-shot baseline"],
    flags: ["Only suggests 'more training data'", "Ignores calibration"],
    follow: ["How would you measure σ<sub>d</sub> on the new vehicle without LiDAR?", "Which confidence signal would you give the planner?", "How large an error does a 0.2 px constant disparity offset cause at 60 m?"] },
  { id: "drone", code: "S", label: "System design", diff: 3,
    prompt: "Design dense 3D reconstruction for a building-inspection drone service: about 2,000 photos per site, results by the next morning, centimetre-level accuracy on façades, and a report of where the model is unreliable.",
    model: `<p><b>Pipeline.</b> Capture plan with 70–80% overlap and oblique views (MVS needs parallax and multiple views per point). SfM with GPS priors (15.2): features, matching with retrieval for candidate pairs, bundle adjustment; check reprojection error and ground control points for scale and absolute accuracy.</p>
<p><b>Dense stage.</b> Per image, choose 5–10 source views by overlap and triangulation angle. Options: PatchMatch MVS (COLMAP-style: slanted planes, pixelwise view selection, geometric filtering) as the accurate, well-understood baseline; or a cascade network (CasMVSNet-style) for speed on GPUs; size the memory first (full-resolution 20-MP images do not fit one cost volume; tile or use a cascade). Depth sampled evenly in inverse depth over each view's range from the sparse points.</p>
<p><b>Fusion and outputs.</b> Geometric-consistency filtering (round-trip reprojection, agreement in ≥ 3 views), point fusion, then a mesh (Poisson or TSDF with voxel hashing for façades). Confidence per point from the number of agreeing views, triangulation angle and cost-curve sharpness; flag glass, shiny metal and textureless panels.</p>
<p><b>Budget.</b> 2,000 images overnight on a few GPUs: PatchMatch at a few seconds per image is fine; check by measuring on one site. <b>Evaluation:</b> precision, recall and F at the client's tolerance (e.g. 2 cm) against terrestrial laser scans on a few reference sites; accuracy by surface type. <b>Newer tools:</b> feed-forward models (15.10) to initialize or to handle sparse areas, splats (15.9) for visualization, with MVS geometry as the reference for measurements.</p>`,
    must: ["SfM then MVS then fusion, with scale and accuracy control", "A concrete dense method with view selection and filtering", "Evaluation at the client's tolerance"],
    nice: ["Memory sizing and tiling or a cascade", "Confidence and unreliable-region report"],
    senior: ["Capture planning and reference scans; combines classical and learned methods deliberately"],
    flags: ["Only proposes a single network end to end with no geometry checks", "Quotes a benchmark number as the expected accuracy"],
    follow: ["What do you do about glass façades?", "How would you choose source views per image?", "When would you switch to splats or a feed-forward model?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "FoundationStereo (CVPR 2025) claims strong zero-shot stereo. Summarize what it does, what its table 2 shows, and what questions you would ask before using it in a product.",
    model: `<p><b>What it does.</b> Trains on about one million synthetic pairs (FSD) with automatic self-curation of ambiguous samples; adds a side-tuned adapter on a frozen Depth Anything V2 so that features carry monocular priors (features, not depth, because monocular depth has unknown scale); filters a hybrid cost volume (8-group correlation plus 14 reduced feature channels) with axial-planar 3D convolutions and a disparity transformer; initializes with a soft-argmin and refines with GRU iterations (22 in training, 32 at test).</p>
<p><b>What table 2 shows.</b> Zero-shot on four real benchmarks never seen in training. Trained on Scene Flow only it already beats earlier models (Middlebury BP-2 5.5% vs 7.5–12.6%); with its full data, 1.1% Middlebury BP-2, 0.5% ETH3D BP-1, 2.3% and 2.8% D1 on KITTI 2012 and 2015. Holding factors fixed: model and data both help, data more on Middlebury.</p>
<p><b>Questions before a product.</b> Latency and memory: the paper reports about 0.7 s for 375 × 1242 on an A100 and says it is not optimized; full-resolution Middlebury takes 18.5 GB. Is there a distilled or faster variant, and how does accuracy fall with fewer iterations? Domain: night, rain, glare, our cameras' noise and rolling shutter? Metrics by range bin and region type, not only D1-all. Failure modes of the monocular prior (pictures, mirrors). Licence of the code, weights and data. A small labelled set from our rig to check before trusting zero-shot numbers.</p>`,
    must: ["Names data scale, monocular priors and cost filtering", "Reads the table as zero-shot with factors held fixed", "Raises latency and domain questions"],
    nice: ["Explains why features rather than monocular depth", "Mentions the self-curation step"],
    senior: ["Asks about licence, failure modes of priors and a target-domain check"],
    flags: ["Mixes zero-shot and fine-tuned leaderboard numbers", "Assumes zero-shot accuracy transfers to any camera"],
    follow: ["How would you distill it for a 30 ms budget?", "What experiment would isolate the monocular prior's contribution?", "Where could the prior hurt?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m15-l03",
  setup() {
    Derr.init(); Scan.init(); Soft.init(); Mem.init(); Sweep.init();
    Course.onTheme(() => { Derr.render(); Scan.render(); Soft.render(); Mem.render(); Sweep.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
