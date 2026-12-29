/* Lesson 15.4 · Monocular depth */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const fx = (v, d) => Number(v).toFixed(d);
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (svg) => { while (svg.firstChild) svg.removeChild(svg.firstChild); };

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

/* seeded random numbers: uniform and Gaussian (as in lesson 3.7) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= small linear algebra (as in lesson 15.1) ================= */
const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => { const n = norm(a); return [a[0] / n, a[1] / n, a[2] / n]; };
const mv = (M, v) => M.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const tr = (A) => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);
const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const inv3 = (M) => { const [a, b, c] = M[0], [d, e, f] = M[1], [g, h, i] = M[2]; const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g; const det = a * A + b * B + c * C; return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; };

/* copied unchanged from lesson 15.1 (m15-l01.js), block "shared room (module 15)" */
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

/* clip a camera-frame segment to z ≥ near (as in lesson 15.1) */
function clipSegCam(a, b, near) {
  if (a[2] < near && b[2] < near) return null;
  if (a[2] < near) { const s = (near - a[2]) / (b[2] - a[2]); a = a.map((v, i) => v + s * (b[i] - v)); }
  if (b[2] < near) { const s = (near - b[2]) / (a[2] - b[2]); b = b.map((v, i) => v + s * (a[i] - v)); }
  return [a, b];
}
const scaleBox = (b, k) => ({ n: b.n, c: b.c, x: b.x * k, z: b.z * k, w: b.w * k, h: b.h * k, d: b.d * k });
/* the shared room drawn through camera cam, with every length multiplied by k */
function drawRoomK(svg, cam, k) {
  svgEl("rect", { x: 0, y: 0, width: ROOM.W, height: ROOM.H, fill: css("--sunk"), stroke: css("--line") }, svg);
  const g = svgEl("g", { stroke: css("--line"), "stroke-width": 1.5 }, svg);
  const seg = (A, B) => { const c = clipSegCam(toCam(cam, A), toCam(cam, B), 0.1 * k); if (!c) return; const p = pix(K_ROOM, c[0]), q = pix(K_ROOM, c[1]); svgEl("line", { x1: fx(p.u, 1), y1: fx(p.v, 1), x2: fx(q.u, 1), y2: fx(q.v, 1) }, g); };
  for (let x = -3; x <= 3; x++) seg([x * k, 0, k], [x * k, 0, 9 * k]);
  for (let z = 1; z <= 9; z++) seg([-3 * k, 0, z * k], [3 * k, 0, z * k]);
  const faces = [], ink = css("--ink");
  for (const b0 of ROOM.boxes) { const b = scaleBox(b0, k); for (const f of boxFaces(b)) { const ps = f.map(X => project(K_ROOM, cam, X)); if (ps.some(p => p.z <= 0.05 * k)) continue; faces.push({ b, ps, zc: ps.reduce((s, p) => s + p.z, 0) / 4 }); } }
  faces.sort((p, q) => q.zc - p.zc);
  for (const f of faces) svgEl("path", { d: f.ps.map((p, i) => (i ? "L" : "M") + fx(p.u, 1) + " " + fx(p.v, 1)).join(" ") + "Z", fill: css(f.b.c), "fill-opacity": 0.75, stroke: ink, "stroke-width": 1.4, "stroke-linejoin": "round" }, svg);
  for (const b0 of ROOM.boxes) { const b = scaleBox(b0, k); const p = project(K_ROOM, cam, [b.x, b.h + 0.12 * k, b.z - b.d / 2]); if (p.z > 0 && p.u > 0 && p.u < ROOM.W && p.v > 0 && p.v < ROOM.H) txt(svg, { x: fx(p.u, 1), y: fx(p.v, 1), "text-anchor": "middle" }, b.n, `fill:${ink};font-size:22px;font-weight:600`); }
}

/* ================= scale ambiguity explorer ================= */
const Sc = (function () {
  /* box B's front face: bottom and top of its vertical centre line */
  const bTop = (k) => [0, 1.6 * k, (5.0 - 0.3) * k], bBot = (k) => [0, 0, (5.0 - 0.3) * k];
  function camK(k) { const C = arcCenter(0).map(v => v * k), T = ROOM.target.map(v => v * k); return lookAt(C, T); }
  function measure(k) {
    const cam = camK(k), top = project(K_ROOM, cam, bTop(k)), bot = project(K_ROOM, cam, bBot(k)), mid = project(K_ROOM, cam, [0, 0.8 * k, 4.7 * k]);
    return { cam, hpx: bot.v - top.v, zMid: mid.z, dist: norm(sub([0, 0.8 * k, 4.7 * k], cam.C)), vBot: bot.v };
  }
  function init() { $("#md4ScK").addEventListener("input", render); render(); }
  function render() {
    const k = Math.pow(2, +$("#md4ScK").value);
    $("#md4ScKo").textContent = "k = " + fx(k, 2);
    const m = measure(k), m1 = measure(1);
    /* top view (x to the left of the 0° camera is drawn to the left), auto-fitted to the larger of the two rooms */
    const top = $("#md4ScTop"); clear(top);
    const S = Math.max(k, 1), W = 320, H = 300, sc = 260 / (8.5 * S);
    const P = (x, z) => [W / 2 - x * sc, H - 20 - z * sc];
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk"), stroke: css("--line") }, top);
    const drawSet = (kk, solid) => {
      for (const b0 of ROOM.boxes) { const b = scaleBox(b0, kk); const a = P(b.x + b.w / 2, b.z - b.d / 2), c = P(b.x - b.w / 2, b.z + b.d / 2);
        svgEl("rect", { x: fx(a[0], 1), y: fx(c[1], 1), width: fx(c[0] - a[0], 1), height: fx(a[1] - c[1], 1), fill: solid ? css(b.c) : "none", "fill-opacity": 0.7, stroke: solid ? css("--ink") : css("--muted"), "stroke-width": solid ? 1.2 : 1.2, "stroke-dasharray": solid ? "" : "4 3" }, top); }
      const C = arcCenter(0).map(v => v * kk), q = P(C[0], C[2]);
      svgEl("circle", { cx: fx(q[0], 1), cy: fx(q[1], 1), r: 5, fill: solid ? css("--accent") : "none", stroke: solid ? css("--accent") : css("--muted"), "stroke-width": 1.5 }, top);
      const tg = P(0, 4.7 * kk); svgEl("line", { x1: fx(q[0], 1), y1: fx(q[1], 1), x2: fx(tg[0], 1), y2: fx(tg[1], 1), stroke: solid ? css("--accent") : css("--muted"), "stroke-width": 1.2, "stroke-dasharray": "5 4" }, top);
    };
    if (Math.abs(k - 1) > 0.01) drawSet(1, false);
    drawSet(k, true);
    txt(top, { x: 10, y: 22 }, "top view, " + fx(8.5 * S, 1) + " m tall", `fill:${css("--muted")};font-size:14px`);
    txt(top, { x: 10, y: 42 }, Math.abs(k - 1) > 0.01 ? "dashed: the room at k = 1" : "move the slider", `fill:${css("--muted")};font-size:14px`);
    const img = $("#md4ScImg"); clear(img); drawRoomK(img, m.cam, k);
    $("#md4ScOut").innerHTML = resHTML([
      ["Box B's real height", fx(1.6 * k, 2) + " m", "1.6 m × k"],
      ["Its depth from the camera", fx(m.zMid, 2) + " m", "z-depth of its front face centre"],
      ["Its height in the image", fx(m.hpx, 1) + " px", "the same for every k"],
      ["Answer of a prior learned at k = 1", fx(m1.zMid, 2) + " m", Math.abs(k - 1) < 0.01 ? "right" : "off by a factor " + fx(k, 2)],
      ["Answer with B's height known", fx(m1.zMid * (1.6 * k) / 1.6, 2) + " m", "scale = true height ÷ 1.6 m"],
      ["Answer with the camera height known", fx(m1.zMid * (1.5 * k) / 1.5, 2) + " m", "scale = true height ÷ 1.5 m"]
    ]);
  }
  return { init, render, measure };
})();

/* ================= photometric loss for one pixel =================
   The shared room rendered by ray casting with procedural texture (grey levels in [0, 1]):
   floor and box faces carry smooth patterns; the front face of box B is uniform (a textureless wall).
   Frames of a short "video": the arc cameras at −15° (t−1), 0° (t) and +15° (t+1). */
const PH_BASE = { A: 0.72, B: 0.58, C: 0.85, D: 0.38, E: 0.62 };
function castRoom(O, d) {
  let best = { t: Infinity, k: "sky" };
  if (d[1] < -1e-9) { const t = -O[1] / d[1]; if (t > 0) best = { t, k: "floor" }; }
  for (const b of ROOM.boxes) {
    const lo = [b.x - b.w / 2, 0, b.z - b.d / 2], hi = [b.x + b.w / 2, b.h, b.z + b.d / 2];
    let t0 = -Infinity, t1 = Infinity, ax = -1, sg = 0, ok = true;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-12) { if (O[i] < lo[i] || O[i] > hi[i]) { ok = false; break; } continue; }
      let a = (lo[i] - O[i]) / d[i], c = (hi[i] - O[i]) / d[i], s = -1;
      if (a > c) { const tmp = a; a = c; c = tmp; s = 1; }
      if (a > t0) { t0 = a; ax = i; sg = s; }
      if (c < t1) t1 = c;
    }
    if (ok && t0 <= t1 && t0 > 1e-6 && t0 < best.t) best = { t: t0, k: "box", b, ax, sg };
  }
  if (best.t < Infinity) best.p = [O[0] + best.t * d[0], O[1] + best.t * d[1], O[2] + best.t * d[2]];
  return best;
}
const TAU = 2 * Math.PI;
function shadeRoom(h) {
  if (h.k === "sky") return 0.92;
  const p = h.p;
  if (h.k === "floor") return 0.5 + 0.2 * Math.sin(TAU * p[0] / 0.5) * Math.sin(TAU * p[2] / 0.5) + 0.08 * Math.sin(TAU * (p[0] + 2 * p[2]) / 0.21);
  const b = h.b, base = PH_BASE[b.n];
  if (b.n === "B" && h.ax === 2 && h.sg === -1) return base;
  const s = h.ax === 0 ? p[2] : p[0], y = h.ax === 1 ? p[2] : p[1];
  return base + 0.12 * Math.sin(TAU * s / 0.13 + 1.3 * Math.sin(TAU * y / 0.31)) + 0.06 * Math.sin(TAU * y / 0.09);
}
const PH_CAMS = [-15, 0, 15].map(a => lookAt(arcCenter(a), ROOM.target));
/* camera ray through pixel (u, v): direction with camera z-component 1, so the hit distance t is the z-depth */
const rayDir = (cam, u, v) => mv(tr(cam.R), [(u - 320) / F_ROOM, (v - 240) / F_ROOM, 1]);
const hitAt = (cam, u, v) => castRoom(cam.C, rayDir(cam, u, v));
const sampleAt = (cam, u, v) => shadeRoom(hitAt(cam, u, v));
/* view synthesis: pixel (u, v) of frame t at depth D, projected into frame s */
function warpPix(ct, cs, u, v, D) {
  const Xc = [(u - 320) / F_ROOM * D, (v - 240) / F_ROOM * D, D];
  const X = mv(tr(ct.R), [Xc[0] - ct.t[0], Xc[1] - ct.t[1], Xc[2] - ct.t[2]]);
  return project(K_ROOM, cs, X);
}
/* Monodepth2's photometric error: α/2 (1 − SSIM) + (1 − α) L1, α = 0.85, on a 5 × 5 patch with 2 px spacing */
const PH_ALPHA = 0.85, PH_C1 = 0.0001, PH_C2 = 0.0009, PH_R = 2, PH_STEP = 2;
function photoErr(a, b) {
  const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let va = 0, vb = 0, cv = 0, l1 = 0; for (let i = 0; i < n; i++) { va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; cv += (a[i] - ma) * (b[i] - mb); l1 += Math.abs(a[i] - b[i]); }
  va /= n; vb /= n; cv /= n; l1 /= n;
  const ssim = ((2 * ma * mb + PH_C1) * (2 * cv + PH_C2)) / ((ma * ma + mb * mb + PH_C1) * (va + vb + PH_C2));
  return PH_ALPHA / 2 * (1 - ssim) + (1 - PH_ALPHA) * l1;
}
function patchTarget(u, v) { const a = []; for (let j = -PH_R; j <= PH_R; j++) for (let i = -PH_R; i <= PH_R; i++) a.push(sampleAt(PH_CAMS[1], u + i * PH_STEP, v + j * PH_STEP)); return a; }
function patchSource(s, u, v, D) { const a = []; for (let j = -PH_R; j <= PH_R; j++) for (let i = -PH_R; i <= PH_R; i++) { const p = warpPix(PH_CAMS[1], PH_CAMS[s], u + i * PH_STEP, v + j * PH_STEP, D); a.push(p.z > 0 ? sampleAt(PH_CAMS[s], p.u, p.v) : 0); } return a; }
const PH_DS = []; for (let i = 0; i <= 210; i++) PH_DS.push(1.5 + i * 0.05);
function photoCurve(u, v) {
  const T = patchTarget(u, v);
  return PH_DS.map(D => { const prev = photoErr(T, patchSource(0, u, v, D)), next = photoErr(T, patchSource(2, u, v, D)); return { D, next, prev, avg: (prev + next) / 2, min: Math.min(prev, next) }; });
}
const Ph = (function () {
  const PRESETS = [[542, 295, "box A, textured"], [320, 230, "front of box B, no texture"], [394, 234, "box D, hidden from frame t−1 by B"]];
  const KEYS = ["next", "prev", "avg", "min"], NAMES = ["frame t+1 only", "frame t−1 only", "average of both", "per-pixel minimum"];
  let pu = 542, pv = 295, label = PRESETS[0][2], mode = 3, curve = null, zTrue = 0, imgs = null;
  function renderImages() {
    const bg = rgbOf("--surface"), ink = rgbOf("--ink");
    imgs = [0, 1, 2].map(s => { const W = 160, H = 120, data = new Uint8ClampedArray(W * H * 4);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const I = Math.max(0, Math.min(1, sampleAt(PH_CAMS[s], i * 4 + 2, j * 4 + 2))); const o = (j * W + i) * 4; for (let c = 0; c < 3; c++) data[o + c] = Math.round(ink[c] + (bg[c] - ink[c]) * I); data[o + 3] = 255; }
      return data; });
  }
  function init() {
    segInit("md4PhPix", 0, v => { [pu, pv, label] = PRESETS[v]; recompute(); });
    segInit("md4PhMode", 3, v => { mode = v; draw(); });
    $("#md4PhD").addEventListener("input", draw);
    $("#md4PhC1").addEventListener("click", (e) => {
      const r = e.currentTarget.getBoundingClientRect(); if (!r.width) return;
      pu = Math.round((e.clientX - r.left) / r.width * 640); pv = Math.round((e.clientY - r.top) / r.height * 480);
      label = "your pixel (" + pu + ", " + pv + ")"; recompute();
    });
    renderImages(); recompute();
  }
  function recompute() {
    curve = photoCurve(pu, pv); const h = hitAt(PH_CAMS[1], pu, pv); zTrue = h.k === "sky" ? Infinity : h.t;
    if (isFinite(zTrue)) $("#md4PhD").value = Math.min(12, Math.max(1.5, zTrue)).toFixed(2);
    draw();
  }
  function paint(id, s, D) {
    const cv = $(id), ctx = cv.getContext && cv.getContext("2d"); if (!ctx || !imgs) return;
    const im = ctx.createImageData(160, 120); im.data.set(imgs[s]); ctx.putImageData(im, 0, 0);
    const acc = css("--accent"), hot = css("--hot");
    if (s === 1) { ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(pu / 4, pv / 4, 4, 0, TAU); ctx.stroke(); return; }
    ctx.strokeStyle = hot; ctx.lineWidth = 1; ctx.beginPath();
    PH_DS.forEach((d, i) => { const p = warpPix(PH_CAMS[1], PH_CAMS[s], pu, pv, d); if (i) ctx.lineTo(p.u / 4, p.v / 4); else ctx.moveTo(p.u / 4, p.v / 4); }); ctx.stroke();
    const p = warpPix(PH_CAMS[1], PH_CAMS[s], pu, pv, D); ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.u / 4, p.v / 4, 4, 0, TAU); ctx.stroke();
  }
  function draw() {
    const D = +$("#md4PhD").value; $("#md4PhDo").textContent = fx(D, 2) + " m";
    paint("#md4PhC0", 0, D); paint("#md4PhC1", 1, D); paint("#md4PhC2", 2, D);
    const svg = $("#md4PhPlot"); clear(svg);
    const W = 640, H = 300, L = 54, R = 16, T = 16, B = 44, X = (d) => L + (d - 1.5) / 10.5 * (W - L - R), Y = (e) => H - B - Math.min(e, 0.8) / 0.8 * (H - T - B);
    const ink = css("--ink"), mut = css("--muted");
    svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: css("--sunk") }, svg);
    for (let e = 0; e <= 0.8001; e += 0.2) { svgEl("line", { x1: L, x2: W - R, y1: Y(e), y2: Y(e), stroke: css("--line") }, svg); txt(svg, { x: L - 6, y: Y(e) + 5, "text-anchor": "end" }, fx(e, 1), `fill:${mut};font-size:14px`); }
    for (let d = 2; d <= 12; d += 2) txt(svg, { x: X(d), y: H - B + 20, "text-anchor": "middle" }, d + " m", `fill:${mut};font-size:14px`);
    txt(svg, { x: (L + W - R) / 2, y: H - 6, "text-anchor": "middle" }, "depth guess for the pixel", `fill:${mut};font-size:14px`);
    txt(svg, { x: 14, y: T + (H - T - B) / 2, transform: `rotate(-90 14 ${T + (H - T - B) / 2})`, "text-anchor": "middle" }, "photometric error", `fill:${mut};font-size:14px`);
    const line = (k, col, w, dash) => svgEl("path", { d: curve.map((r, i) => (i ? "L" : "M") + fx(X(r.D), 1) + " " + fx(Y(r[k]), 1)).join(" "), fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg);
    line("next", css("--accent"), 1.6, "6 4"); line("prev", css("--hot"), 1.6, "2 3"); line(KEYS[mode], ink, 3);
    if (isFinite(zTrue) && zTrue <= 12) { svgEl("line", { x1: X(zTrue), x2: X(zTrue), y1: T, y2: H - B, stroke: css("--good"), "stroke-width": 2, "stroke-dasharray": "8 5" }, svg); txt(svg, { x: X(zTrue) + 5, y: T + 16 }, "true " + fx(zTrue, 2) + " m", `fill:${css("--good")};font-size:14px`); }
    svgEl("line", { x1: X(D), x2: X(D), y1: T, y2: H - B, stroke: mut, "stroke-width": 1.5 }, svg);
    const k = KEYS[mode], best = curve.reduce((b, r) => (r[k] < b[k] - 1e-12 ? r : b), curve[0]);
    const flat = curve.filter(r => r[k] < best[k] + 0.01);
    const at = curve.reduce((b, r) => (Math.abs(r.D - D) < Math.abs(b.D - D) ? r : b), curve[0]);
    $("#md4PhOut").innerHTML = resHTML([
      ["Pixel", label, isFinite(zTrue) ? "true depth " + fx(zTrue, 2) + " m" : "sky: no depth"],
      ["Best guess (" + NAMES[mode] + ")", fx(best.D, 2) + " m", isFinite(zTrue) ? "error " + fx(best.D - zTrue, 2) + " m" : ""],
      ["Guesses within 0.01 of the best", flat.length > 1 ? fx(flat[0].D, 2) + " to " + fx(flat[flat.length - 1].D, 2) + " m" : "one", flat.length > 40 ? "flat: no gradient to follow" : "a clear minimum"],
      ["Error at your guess", "t+1: " + fx(at.next, 3) + " · t−1: " + fx(at.prev, 3), "combined: " + fx(at[k], 3)]
    ]);
  }
  return { init, render() { renderImages(); draw(); }, curveAt: photoCurve };
})();

/* ================= alignment and metrics ================= */
const median = (a) => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function lsScale(x, y) { let xy = 0, xx = 0; for (let i = 0; i < x.length; i++) { xy += x[i] * y[i]; xx += x[i] * x[i]; } return xy / xx; }
/* closed-form least squares for y ≈ s x + t (M4) */
function lsScaleShift(x, y) { const n = x.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; for (let i = 0; i < n; i++) { sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i]; } const det = n * sxx - sx * sx; const s = (n * sxy - sx * sy) / det; return { s, t: (sy - s * sx) / n, sx, sy, sxx, sxy, n }; }
const CAP = 80;
function alignDepth(pred, gt, mode) {
  if (mode === 0) return pred.slice();
  if (mode === 1) { const k = median(gt) / median(pred); return pred.map(d => d * k); }
  if (mode === 2) { const k = lsScale(pred, gt); return pred.map(d => d * k); }
  if (mode === 3) { const f = lsScaleShift(pred, gt); return pred.map(d => f.s * d + f.t); }
  const f = lsScaleShift(pred.map(d => 1 / d), gt.map(d => 1 / d));
  return pred.map(d => { const q = f.s / d + f.t; return q > 1 / CAP ? 1 / q : CAP; });
}
function depthMetrics(pred, gt) {
  let ar = 0, se = 0, d1 = 0;
  for (let i = 0; i < gt.length; i++) { const p = Math.min(Math.max(pred[i], 1e-3), CAP), g = gt[i]; ar += Math.abs(p - g) / g; se += (p - g) ** 2; if (Math.max(p / g, g / p) < 1.25) d1++; }
  return { absrel: ar / gt.length, rmse: Math.sqrt(se / gt.length), d1: d1 / gt.length };
}
/* 300 ground-truth depths spread evenly in log between 2 and 80 m (seeded), and one fixed noise draw */
const MT_GT = (function () { const u = rngU(7), a = []; for (let i = 0; i < 300; i++) a.push(2 * Math.pow(40, u())); return a; })();
const MT_NOISE = (function () { const g = gauss(rngU(11)); return MT_GT.map(() => g()); })();
function mtPredict(p) { return MT_GT.map((d, i) => Math.max(0.05, p.s * d * Math.pow(d / 10, p.g) + p.b) * Math.exp(p.n * MT_NOISE[i])); }
const MT_NAMES = ["None", "Median scaling", "Least-squares scale", "Scale and shift (depth)", "Scale and shift (inverse depth)"];
const Mt = (function () {
  let mode = 0;
  function params() { return { s: +$("#md4MtS").value, b: +$("#md4MtB").value, g: +$("#md4MtG").value, n: +$("#md4MtN").value / 100 }; }
  function init() { ["md4MtS", "md4MtB", "md4MtG", "md4MtN"].forEach(id => $("#" + id).addEventListener("input", render)); segInit("md4MtA", 0, v => { mode = v; render(); }); render(); }
  function render() {
    const p = params();
    $("#md4MtSo").textContent = "× " + fx(p.s, 2); $("#md4MtBo").textContent = (p.b >= 0 ? "+" : "") + fx(p.b, 1) + " m"; $("#md4MtGo").textContent = (p.g >= 0 ? "+" : "") + fx(p.g, 2); $("#md4MtNo").textContent = fx(p.n * 100, 0) + "%";
    const pred = mtPredict(p);
    const rows = MT_NAMES.map((nm, m) => { const r = depthMetrics(alignDepth(pred, MT_GT, m), MT_GT); return { nm, r, m }; });
    $("#md4MtTab").innerHTML = "<thead><tr><th>Alignment before scoring</th><th class=\"num\">AbsRel ↓</th><th class=\"num\">δ₁ ↑</th><th class=\"num\">RMSE (m) ↓</th></tr></thead><tbody>" +
      rows.map(o => `<tr${o.m === mode ? " class=\"tot\"" : ""}><td>${o.nm}</td><td class="num">${fx(o.r.absrel, 3)}</td><td class="num">${fx(o.r.d1, 3)}</td><td class="num">${fx(o.r.rmse, 2)}</td></tr>`).join("") + "</tbody>";
    const al = alignDepth(pred, MT_GT, mode);
    const svg = $("#md4MtPlot"); clear(svg);
    const W = 420, H = 380, L = 56, R = 14, T = 14, B = 46, lo = Math.log(1), hi = Math.log(160);
    const X = (d) => L + (Math.log(Math.min(Math.max(d, 1), 160)) - lo) / (hi - lo) * (W - L - R), Y = (d) => H - B - (Math.log(Math.min(Math.max(d, 1), 160)) - lo) / (hi - lo) * (H - T - B);
    const mut = css("--muted");
    svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: css("--sunk") }, svg);
    for (const t of [1, 2, 5, 10, 20, 50, 100]) { svgEl("line", { x1: X(t), x2: X(t), y1: T, y2: H - B, stroke: css("--line") }, svg); svgEl("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: css("--line") }, svg); txt(svg, { x: X(t), y: H - B + 18, "text-anchor": "middle" }, String(t), `fill:${mut};font-size:13px`); txt(svg, { x: L - 6, y: Y(t) + 4, "text-anchor": "end" }, String(t), `fill:${mut};font-size:13px`); }
    svgEl("line", { x1: X(1), y1: Y(1), x2: X(160), y2: Y(160), stroke: css("--good"), "stroke-width": 2 }, svg);
    svgEl("polygon", { points: [[1, 1.25], [128, 160], [160, 160], [160, 128], [1.25, 1]].map(q => fx(X(q[0]), 1) + "," + fx(Y(q[1]), 1)).join(" "), fill: css("--good"), "fill-opacity": 0.12 }, svg);
    const acc = css("--accent");
    MT_GT.forEach((g, i) => svgEl("circle", { cx: fx(X(g), 1), cy: fx(Y(al[i]), 1), r: 2.6, fill: acc, "fill-opacity": 0.7 }, svg));
    txt(svg, { x: (L + W - R) / 2, y: H - 8, "text-anchor": "middle" }, "true depth (m, log scale)", `fill:${mut};font-size:13px`);
    txt(svg, { x: 14, y: (T + H - B) / 2, transform: `rotate(-90 14 ${(T + H - B) / 2})`, "text-anchor": "middle" }, "aligned prediction (m)", `fill:${mut};font-size:13px`);
    txt(svg, { x: L + 8, y: T + 18 }, MT_NAMES[mode], `fill:${css("--ink")};font-size:14px;font-weight:600`);
  }
  return { init, render };
})();

/* ================= scale-and-shift solver ================= */
/* 20 pixels with true depths 3–60 m; the network outputs a relative disparity r with (1/Z) = s0 r + t0, s0 = 0.004, t0 = 0.01 (hidden),
   times (1 + noise); outliers: pixel 0 (and 14) predicted as far as the background, pixel 7 (and 1) as near as 3 m. */
function ssMake(seed, noise, nOut) {
  const u = rngU(seed), g = gauss(rngU(seed + 100)), s0 = 0.004, t0 = 0.01, Z = [], r = [], out = [];
  for (let i = 0; i < 20; i++) { const z = 3 * Math.pow(20, u()); Z.push(z); r.push((1 / z - t0) / s0 * (1 + noise * g())); out.push(false); }
  for (let k = 0; k < nOut; k++) { const i = k * 7 % 20; r[i] = k % 2 === 0 ? (1 / 60 - t0) / s0 - 3 : (1 / 3 - t0) / s0; out[i] = true; }
  return { Z, r, out };
}
function ssRobust(r, y) { const mr = median(r), my = median(y), mad = (a, m) => a.reduce((s, v) => s + Math.abs(v - m), 0) / a.length; const s = mad(y, my) / mad(r, mr); return { s, t: my - s * mr }; }
function ssTrim(r, y, keep) { const f = lsScaleShift(r, y); const idx = r.map((_, i) => i).sort((a, b) => Math.abs(f.s * r[a] + f.t - y[a]) - Math.abs(f.s * r[b] + f.t - y[b])).slice(0, Math.round(keep * r.length)); return lsScaleShift(idx.map(i => r[i]), idx.map(i => y[i])); }
function ssAbsRel(f, d) { let ar = 0, n = 0; d.r.forEach((x, i) => { if (d.out[i]) return; const q = f.s * x + f.t, z = q > 1 / CAP ? 1 / q : CAP; ar += Math.abs(z - d.Z[i]) / d.Z[i]; n++; }); return ar / n; }
const Ss = (function () {
  let seed = 1, nOut = 0;
  function init() { $("#md4SsN").addEventListener("input", render); segInit("md4SsO", 0, v => { nOut = v; render(); }); $("#md4SsNew").addEventListener("click", () => { seed++; render(); }); render(); }
  function render() {
    const noise = +$("#md4SsN").value / 100; $("#md4SsNo").textContent = fx(noise * 100, 0) + "%";
    const d = ssMake(seed, noise, nOut), y = d.Z.map(z => 1 / z);
    const ls = lsScaleShift(d.r, y), rob = ssRobust(d.r, y), trim = ssTrim(d.r, y, 0.8);
    const svg = $("#md4SsPlot"); clear(svg);
    const W = 560, H = 330, L = 62, R = 14, T = 14, B = 46;
    const xs = d.r, x0 = Math.min(...xs, -5) - 3, x1 = Math.max(...xs) + 3, y0 = 0, y1 = 0.36;
    const X = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), Y = (v) => H - B - (Math.min(Math.max(v, y0), y1) - y0) / (y1 - y0) * (H - T - B);
    const mut = css("--muted");
    svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: css("--sunk") }, svg);
    for (let v = 0; v <= 0.3501; v += 0.05) { svgEl("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: css("--line") }, svg); txt(svg, { x: L - 6, y: Y(v) + 4, "text-anchor": "end" }, fx(v, 2), `fill:${mut};font-size:13px`); }
    const fitLine = (f, col, dash) => svgEl("line", { x1: X(x0), y1: Y(f.s * x0 + f.t), x2: X(x1), y2: Y(f.s * x1 + f.t), stroke: col, "stroke-width": 2.2, "stroke-dasharray": dash }, svg);
    fitLine(ls, css("--accent"), ""); fitLine(rob, css("--hot"), "7 4"); fitLine(trim, css("--good"), "2 3");
    d.r.forEach((x, i) => svgEl("circle", { cx: fx(X(x), 1), cy: fx(Y(y[i]), 1), r: d.out[i] ? 6 : 4, fill: d.out[i] ? "none" : css("--ink"), stroke: d.out[i] ? css("--bad") : "none", "stroke-width": 2.5 }, svg));
    txt(svg, { x: (L + W - R) / 2, y: H - 8, "text-anchor": "middle" }, "network output r (relative disparity, no units)", `fill:${mut};font-size:13px`);
    txt(svg, { x: 14, y: (T + H - B) / 2, transform: `rotate(-90 14 ${(T + H - B) / 2})`, "text-anchor": "middle" }, "true inverse depth 1/Z (1/m)", `fill:${mut};font-size:13px`);
    $("#md4SsEq").innerHTML = `[ Σr² = ${fx(ls.sxx, 0)}  Σr = ${fx(ls.sx, 1)} ] [s]   [ Σr·y = ${fx(ls.sxy, 3)} ]<br>[ Σr = ${fx(ls.sx, 1)}  n = ${ls.n} ] [t] = [ Σy = ${fx(ls.sy, 4)} ]  →  s = ${fx(ls.s * 1000, 3)}·10⁻³, t = ${fx(ls.t, 4)}`;
    $("#md4SsOut").innerHTML = resHTML([
      ["Least squares (accent)", "AbsRel " + fx(ssAbsRel(ls, d), 3), "s = " + fx(ls.s * 1000, 3) + "·10⁻³, t = " + fx(ls.t, 4)],
      ["Median and mean deviation (hot)", "AbsRel " + fx(ssAbsRel(rob, d), 3), "MiDaS's robust normalization"],
      ["Least squares on the best 80% (good)", "AbsRel " + fx(ssAbsRel(trim, d), 3), "refit after dropping the worst 20%"],
      ["True values", "s = 4.000·10⁻³", "t = 0.0100; AbsRel over the " + (20 - nOut) + " inliers"]
    ]);
  }
  return { init, render };
})();

/* ================= depth error at range (shared street, front camera) =================
   Stopping distance with lesson 16.7's assumptions: 0.5 s latency, 6.5 m/s² braking, 10 m margin.
   Size cue: σZ/Z = sqrt((σH/H)² + (σh/h)²) with σH = 0.1 m (height spread, an assumption) and σh = 0.5 px.
   Stereo: lesson 15.3's hypothetical second camera 0.54 m to the side, σd = 0.5 px: σZ = Z² σd / (f B). LiDAR: ±2 cm to 70 m. */
const RG_KINDS = ["car", "ped", "cyc"];
function stopDistance(kmh) { const v = kmh / 3.6; return { v, stop: v * 0.5 + v * v / (2 * 6.5) }; }
function rgNumbers(p) {
  const cam = streetCam(STREET.cams[0], p.cal), o = STREET.objects[p.kind];
  const hpx = cam.f * o.h / p.Z, wpx = cam.f * o.w / p.Z;
  const mono = p.e * p.Z, size = p.Z * Math.hypot(0.1 / o.h, 0.5 / hpx), stereo = p.Z * p.Z * 0.5 / (cam.f * 0.54);
  const sd = stopDistance(p.kmh), ttc = p.Z / sd.v, vSig = Math.SQRT2 * mono / p.dt;
  return { cam, o, hpx, wpx, mono, size, stereo, lidar: p.Z <= STREET.lidar.usable ? STREET.lidar.accuracy : null, stop: sd.stop, detect: sd.stop + 10, v: sd.v, ttc, ttcSig: mono / sd.v, vSig };
}
const Rg = (function () {
  let kind = 1, cal = 0;
  function params() { return { kind: RG_KINDS[kind], cal: cal === 1, Z: +$("#md4RgZ").value, e: +$("#md4RgE").value / 100, kmh: +$("#md4RgV").value, dt: +$("#md4RgT").value }; }
  function init() {
    ["md4RgZ", "md4RgE", "md4RgV", "md4RgT"].forEach(id => $("#" + id).addEventListener("input", render));
    segInit("md4RgObj", 1, v => { kind = v; render(); }); segInit("md4RgCam", 0, v => { cal = v; render(); });
    render();
  }
  function render() {
    const p = params(), n = rgNumbers(p);
    $("#md4RgZo").textContent = fx(p.Z, 1) + " m"; $("#md4RgEo").textContent = fx(p.e * 100, 0) + "%"; $("#md4RgVo").textContent = p.kmh + " km/h"; $("#md4RgTo").textContent = fx(p.dt, 2) + " s";
    /* 1:1 crop of the front image around the object, 200 × 200 px */
    const cr = $("#md4RgCrop"); clear(cr);
    const S = 200, sc = Math.min(1, 170 / Math.max(n.hpx, n.wpx));
    svgEl("rect", { x: 0, y: 0, width: S, height: S, fill: css("--sunk"), stroke: css("--line") }, cr);
    const hz = 70; svgEl("line", { x1: 0, x2: S, y1: hz, y2: hz, stroke: css("--line"), "stroke-width": 1.5 }, cr);
    const oh = n.hpx * sc, ow = n.wpx * sc, gy = Math.max(hz + 4 + oh, 150);
    svgEl("rect", { x: fx(S / 2 - ow / 2, 2), y: fx(gy - oh, 2), width: fx(ow, 2), height: fx(oh, 2), fill: css("--accent"), stroke: css("--ink"), "stroke-width": n.hpx < 20 ? 0.6 : 1.2 }, cr);
    if (sc === 1 && n.hpx < 40) for (let k = 0; k <= Math.ceil(n.hpx); k++) svgEl("line", { x1: S / 2 + ow / 2 + 4, x2: S / 2 + ow / 2 + (k % 5 === 0 ? 12 : 8), y1: fx(gy - k, 1), y2: fx(gy - k, 1), stroke: css("--muted"), "stroke-width": 0.6 }, cr);
    txt(cr, { x: 8, y: 20 }, sc === 1 ? "1:1 pixels" : "scaled ×" + fx(sc, 2), `fill:${css("--muted")};font-size:13px`);
    txt(cr, { x: 8, y: S - 10 }, fx(n.hpx, 1) + " px tall", `fill:${css("--ink")};font-size:15px;font-weight:600`);
    /* σZ against range for the four sources */
    const svg = $("#md4RgPlot"); clear(svg);
    const W = 520, H = 300, L = 52, R = 14, T = 14, B = 44, Zmax = 150;
    const f = (Z) => rgNumbers(Object.assign({}, p, { Z })), ymax = Math.max(10, Math.ceil(Math.max(f(Zmax).mono, f(Zmax).size, f(Zmax).stereo) / 10) * 10);
    const X = (Z) => L + Z / Zmax * (W - L - R), Y = (s) => H - B - Math.min(s, ymax) / ymax * (H - T - B), mut = css("--muted");
    svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: css("--sunk") }, svg);
    for (let s = 0; s <= ymax + 1e-9; s += ymax / 5) { svgEl("line", { x1: L, x2: W - R, y1: Y(s), y2: Y(s), stroke: css("--line") }, svg); txt(svg, { x: L - 6, y: Y(s) + 4, "text-anchor": "end" }, fx(s, 0), `fill:${mut};font-size:13px`); }
    for (let Z = 0; Z <= Zmax; Z += 25) txt(svg, { x: X(Z), y: H - B + 18, "text-anchor": "middle" }, String(Z), `fill:${mut};font-size:13px`);
    const path = (key, col, w, dash, zTo) => { const pts = []; for (let Z = 2; Z <= (zTo || Zmax) + 1e-9; Z += 2) pts.push(fx(X(Z), 1) + " " + fx(Y(f(Z)[key]), 1)); svgEl("path", { d: "M" + pts.join(" L"), fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg); };
    path("mono", css("--bad"), 2.6); path("size", css("--hot"), 2, "7 4"); path("stereo", css("--accent"), 2, "2 3");
    svgEl("line", { x1: X(2), x2: X(70), y1: Y(0.02), y2: Y(0.02), stroke: css("--good"), "stroke-width": 3 }, svg);
    svgEl("line", { x1: X(n.detect), x2: X(n.detect), y1: T, y2: H - B, stroke: css("--ink"), "stroke-width": 1.2, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: Math.min(X(n.detect) + 4, W - R - 92), y: T + 16 }, "detect by " + fx(n.detect, 1) + " m", `fill:${css("--ink")};font-size:13px`);
    svgEl("circle", { cx: X(p.Z), cy: Y(n.mono), r: 5, fill: css("--bad") }, svg);
    txt(svg, { x: (L + W - R) / 2, y: H - 8, "text-anchor": "middle" }, "range (m)", `fill:${mut};font-size:13px`);
    txt(svg, { x: 14, y: (T + H - B) / 2, transform: `rotate(-90 14 ${(T + H - B) / 2})`, "text-anchor": "middle" }, "depth error σ (m)", `fill:${mut};font-size:13px`);
    $("#md4RgOut").innerHTML = resHTML([
      ["Height in the image", fx(n.hpx, 1) + " px", n.o.name + ", f = " + comma(n.cam.f) + " px (" + (p.cal ? "calibrated" : "nominal 70°") + ")"],
      ["Monocular depth ± σ", fx(p.Z, 1) + " ± " + fx(n.mono, 1) + " m", fx(p.e * 100, 0) + "% relative error"],
      ["Size cue (known height ± 0.1 m)", "± " + fx(n.size, 1) + " m", fx(n.size / p.Z * 100, 1) + "%: grows with range"],
      ["Stereo, 0.54 m baseline (15.3)", "± " + fx(n.stereo, 1) + " m", "σZ = Z²σd/(fB), σd = 0.5 px"],
      ["LiDAR", n.lidar ? "± 0.02 m" : "beyond 70 m", n.lidar ? "measured, not inferred" : "past nuScenes' usable range"],
      ["Stop / detect by at " + p.kmh + " km/h", fx(n.stop, 1) + " / " + fx(n.detect, 1) + " m", "16.7: 0.5 s, 6.5 m/s², +10 m"],
      ["Time to collision", fx(n.ttc, 2) + " ± " + fx(n.ttcSig, 2) + " s", "stationary object"],
      ["Closing speed from two depths", "± " + fx(n.vSig, 1) + " m/s", "Δt = " + fx(p.dt, 2) + " s; true " + fx(n.v, 1) + " m/s"]
    ]);
  }
  return { init, render };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Why is depth from one image ill-posed?", "Scaling the scene and the camera translation by any k leaves every pixel unchanged (M1). The image fixes depth only up to scale; a network supplies the scale from its prior over typical scenes."],
  ["What fixes the scale?", "Any length known in metres: an object of known size, the camera height above flat ground (\\(Z = fh/(v - c_y)\\)), a stereo baseline, IMU or wheel odometry, a few LiDAR or ToF returns."],
  ["Which cue do driving depth networks lean on?", "The ground-contact row (vertical position), more than apparent size (van Dijk and de Croon, 2019). It needs camera height and pitch: 0.5° of pitch moves the horizon 10 px at f = 1,142.5 px."],
  ["AbsRel, RMSE, δ₁", "AbsRel = mean |d − d*|/d*; RMSE in metres, dominated by far pixels; δ₁ = share with max(d/d*, d*/d) &lt; 1.25. KITTI Eigen split: 697 test images, cap 80 m. NYUv2: 654 test images."],
  ["Eigen's scale-invariant loss", "\\(L = \\frac1n\\sum d_i^2 - \\frac{\\lambda}{n^2}(\\sum d_i)^2\\), \\(d_i = \\log y_i - \\log y_i^*\\). λ = 1: variance of log errors, scale-free. λ = 0: log MSE. Eigen used 0.5."],
  ["View synthesis", "\\(p' \\sim K(R\\,D(p)K^{-1}p + t)\\); sample the source bilinearly at p′ and compare with the target. The gradient is the image gradient along the epipolar line times the pixel motion per metre."],
  ["Monodepth2's photometric error", "pe = 0.85·(1 − SSIM)/2 + 0.15·L1. Fixes: per-pixel minimum over source frames (occlusion), auto-mask (static camera, co-moving objects), losses at full resolution."],
  ["Why does monocular-video training lose scale?", "The warp depends on depth and translation only through their ratio, and the pose network predicts the translation. Stereo (known baseline) or speed supervision fixes it; otherwise evaluate with median scaling."],
  ["MiDaS's loss", "Predict disparity up to scale and shift; per image align with LS (closed form) or robustly (median and mean absolute deviation); trim the worst 20% of residuals; mix five datasets incl. 3D movies."],
  ["Closed-form scale and shift", "\\(s = \\mathrm{Cov}(d, d^*)/\\mathrm{Var}(d)\\), \\(t = \\bar d^* - s\\bar d\\): the 2 × 2 normal equations. Zero breakdown point, hence robust or trimmed variants."],
  ["Why metric depth needs f", "Pixels give Z/f = H/h. A wrong f is the same relative error in every depth (nominal 1,142.5 vs calibrated 1,266.4 px: 9.8%). Metric3D maps labels to \\(f_c = 1000\\): \\(Z_c = Z f_c/f\\)."],
  ["Depth Anything V1 → V2", "V1: teacher on 1.5M labelled images, student on 62M pseudo-labelled ones with strong perturbations and DINOv2 feature alignment. V2: teacher on 595K synthetic images only (exact, sharp labels), same 62M for students, 25M–1.3B parameters."],
  ["Closing speed from monocular depth", "\\(\\sigma_v = \\sqrt2\\,\\sigma_Z/\\Delta t\\). Pedestrian at 128.4 m, 10% error, 0.5 s: ± 36.3 m/s against 36.1 m/s closing at 130 km/h. Use scale change, radar or LiDAR."]
];

/* ================= quiz ================= */
const QS = [
  { id: "size", type: "numeric", diff: 1,
    stem: "<p>The shared street's front camera has \\(f = 1{,}142.5\\) px. A car known to be 1.5 m tall appears 25 px tall. Using the pinhole model, how far away is it?</p>",
    answer: 68.55, tol: 0.5, unit: "m",
    mistakes: { 77.69: "That uses 1.7 m, a pedestrian's height; the car is 1.5 m.", 37.5: "That multiplies height by pixels; Z = fH/h = 1,142.5 × 1.5 / 25.", 0.0328: "That is h/(fH) or similar: invert it. Z = fH/h." },
    explain: "<p>\\(h = fH/Z\\), so \\(Z = fH/h = 1{,}142.5 \\times 1.5/25 = 68.55\\) m. The answer is only as good as the assumed height: a 1.4 m car gives 64 m, a 1.7 m van 77.7 m.</p>" },
  { id: "illposed", type: "single", diff: 1,
    stem: "<p>Why can no network, however large, recover the absolute scale of a scene from a single image in general?</p>",
    options: [
      ["Because networks are not yet large enough to learn the required features.", "Size does not help: the information is not in the input. Identical images can come from scenes of different scale."],
      ["Because scaling the scene and the camera's translation together by any factor leaves every pixel unchanged, so one image is consistent with many scales.", "Correct. \\(K(R\\,kX + kt) = kK(RX + t)\\), which is the same pixel. The network can only learn which scale is typical."],
      ["Because lenses distort the image, which destroys depth information.", "Distortion is a fixed, calibratable mapping; an undistorted pinhole image is just as ambiguous."],
      ["Because depth requires colour constancy, which single images lack.", "Colour constancy is about illumination, not geometry."]
    ], correct: [1],
    explain: "<p>Scale ambiguity is exact (M1). A depth network outputs the scale that was typical in its training data, which is a prior, not a measurement, and fails for miniatures, posters or unusual cameras.</p>" },
  { id: "fixscale", type: "multi", diff: 2,
    stem: "<p>A relative depth network runs on a delivery robot's single camera. Which of these can turn its output into metric depth? (Select all.)</p>",
    options: [
      ["The known camera height above a flat floor, with the camera's pitch.", "Correct. A floor point at row v has \\(Z = fh/(v - c_y)\\) (zero pitch); fitting the prediction's scale (and shift) to those floor points gives metres."],
      ["Wheel odometry giving the distance driven between frames.", "Correct. A known translation in metres fixes the scale of structure from motion, and with it the depth."],
      ["A few returns of a cheap time-of-flight sensor.", "Correct. Even sparse metric measurements let you fit scale and shift robustly per frame."],
      ["The median of the network's own prediction.", "The prediction's median has the network's arbitrary scale; median scaling needs the ground truth's median, which a deployed robot does not have."],
      ["Running the network at a higher input resolution.", "Resolution changes detail, not the missing scale. It may even change the implied focal length if K is not updated."]
    ], correct: [0, 1, 2],
    explain: "<p>Scale needs one length known in metres. Camera height, odometry, a baseline, an IMU or a few range measurements all provide it; nothing computed from the image alone does.</p>" },
  { id: "eigen", type: "numeric", diff: 2,
    stem: "<p>A prediction is exactly 2 times the true depth at every pixel. What is Eigen's training loss \\(L_\\lambda = \\frac1n\\sum d_i^2 - \\frac{\\lambda}{n^2}(\\sum d_i)^2\\) with \\(\\lambda = 0.5\\) and natural logarithms? (Three decimals.)</p>",
    answer: 0.240, tol: 0.003, unit: "",
    mistakes: { 0.48: "That is λ = 0: plain squared log error, (ln 2)² = 0.480.", 0: "That is λ = 1, the fully scale-invariant version.", 0.347: "That is (ln 2)/2, not a squared error." },
    explain: "<p>Every \\(d_i = \\ln 2 = 0.693\\), so \\(\\frac1n\\sum d_i^2 = 0.480\\) and \\(\\frac{1}{n^2}(\\sum d_i)^2 = 0.480\\). \\(L_{0.5} = 0.480 - 0.5 \\times 0.480 = 0.240\\): a pure scale error costs half of what it would under log MSE.</p>" },
  { id: "minrep", type: "single", diff: 1,
    stem: "<p>Monodepth2 computes the photometric error against the previous and the next frame and takes the per-pixel minimum instead of the average. What problem does this mainly address?</p>",
    options: [
      ["Textureless regions, where every depth gives the same error.", "The minimum of two flat curves is still flat; textureless regions need smoothness priors or labels."],
      ["Occlusions: a pixel hidden in one source frame is usually visible in the other, and the minimum ignores the frame where the comparison is wrong.", "Correct. In the widget, the occluded pixel's average error is lowest 0.55 m short of the truth; the minimum finds 6.00 m."],
      ["Objects moving at the camera's speed.", "Those look the same in both frames; auto-masking handles them."],
      ["The unknown scale of monocular video.", "Scale is unaffected by how the per-frame errors are combined."]
    ], correct: [1],
    explain: "<p>Occlusions are one-sided, so a pixel is usually visible in at least one neighbour. The average mixes in a wrong comparison; the minimum keeps the right one.</p>" },
  { id: "comoving", type: "single", diff: 2,
    stem: "<p>A self-supervised model trained on dashcam video predicts infinite depth on cars directly ahead in traffic. What is the most likely cause, and the standard fix?</p>",
    options: [
      ["The cars are too far for the network's receptive field; use a larger backbone.", "The cars may be close; the problem is that they do not move in the image."],
      ["Cars moving at the ego vehicle's speed stay at the same pixel across frames, like points at infinity; auto-masking drops pixels whose unwarped error is already as low as the warped one.", "Correct. A static pixel pattern is best explained by infinite depth; Monodepth2's auto-mask removes such pixels from the loss."],
      ["The photometric loss uses SSIM, which is insensitive to cars; use L1 only.", "The loss function's form does not change what depth best explains a static appearance."],
      ["The pose network is predicting rotations instead of translations; freeze it.", "The pose may be fine; the static-scene assumption is what fails."]
    ], correct: [1],
    explain: "<p>Under translation a point at infinity does not move in the image; neither does a co-moving car. Auto-masking compares warped and unwarped errors and drops pixels that carry no depth signal.</p>" },
  { id: "alignbug", type: "code", diff: 3,
    stem: "<p>A colleague's evaluation code aligns relative disparity predictions to ground truth before scoring:</p><pre><code>def align(pred, gt):        # disparities, 1-D arrays\n    s = (pred * gt).sum() / (pred * pred).sum()\n    t = gt.mean() - s * pred.mean()\n    return s * pred + t</code></pre><p>What is wrong?</p>",
    options: [
      ["Nothing: this is the closed-form least-squares scale and shift.", "The shift formula is right, but the scale is the scale-only solution, computed as if t were 0."],
      ["The scale must be computed from centred values, s = Σ(p − p̄)(g − ḡ) / Σ(p − p̄)²; with the uncentred formula the fit is not the least-squares solution whenever the shift is nonzero.", "Correct. Joint least squares gives s = Cov/Var and then t = ḡ − s p̄ (M4). The code mixes the scale-only s with the joint t."],
      ["Alignment must be done in depth, not disparity.", "Relative models are aligned in disparity by convention (MiDaS); that is not a bug."],
      ["The shift should be the median, not the mean.", "Median-based alignment is a robust alternative, not a correction of least squares."]
    ], correct: [1],
    explain: "<p>Solving the 2 × 2 normal equations jointly gives \\(s = \\sum(d_i - \\bar d)(d_i^* - \\bar d^*)/\\sum(d_i - \\bar d)^2\\), \\(t = \\bar d^* - s\\bar d\\). The scale-only formula \\(\\sum d d^*/\\sum d^2\\) is right only when \\(t = 0\\).</p>" },
  { id: "protocol", type: "multi", diff: 3,
    stem: "<p>Which statements about depth evaluation protocols are correct? (Select all.)</p>",
    options: [
      ["A model whose depth is 30% too far everywhere scores the same median-scaled AbsRel as a model with the right scale.", "Correct. In the metrics widget, the default 1.3× prediction scores 0.042 median-scaled against 0.283 unaligned."],
      ["Scale-and-shift alignment in depth also removes a constant offset that median scaling cannot.", "Correct. A +2 m shift gives 0.131 median-scaled but 0.048 with scale and shift in depth."],
      ["Results under median scaling, scale-and-shift alignment and no alignment can be ranked in one table if the dataset is the same.", "They measure different things; a ranking across protocols ranks protocols."],
      ["On KITTI with LiDAR ground truth, AbsRel barely reflects the sky and glass.", "Correct. Only pixels with LiDAR returns count, and sky and glass return nothing."],
      ["Least-squares alignment is robust to a few grossly wrong pixels.", "It has zero breakdown point: two outliers out of twenty raised the solver widget's AbsRel from 0.047 to 0.223."]
    ], correct: [0, 1, 3],
    explain: "<p>Alignment uses each test image's ground truth, so it hides whatever it fits. Report which alignment, cap, crop and ground truth; for a metric product, evaluate unaligned.</p>" },
  { id: "closing", type: "numeric", diff: 3,
    stem: "<p>A monocular depth estimate has an 8% relative error. A car is 60 m ahead. You estimate its closing speed from two independent depth estimates 0.4 s apart. What is the standard deviation of that speed estimate, in m/s? (One decimal.)</p>",
    answer: 17.0, tol: 0.2, unit: "m/s",
    mistakes: { 12: "That forgets the √2: the difference of two independent errors has σ√2.", 24: "That adds the two σ instead of adding variances.", 4.8: "That is σZ itself, not the speed error." },
    explain: "<p>\\(\\sigma_Z = 0.08 \\times 60 = 4.8\\) m; \\(\\sigma_v = \\sqrt2 \\times 4.8 / 0.4 = 16.97\\) m/s, about 61 km/h. Range rate from monocular depth is nearly useless at this range; radar's Doppler or LiDAR do much better.</p>" },
  { id: "disparity", type: "single", diff: 1,
    stem: "<p>Why do MiDaS-style relative depth models predict and align in inverse depth (disparity) rather than depth?</p>",
    options: [
      ["Because inverse depth is cheaper to compute on GPUs.", "Compute cost is the same; the reason is what the labels look like."],
      ["Because stereo and dual-pixel labels are affine in inverse depth (unknown scale and shift), and the sky's infinite depth becomes a finite zero.", "Correct. The affine model in disparity matches the ambiguity of the data, and far pixels stop dominating the loss."],
      ["Because inverse depth makes the network metric.", "An affine-invariant disparity is the opposite of metric."],
      ["Because KITTI's ground truth is stored as disparity.", "KITTI's depth benchmark stores depth; MiDaS deliberately mixes datasets of all kinds."]
    ], correct: [1],
    explain: "<p>Disparity \\(d = fB/Z + c\\) with unknown \\(B\\) and \\(c\\) is affine in \\(1/Z\\). Fitting scale and shift in disparity matches that, and it keeps the sky finite.</p>" },
  { id: "canon", type: "numeric", diff: 2,
    stem: "<p>A Metric3D-style model uses a canonical focal length \\(f_c = 1000\\) px (label form). On the calibrated nuScenes front camera (\\(f = 1{,}266.4\\) px) it predicts a canonical depth of 40.0 m for a pixel. What is the metric depth? (One decimal.)</p>",
    answer: 50.7, tol: 0.15, unit: "m",
    mistakes: { 31.6: "That divides by the ratio: de-canonical depth is \\(Z = Z_c \\cdot f/f_c\\), and this camera's f is larger than f_c.", 40: "That forgets the de-canonical step.", 45.7: "That uses the nominal 1,142.5 px; this camera's calibrated focal length is 1,266.4 px." },
    explain: "<p>Training used \\(Z_c = Z f_c/f\\), so \\(Z = Z_c f/f_c = 40.0 \\times 1{,}266.4/1000 = 50.7\\) m. With the nominal 1,142.5 px you would get 45.7 m: a 10% error from the focal length alone.</p>" },
  { id: "pipeline", type: "order", diff: 2,
    stem: "<p>Put the steps of one self-supervised training step (Monodepth2-style, monocular video) in order.</p>",
    items: [
      "Predict a depth map for the target frame and the relative poses to the neighbouring frames",
      "Back-project each target pixel with its depth: \\(D K^{-1} p\\)",
      "Transform the 3D points into each source camera with the predicted pose",
      "Project with \\(K\\) and sample each source image bilinearly at the projected positions",
      "Compute the photometric error (SSIM + L1) for each source",
      "Take the per-pixel minimum over sources, apply the auto-mask, add smoothness, back-propagate"
    ],
    start: [3, 0, 5, 1, 4, 2],
    explain: "<p>Predict, back-project, transform, project and sample, compare, combine: M2 written as a training loop. Both the depth network and the pose network get gradients through the bilinear sampling.</p>" },
  { id: "dav2", type: "single", diff: 3,
    stem: "<p>Depth Anything V2 trains its teacher on synthetic images only, then pseudo-labels 62 million real images for its students. What is the main argument for dropping real labelled depth from the teacher?</p>",
    options: [
      ["Real depth datasets are too small to train a large model.", "V1 already used 1.5 million real labelled images; size was not the reason."],
      ["Real labels are noisy (sensors fail on glass and mirrors, stereo on textureless regions, SfM on moving objects) and coarse at edges and thin structures, so a teacher trained on them predicts blurry, wrong boundaries; synthetic labels are exact, and pseudo-labelled real images close the domain gap.", "Correct. Precision comes from synthetic labels, coverage from real images, through the teacher's pseudo-labels."],
      ["Synthetic images make the model metric.", "The V2 models are affine-invariant by default, like V1; metric versions are fine-tuned separately."],
      ["Real images cannot be used with a DINOv2 encoder.", "The students are trained on real images with a DINOv2-based encoder."]
    ], correct: [1],
    explain: "<p>The teacher learns precise geometry from exact synthetic labels; the students learn real-world coverage from 62 million teacher-labelled photos. Neither source alone gives both.</p>" },
  { id: "vandijk", type: "single", diff: 3,
    stem: "<p>Your depth network, trained on data from one car, is moved to a truck whose camera sits 1 m higher. Distances to obstacles are now systematically wrong. Which explanation is most consistent with what van Dijk and de Croon found?</p>",
    options: [
      ["The truck's camera has a different colour response.", "Colour changes would add noise, not a systematic geometric bias."],
      ["The network reads distance mainly from the obstacle's ground-contact row, which depends on camera height and pitch; a higher camera puts the same distance at a different row.", "Correct. \\(Z = fh/(v - v_0)\\): with h larger, a given row means a larger distance, but the network still applies the car's mapping."],
      ["The network relies on apparent size, which changes with camera height.", "Apparent size depends on distance, not camera height; their experiments found size mattered less than vertical position."],
      ["Monocular depth is only valid for the training resolution.", "Resolution matters through K, but the scenario changed height, not resolution."]
    ], correct: [1],
    explain: "<p>A network trained on one rig learns that rig's contact-row mapping. Changing the camera height or pitch shifts it; augment pitch and height in training, or condition on the camera.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "selfsup", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how a monocular depth network can be trained from video without depth labels. What can it not learn that way, and where does the training signal fail?",
    model: `<p><b>Mechanism.</b> Two networks: a depth network on the target frame and a pose network on neighbouring frames. For each target pixel, back-project with the predicted depth (\\(DK^{-1}p\\)), move it with the predicted pose, project into the source frame, sample bilinearly, and compare with the target using SSIM + L1. If depth and pose are right, the reconstruction matches; the gradient flows to both networks through the sampling.</p>
<p><b>What it cannot learn: scale.</b> Depth and translation enter the warp only as a ratio, so the pair can drift to any common scale. Monocular-video models are evaluated with per-image median scaling; a deployed system needs scale from stereo, odometry, an IMU or the camera height.</p>
<p><b>Where the signal fails.</b> Textureless surfaces (flat loss), occlusions (the true depth compares with the wrong surface), moving objects (co-moving cars look like infinity), static camera (no parallax), reflections and exposure changes. Monodepth2's fixes: per-pixel minimum over source frames, auto-masking, full-resolution multi-scale losses; plus edge-aware smoothness.</p>`,
    must: ["View synthesis with predicted depth and pose, photometric loss", "Scale is not observable from monocular video", "At least three failure cases (texture, occlusion, motion)"],
    nice: ["Monodepth2's three fixes and why each works"],
    senior: ["Explains the gradient as image gradient along the epipolar line times pixel motion per metre, and why it vanishes for forward motion and far points"],
    flags: ["Claims the network learns metric depth from video alone", "Cannot say where the camera pose comes from"],
    follow: ["How would you get metric scale on a car?", "Why is the loss computed at several scales?", "What does auto-masking compare?"] },
  { id: "ssalign", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the closed-form scale-and-shift alignment used to train and evaluate relative depth models. Why is it applied in disparity space, and what does it hide when used for evaluation?",
    model: `<p><b>Derivation.</b> Minimize \\(\\sum_i (s d_i + t - d_i^*)^2\\). Setting the derivatives to zero gives the normal equations \\(\\begin{pmatrix}\\sum d^2 &amp; \\sum d\\\\ \\sum d &amp; n\\end{pmatrix}\\binom{s}{t} = \\binom{\\sum d d^*}{\\sum d^*}\\), so \\(t = \\bar d^* - s\\bar d\\) and \\(s = \\mathrm{Cov}(d, d^*)/\\mathrm{Var}(d)\\).</p>
<p><b>Disparity space.</b> Stereo and dual-pixel labels are affine in inverse depth (unknown baseline and offset), so the model's ambiguity matches the data's; the sky becomes finite; near structure gets more weight.</p>
<p><b>What it hides.</b> Any global scale and shift error, by construction, since it uses the test image's ground truth. Least squares also has zero breakdown point: a few wrong pixels can tilt the fit (2 outliers in 20 raised AbsRel from 0.047 to 0.223 in the widget), hence MiDaS's median/MAD normalization and 20% trimming.</p>`,
    must: ["Normal equations and the Cov/Var solution", "Disparity because labels are affine in inverse depth", "Alignment hides global scale and shift errors"],
    nice: ["Robust variant (median and mean absolute deviation) and trimming"],
    senior: ["Notes that a small disparity shift is a large depth error at range, so converting relative to metric depth needs care far away"],
    flags: ["Uses the scale-only formula with a separate shift", "Compares aligned and unaligned numbers in one ranking"],
    follow: ["How would you align with a few LiDAR points at test time?", "Why can you back-propagate through s and t?", "What does median scaling assume?"] },
  { id: "relmetric", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare relative (affine-invariant) and metric monocular depth models, for example Depth Anything V2 against Metric3D, UniDepth or Depth Pro. What does each output, how is each trained, and when would you choose which?",
    model: `<p><b>Relative.</b> Output disparity up to per-image scale and shift. Trained with scale-and-shift-invariant losses, so they can mix any labelled data and huge pseudo-labelled sets (Depth Anything: 62M images). Generalize best; evaluation aligns per image. Good for photo effects, ordering, features for other models, and as a prior fused with sparse metric measurements.</p>
<p><b>Metric.</b> Output metres. Need the camera: pixels determine \\(Z/f\\). Metric3D maps labels or images to a canonical focal length (1000 px); UniDepth predicts a per-pixel camera representation; Depth Pro estimates the focal length itself. Accuracy depends on the intrinsics (a 10% error in f is 10% in depth) and on the scenes and cameras being like training.</p>
<p><b>Choice.</b> Product needs metres and you know K: metric model with K, or relative model plus a scale source. Unknown cameras: a camera-predicting metric model, with the focal estimate as the weak link. Photo editing: relative.</p>`,
    must: ["Affine-invariant vs metric outputs", "Why metric depth needs the focal length", "A choice tied to the product's need"],
    nice: ["Names Metric3D's canonical camera and a camera-predicting model"],
    senior: ["Proposes fusing a relative model with sparse metric measurements and evaluating on the target camera unaligned"],
    flags: ["Calls a relative model metric because its benchmark numbers are good", "Ignores intrinsics changes after resizing"],
    follow: ["What happens if you crop the input?", "How would you check the focal estimate?", "Which alignment would you use to evaluate each?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A metric depth model that met its targets on your validation fleet reads every distance about 10% short on a new batch of cars with the same camera model. Range-binned errors show the bias is the same at 10 m and 80 m. How do you debug it?",
    model: `<p><b>Read the evidence.</b> A constant relative bias at all ranges points to a scale factor, not to noise or a far-range failure. A focal-length mismatch gives exactly that: metric depth scales with \\(f\\).</p>
<p><b>Check intrinsics first.</b> Is the pipeline using the per-car calibration or a nominal value? (nuScenes' nominal 70° gives 1,142.5 px; one calibrated front camera is 1,266.4 px: 9.8% short.) Was the image resized or cropped without updating K? A different sensor readout mode or a lens variant? Compare the K the model received with the calibration file.</p>
<p><b>Then the geometry cues.</b> If the model leans on the ground-contact row, a different mounting height or pitch on the new cars shifts depth, though that bias would vary with range. Check the mounting, and pitch statistics.</p>
<p><b>Confirm.</b> Fit a single scale factor against LiDAR on a few logs: if it is about 1.10 everywhere and matches \\(f_{\\text{cal}}/f_{\\text{used}}\\), fix the intrinsics path and add a unit test that projects LiDAR points into the image with the K the model uses.</p>`,
    must: ["Recognizes constant relative bias as a scale error", "Checks the focal length the model receives (nominal vs calibrated, resize, crop)", "Proposes a confirming measurement against LiDAR"],
    nice: ["Considers mounting height and pitch and explains why they would give a range-dependent bias"],
    senior: ["Turns the fix into a test that would have caught it (projection check with the deployed K)"],
    flags: ["Starts by retraining or fine-tuning on the new cars", "Blames the model's accuracy without checking inputs"],
    follow: ["What would a 1° pitch change do at 10 m and at 80 m?", "How would you monitor this in the fleet?", "What if only the far bin were biased?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design the depth stack for a sidewalk delivery robot with one forward camera, an IMU and wheel odometry, a small on-board GPU, and a budget that rules out LiDAR. It must stop for people and obstacles and avoid kerbs.",
    model: `<p><b>Requirements.</b> Speed about 1.5 m/s: with 0.3 s latency and 1 m/s² braking, stopping takes about 1.6 m; so reliable obstacle depth to roughly 5 to 8 m, with fine detail near the ground for kerbs.</p>
<p><b>Model.</b> A small relative depth student (a Depth Anything V2-style small ViT, quantized, lesson 5.4) at the camera's resolution, with temporal smoothing. Metric scale from geometry the robot knows: camera height and pitch from the IMU give metric depth on the ground plane (\\(Z = fh/(v - v_0)\\)); fit the network's scale and shift to ground pixels robustly each frame; cross-check with wheel odometry over structure from motion.</p>
<p><b>Safety logic.</b> Free-space from the ground plane, obstacles as anything above it; time to collision from image scale change rather than differenced depth. Conservative margins because the error grows with range.</p>
<p><b>Evaluation.</b> Unaligned metric error by range bin, on the robot's own camera height and pitch; test sets for glass doors, thin poles, dogs, kerbs at night, wet reflective pavement. Fine-tune with pseudo-labels from a large teacher on fleet video (lesson 16.2).</p>`,
    must: ["Derives the needed range from speed", "Gets metric scale from camera height/IMU or odometry, not from the network", "Plans evaluation on the robot's own camera, unaligned"],
    nice: ["Uses time to collision from scale change; free-space from the ground plane"],
    senior: ["Lists the out-of-distribution cases (glass, thin objects, reflections) and a data engine to cover them"],
    flags: ["Trusts a zero-shot metric model without checking its focal length or the robot's camera", "Differences depth estimates for speed without noting the error"],
    follow: ["How does pitch from braking affect the ground-plane scale?", "What if the pavement slopes?", "How would you detect a glass door?"] }
];

Course.lesson({
  id: "m15-l04",
  setup() {
    Sc.init(); Ph.init(); Ss.init(); Mt.init(); Rg.init();
    Course.onTheme(() => { Sc.render(); Ph.render(); Ss.render(); Mt.render(); Rg.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
