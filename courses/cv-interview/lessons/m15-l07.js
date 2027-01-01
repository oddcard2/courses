/* Lesson 15.7 · Multi-camera BEV perception */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const fx = (v, d) => Number(v).toFixed(d);
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };
const big = (n) => n >= 1e9 ? fx(n / 1e9, 2) + " G" : n >= 1e6 ? fx(n / 1e6, 2) + " M" : n >= 1e4 ? fx(n / 1e3, 1) + " k" : comma(n);
const mb = (b) => b >= 1073741824 ? fx(b / 1073741824, 2) + " GB" : fx(b / 1048576, b < 10485760 ? 2 : 1) + " MB";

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

/* ---- pure computations (no DOM): tested in Node from the scratch folder ---- */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const tr = (A) => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);

/* copied unchanged from lesson 15.4 (m15-l04.js), block "shared street (module 15)" */
/* ================= shared street (module 15) =================
   Defined here first (lesson 15.4); lessons 15.5, 15.6 and 15.7 copy these constants unchanged.
   Ego frame: the nuScenes ego/LiDAR convention, metres, right-handed: x forward, y left, z up.
   nuScenes puts the origin at the midpoint of the rear axle; the shared street treats z = 0 as the road surface (a simplification).
   Cameras: six, 1600 × 900 px (nuScenes, Caesar et al., CVPR 2020, Table 2). Nominal layout from the same paper (section 2):
     front and side cameras have a 70° horizontal field of view and are 55° apart; the back camera has 110°.
     yaw in degrees, positive to the left: FRONT 0, FRONT_LEFT 55, FRONT_RIGHT −55, BACK_LEFT 110, BACK_RIGHT −110, BACK 180; pitch and roll 0.
     fNom = 800 / tan(HFOV / 2): 1142.5 px at 70° (lesson 16.7's front camera), 560.2 px at 110°; principal point (800, 450).
   Calibration sample of one nuScenes car: positions pos, focal lengths fCal and principal points cCal from the nuscenes_165
     calibration published with Baidu Apollo 9.0 (modules/calibration/data/nuscenes_165, read December 2026; CAM_FRONT also matches
     a calibrated_sensor record quoted on the nuScenes user forum), converted from Apollo's axes (x right, y forward, z up) to the
     ego frame above (x_ego = y_apollo, y_ego = −x_apollo). The sample's rotations are not used: yaw stays nominal.
     Note fCal ≠ fNom: the calibrated front camera has f = 1266.4 px, a 64.6° field of view, not 70°.
   LiDAR: one spinning 32-beam Velodyne HDL-32E at (0.944, 0, 1.840) from the same sample. Vertical field of view +10.67° to −30.67°
     (HDL-32E datasheet; the nuScenes paper rounds it to +10° to −30°); rows treated as evenly spaced, 41.33° / 31 = 1.333° apart
     (an assumption); ±2 cm range accuracy (both sources); usable returns up to 70 m (nuScenes Table 2).
   Objects: length × width × height in metres, boxes standing on the road with yaw 0: car 4.5 × 1.8 × 1.5, pedestrian 0.6 × 0.6 × 1.7,
     cyclist 1.8 × 0.6 × 1.7. Each is placed at ranges 10, 30, 60 and 128.4 m ahead of the front camera, measured along the front
     camera's axis to the object's centre (128.4 m is lesson 16.7's detection range at 130 km/h); lateral offset y: car 0 (ego lane),
     pedestrian +3.5 (left kerb), cyclist −2.0.
   Projection code converts to OpenCV camera axes (x right, y down, z forward): X_cam = R (X_ego − pos). */
const STREET = {
  W: 1600, H: 900,
  cams: [
    { n: "FRONT", yaw: 0, hfov: 70, pos: [1.70079, 0.01595, 1.51096], fCal: 1266.417, cCal: [816.267, 491.507] },
    { n: "FRONT_LEFT", yaw: 55, hfov: 70, pos: [1.52388, 0.49463, 1.50933], fCal: 1272.598, cCal: [826.615, 479.752] },
    { n: "FRONT_RIGHT", yaw: -55, hfov: 70, pos: [1.55085, -0.49340, 1.49575], fCal: 1260.847, cCal: [807.968, 495.334] },
    { n: "BACK_LEFT", yaw: 110, hfov: 70, pos: [1.03569, 0.48480, 1.59097], fCal: 1256.741, cCal: [792.113, 492.776] },
    { n: "BACK_RIGHT", yaw: -110, hfov: 70, pos: [1.01488, -0.48057, 1.56240], fCal: 1259.514, cCal: [807.253, 501.196] },
    { n: "BACK", yaw: 180, hfov: 110, pos: [0.02833, 0.00345, 1.57910], fCal: 809.221, cCal: [829.220, 481.778] }
  ],
  lidar: { pos: [0.94371, 0, 1.84023], beams: 32, vTop: 10.67, vBot: -30.67, accuracy: 0.02, usable: 70 },
  objects: {
    car: { name: "car", l: 4.5, w: 1.8, h: 1.5, y: 0 },
    ped: { name: "pedestrian", l: 0.6, w: 0.6, h: 1.7, y: 3.5 },
    cyc: { name: "cyclist", l: 1.8, w: 0.6, h: 1.7, y: -2.0 }
  },
  ranges: [10, 30, 60, 128.4]
};
const fNomOf = (c) => (STREET.W / 2) / Math.tan(c.hfov / 2 * D2R);
/* camera of the street: K (nominal or calibrated), R rows = camera x (right), y (down), z (forward) in ego coordinates */
function streetCam(c, calibrated) {
  const a = c.yaw * D2R, f = calibrated ? c.fCal : fNomOf(c), cc = calibrated ? c.cCal : [STREET.W / 2, STREET.H / 2];
  const R = [[Math.sin(a), -Math.cos(a), 0], [0, 0, -1], [Math.cos(a), Math.sin(a), 0]];
  return { n: c.n, f, cx: cc[0], cy: cc[1], R, pos: c.pos };
}
const streetProject = (cam, X) => { const c = mv(cam.R, sub(X, cam.pos)); return { u: cam.f * c[0] / c[2] + cam.cx, v: cam.f * c[1] / c[2] + cam.cy, z: c[2] }; };
/* object centre (on the road, centre of the box) at a given range ahead of the front camera */
const streetObject = (kind, range) => { const o = STREET.objects[kind]; return { o, centre: [STREET.cams[0].pos[0] + range, o.y, o.h / 2] }; };
const lidarRowStep = (STREET.lidar.vTop - STREET.lidar.vBot) / (STREET.lidar.beams - 1);

/* ================= projection with a validity mask (M4) =================
   A point is valid in a camera when it is in front of it (depth z > ε, as BEVFormer's code tests with ε = 1e-5)
   and its pixel lies inside the 1600 × 900 image. */
function camSee(cam, X) {
  const p = streetProject(cam, X);
  const ok = p.z > 1e-5 && p.u >= 0 && p.u < STREET.W && p.v >= 0 && p.v < STREET.H;
  return { u: p.u, v: p.v, z: p.z, ok };
}
const streetCams = (cal) => STREET.cams.map(c => streetCam(c, cal));
/* BEVFormer's four height anchors: evenly inside −5 to 3 m of the LiDAR frame (its code: linspace(0.5, 7.5, 4) / 8),
   i.e. −4.5, −2.17, 0.17, 2.5 m; the LiDAR is 1.84023 m above our road-level origin. */
const ANCHORS_LIDAR = [0, 1, 2, 3].map(i => -5 + 8 * (0.5 + i * 7 / 3) / 8);
const ANCHORS = ANCHORS_LIDAR.map(z => z + STREET.lidar.pos[2]);

/* coverage of a square BEV grid (half-size R, cell c) at one slice height z (or the four anchors when z === "anchors") */
function coverage(R, c, z, cal) {
  const cams = streetCams(cal), n = Math.round(2 * R / c), counts = new Uint8Array(n * n);
  const hist = [0, 0, 0, 0], perCam = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = R - (i + 0.5) * c, y = R - (j + 0.5) * c; /* row i: forward (x) from +R down; column j: y from +R (left) to −R */
    let k = 0;
    cams.forEach((cam, ci) => {
      const hs = z === "anchors" ? ANCHORS : [z];
      if (hs.some(h => camSee(cam, [x, y, h]).ok)) { k++; perCam[ci]++; }
    });
    counts[i * n + j] = k; hist[Math.min(k, 3)]++;
  }
  return { n, counts, hist, perCam, cells: n * n };
}
/* nearest road point a camera sees straight ahead along its axis: the bottom image row at the principal column */
function nearestGround(cam) {
  const h = cam.pos[2], a = Math.atan((STREET.H - cam.cy) / cam.f);
  return h / Math.tan(a);
}
/* horizontal field of view of a camera (degrees) from its focal length and principal point */
const hfovOf = (cam) => (Math.atan(cam.cx / cam.f) + Math.atan((STREET.W - cam.cx) / cam.f)) / D2R;

/* ================= inverse perspective mapping (M1) =================
   The front camera looks along +x; a road point (x, y, 0) maps to a pixel by the homography H = K [r1 r2 t], t = −R·pos.
   IPM inverts it: it intersects the pixel's ray with the plane z = 0. A camera pitch error δ (nose down positive)
   tilts the assumed ray (δ > 0: the camera's nose is δ lower than calibrated, as when the car dips under braking). Returns the IPM road point, or null when the ray does not meet the road ahead. */
function ipmPoint(cam, u, v, pitchErrDeg) {
  const d = [(u - cam.cx) / cam.f, (v - cam.cy) / cam.f, 1];
  let w = mv(tr(cam.R), d); /* ray direction in ego coordinates */
  if (pitchErrDeg) {
    /* the assumed camera is pitched by δ relative to the true one: rotate the ray about the camera's right axis */
    const b = pitchErrDeg * D2R, right = cam.R[0], cb = Math.cos(b), sb = Math.sin(b);
    const k = right, kxw = [k[1] * w[2] - k[2] * w[1], k[2] * w[0] - k[0] * w[2], k[0] * w[1] - k[1] * w[0]], kd = dot(k, w);
    w = [0, 1, 2].map(i => w[i] * cb + kxw[i] * sb + k[i] * kd * (1 - cb));
  }
  if (w[2] >= -1e-9) return null;
  const s = -cam.pos[2] / w[2];
  return add(cam.pos, scl(w, s));
}
/* closed form for a point straight ahead: true horizontal distance d from the camera, height h, camera height Hc */
const ipmRangeClosed = (d, h, Hc) => (h < Hc ? d * Hc / (Hc - h) : Infinity);
const ipmPitchClosed = (d, Hc, deltaDeg) => { const a = Math.atan(Hc / d) - deltaDeg * D2R; return a > 0 ? Hc / Math.tan(a) : Infinity; };

/* IPM of a vertical line on an object's front face centre, heights 0 … h, seen by the front camera */
function ipmObject(kind, range, pitchErrDeg, cal) {
  const cam = streetCam(STREET.cams[0], cal), ob = streetObject(kind, range), o = ob.o;
  const xFace = ob.centre[0] - o.l / 2, y = o.y, out = [];
  for (let k = 0; k <= 10; k++) {
    const h = o.h * k / 10, p = streetProject(cam, [xFace, y, h]), g = ipmPoint(cam, p.u, p.v, pitchErrDeg);
    out.push({ h, u: p.u, v: p.v, g, err: g ? Math.hypot(g[0] - xFace, g[1] - y) : Infinity });
  }
  return { cam, o, xFace, y, pts: out };
}

/* ================= the LSS lift for one pixel (M2) ================= */
const DEPTH_PRESETS = [
  { n: "LSS", d0: 4, d1: 45, step: 1, cell: 0.5, R: 50 },        /* code: dbound [4, 45, 1] → 41 bins; grid ±50 m, 0.5 m cells */
  { n: "BEVDepth", d0: 2, d1: 58, step: 0.5, cell: 0.8, R: 51.2 } /* code: d_bound [2, 58, 0.5] → 112 bins; grid ±51.2 m, 0.8 m cells */
];
const depthBins = (p) => { const out = []; for (let d = p.d0; d < p.d1 - 1e-9; d += p.step) out.push(+d.toFixed(4)); return out; };
/* depth distribution over the bins: shape 0 peaked (Gaussian, σ = rel·Z), 1 flat, 2 two peaks (Z and 0.6 Z, equal mass) */
function depthDist(bins, Z, rel, bias, shape) {
  const mu = Z * (1 + bias), s = Math.max(rel * Z, 1e-3);
  const g = (d, m) => Math.exp(-0.5 * ((d - m) / s) ** 2);
  let w = bins.map(d => shape === 1 ? 1 : shape === 2 ? g(d, mu) + g(d, 0.6 * mu) : g(d, mu));
  let S = w.reduce((a, b) => a + b, 0);
  if (!(S > 1e-300)) { /* all bins far from μ: the softmax still sums to 1, so mass goes to the nearest bin */
    const k = bins.reduce((bk, d, i) => Math.abs(d - mu) < Math.abs(bins[bk] - mu) ? i : bk, 0);
    w = bins.map((_, i) => (i === k ? 1 : 0)); S = 1;
  }
  return w.map(v => v / S);
}
/* lift one pixel (the object's centre, at half its height, in the front camera) and splat it into BEV cells */
function liftPixel(kind, Z, rel, bias, shape, pi, cal) {
  const P = DEPTH_PRESETS[pi], cam = streetCam(STREET.cams[0], cal), ob = streetObject(kind, Z), o = ob.o;
  const X = ob.centre, pix = streetProject(cam, X), depth = pix.z;
  const ray = mv(tr(cam.R), [(pix.u - cam.cx) / cam.f, (pix.v - cam.cy) / cam.f, 1]); /* camera z-component = 1 */
  const bins = depthBins(P), w = depthDist(bins, depth, rel, bias, shape);
  const cells = new Map();
  let Ed = 0, onTarget = 0, inGrid = 0;
  bins.forEach((d, i) => {
    const Q = add(cam.pos, scl(ray, d)), cx = Math.floor(Q[0] / P.cell), cy = Math.floor(Q[1] / P.cell), key = cx + "," + cy;
    Ed += w[i] * d;
    if (Math.abs(Q[0]) >= P.R || Math.abs(Q[1]) >= P.R) return; /* points outside the grid are dropped, as in LSS */
    inGrid += w[i]; cells.set(key, (cells.get(key) || 0) + w[i]);
    if (Math.abs(Q[0] - X[0]) <= o.l / 2 && Math.abs(Q[1] - X[1]) <= o.w / 2) onTarget += w[i];
  });
  const Vd = bins.reduce((a, d, i) => a + w[i] * (d - Ed) ** 2, 0);
  const H = -w.reduce((a, v) => a + (v > 0 ? v * Math.log2(v) : 0), 0);
  const nCells1 = [...cells.values()].filter(v => v >= 0.01).length;
  return { P, cam, o, X, pix, depth, ray, bins, w, cells, inGrid, Ed, sd: Math.sqrt(Vd), H, Hmax: Math.log2(bins.length), onTarget, nCells1 };
}

/* ================= BEV budget (M3) ================= */
const BUDGET_PRESETS = [
  { n: "LSS", H: 128, W: 352, s: 16, D: 41, C: 64, R: 50, c: 0.5 },
  { n: "BEVDet-R50", H: 256, W: 704, s: 16, D: 59, C: 64, R: 51.2, c: 0.8 },
  { n: "BEVDepth-R50", H: 256, W: 704, s: 16, D: 112, C: 80, R: 51.2, c: 0.8 },
  { n: "BEVFormer-base", H: 900, W: 1600, s: 16, D: 64, C: 256, R: 51.2, c: 0.512 }
];
/* BEVFormer base config: 8 heads, 4 feature levels (strides 8, 16, 32, 64), 8 sampling points per head and level
   spread over the 4 height anchors, 6 encoder layers; DETR3D: 900 queries, one point per camera and level (4 levels), 6 layers;
   PETR: 900 queries attending to every stride-16 feature of every camera. */
function budget(p, vhit) {
  const Hf = Math.ceil(p.H / p.s), Wf = Math.ceil(p.W / p.s), nb = p.N || 6, B = p.bytes || 2;
  const frustum = nb * p.D * Hf * Wf, frustumBytes = frustum * p.C * B;
  const side = Math.round(2 * p.R / p.c), cells = side * side, bevBytes = cells * p.C * B;
  const poolAdds = frustum * p.C;
  const heads = 8, levels = 4, pts = 8, layers = 6;
  const samplesPerLayer = cells * vhit * heads * levels * pts, samples = samplesPerLayer * layers;
  const levelsHW = [8, 16, 32, 64].reduce((a, s) => a + Math.ceil(p.H / s) * Math.ceil(p.W / s), 0);
  const imgFeatBytes = nb * levelsHW * 256 * B;
  const detr3d = 900 * nb * 4 * layers, petrKeys = nb * Hf * Wf, petrScores = 900 * petrKeys * heads * layers;
  return { Hf, Wf, frustum, frustumBytes, side, cells, bevBytes, poolAdds, samplesPerLayer, samples, imgFeatBytes, detr3d, petrKeys, petrScores };
}
/* mean number of cameras a BEV query hits (at least one anchor valid), over the cells seen by at least one camera */
function meanHitViews(R, c, cal) {
  const cv = coverage(R, c, "anchors", cal);
  let s = 0, n = 0; for (const k of cv.counts) if (k > 0) { s += k; n++; }
  return { mean: s / n, share0: cv.hist[0] / cv.cells, cv };
}

/* ================= ego-motion warp for temporal fusion (M5) =================
   Ego moves at speed v with yaw rate ω for Δt (a circular arc). A point fixed in the world at p (previous ego frame)
   is at p' = R(−Δψ)(p − t) in the current frame. A heading error δ in the pose used for the warp rotates the
   warped point about the current ego origin by δ: displacement 2 r sin(δ/2) ≈ r δ. */
function egoStep(v, omegaDeg, dt) {
  const w = omegaDeg * D2R, dpsi = w * dt;
  const t = Math.abs(w) < 1e-9 ? [v * dt, 0] : [v / w * Math.sin(dpsi), v / w * (1 - Math.cos(dpsi))];
  return { dpsi, t };
}
const rot2 = (a, p) => [Math.cos(a) * p[0] - Math.sin(a) * p[1], Math.sin(a) * p[0] + Math.cos(a) * p[1]];
/* q: where a static point is NOW (current ego frame). Its position in the previous frame is p = R(Δψ) q + t.
   Warping p with the pose used by the model (heading Δψ + δ, forward translation error e) gives q̂; the error is |q̂ − q|. */
function warpPoint(q, step, headErrDeg, transErr) {
  const pr = rot2(step.dpsi, q), p = [pr[0] + step.t[0], pr[1] + step.t[1]];
  const qe = rot2(-(step.dpsi + headErrDeg * D2R), [p[0] - step.t[0] - transErr, p[1] - step.t[1]]);
  return { prev: p, warped: qe, err: Math.hypot(qe[0] - q[0], qe[1] - q[1]), nowarp: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}
/* ---- end of pure computations ---- */

/* ================= camera coverage in BEV, and one reference point projected into every camera ================= */
const COV_Z = [0, 0.85, 1.7, "anchors"], COV_ZL = ["road (0 m)", "0.85 m", "1.7 m", "BEVFormer's 4 anchors"];
const Cov = (function () {
  let cal = 0, zi = 0, zoom = 0; const cache = {};
  function grid() {
    const R = zoom ? 10 : 51.2, c = zoom ? 0.1 : 0.512, key = [cal, zi, zoom].join("|");
    if (!cache[key]) cache[key] = Object.assign(coverage(R, c, COV_Z[zi], cal === 1), { R, c });
    return cache[key];
  }
  function init() {
    segInit("bv7CovCal", 0, v => { cal = v; render(); }); segInit("bv7CovZ", 0, v => { zi = v; render(); }); segInit("bv7CovZoom", 0, v => { zoom = v; render(); });
    ["bv7CovX", "bv7CovY"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  function render() {
    const g = grid(), cams = streetCams(cal === 1), X = +$("#bv7CovX").value, Y = +$("#bv7CovY").value;
    $("#bv7CovXo").textContent = fx(X, 1) + " m"; $("#bv7CovYo").textContent = fx(Y, 1) + " m";
    const cv = $("#bv7CovCan"), ctx = cv.getContext && cv.getContext("2d"), S = 400, px = S / g.n;
    const toPx = (x, y) => [(g.R - y) / (2 * g.R) * S, (g.R - x) / (2 * g.R) * S];
    if (ctx) {
      const col = [rgbOf("--bad"), rgbOf("--sunk"), rgbOf("--accent"), rgbOf("--hot")];
      ctx.clearRect(0, 0, S, S);
      for (let i = 0; i < g.n; i++) for (let j = 0; j < g.n; j++) {
        const k = Math.min(g.counts[i * g.n + j], 3), c = col[k], a = k === 0 ? 0.85 : k === 1 ? 1 : 0.75;
        ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; ctx.fillRect(j * px, i * px, px + 0.5, px + 0.5);
      }
      const ink = css("--ink"); ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 1.5;
      for (const cam of cams) { /* each camera: a dot and its optical axis (2 m, or 8 m when zoomed out) */
        const p = toPx(cam.pos[0], cam.pos[1]), a = cam.R[2], L = zoom ? 2 : 8, q = toPx(cam.pos[0] + L * a[0], cam.pos[1] + L * a[1]);
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], zoom ? 3.5 : 2.5, 0, 2 * Math.PI); ctx.fill();
      }
      if (Math.abs(X) < g.R && Math.abs(Y) < g.R) {
        const p = toPx(X, Y); ctx.strokeStyle = css("--good"); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, 2 * Math.PI); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p[0] - 12, p[1]); ctx.lineTo(p[0] + 12, p[1]); ctx.moveTo(p[0], p[1] - 12); ctx.lineTo(p[0], p[1] + 12); ctx.stroke();
      }
    }
    const pct = (k) => fx(g.hist[k] / g.cells * 100, 2) + "%";
    $("#bv7CovRes").innerHTML = resHTML([
      ["Cells seen by no camera", pct(0), g.n + " × " + g.n + " cells of " + fx(g.c, 3) + " m, slice " + COV_ZL[zi]],
      ["Seen by exactly one", pct(1), "most of the map is seen once"],
      ["Seen by two (overlaps)", pct(2), "no cell is seen by three"],
      ["Field of view, front / back", fx(hfovOf(cams[0]), 1) + "° / " + fx(hfovOf(cams[5]), 1) + "°", cal ? "calibrated car (Apollo's nuScenes files)" : "nominal (nuScenes paper)"],
      ["Nearest road seen straight ahead", fx(nearestGround(cams[0]), 2) + " m", "in front of the front camera, from the bottom image row"],
      ["Cells per camera", cams.map((c, i) => c.n.replace("FRONT", "F").replace("BACK", "B").replace("_LEFT", "L").replace("_RIGHT", "R") + " " + comma(g.perCam[i])).join(" · "), "the back camera's wider lens covers the most"]
    ]);
    /* the reference point through every camera (M4) */
    const hs = COV_Z[zi] === "anchors" ? ANCHORS : [COV_Z[zi]];
    let hits = 0;
    const rows = cams.map(cam => {
      const ps = hs.map(h => camSee(cam, [X, Y, h])), okN = ps.filter(p => p.ok).length, p = ps[Math.min(ps.length - 1, 2)];
      if (okN) hits++;
      return `<tr${okN ? ' class="bv7-hit"' : ""}><td>${cam.n}</td><td class="num">${fx(p.u, 0)}</td><td class="num">${fx(p.v, 0)}</td><td class="num">${fx(p.z, 1)}</td><td>${hs.length > 1 ? okN + " of 4" : okN ? "yes" : p.z <= 1e-5 ? "no: behind" : "no: outside"}</td></tr>`;
    }).join("");
    $("#bv7CovRef").innerHTML = `<table class="bv7-tab"><thead><tr><th>Camera</th><th class="num">u (px)</th><th class="num">v (px)</th><th class="num">depth z (m)</th><th>valid</th></tr></thead><tbody>${rows}</tbody></table>`;
    $("#bv7CovOut").textContent = `Point (${fx(X, 1)}, ${fx(Y, 1)}) m at ${hs.length > 1 ? "heights " + hs.map(h => fx(h, 2)).join(", ") + " m (pixels shown for " + fx(hs[2], 2) + " m)" : fx(hs[0], 2) + " m"}: hit views = ${hits}.`;
  }
  return { init, render };
})();

/* ================= inverse perspective mapping on the shared street ================= */
const IPM_KINDS = ["car", "ped", "cyc"];
const Ipm = (function () {
  let kind = 1;
  function init() {
    segInit("bv7IpmObj", 1, v => { kind = v; render(); });
    ["bv7IpmR", "bv7IpmP"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  function render() {
    const R = +$("#bv7IpmR").value, P = +$("#bv7IpmP").value, r = ipmObject(IPM_KINDS[kind], R, P, false), cam = r.cam, Hc = cam.pos[2];
    $("#bv7IpmRo").textContent = fx(R, 1) + " m"; $("#bv7IpmPo").textContent = (P > 0 ? "+" : "") + fx(P, 1) + "°";
    const svg = $("#bv7IpmSvg"); clear(svg);
    const W = 560, H = 230, L = 40, Rm = 14, T = 16, B = 40, d0 = r.xFace - cam.pos[0], xmax = Math.max(20, Math.ceil(d0 * 2.2 / 10) * 10), ymax = 2.4;
    const X = (d) => L + d / xmax * (W - L - Rm), Y = (h) => H - B - h / ymax * (H - T - B), mut = css("--muted"), ink = css("--ink");
    svgEl("rect", { x: L, y: T, width: W - L - Rm, height: H - T - B, fill: css("--sunk") }, svg);
    svgEl("line", { x1: L, x2: W - Rm, y1: Y(0), y2: Y(0), stroke: ink, "stroke-width": 1.5 }, svg);
    for (let d = 0; d <= xmax + 1e-9; d += xmax / 5) txt(svg, { x: X(d), y: H - B + 17, "text-anchor": "middle" }, fx(d, 0), `fill:${mut};font-size:13px`);
    txt(svg, { x: (L + W - Rm) / 2, y: H - 6, "text-anchor": "middle" }, "distance ahead of the camera along its axis (m)", `fill:${mut};font-size:13px`);
    /* camera and object (side view, lateral offset ignored in the drawing) */
    svgEl("rect", { x: X(d0), y: Y(r.o.h), width: Math.max(2, X(d0 + r.o.l) - X(d0)), height: Y(0) - Y(r.o.h), fill: css("--accent"), "fill-opacity": 0.55, stroke: ink }, svg);
    svgEl("circle", { cx: X(0), cy: Y(Hc), r: 5, fill: ink }, svg);
    txt(svg, { x: X(0) + 8, y: Y(Hc) - 8 }, "camera " + fx(Hc, 2) + " m", `fill:${ink};font-size:13px`);
    const hd = Math.hypot(d0, r.y - cam.pos[1]); /* horizontal distance to the face point, lateral offset included */
    r.pts.forEach((p, i) => {
      if (i % 2) return;
      const gd = p.g ? Math.hypot(p.g[0] - cam.pos[0], p.g[1] - cam.pos[1]) * d0 / hd : Infinity; /* along-axis distance of the IPM point */
      let xe, ye; /* end of the drawn ray, clipped to the chart */
      if (isFinite(gd) && gd <= xmax) { xe = gd; ye = 0; }
      else if (isFinite(gd)) { xe = xmax; ye = Hc * (1 - xmax / gd); }
      else { xe = xmax; ye = Hc + (p.h - Hc) * xmax / d0; if (ye > ymax) { xe = d0 * (ymax - Hc) / (p.h - Hc); ye = ymax; } }
      const far = !(isFinite(gd) && gd <= xmax);
      svgEl("line", { x1: X(0), y1: Y(Hc), x2: X(xe), y2: Y(ye), stroke: css(i === 0 ? "--good" : "--bad"), "stroke-width": 1.4, "stroke-dasharray": i === 0 ? "" : "5 3" }, svg);
      if (!far) svgEl("circle", { cx: X(gd), cy: Y(0), r: 4, fill: css(i === 0 ? "--good" : "--bad") }, svg);
    });
    txt(svg, { x: W - Rm - 4, y: T + 16, "text-anchor": "end" }, "dashed: rays of raised points; dots: where IPM puts them", `fill:${mut};font-size:12px`);
    const at = (f) => r.pts[Math.round(f * 10)];
    const show = (p) => !p.g ? "never meets the road" : "+" + fx(p.err, 2) + " m";
    const top = r.pts.filter(p => p.g).pop();
    $("#bv7IpmRes").innerHTML = resHTML([
      ["Foot of the object (h = 0)", show(at(0)), P === 0 ? "exact: the flat-ground model holds there" : "a pitch error moves even the foot"],
      ["0.3 h (" + fx(at(0.3).h, 2) + " m)", show(at(0.3)), "how far IPM pushes the point away"],
      ["Half height (" + fx(at(0.5).h, 2) + " m)", show(at(0.5)), "error = d·h / (Hc − h) when the pitch is right"],
      ["0.7 h (" + fx(at(0.7).h, 2) + " m)", show(at(0.7)), "grows without bound as h approaches Hc"],
      ["Highest sampled point that meets the road", top ? fx(top.h, 2) + " m → +" + fx(top.err, 1) + " m" : "none", "points above the camera (" + fx(Hc, 2) + " m) never do"],
      ["Top of the object (" + fx(r.o.h, 2) + " m)", show(at(1)), r.o.h >= Hc ? "above the camera: its ray rises" : "just under the camera: a huge streak"]
    ]);
  }
  return { init, render };
})();

/* ================= the lift for one pixel ================= */
const LIFT_KINDS = ["car", "ped"];
const Lift = (function () {
  let kind = 1, pre = 0, shape = 0;
  function init() {
    segInit("bv7LiftObj", 1, v => { kind = v; render(); }); segInit("bv7LiftPre", 0, v => { pre = v; render(); }); segInit("bv7LiftShape", 0, v => { shape = v; render(); });
    ["bv7LiftZ", "bv7LiftE", "bv7LiftB"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  function render() {
    const Z = +$("#bv7LiftZ").value, e = +$("#bv7LiftE").value / 100, b = +$("#bv7LiftB").value / 100;
    $("#bv7LiftZo").textContent = fx(Z, 0) + " m"; $("#bv7LiftEo").textContent = fx(e * 100, 0) + "%"; $("#bv7LiftBo").textContent = (b > 0 ? "+" : "") + fx(b * 100, 0) + "%";
    const r = liftPixel(LIFT_KINDS[kind], Z, e, b, shape, pre, false), mut = css("--muted"), ink = css("--ink");
    /* depth distribution */
    const s1 = $("#bv7LiftDist"); clear(s1);
    const W = 520, H = 170, L = 44, Rm = 12, T = 12, B = 36, dmax = 70, wmax = Math.max(...r.w, 1e-9);
    const X = (d) => L + d / dmax * (W - L - Rm), Y = (w) => H - B - w / wmax * (H - T - B);
    svgEl("rect", { x: L, y: T, width: W - L - Rm, height: H - T - B, fill: css("--sunk") }, s1);
    const bw = Math.max(1, (X(r.P.step) - X(0)) * 0.85);
    r.bins.forEach((d, i) => svgEl("rect", { x: fx(X(d) - bw / 2, 2), y: fx(Y(r.w[i]), 2), width: fx(bw, 2), height: fx(Y(0) - Y(r.w[i]), 2), fill: css("--accent") }, s1));
    svgEl("line", { x1: X(r.depth), x2: X(r.depth), y1: T, y2: H - B, stroke: css("--good"), "stroke-width": 2 }, s1);
    svgEl("line", { x1: X(r.P.d1), x2: X(r.P.d1), y1: T, y2: H - B, stroke: css("--bad"), "stroke-width": 1.5, "stroke-dasharray": "5 3" }, s1);
    txt(s1, { x: Math.min(X(r.depth) + 4, W - 90), y: T + 14 }, "true " + fx(r.depth, 1) + " m", `fill:${css("--good")};font-size:12px;font-weight:600`);
    txt(s1, { x: Math.max(X(r.P.d1) - 4, L + 60), y: T + 30, "text-anchor": "end" }, "last bin", `fill:${css("--bad")};font-size:12px`);
    for (let d = 0; d <= dmax; d += 10) txt(s1, { x: X(d), y: H - B + 16, "text-anchor": "middle" }, String(d), `fill:${mut};font-size:12px`);
    txt(s1, { x: (L + W - Rm) / 2, y: H - 4, "text-anchor": "middle" }, "depth bin (m) · bar height = α_d, the share of the feature sent to that depth", `fill:${mut};font-size:12px`);
    /* BEV splat (top-down strip: x forward to the right, y left up) */
    const s2 = $("#bv7LiftBev"); clear(s2);
    const H2 = 190, ylim = 9, X2 = (x) => L + x / dmax * (W - L - Rm), Y2 = (y) => T + (ylim - y) / (2 * ylim) * (H2 - T - B);
    svgEl("rect", { x: L, y: T, width: W - L - Rm, height: H2 - T - B, fill: css("--sunk") }, s2);
    let cmax = 0; r.cells.forEach(v => { cmax = Math.max(cmax, v); });
    const c = r.P.cell;
    r.cells.forEach((v, key) => {
      const [i, j] = key.split(",").map(Number), x0 = i * c, y0 = j * c;
      if (x0 > dmax || Math.abs(y0) > ylim) return;
      svgEl("rect", { x: fx(X2(x0), 2), y: fx(Y2(y0 + c), 2), width: fx(X2(c) - X2(0), 2), height: fx(Y2(0) - Y2(c), 2), fill: css("--hot"), "fill-opacity": fx(0.15 + 0.85 * v / cmax, 3) }, s2);
    });
    svgEl("line", { x1: X2(r.cam.pos[0]), y1: Y2(r.cam.pos[1]), x2: X2(r.cam.pos[0] + r.ray[0] * dmax), y2: Y2(r.cam.pos[1] + r.ray[1] * dmax), stroke: mut, "stroke-width": 1, "stroke-dasharray": "3 3" }, s2);
    svgEl("rect", { x: X2(r.X[0] - r.o.l / 2), y: Y2(r.X[1] + r.o.w / 2), width: Math.max(2, X2(r.o.l) - X2(0)), height: Math.max(2, Y2(0) - Y2(r.o.w)), fill: "none", stroke: css("--good"), "stroke-width": 2 }, s2);
    svgEl("line", { x1: X2(r.P.R), x2: X2(r.P.R), y1: T, y2: H2 - B, stroke: css("--bad"), "stroke-width": 1.5, "stroke-dasharray": "5 3" }, s2);
    txt(s2, { x: X2(r.P.R) - 4, y: H2 - B - 6, "text-anchor": "end" }, "grid edge " + fx(r.P.R, 1) + " m", `fill:${css("--bad")};font-size:12px`);
    svgEl("circle", { cx: X2(r.cam.pos[0]), cy: Y2(r.cam.pos[1]), r: 4, fill: ink }, s2);
    for (let d = 0; d <= dmax; d += 10) txt(s2, { x: X2(d), y: H2 - B + 16, "text-anchor": "middle" }, String(d), `fill:${mut};font-size:12px`);
    txt(s2, { x: (L + W - Rm) / 2, y: H2 - 4, "text-anchor": "middle" }, "bird's-eye view: x ahead (m); " + fx(c, 1) + " m cells; green: the object's footprint", `fill:${mut};font-size:12px`);
    txt(s2, { x: L - 6, y: Y2(0) + 4, "text-anchor": "end" }, "y = 0", `fill:${mut};font-size:12px`);
    $("#bv7LiftRes").innerHTML = resHTML([
      ["Bins", r.bins.length + " from " + r.P.d0 + " to " + fx(r.bins[r.bins.length - 1], 1) + " m", r.P.n + "'s code"],
      ["Expected depth E[d]", fx(r.Ed, 2) + " m", "true " + fx(r.depth, 2) + " m"],
      ["Spread of the distribution", "± " + fx(r.sd, 2) + " m", "standard deviation over the bins"],
      ["Entropy", fx(r.H, 2) + " of " + fx(r.Hmax, 2) + " bits", "maximum = a flat distribution"],
      ["Feature mass on the footprint", fx(r.onTarget * 100, 1) + "%", "lands inside the " + r.o.name + "'s box in BEV"],
      ["Mass inside the grid", fx(r.inGrid * 100, 1) + "%", "the rest is dropped (beyond ±" + fx(r.P.R, 1) + " m)"],
      ["Cells with ≥ 1% of the mass", String(r.nCells1), "how far one pixel smears"]
    ]);
  }
  return { init, render };
})();

/* ================= BEV budget: lift against sampling ================= */
const BUD_IMG = [[128, 352], [256, 704], [512, 1408], [900, 1600]];
const Bud = (function () {
  const vcache = {};
  const vhit = (R) => { const k = fx(R, 1); if (!vcache[k]) vcache[k] = meanHitViews(R, 2 * R / 100, false).mean; return vcache[k]; };
  let img = 0, setImg = null;
  function preset(i) {
    const p = BUDGET_PRESETS[i];
    img = BUD_IMG.findIndex(s => s[0] === p.H && s[1] === p.W); setImg(img);
    $("#bv7BudD").value = i === 3 ? 112 : p.D; $("#bv7BudC").value = i === 3 ? 80 : p.C; $("#bv7BudR").value = p.R; $("#bv7BudCell").value = p.c; $("#bv7BudN").value = 6;
  }
  function init() {
    setImg = segInit("bv7BudImg", 0, v => { img = v; render(); });
    segInit("bv7BudPre", 0, v => { preset(v); render(); });
    ["bv7BudD", "bv7BudC", "bv7BudR", "bv7BudCell", "bv7BudN"].forEach(id => $("#" + id).addEventListener("input", render));
    preset(0); render();
  }
  function render() {
    const p = { H: BUD_IMG[img][0], W: BUD_IMG[img][1], s: 16, D: +$("#bv7BudD").value, C: +$("#bv7BudC").value, R: +$("#bv7BudR").value, c: +$("#bv7BudCell").value, N: +$("#bv7BudN").value };
    $("#bv7BudDo").textContent = p.D; $("#bv7BudCo").textContent = p.C; $("#bv7BudRo").textContent = "±" + fx(p.R, 1) + " m"; $("#bv7BudCello").textContent = fx(p.c, 3) + " m"; $("#bv7BudNo").textContent = p.N;
    const v = vhit(p.R) * p.N / 6, b = budget(p, v);
    $("#bv7BudRes").innerHTML = resHTML([
      ["Image features per camera", b.Hf + " × " + b.Wf, p.H + " × " + p.W + " input, stride 16"],
      ["Lift: frustum points", comma(b.frustum), p.N + " cameras × " + p.D + " bins × " + b.Hf + " × " + b.Wf],
      ["Lift: frustum features (fp16)", mb(b.frustumBytes), "× " + p.C + " channels × 2 bytes"],
      ["Splat: additions per frame", big(b.poolAdds), "every point adds C numbers into its pillar"],
      ["BEV grid", comma(b.side) + " × " + comma(b.side) + " = " + comma(b.cells), "cells; features " + mb(b.bevBytes) + " at C = " + p.C],
      ["Mean hit views per query", fx(v, 2), "from the shared street's cameras (nominal)"],
      ["BEVFormer: samples per layer", big(b.samplesPerLayer), "queries × hit views × 8 heads × 4 levels × 8 points"],
      ["BEVFormer: 6 layers", big(b.samples), "image features (C = 256, 4 levels, fp16): " + mb(b.imgFeatBytes)],
      ["DETR3D: samples, 900 queries, 6 layers", big(b.detr3d), "one point per camera and level, valid or not"],
      ["PETR: keys / scores per layer", comma(b.petrKeys) + " / " + big(b.petrScores / 6), "900 queries × every stride-16 feature × 8 heads"]
    ]);
    /* log-scale bars */
    const svg = $("#bv7BudBar"); clear(svg);
    const items = [["Lift: frustum points", b.frustum, "--accent"], ["BEVFormer: samples / layer", b.samplesPerLayer, "--hot"], ["DETR3D: samples / layer", b.detr3d / 6, "--good"], ["PETR: scores / layer", b.petrScores / 6, "--bad"], ["BEV cells", b.cells, "--muted"]];
    const W = 520, L = 170, Rm = 70, rowH = 30, T = 8, lo = 3, hi = 10, X = (n) => L + (Math.log10(Math.max(n, 1)) - lo) / (hi - lo) * (W - L - Rm), mut = css("--muted");
    items.forEach((it, i) => {
      const y = T + i * rowH;
      txt(svg, { x: L - 8, y: y + 17, "text-anchor": "end" }, it[0], `fill:${css("--ink")};font-size:13px`);
      svgEl("rect", { x: L, y: y + 4, width: Math.max(1, X(it[1]) - L), height: 18, fill: css(it[2]), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: X(it[1]) + 5, y: y + 17 }, big(it[1]), `fill:${css("--ink")};font-size:13px`);
    });
    const yA = T + items.length * rowH + 4;
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X(10 ** e), x2: X(10 ** e), y1: T, y2: yA, stroke: css("--line") }, svg); txt(svg, { x: X(10 ** e), y: yA + 14, "text-anchor": "middle" }, "10^" + e, `fill:${mut};font-size:11px`); }
  }
  return { init, render };
})();

/* ================= ego-motion warp for temporal fusion ================= */
const WARP_PTS = [[50, 0], [20, 10], [10, -5], [0, 30], [-30, -10]];
const Warp = (function () {
  let dt = 0.5;
  function init() {
    segInit("bv7WarpT", 0.5, v => { dt = v; render(); });
    ["bv7WarpV", "bv7WarpW", "bv7WarpH", "bv7WarpE"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  function render() {
    const v = +$("#bv7WarpV").value, w = +$("#bv7WarpW").value, he = +$("#bv7WarpH").value, te = +$("#bv7WarpE").value;
    $("#bv7WarpVo").textContent = fx(v, 0) + " m/s (" + fx(v * 3.6, 0) + " km/h)"; $("#bv7WarpWo").textContent = fx(w, 0) + "°/s"; $("#bv7WarpHo").textContent = fx(he, 2) + "°"; $("#bv7WarpEo").textContent = fx(te, 2) + " m";
    const st = egoStep(v, w, dt), res = WARP_PTS.map(q => Object.assign({ q }, warpPoint(q, st, he, te)));
    const svg = $("#bv7WarpSvg"); clear(svg);
    const W = 420, H = 420, xr = [-40, 65], yr = 52.5, X = (y) => W / 2 - y / yr * (W / 2), Y = (x) => (xr[1] - x) / (xr[1] - xr[0]) * H, mut = css("--muted"), ink = css("--ink");
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk") }, svg);
    for (let x = -40; x <= 60; x += 20) { svgEl("line", { x1: 0, x2: W, y1: Y(x), y2: Y(x), stroke: css("--line") }, svg); txt(svg, { x: 4, y: Y(x) - 3 }, (x > 0 ? "+" : "") + x + " m", `fill:${mut};font-size:12px`); }
    svgEl("path", { d: `M${X(0)} ${Y(3)} L${X(1.2)} ${Y(-1.5)} L${X(-1.2)} ${Y(-1.5)} Z`, fill: ink }, svg);
    res.forEach(r => {
      const [qx, qy] = r.q, [px, py] = r.prev, [wx, wy] = r.warped;
      svgEl("line", { x1: X(py), y1: Y(px), x2: X(qy), y2: Y(qx), stroke: mut, "stroke-width": 1, "stroke-dasharray": "3 3" }, svg);
      svgEl("circle", { cx: X(py), cy: Y(px), r: 5, fill: "none", stroke: css("--bad"), "stroke-width": 1.6 }, svg);
      svgEl("circle", { cx: X(qy), cy: Y(qx), r: 5, fill: css("--good") }, svg);
      const k = 4; svgEl("path", { d: `M${X(wy) - k} ${Y(wx) - k} L${X(wy) + k} ${Y(wx) + k} M${X(wy) - k} ${Y(wx) + k} L${X(wy) + k} ${Y(wx) - k}`, stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    });
    const a = res[0], dpx = a.err / 0.512;
    $("#bv7WarpRes").innerHTML = resHTML([
      ["Ego motion in Δt = " + fx(dt, 3) + " s", fx(Math.hypot(st.t[0], st.t[1]), 2) + " m, " + fx(st.dpsi / D2R, 2) + "°", "speed × time along an arc"],
      ["Without a warp: the 50 m point moves", fx(a.nowarp, 2) + " m", "a static object looks like it moves"],
      ["Warped with the pose error: 50 m point off by", fx(a.err, 3) + " m", fx(dpx, 2) + " BEVFormer cells of 0.512 m"],
      ["r·δ (small-angle rule)", fx(50 * he * D2R, 3) + " m", "heading error alone; translation error adds " + fx(te, 2) + " m everywhere"],
      ["False speed of that static point", fx(a.err / dt, 2) + " m/s", "offset ÷ Δt: a velocity head would learn it"],
      ["Points at (20, 10) and (10, −5) m", fx(res[1].err, 3) + " / " + fx(res[2].err, 3) + " m", "heading error grows with range"]
    ]);
  }
  return { init, render };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Why bird's-eye view (BEV)?", "It is the space the planner works in: metric, top-down, with no perspective scale change and little overlap between objects. Six cameras, LiDAR and radar all fuse into one grid, and a 2D detector with fixed-size targets applies. Height survives in the channels."],
  ["Inverse perspective mapping (M1)?", "Road points map to pixels by a homography H = K [r₁ r₂ t]; IPM applies H⁻¹. Right only for points on the road. A point at height h at distance d lands at d·Hc/(Hc − h): 0.85 m at 10 m with the camera at 1.51 m → 22.9 m. Points above the camera never meet the road."],
  ["The Lift in Lift-Splat-Shoot (M2)?", "Per pixel: a softmax over D depth bins α and a context vector c; the frustum feature is the outer product α cᵀ (D × C). Along the pixel's ray the BEV receives c weighted by the depth distribution. One-hot α = pseudo-LiDAR; flat α = smear along the ray."],
  ["Splat?", "Transform every frustum point to the ego frame with the camera's extrinsics, assign it to a pillar (a cell of infinite height), and sum-pool. LSS: sort by cell, cumulative sum, subtract at boundaries (2× faster training). 6 × 41 × 8 × 22 = 43,296 points in LSS."],
  ["Why is depth the bottleneck of camera BEV?", "BEVDepth: ground-truth depth in the same detector lifts val mAP from 0.282 to 0.470 and cuts translation error from 0.768 to 0.393 m; random soft depth costs only 0.037 mAP. Learned depth was weak, so BEVDepth supervised it with projected LiDAR."],
  ["DETR3D in one line?", "Object queries decode a 3D reference point, project it into every camera with K[R|t], bilinearly sample features where it lands (masking points behind the camera or outside the image), and refine; Hungarian matching in 3D, no NMS."],
  ["PETR in one line?", "No projection at run time: every image feature gets a 3D position embedding from its camera ray (64 depth samples per pixel through the camera's inverse projection, an MLP), and object queries attend to all of them. Matching in 3D: focal class cost × 2 + 0.25 × L1 on centres in metres, log sizes, sin and cos of yaw."],
  ["BEVFormer in one line?", "A 200 × 200 grid of BEV queries (0.512 m). Spatial cross-attention: each query lifts 4 height anchors, projects them into the cameras they hit and samples with deformable attention (public config: 8 heads × 4 levels × 8 points). Temporal self-attention reads the ego-aligned previous BEV."],
  ["Validity mask (M4)?", "A projected point is used only if its depth is positive and its pixel lies inside the image. Forget the depth test and a point 20 m behind the car projects to (799, 415) in the front image of the shared street."],
  ["Temporal fusion and the warp (M5)?", "Align the previous BEV to the current ego frame with the SE(2) ego motion, then fuse. A heading error δ moves a point at range r by ≈ rδ: 0.5° → 0.44 m at 50 m. Over one 12 Hz frame that is a false speed of 5.2 m/s; over 0.5 s, 0.87 m/s."],
  ["StreamPETR and Sparse4D?", "Object-centric streaming: keep a few hundred object queries per frame, propagate them with ego pose and velocity, refine with the new frame. StreamPETR: 67.6 NDS on nuScenes test (ViT-L, 800 × 1600), 27.1 FPS for R50 at 256 × 704. Sparse4D v3 assigns track IDs without post-processing."],
  ["Occupancy metrics?", "Occ3D: 0.4 m voxels, 200 × 200 × 16, mIoU on camera-visible voxels. SparseOcc's RayIoU casts rays, takes the first occupied voxel and counts a hit when the class matches and the depth error is under 1, 2 or 4 m; it stops thick surfaces from gaming mIoU."],
  ["Camera-only against camera + LiDAR, in numbers?", "nuScenes test: StreamPETR (camera, ViT-L) 67.6 NDS with 0.470 m translation error; CenterPoint (LiDAR) 67.3 NDS with 0.262 m; BEVFusion (both) 72.9 NDS. Similar NDS, nearly twice the centre error: depth is what the camera infers."]
];

/* ================= quiz ================= */
const QS = [
  { id: "whybev", type: "single", diff: 1,
    stem: "<p>Why do multi-camera driving models build a bird's-eye-view (BEV) representation instead of detecting in each camera image and merging the results?</p>",
    options: [
      ["BEV images have higher resolution than camera images.", "A BEV grid is usually coarser (0.5 to 0.8 m cells); its value is the frame, not the resolution."],
      ["The planner works in metric ground coordinates; in BEV an object keeps its size at every range, objects rarely overlap, one object seen by two cameras is one object, and LiDAR, radar and maps fuse in the same grid.", "Correct. Per-camera detection needs depth for each box, cross-camera merging for objects on a seam, and a separate fusion step; BEV does all of it in one frame."],
      ["Cameras cannot detect objects without a BEV.", "Monocular 3D detectors (FCOS3D and others) work per image; BEV is a design choice for fusion and planning."],
      ["BEV removes the need to estimate depth.", "The opposite: turning image features into BEV needs depth, explicit (LSS) or implicit (queries). That is the hard part."]
    ], correct: [1],
    explain: "<p>BEV is the shared coordinate frame of perception, prediction and planning. Its cost is the image-to-BEV transform, which needs depth.</p>" },
  { id: "ipmnum", type: "numeric", diff: 2,
    stem: "<p>The shared street's front camera is 1.51 m above a flat road. IPM maps a pixel to the road point on its ray. A pedestrian's waist (0.85 m high) is 10.0 m ahead of the camera, straight along its axis. At what distance ahead (in metres) does IPM place the waist pixel?</p>",
    answer: 22.86, tol: 0.2, unit: "m",
    mistakes: { "12.86": "That is the error (d·h/(Hc − h)); the question asks for the position, 10 + 12.86.", "17.78": "That is d·Hc/h. The ray through (10, 0.85) from (0, 1.51) drops 0.66 m in 10 m and reaches the road at 10 · 1.51/0.66.", "15.63": "That is d(Hc + h)/Hc; use similar triangles: the ray meets z = 0 at d·Hc/(Hc − h)." },
    explain: "<p>The ray from the camera at height \\(H_c = 1.511\\) through the point at height \\(h = 0.85\\), distance \\(d = 10\\), meets the road at \\(d H_c/(H_c - h) = 10 \\cdot 1.511/0.661 = 22.86\\) m: 12.9 m too far. Anything standing on the road is stretched away from the camera, and points above 1.51 m never meet the road at all.</p>" },
  { id: "outer", type: "single", diff: 1,
    stem: "<p>In Lift-Splat-Shoot, each image feature pixel predicts a depth distribution \\(\\alpha \\in \\mathbb{R}^D\\) and a context vector \\(c \\in \\mathbb{R}^C\\). What is lifted into 3D?</p>",
    options: [
      ["Only the feature at the arg-max depth.", "That would be a hard choice with no gradient to the other depths; LSS keeps every bin."],
      ["The outer product \\(\\alpha c^\\top\\): the point at depth bin \\(d\\) on the pixel's ray carries \\(\\alpha_d c\\).", "Correct. A confident depth puts almost all of \\(c\\) at one point; an uncertain one spreads it along the ray."],
      ["The sum \\(\\alpha + c\\) at a single depth.", "The dimensions differ (D and C) and the operation is a product."],
      ["A point cloud from a separate depth network, as in pseudo-LiDAR.", "Pseudo-LiDAR converts a depth map to points first; LSS keeps the distribution and trains end to end."]
    ], correct: [1],
    explain: "<p>The lifted frustum is \\(D \\times C\\) per pixel. Summing it over the ray gives \\(c\\) times the total probability, so the BEV receives the context weighted by where the network thinks the pixel lies.</p>" },
  { id: "frustum", type: "numeric", diff: 2,
    stem: "<p>BEVDepth's public R50 configuration uses six 256 × 704 images, image features at stride 16 and 112 depth bins (2 to 58 m, 0.5 m apart). How many frustum points does the lift create per frame?</p>",
    answer: 473088, tol: 500, unit: "points",
    mistakes: { "78848": "That is one camera (112 × 16 × 44). There are six.", "43296": "That is the original LSS (6 × 41 × 8 × 22 at 128 × 352).", "37847040": "That multiplies by the 80 channels too: those are numbers, not points." },
    explain: "<p>Features: \\(256/16 = 16\\) by \\(704/16 = 44\\). Points \\(= 6 \\times 112 \\times 16 \\times 44 = 473{,}088\\). Each carries 80 channels, 72 MB in fp16, and every one is summed into a pillar: the splat cost is why BEVDepth wrote an efficient voxel pooling.</p>" },
  { id: "bevdepth", type: "multi", diff: 3,
    stem: "<p>Which statements match BEVDepth's findings (Li et al., AAAI 2023)? Select all that apply.</p>",
    options: [
      ["Replacing the learned depth with ground-truth depth raised validation mAP from 0.282 to 0.470.", "True (their table 1), with mATE falling from 0.768 to 0.393 m."],
      ["Replacing the learned depth with random soft values lowered mAP only from 0.282 to 0.245.", "True: the learned depth was carrying surprisingly little, which is the paper's motivation."],
      ["Depth supervision comes from LiDAR points projected into each camera.", "True: min-pooled and one-hot encoded per feature pixel, with a binary cross-entropy loss."],
      ["Depth supervision means the trained model needs LiDAR at inference.", "False: LiDAR is needed only for training labels; inference is camera-only."],
      ["Camera intrinsics and extrinsics are ignored, because depth is learned.", "False: the camera-aware depth module feeds them through an MLP that re-weights the features."]
    ], correct: [0, 1, 2],
    explain: "<p>The evidence that depth was the bottleneck, the fix (explicit LiDAR supervision at training time, camera-aware depth, a refinement module) and a faster voxel pooling made BEVDepth the base of many later camera-only detectors.</p>" },
  { id: "detr3dpetr", type: "single", diff: 1,
    stem: "<p>DETR3D and PETR both use DETR-style object queries over six cameras. What is the key difference?</p>",
    options: [
      ["DETR3D needs NMS and PETR does not.", "Neither needs NMS: both use one-to-one Hungarian matching."],
      ["DETR3D projects each query's 3D reference point into the cameras and samples one feature per camera and level; PETR gives every image feature a 3D position embedding from its camera ray and lets queries attend to all features.", "Correct. DETR3D samples where the reference point lands (wrong if the point is wrong); PETR has no run-time projection or sampling, at the cost of global attention."],
      ["PETR works in the image plane and DETR3D in BEV.", "Both predict 3D boxes in the ego frame; neither builds a dense BEV grid."],
      ["PETR uses LiDAR depth as input.", "PETR is camera-only; its 3D positions come from fixed depth samples along each ray, not measured depth."]
    ], correct: [1],
    explain: "<p>3D-to-2D (DETR3D: project and sample) against 2D-to-3D position encoding (PETR: encode and attend). BEVFormer is a third variant: dense BEV queries that project and sample.</p>" },
  { id: "mask", type: "code", diff: 2,
    stem: "<p>A colleague writes the validity mask that decides which cameras a BEV reference point can read:</p><pre><code>def valid(K, R, pos, X, W=1600, H=900):\n    x, y, z = R @ (X - pos)\n    u = K[0,0] * x / z + K[0,2]\n    v = K[1,1] * y / z + K[1,2]\n    return 0 &lt;= u &lt; W and 0 &lt;= v &lt; H</code></pre><p>What goes wrong for a point 20 m behind the car, at (−20, 0, 0.85) in the shared street's ego frame?</p>",
    options: [
      ["Nothing: a point behind the camera projects outside the image.", "Not always. Dividing by a negative z flips both coordinates through the principal point, and the result can land inside the image."],
      ["It is marked valid in the front camera: z = −21.7 m, but u ≈ 799, v ≈ 415 fall inside the image, so the query reads the front image's features for a point behind the car.", "Correct. The depth test z > ε is missing (BEVFormer's code tests exactly that). The front camera's pixel (799, 415) shows the road ahead, not the point behind."],
      ["It raises a division by zero.", "z is −21.7 m, not zero; the division succeeds."],
      ["It is valid only in the back camera, as it should be.", "The back camera does see it (z = +20.0, pixel (800, 470)), but the front camera is wrongly valid too."]
    ], correct: [1],
    explain: "<p>With \\(z &lt; 0\\) the perspective division maps the point through the centre of projection. Every projection mask needs <code>z &gt; eps</code> first; this bug doubles the hit views of points straight behind the car and pulls in nonsense features.</p>" },
  { id: "samples", type: "numeric", diff: 2,
    stem: "<p>In BEVFormer's public base configuration, spatial cross-attention uses 8 heads, 4 feature levels and 8 sampling points per head and level (spread over the 4 height anchors). How many feature samples does one BEV query take from one camera it hits, in one layer?</p>",
    answer: 256, tol: 0.5, unit: "samples",
    mistakes: { "32": "That is levels × points for one head; each of the 8 heads samples its own points.", "64": "That is heads × points for one level; there are 4 levels.", "1024": "That multiplies by the 4 anchors again; the 8 points per head and level already cover all 4 anchors (2 each)." },
    explain: "<p>\\(8 \\times 4 \\times 8 = 256\\). With 40,000 queries and about 1.27 hit cameras per query on the shared street's rig, one layer takes about 13 million bilinear samples, 78 million over 6 layers: far more than DETR3D's 900 queries, but each sample is cheap and the grid never holds a frustum.</p>" },
  { id: "velerr", type: "numeric", diff: 3,
    stem: "<p>A temporal BEV model fuses consecutive camera frames 1/12 s apart. Its ego pose has a heading error of 0.5°. A parked car is 50 m away. If the model reads velocity from the offset between the warped previous features and the current ones, what false speed (in m/s) does the parked car get?</p>",
    answer: 5.24, tol: 0.1, unit: "m/s",
    mistakes: { "0.87": "That uses Δt = 0.5 s (the 2 Hz keyframes). At 12 Hz, Δt = 1/12 s.", "0.44": "That is the displacement \\(r\\delta\\) in metres; divide by Δt for a speed.", "300": "That uses 0.5 as radians-free degrees: 50 × 0.5 / (1/12). Convert to radians first (0.5° = 0.00873 rad)." },
    explain: "<p>Displacement \\(\\approx r\\delta = 50 \\times 0.5 \\cdot \\pi/180 = 0.436\\) m. Over \\(1/12\\) s that is \\(5.24\\) m/s. The same pose error over 0.5 s gives 0.87 m/s. Short gaps amplify pose noise into velocity, one reason to fuse over longer histories.</p>" },
  { id: "time", type: "single", diff: 1,
    stem: "<p>Adding previous frames (BEVDet4D, BEVFormer's temporal attention, SOLOFusion) helps camera-only detectors most on which quantity, and why?</p>",
    options: [
      ["Classification of the object class, because more frames show more texture.", "Class scores improve a little; the big gain is elsewhere."],
      ["Velocity (and depth): a single image carries no motion, and frames from a moving car are a stereo pair whose baseline grows with time.", "Correct. BEVFormer's validation mAVE fell from 0.802 to 0.394 m/s with temporal attention; BEVDet4D's from 0.909 to 0.337. SOLOFusion used 16 frames for longer baselines."],
      ["Box size, because sizes change over time.", "Rigid objects keep their size; size error barely moves."],
      ["Nothing measurable; temporal fusion only smooths the output.", "The velocity errors roughly halve in the papers' own ablations."]
    ], correct: [1],
    explain: "<p>Velocity needs two times, and depth benefits from multi-view geometry, which a moving car provides for free if the frames are aligned by ego motion.</p>" },
  { id: "lssorder", type: "order", diff: 2,
    stem: "<p>Put the steps of a Lift-Splat-Shoot style detector (as in BEVDet) in order.</p>",
    items: [
      "Image encoder: backbone and neck on each camera image",
      "Per feature pixel: a softmax over depth bins and a context vector",
      "Outer product: a D × C frustum of features per pixel",
      "Transform the frustum points to the ego frame with each camera's intrinsics and extrinsics",
      "Pillar sum-pooling into the BEV grid (the splat)",
      "BEV encoder (2D convolutions) and a CenterPoint-style head"
    ],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>Lift (depth × context), place (camera geometry), splat (pool into pillars), then everything is a 2D detector in BEV.</p>" },
  { id: "occ", type: "multi", diff: 3,
    stem: "<p>Which statements about 3D occupancy evaluation are true? Select all that apply.</p>",
    options: [
      ["Occ3D-nuScenes uses 0.4 m voxels on a 200 × 200 × 16 grid and scores mIoU only on voxels visible to the cameras.", "True (Occ3D, NeurIPS 2023 Datasets and Benchmarks)."],
      ["RayIoU counts a ray as a true positive when the first occupied voxel's class matches and its depth error is under a threshold (1, 2 or 4 m, averaged).", "True (SparseOcc, ECCV 2024)."],
      ["With a visibility mask, predicting thick surfaces behind the visible one can raise voxel mIoU without a better model.", "True: SparseOcc argues this inflates dense models' mIoU by roughly 5 to 15 points."],
      ["RayIoU includes rays that hit no ground-truth voxel, to punish false positives in the sky.", "False: such rays are excluded."],
      ["A method with higher mIoU always has higher RayIoU.", "False: in SparseOcc's table FB-Occ (16 frames) has 39.1 mIoU and 33.5 RayIoU, SparseOcc (8 frames) 30.1 and 34.0."]
    ], correct: [0, 1, 2],
    explain: "<p>Voxel mIoU under a visibility mask rewards depth-like thickness tricks; RayIoU measures what a ray from the car would hit, which is what a planner asks.</p>" },
  { id: "mate", type: "single", diff: 3,
    stem: "<p>On the nuScenes test set, StreamPETR (camera only, ViT-L, 800 × 1600) reports 67.6 NDS and 0.470 m mATE; CenterPoint (LiDAR) in the same table 67.3 NDS and 0.262 m mATE. What is the best reading?</p>",
    options: [
      ["Cameras now match LiDAR, so LiDAR is unnecessary.", "NDS is a weighted mix; the centre error, which braking depends on, is still nearly twice as large."],
      ["The camera model wins on recognition, velocity and orientation terms but localizes centres worse, because depth is inferred from appearance while LiDAR measures it.", "Correct. Its mAP (0.620 against 0.603), mAOE (0.258 against 0.361) and mAVE (0.236 against 0.288) are better; mATE is 1.8 times worse. A single NDS hides that trade."],
      ["The numbers are not comparable because they come from different splits.", "Both rows are in StreamPETR's own test-set table; the caveat is a large backbone and 2021-era CenterPoint, not the split."],
      ["mATE is higher because cameras run at 12 Hz and LiDAR at 20 Hz.", "Frame rate is not the cause; nuScenes evaluates at 2 Hz keyframes. Depth is."]
    ], correct: [1],
    explain: "<p>Always read the error terms, per class and per range bin. The camera-only against camera-plus-LiDAR question is about range accuracy and failure modes, not one score (lesson <a href=\"#m16-l07\">16.7</a>).</p>" },
  { id: "match3d", type: "single", diff: 1,
    stem: "<p>PETR and DETR3D train with one-to-one Hungarian matching, with a box cost on centres in metres (plus log sizes and yaw). Why match in 3D rather than per camera in 2D?</p>",
    options: [
      ["Because 2D IoU cannot be computed for cameras.", "It can; the issue is what it would mean across cameras."],
      ["A car on the seam between two cameras is one object in 3D: one query gathers evidence from both views and one box is matched to it, with no cross-camera NMS.", "Correct, as lesson 6.10 promised: the set loss works in the space the output lives in."],
      ["Because metres are easier to optimize than pixels.", "Scale matters (costs are weighted), but the reason is the shared 3D space."],
      ["Because 3D matching removes the need for a classification cost.", "The cost still includes a focal classification term (weight 2 in PETR's config)."]
    ], correct: [1],
    explain: "<p>In PETR's public config the cost is 2 × focal classification + 0.25 × L1 over (x, y, log w, log l, z, log h, sin θ, cos θ): a prediction 1 m off in x pays 0.25.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oe-bevdepth", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through BEVDepth: the problem it identifies in Lift-Splat-Shoot style detectors, the evidence, the design, and its limits.",
    model: "<p><b>Problem.</b> LSS-style detectors (BEVDet) learn each pixel's depth distribution only through the detection loss. BEVDepth asks how good that depth is and finds it poor: accurate mostly where objects touch the ground.</p><p><b>Evidence.</b> Their table 1 on nuScenes val: replacing learned depth with random soft values costs only 0.282 → 0.245 mAP; with ground-truth depth the same detector reaches 0.470 mAP and 0.515 NDS, with mATE falling from 0.768 to 0.393 m. Depth, not the detector, is the bottleneck.</p><p><b>Design.</b> (1) Explicit depth supervision: project LiDAR points into each camera, min-pool to the feature resolution, one-hot encode over the bins (2 to 58 m at 0.5 m in the public code, 112 bins), binary cross-entropy. LiDAR is needed only for training. (2) Camera-aware depth: intrinsics and extrinsics through an MLP re-weight the features, so depth can depend on focal length and mounting. (3) A depth refinement module on the frustum. (4) Efficient voxel pooling: 80× faster than LSS's, training from 5 to 1.5 days. Result: 60.9 NDS on the test set (ConvNeXt, their table 8).</p><p><b>Limits.</b> Depth from one frame is still inferred from appearance, so error grows with range; supervision is as good as the LiDAR projection (occlusion edges, sparse far points, calibration and timing); the lift still cost grows with bins × pixels; a model trained on one rig learns that rig. Later work added temporal stereo (SOLOFusion) and sparse query designs.</p>",
    must: ["States the learned-depth problem with the ablation numbers", "LiDAR depth supervision at training time only", "Camera-aware depth and what it conditions on"],
    nice: ["Mentions efficient voxel pooling and its speed-up", "Quotes the test result with table and backbone"],
    senior: ["Names range-dependent depth error and rig dependence as the remaining limits and what followed"],
    flags: ["Says BEVDepth needs LiDAR at inference", "Cannot say what the ground-truth-depth experiment showed"],
    follow: ["How would you supervise depth without LiDAR?", "Why min-pool the projected points?", "What happens to the depth head on a new camera with another focal length?"] },
  { id: "oe-ipm", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the homography behind inverse perspective mapping, show where a point at height h above the road ends up, and explain what this implies for building a BEV from cameras.",
    model: "<p><b>Homography.</b> Ego frame with z up and the road at z = 0; camera at position C with rotation R (rows = camera axes) and intrinsics K. A point X projects to \\(x \\sim K R (X - C) = K[R \\mid t]X\\), \\(t = -RC\\). For road points \\(X = (x, y, 0, 1)\\) the third column of R drops out: \\(x \\sim K[r_1\\; r_2\\; t](x, y, 1)^\\top = H(x, y, 1)^\\top\\), a 3 × 3 invertible map. IPM warps the image with \\(H^{-1}\\).</p><p><b>A raised point.</b> A point at height h, horizontal distance d, lies on the ray from the camera at height \\(H_c\\). IPM returns where that ray meets z = 0: by similar triangles at \\(d H_c/(H_c - h)\\), an error \\(d h/(H_c - h)\\). For the shared street (\\(H_c = 1.51\\) m) a waist at 0.85 m, 10 m ahead, lands at 22.9 m; a car roof at 1.5 m becomes a streak hundreds of metres long; anything above 1.51 m never meets the road. A pitch error δ moves even road points: at 30 m a 1° nose-down error puts the road at 46.0 m.</p><p><b>Implication.</b> IPM is exact only for the road surface, so it suits lane markings near the car and parking views, not objects. To put objects in BEV you need each pixel's depth (LSS) or queries that test 3D hypotheses against the images (DETR3D, BEVFormer). The flat-ground assumption also breaks on slopes and when the car pitches.</p>",
    must: ["Writes H = K[r1 r2 t] from the projection with z = 0", "Derives d·Hc/(Hc − h) or the error form", "Concludes IPM is exact only on the road"],
    nice: ["Works a number with the camera height", "Treats pitch or slope errors"],
    senior: ["Connects to why learned depth or 3D queries replaced IPM, and where IPM is still used"],
    flags: ["Says IPM needs depth", "Uses the camera-to-world matrix where world-to-camera is needed without saying so"],
    follow: ["What happens to points above the camera height?", "How would a road slope of 2% change the result?", "Where is IPM still a good choice?"] },
  { id: "oe-compare", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare Lift-Splat-Shoot style lifting, BEVFormer's BEV queries and object-centric sparse queries (StreamPETR, Sparse4D) for a production camera-only detector. Which would you choose and when?",
    model: "<p><b>LSS / BEVDet / BEVDepth (forward lift).</b> Explicit per-pixel depth, a frustum of D × C features per pixel, pillar pooling into a dense grid, 2D convolutions. Cost grows with cameras × bins × pixels (473,088 points for BEVDepth-R50 at 256 × 704; over 3.8 million at full 900 × 1600) plus the grid. Strengths: depth can be supervised (LiDAR), the dense BEV serves many heads (detection, maps, occupancy) and fuses with LiDAR (BEVFusion). Weaknesses: depth errors smear features along rays; pooling needs a custom kernel; range is bounded by the depth bins and grid.</p><p><b>BEVFormer (backward, dense queries).</b> A 200 × 200 grid of queries; each projects 4 height anchors into the cameras it hits and samples with deformable attention (about 13 million samples per layer on a six-camera rig), plus temporal self-attention. No explicit depth, a dense BEV for multiple heads, temporal fusion built in. Cost grows with grid cells; 1.7 FPS for the base model on a V100 in the paper.</p><p><b>Sparse, object-centric (StreamPETR, Sparse4D).</b> A few hundred object queries propagated over time with ego motion and velocity; no dense grid. Cost grows with objects, not area, which suits long range; StreamPETR runs 27.1 FPS at R50 256 × 704 (RTX 3090, fp32) with 54.0 NDS on val. Weaknesses: no dense BEV for occupancy or maps unless added; amorphous or unknown obstacles are not objects.</p><p><b>Choice.</b> For a low-cost ADAS chip needing boxes and velocities at long range: sparse streaming queries. For a robotaxi stack needing maps, occupancy and LiDAR fusion: a dense BEV (LSS with depth supervision, or BEVFormer), with a sparse head for far objects. Decide on the target hardware's operator support, latency at p99 and per-range metrics, not the leaderboard.</p>",
    must: ["Describes the forward lift with depth distributions and pooling", "Describes BEV queries with projection and deformable sampling", "Describes sparse object queries propagated in time"],
    nice: ["Gives cost scaling for each with numbers", "Names what each cannot provide (dense outputs, unknown obstacles)"],
    senior: ["Makes the choice depend on outputs needed, range, hardware operator support and latency percentiles"],
    flags: ["Claims BEVFormer predicts explicit depth", "Compares FPS across GPUs without saying so"],
    follow: ["How would you add occupancy to a sparse detector?", "What does range 150 m do to each design?", "Which operators worry you on an automotive accelerator?"] },
  { id: "oe-debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A temporal BEV detector works on the development fleet. On a new vehicle platform its velocity error triples, parked cars get speeds of several m/s at long range, and near objects look fine. Diagnose.",
    model: "<p><b>Read the symptom.</b> Static objects acquire speed, growing with range, while near objects are fine: that is the signature of a pose or timing error in the temporal warp. A heading error δ moves a point at range r by about rδ; dividing by the frame gap gives a false velocity. At 50 m, 0.5° over 1/12 s is 5.2 m/s; over 0.5 s, 0.87 m/s.</p><p><b>Check, cheapest first.</b> (1) The ego-pose source and frames on the new platform: is the yaw from the right sensor, in the right convention (degrees against radians, yaw sign, ego against LiDAR frame), at the right time stamp? (2) The frame gap: did the platform change camera rate, and does the model assume a fixed Δt? (3) Camera time sync and rolling shutter: each camera exposes at a different time; at 15 m/s a 30 ms offset is 0.45 m. (4) Extrinsics: a yaw calibration error of the cameras shifts features by rδ too, but consistently, so it shows more in positions than in velocities. (5) A per-rig camera-aware depth module meeting new intrinsics.</p><p><b>Measure.</b> Evaluate velocity error of static objects only, binned by range; plot it against the platform's yaw rate; replay with the LiDAR-odometry pose instead of the production pose. Fix the pose or time stamps; then retrain or fine-tune with pose noise augmentation so the model is robust to the residual.</p>",
    must: ["Recognizes the range-growing false speed as a pose or warp error", "Computes rδ/Δt with a number", "Checks frames, units and time stamps of the ego pose"],
    nice: ["Considers camera time sync and frame-rate changes", "Separates extrinsic errors from pose errors by their signature"],
    senior: ["Proposes a static-object velocity metric per range bin and pose-noise augmentation"],
    flags: ["Jumps to retraining on more data", "Ignores ego motion entirely"],
    follow: ["How would you make the model robust to pose noise?", "What if only one camera's objects get false speeds?", "Why might a longer history help or hurt here?"] },
  { id: "oe-sensors", code: "S", label: "System design", diff: 3,
    prompt: "You lead perception for a new urban robotaxi and a mass-market highway assistant. For each, decide camera-only or camera-plus-LiDAR BEV perception, and justify it.",
    model: "<p><b>Start from requirements.</b> Range from stopping distance (lesson 16.7: 128 m at 130 km/h with 0.5 s and 6.5 m/s²; 21.8 m at 50 km/h), classes, operational design domain, cost per vehicle, compute budget and the safety case.</p><p><b>What the data says.</b> On nuScenes test, the best camera-only numbers approach LiDAR NDS (StreamPETR 67.6 against CenterPoint 67.3) but with nearly twice the centre error (0.470 against 0.262 m); fusion (BEVFusion) reaches 72.9. Camera depth error grows with range (15.4), and the common BEV grids stop at about 51 m.</p><p><b>Robotaxi (no driver).</b> Camera + LiDAR (+ radar), fused in BEV: measured range for near, dense scenes; occupancy for unknown obstacles; redundancy with different failure causes, which the safety case needs. Cost is secondary to risk.</p><p><b>Highway assistant (driver supervises, cost-bound).</b> Camera-led with radar is defensible: cameras give classes and lanes, radar gives range and closing speed at long range, a narrow long-range camera covers 128 m. A sparse streaming detector suits the chip. LiDAR becomes worth it if the operational domain grows (hands-off, higher speeds) or the false-braking and miss budgets cannot be met.</p><p><b>Either way.</b> Per-range-bin metrics, sensor-dropout tests, closed-loop and simulation evaluation (16.4, neural reconstruction in 15.9), shadow mode on the fleet.</p>",
    must: ["Derives required range from speed and braking", "Uses error terms (mATE) not just NDS to compare sensors", "Different answers for the two products with reasons"],
    nice: ["Brings radar in for range-rate", "Mentions occupancy for unknown obstacles"],
    senior: ["Frames the choice through failure-cause independence, the safety case and cost, and defines acceptance tests"],
    flags: ["Declares one sensor set right for every product", "Cites a leaderboard score as the argument"],
    follow: ["What would make you add LiDAR to the highway product?", "How do you evaluate the far range the dataset does not label?", "What breaks first in heavy rain?"] }
];

Course.lesson({
  id: "m15-l07",
  setup() {
    const W = [["#bv7Cov", Cov], ["#bv7Ipm", Ipm], ["#bv7Lift", Lift], ["#bv7Bud", Bud], ["#bv7Warp", Warp]].filter(([id]) => $(id));
    W.forEach(([, w]) => w.init());
    Course.onTheme(() => W.forEach(([, w]) => w.render()));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
