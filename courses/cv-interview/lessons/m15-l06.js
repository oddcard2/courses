/* Lesson 15.6 · LiDAR 3D object detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* ===== formulas BEGIN (pure functions, also run in Node by the checks) ===== */
const DEG = Math.PI / 180;

/* shared street (module 15) */
/* Ego frame: x forward, y left, z up, metres (nuScenes' ego and box convention). The raw nuScenes
   LIDAR_TOP frame is turned about 90° about z against it (x right, y forward): rotate before use.
   Origin on the road below the ego reference point. Defined in 15.4's script; these constants
   are the brief's and must match it. */
const STREET = {
  lidar: { beams: 32, vMin: -30.67, vMax: 10.67, height: 1.84, hz: 20, firingPeriod: 46.08e-6, rated: 100 },
  /* HDL-32E sheet: 32 lasers, +10.67° to -30.67° (41.33°), 1.33° apart, ~695,000 points/s single return,
     up to 100 m; manual: one firing cycle of all 32 lasers every 46.08 µs. nuScenes: 20 Hz; LIDAR_TOP at
     z = 1.840 m in the ego frame (calibration). nuScenes' paper rounds the field to -30° to +10°. */
  frontCam: { W: 1600, H: 900, hfov: 70, f: 800 / Math.tan(35 * DEG) },   /* f ≈ 1,142.5 px, as 16.7 */
  objects: {
    car: { name: "car", l: 4.5, w: 1.8, h: 1.5 },
    ped: { name: "pedestrian", l: 0.6, w: 0.6, h: 1.7 },
    cyc: { name: "cyclist", l: 1.8, w: 0.6, h: 1.7 }
  },
  ranges: [10, 30, 60, 128]          /* ahead of the ego vehicle, objects to the side as each widget says */
};

/* LiDAR beam elevations (degrees), evenly spaced over the vertical field (the HDL-32E's are) */
function beamAngles(n, vMin, vMax) {
  const a = [];
  for (let i = 0; i < n; i++) a.push(vMin + (vMax - vMin) * i / (n - 1));
  return a;
}
/* azimuth step (degrees) between firings of one laser */
function azStep(hz, firingPeriod) { return 360 * hz * firingPeriod; }

/* M1, the 16.7 formula: rows = angle the object subtends / angle between rows */
function rowsFormula(H, R, spacingDeg) { return 2 * Math.atan(H / 2 / R) / DEG / spacingDeg; }

/* ray from the sensor at (0,0,hs) against the axis-aligned box [x0,x1]x[y0,y1]x[0,h]: hit distance or -1 */
function rayBox(dx, dy, dz, hs, b) {
  let t0 = 0, t1 = Infinity;
  const o = [0, 0, hs], d = [dx, dy, dz], lo = [b.x0, b.y0, 0], hi = [b.x1, b.y1, b.h];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < lo[k] || o[k] > hi[k]) return -1; continue; }
    let ta = (lo[k] - o[k]) / d[k], tb = (hi[k] - o[k]) / d[k];
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
    if (t0 > t1) return -1;
  }
  return t0;
}

/* exact hits on one box on flat ground; box centre (cx, cy), length along x */
function rayCast(p) {
  const o = p.obj, hs = p.height;
  const b = { x0: p.cx - o.l / 2, x1: p.cx + o.l / 2, y0: p.cy - o.w / 2, y1: p.cy + o.w / 2, h: o.h };
  const el = beamAngles(p.beams, p.vMin, p.vMax), step = p.az;
  /* azimuth span of the box */
  let amin = Infinity, amax = -Infinity;
  [[b.x0, b.y0], [b.x0, b.y1], [b.x1, b.y0], [b.x1, b.y1]].forEach(([x, y]) => { const a = Math.atan2(y, x) / DEG; amin = Math.min(amin, a); amax = Math.max(amax, a); });
  const k0 = Math.ceil((amin - (p.phase || 0)) / step), k1 = Math.floor((amax - (p.phase || 0)) / step);
  let hits = 0, inRange = 0; const rows = new Set();
  for (let i = 0; i < el.length; i++) {
    const ce = Math.cos(el[i] * DEG), se = Math.sin(el[i] * DEG);
    for (let k = k0; k <= k1; k++) {
      const a = ((p.phase || 0) + k * step) * DEG;
      const t = rayBox(ce * Math.cos(a), ce * Math.sin(a), se, hs, b);
      if (t >= 0) { hits++; rows.add(i); if (t <= p.rated) inRange++; }
    }
  }
  return { hits, inRange, rows: rows.size, cols: Math.max(0, k1 - k0 + 1) };
}

/* farthest range at which a beam below the horizon still reaches an object of height h (flat ground):
   the shallowest downward beam e hits the road at hs / tan|e| */
function flatGroundLimit(beams, vMin, vMax, hs) {
  const el = beamAngles(beams, vMin, vMax).filter(e => e < -1e-9);
  const e = Math.max(...el);
  return { e, R: hs / Math.tan(-e * DEG) };
}

/* the summary the points-on-target widget shows */
function pointsOnTarget(p) {
  const o = p.obj, spacing = (p.vMax - p.vMin) / (p.beams - 1), az = azStep(p.hz, p.firingPeriod);
  const R = Math.hypot(p.range, p.lat);
  const rows = rowsFormula(o.h, R, spacing);
  /* visible horizontal extent: azimuth span of the box seen from the sensor */
  const b = [[p.range - o.l / 2, p.lat - o.w / 2], [p.range - o.l / 2, p.lat + o.w / 2], [p.range + o.l / 2, p.lat - o.w / 2], [p.range + o.l / 2, p.lat + o.w / 2]];
  const angs = b.map(([x, y]) => Math.atan2(y, x) / DEG);
  const hspan = Math.max(...angs) - Math.min(...angs);
  const perRow = hspan / az;
  const rc = rayCast({ obj: o, height: p.height, cx: p.range, cy: p.lat, beams: p.beams, vMin: p.vMin, vMax: p.vMax, az, rated: p.rated, phase: p.phase || 0 });
  const px = STREET.frontCam.f * o.h / p.range;
  return { spacing, az, R, rows, hspan, perRow, expected: rows * perRow, rc, px };
}

/* ---------- M2: rotated boxes ---------- */
function boxCorners(cx, cy, l, w, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw), hl = l / 2, hw = w / 2;
  return [[hl, hw], [-hl, hw], [-hl, -hw], [hl, -hw]].map(([x, y]) => [cx + c * x - s * y, cy + s * x + c * y]);
}
function polyArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % P.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a) / 2; }
/* Sutherland–Hodgman: clip polygon P by convex polygon Q (both counter-clockwise) */
function clipPoly(P, Q) {
  let out = P.slice();
  for (let i = 0; i < Q.length && out.length; i++) {
    const A = Q[i], B = Q[(i + 1) % Q.length], inp = out; out = [];
    const side = (p) => (B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]);
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
  }
  return out;
}
function bevIoU(a, b) {
  const A = boxCorners(a.x, a.y, a.l, a.w, a.yaw), B = boxCorners(b.x, b.y, b.l, b.w, b.yaw);
  const I = clipPoly(A, B), inter = I.length >= 3 ? polyArea(I) : 0;
  return { inter, iou: inter / (a.l * a.w + b.l * b.w - inter), poly: I, A, B };
}
function iou3D(a, b) {
  const r = bevIoU(a, b);
  const hz = Math.max(0, Math.min(a.z + a.h / 2, b.z + b.h / 2) - Math.max(a.z - a.h / 2, b.z - b.h / 2));
  const vi = r.inter * hz;
  return { bev: r.iou, iou: vi / (a.l * a.w * a.h + b.l * b.w * b.h - vi), hz, poly: r.poly, A: r.A, B: r.B };
}
/* small-angle approximation for a pure yaw error: IoU ≈ (1 - kθ)/(1 + kθ), k = (l² + w²)/(4lw) */
function iouYawApprox(l, w, th) { const k = (l * l + w * w) / (4 * l * w); return (1 - k * th) / (1 + k * th); }
/* yaw error (degrees) at which a pure rotation drops IoU to t, by bisection on the exact IoU */
function yawForIoU(l, w, t) {
  let lo = 0, hi = 90;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; const v = bevIoU({ x: 0, y: 0, l, w, yaw: 0 }, { x: 0, y: 0, l, w, yaw: m * DEG }).iou; if (v > t) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
function headingAcc(dth) { return Math.min(1, Math.max(0, 1 - Math.abs(wrapPi(dth)) / Math.PI)); }

/* ---------- M3: angle losses as functions of predicted and true yaw (radians, in [-pi, pi)) ---------- */
const smoothL1 = (x, beta) => { const a = Math.abs(x); return a < beta ? 0.5 * a * a / beta : a - 0.5 * beta; };
const BETA = 1 / 9;  /* SECOND's and many codebases' smooth-L1 beta */
function angleLosses(pred, gt) {
  return {
    raw: Math.abs(pred - gt),                                                     /* VoxelNet-style residual, no wrap */
    sin: smoothL1(Math.sin(pred - gt), BETA),                                     /* SECOND */
    sincos: Math.abs(Math.sin(pred) - Math.sin(gt)) + Math.abs(Math.cos(pred) - Math.cos(gt)),   /* CenterPoint: L1 on (sin, cos) */
    iou: 1 - bevIoU({ x: 0, y: 0, l: 4.5, w: 1.8, yaw: pred }, { x: 0, y: 0, l: 4.5, w: 1.8, yaw: gt }).iou,
    head: 1 - headingAcc(pred - gt)
  };
}
/* SECOND's decoding: the regressed angle is only known up to pi; the direction bin picks the half */
function decodeWithDir(predAngle, dirPositive) {
  let a = wrapPi(predAngle);
  if ((a > 0) !== dirPositive) a = wrapPi(a + Math.PI);
  return a;
}

/* ---------- M4: nuScenes detection score ---------- */
function nds(m) {
  const tp = [m.ate, m.ase, m.aoe, m.ave, m.aae].map(e => Math.max(0, 1 - e));
  return { nds: (5 * m.map + tp.reduce((a, b) => a + b, 0)) / 10, tp, mapPart: 5 * m.map / 10 };
}

/* ---------- M5: BEV grid, heatmap radius, collisions ---------- */
/* CornerNet's radius as CenterPoint's code computes it (the CenterNet copy, lesson 6.8), then int() and min 2 */
function radiusCode(l, w, t) {
  const b1 = l + w, c1 = w * l * (1 - t) / (1 + t), r1 = (b1 + Math.sqrt(b1 * b1 - 4 * c1)) / 2;
  const b2 = 2 * (l + w), c2 = (1 - t) * w * l, r2 = (b2 + Math.sqrt(b2 * b2 - 16 * c2)) / 2;
  const a3 = 4 * t, b3 = -2 * t * (l + w), c3 = (t - 1) * w * l, r3 = (b3 + Math.sqrt(b3 * b3 - 4 * a3 * c3)) / 2;
  return Math.min(r1, r2, r3);
}
function cpRadius(lCells, wCells, t, minR) { return Math.max(minR, Math.floor(radiusCode(lCells, wCells, t))); }
function gridBudget(p) {
  const n = Math.round(2 * p.half / p.voxel), cell = p.voxel * p.stride, m = Math.round(2 * p.half / cell);
  return { voxels: n, cell, cells: m, cellsTotal: m * m,
    heatMB: m * m * p.classes * 4 / 1e6, featMB: m * m * p.channels * 2 / 1e6 };
}
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* a crowd at a target density on a side x side patch: centres placed at random, rejected when closer than
   dmin to an earlier one (random sequential addition); dmin is how close two people's centres may come */
function crowd(seed, density, side, dmin) {
  const rnd = mulberry32(seed), target = Math.round(density * side * side), pts = [], d2 = dmin * dmin;
  let tries = 0;
  while (pts.length < target && tries < 200000) {
    tries++;
    const x = rnd() * side, y = rnd() * side;
    let ok = true;
    for (const q of pts) { const dx = q[0] - x, dy = q[1] - y; if (dx * dx + dy * dy < d2) { ok = false; break; } }
    if (ok) pts.push([x, y]);
  }
  return pts;
}
/* share of objects whose centre shares a BEV cell with another one; the grid has a random offset per patch */
function collisionShare(pts, cell, ox, oy) {
  const key = (p) => Math.floor((p[0] + ox) / cell) + "," + Math.floor((p[1] + oy) / cell);
  const cnt = new Map(); pts.forEach(p => { const k = key(p); cnt.set(k, (cnt.get(k) || 0) + 1); });
  let n = 0; pts.forEach(p => { if (cnt.get(key(p)) > 1) n++; });
  return { share: n / pts.length, collided: pts.map(p => cnt.get(key(p)) > 1) };
}
function collisionStudy(density, cell, patches, dmin) {
  let sum = 0, cnt = 0, people = 0;
  for (let s = 1; s <= patches; s++) {
    const pts = crowd(s, density, 10, dmin), r = mulberry32(1000 + s);
    const c = collisionShare(pts, cell, r() * cell, r() * cell);
    sum += c.share * pts.length; cnt += pts.length; people += pts.length;
  }
  return { share: sum / cnt, perPatch: people / patches, poisson: 1 - Math.exp(-density * cell * cell) };
}
/* largest cell in which two centres at least dmin apart can never fall together: the cell's diagonal c·√2 < dmin */
function safeCell(dmin) { return dmin / Math.SQRT2; }
/* ===== formulas END ===== */

const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const f3 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3, minimumFractionDigits: 3 });
const comma = (n) => Math.round(n).toLocaleString("en-US");
const sig = (n, d) => Number(n.toPrecision(d || 3)).toLocaleString("en-US", { maximumSignificantDigits: d || 3 });
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const OBJ_KEYS = ["car", "ped", "cyc"];
const FIELDS = [{ vMin: STREET.lidar.vMin, vMax: STREET.lidar.vMax, name: "HDL-32E sheet, +10.67° to −30.67°" }, { vMin: -30, vMax: 10, name: "rounded to −30° to +10° (nuScenes paper, 16.7)" }];

/* ================= points on target ================= */
const Pot = {
  s: { obj: 0, range: 30, lat: 0, hz: 20, beams: 32, field: 0 },
  init() {
    segInit("ld6PotObj", 0, v => { this.s.obj = v; this.render(); });
    segInit("ld6PotPre", 30, v => { this.s.range = v; $("#ld6PotR").value = v; this.render(); });
    segInit("ld6PotHz", 20, v => { this.s.hz = v; this.render(); });
    segInit("ld6PotB", 32, v => { this.s.beams = v; this.render(); });
    segInit("ld6PotF", 0, v => { this.s.field = v; this.render(); });
    $("#ld6PotR").addEventListener("input", e => { this.s.range = parseFloat(e.target.value); this.render(); });
    $("#ld6PotY").addEventListener("input", e => { this.s.lat = parseFloat(e.target.value); this.render(); });
    this.render();
  },
  params(range) {
    const s = this.s, F = FIELDS[s.field];
    return { obj: STREET.objects[OBJ_KEYS[s.obj]], range: range === undefined ? s.range : range, lat: s.lat, beams: s.beams, vMin: F.vMin, vMax: F.vMax,
      hz: s.hz, firingPeriod: STREET.lidar.firingPeriod, height: STREET.lidar.height, rated: STREET.lidar.rated };
  },
  render() {
    const s = this.s, p = this.params(), r = pointsOnTarget(p), o = p.obj;
    const cut = flatGroundLimit(p.beams, p.vMin, p.vMax, p.height);
    $("#ld6PotRo").textContent = f1(s.range) + " m";
    $("#ld6PotYo").textContent = f1(s.lat) + " m";
    $("#ld6PotRes").innerHTML = resHTML([
      ["Rows (formula)", f2(r.rows), f3(r.spacing) + "° between rows; angle subtended " + f2(r.rows * r.spacing) + "°"],
      ["Points per row", f1(r.perRow), "azimuth span " + f2(r.hspan) + "° ÷ " + f3(r.az) + "° steps at " + s.hz + " Hz"],
      ["Expected points", r.expected >= 10 ? comma(r.expected) : f1(r.expected), "rows × points per row (an average)"],
      ["Ray cast", comma(r.rc.hits) + " pts", r.rc.rows + (r.rc.rows === 1 ? " beam hits" : " beams hit") + " the " + o.name + (r.rc.hits && r.R > p.rated ? "; beyond the 100 m rated range" : "")],
      ["Flat-ground cut-off", f1(cut.R) + " m", "shallowest downward beam " + f2(cut.e) + "°"],
      ["Front camera", f1(r.px) + " px tall", "f = " + f1(STREET.frontCam.f) + " px, h = f·H / range"]
    ]);
    $("#ld6PotOut").textContent = r.rc.hits === 0
      ? `No beam hits the ${o.name} at ${f1(s.range)} m: the formula's ${f2(r.expected)} points are an average the beam pattern does not deliver here.`
      : `${comma(r.rc.hits)} points on the ${o.name} at ${f1(s.range)} m (${FIELDS[s.field].name}, ${s.beams} beams, ${s.hz} Hz).`;
    this.strip(p, r);
    this.plot(p);
  },
  strip(p, r) {
    const svg = $("#ld6PotStrip"); clear(svg);
    const mut = css("--muted"), acc = css("--accent"), ink = css("--ink"), hot = css("--hot"), line = css("--line");
    const o = p.obj, R = Math.hypot(p.range, p.lat);
    const lo = Math.atan2(-p.height, R - o.l / 2) / DEG, hi = Math.atan2(o.h - p.height, R + (o.h < p.height ? o.l / 2 : -o.l / 2)) / DEG;
    const a0 = Math.min(lo, hi), a1 = Math.max(lo, hi);
    const w0 = Math.min(a0 - 1.5, -3), w1 = Math.max(a1 + 1.5, 1.5);
    const X = a => 14 + (a - w0) / (w1 - w0) * 332;
    svgEl("rect", { x: X(a0), y: 22, width: Math.max(2, X(a1) - X(a0)), height: 34, fill: acc, opacity: 0.25 }, svg);
    svgEl("line", { x1: 14, y1: 56, x2: 346, y2: 56, stroke: line }, svg);
    beamAngles(p.beams, p.vMin, p.vMax).forEach(e => {
      if (e < w0 || e > w1) return;
      const inside = e >= a0 && e <= a1;
      svgEl("line", { x1: X(e), y1: 18, x2: X(e), y2: 56, stroke: inside ? hot : ink, "stroke-width": inside ? 2.4 : 1.2 }, svg);
    });
    for (let t = Math.ceil(w0); t <= Math.floor(w1); t++) {
      svgEl("line", { x1: X(t), y1: 56, x2: X(t), y2: 60, stroke: mut }, svg);
      if ((w1 - w0) < 12 || t % 2 === 0) txt(svg, { x: X(t), y: 72, "text-anchor": "middle", "font-size": 10 }, t + "°", `fill:${mut}`);
    }
    txt(svg, { x: 14, y: 12, "font-size": 10.5 }, "beam elevations (lines) and the " + p.obj.name + "'s band", `fill:${mut}`);
    txt(svg, { x: 180, y: 87, "text-anchor": "middle", "font-size": 10.5 }, "elevation angle seen from the sensor", `fill:${mut}`);
  },
  plot(p) {
    const svg = $("#ld6PotPlot"); clear(svg);
    const mut = css("--muted"), acc = css("--accent"), hot = css("--hot"), bad = css("--bad"), line = css("--line"), good = css("--good");
    const x0 = 40, x1 = 348, y0 = 176, y1 = 12, rmax = 150, lmin = -1, lmax = 3.5;
    const X = r => x0 + r / rmax * (x1 - x0);
    const Y = v => y0 - (Math.log10(Math.max(v, 0.1)) - lmin) / (lmax - lmin) * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    [0.1, 1, 10, 100, 1000].forEach(v => { svgEl("line", { x1: x0 - 3, y1: Y(v), x2: x0, y2: Y(v), stroke: mut }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 3.5, "text-anchor": "end", "font-size": 10 }, v === 0.1 ? "0.1" : comma(v), `fill:${mut}`); });
    for (let r = 0; r <= rmax; r += 30) txt(svg, { x: X(r), y: y0 + 13, "text-anchor": "middle", "font-size": 10 }, String(r), `fill:${mut}`);
    txt(svg, { x: (x0 + x1) / 2, y: 206, "text-anchor": "middle", "font-size": 10.5 }, "range ahead (m)", `fill:${mut}`);
    txt(svg, { x: x0 + 4, y: y1 + 2, "font-size": 10.5 }, "points on the " + p.obj.name, `fill:${mut}`);
    const cut = flatGroundLimit(p.beams, p.vMin, p.vMax, p.height).R;
    if (cut < rmax) { svgEl("line", { x1: X(cut), y1: y1, x2: X(cut), y2: y0, stroke: bad, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: X(cut) + 3, y: y1 + 26, "font-size": 10 }, "cut-off " + f1(cut) + " m", `fill:${bad}`); }
    svgEl("line", { x1: X(100), y1: y1 + 34, x2: X(100), y2: y0, stroke: mut, "stroke-dasharray": "2 3" }, svg);
    txt(svg, { x: X(100) + 3, y: y1 + 44, "font-size": 10 }, "100 m rated", `fill:${mut}`);
    const pts = [];
    for (let r = 5; r <= rmax; r += 1) {
      const q = pointsOnTarget(this.params(r));
      pts.push(`${X(r).toFixed(1)},${Y(q.expected).toFixed(1)}`);
      const n = q.rc.hits;
      if (n > 0) svgEl("circle", { cx: X(r), cy: Y(n), r: 1.8, fill: hot }, svg);
      else svgEl("circle", { cx: X(r), cy: y0 - 2, r: 1.4, fill: "none", stroke: hot, "stroke-width": 0.8 }, svg);
    }
    svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    const cur = pointsOnTarget(this.params());
    svgEl("line", { x1: X(this.s.range), y1: y1, x2: X(this.s.range), y2: y0, stroke: good, "stroke-width": 1.2 }, svg);
    txt(svg, { x: x1, y: y1 + 2, "text-anchor": "end", "font-size": 10 }, "line: formula · dots: ray cast", `fill:${mut}`);
    txt(svg, { x: x1, y: y0 - 6, "text-anchor": "end", "font-size": 10 }, "rings on the axis: 0 points", `fill:${mut}`);
    return cur;
  }
};

/* ================= rotated IoU ================= */
const THR = [0.7, 0.5, 0.5];
const Iou = {
  s: { obj: 0 },
  init() {
    segInit("ld6IouObj", 0, v => { this.s.obj = v; this.render(); });
    ["ld6IouT", "ld6IouY", "ld6IouX", "ld6IouZ"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  boxes() {
    const o = STREET.objects[OBJ_KEYS[this.s.obj]];
    const t = parseFloat($("#ld6IouT").value), dy = parseFloat($("#ld6IouY").value), dx = parseFloat($("#ld6IouX").value), dz = parseFloat($("#ld6IouZ").value);
    const gt = { x: 0, y: 0, z: o.h / 2, l: o.l, w: o.w, h: o.h, yaw: 0 };
    const pr = { x: dx, y: dy, z: o.h / 2 + dz, l: o.l, w: o.w, h: o.h, yaw: t * DEG };
    return { o, t, dx, dy, dz, gt, pr };
  },
  render() {
    const b = this.boxes(), r = iou3D(b.gt, b.pr), thr = THR[this.s.obj];
    $("#ld6IouTo").textContent = b.t + "°"; $("#ld6IouYo").textContent = f2(b.dy) + " m"; $("#ld6IouXo").textContent = f2(b.dx) + " m"; $("#ld6IouZo").textContent = f2(b.dz) + " m";
    const cd = Math.hypot(b.dx, b.dy), ths = [0.5, 1, 2, 4].filter(t => cd <= t);
    $("#ld6IouRes").innerHTML = resHTML([
      ["BEV IoU", f3(r.bev), "small-angle formula for the yaw alone: " + f3(Math.max(0, iouYawApprox(b.o.l, b.o.w, Math.abs(wrapPi(b.t * DEG))))) ],
      ["3D IoU", f3(r.iou), r.iou >= thr ? "a match at KITTI's and Waymo's " + thr : "a miss at KITTI's and Waymo's " + thr],
      ["nuScenes", f2(cd) + " m", ths.length ? "centre distance: matches at " + ths.join(", ") + " m" : "centre distance: no match even at 4 m"],
      ["APH weight", f3(headingAcc(b.t * DEG)), "1 − |Δθ|/π: what this true positive is worth in APH"]
    ]);
    this.draw(b, r);
    this.curve(b, thr);
  },
  draw(b, r) {
    const svg = $("#ld6IouBev"); clear(svg);
    const acc = css("--accent"), ink = css("--ink"), hot = css("--hot"), mut = css("--muted"), line = css("--line");
    const ext = Math.max(b.o.l, b.o.w) / 2 + 2.2, S = 100 / ext, C = 110;
    const P = (pt) => `${(C + pt[0] * S).toFixed(1)},${(C - pt[1] * S).toFixed(1)}`;
    svgEl("line", { x1: 10, y1: C, x2: 210, y2: C, stroke: line, "stroke-dasharray": "2 3" }, svg);
    svgEl("line", { x1: C, y1: 10, x2: C, y2: 210, stroke: line, "stroke-dasharray": "2 3" }, svg);
    svgEl("polygon", { points: r.B.map(P).join(" "), fill: acc, "fill-opacity": 0.28, stroke: acc, "stroke-width": 1.5 }, svg);
    if (r.poly.length >= 3) svgEl("polygon", { points: r.poly.map(P).join(" "), fill: hot, "fill-opacity": 0.45, stroke: "none" }, svg);
    svgEl("polygon", { points: r.A.map(P).join(" "), fill: "none", stroke: ink, "stroke-width": 1.8 }, svg);
    /* heading arrows */
    const arrow = (bx, col) => { const c = Math.cos(bx.yaw), s = Math.sin(bx.yaw); svgEl("line", { x1: C + bx.x * S, y1: C - bx.y * S, x2: C + (bx.x + c * bx.l / 2) * S, y2: C - (bx.y + s * bx.l / 2) * S, stroke: col, "stroke-width": 2 }, svg); };
    arrow(b.gt, ink); arrow(b.pr, acc);
    txt(svg, { x: 12, y: 18, "font-size": 10.5 }, "BEV, x right; lines show heading", `fill:${mut}`);
    txt(svg, { x: 12, y: 212, "font-size": 10.5 }, "outline: truth · filled: prediction", `fill:${mut}`);
  },
  curve(b, thr) {
    const svg = $("#ld6IouCurve"); clear(svg);
    const acc = css("--accent"), bad = css("--bad"), mut = css("--muted"), line = css("--line"), good = css("--good");
    const x0 = 36, x1 = 250, y0 = 160, y1 = 14, X = d => x0 + (d + 180) / 360 * (x1 - x0), Y = v => y0 - v * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    [-180, -90, 0, 90, 180].forEach(d => txt(svg, { x: X(d), y: y0 + 13, "text-anchor": "middle", "font-size": 10 }, d + "°", `fill:${mut}`));
    [0, 0.5, 1].forEach(v => txt(svg, { x: x0 - 4, y: Y(v) + 3.5, "text-anchor": "end", "font-size": 10 }, String(v), `fill:${mut}`));
    txt(svg, { x: (x0 + x1) / 2, y: 190, "text-anchor": "middle", "font-size": 10.5 }, "yaw error", `fill:${mut}`);
    svgEl("line", { x1: x0, y1: Y(thr), x2: x1, y2: Y(thr), stroke: bad, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: Y(thr) - 4, "text-anchor": "end", "font-size": 10 }, "threshold " + thr, `fill:${bad}`);
    const pts = [];
    for (let d = -180; d <= 180; d += 2) { const pr = Object.assign({}, b.pr, { yaw: d * DEG }); pts.push(`${X(d).toFixed(1)},${Y(iou3D(b.gt, pr).iou).toFixed(1)}`); }
    svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: acc, "stroke-width": 2 }, svg);
    const cur = iou3D(b.gt, b.pr).iou;
    svgEl("circle", { cx: X(b.t), cy: Y(cur), r: 4, fill: cur >= thr ? good : bad }, svg);
    txt(svg, { x: x0 + 4, y: y1 + 2, "font-size": 10.5 }, "3D IoU", `fill:${mut}`);
  }
};

/* ================= NDS calculator ================= */
const NDS_PRESETS = [
  { v: [30.5, 0.52, 0.29, 0.50, 0.32, 0.37], src: "PointPillars, LiDAR, nuScenes test: nuScenes paper (Caesar et al., CVPR 2020), table 4; published NDS 45.3." },
  { v: [52.8, 0.30, 0.25, 0.38, 0.25, 0.14], src: "Megvii's class-balanced multi-head network (CBGS), LiDAR, the 2019 challenge winner, nuScenes test: nuScenes paper, table 4; published NDS 63.3." },
  { v: [30.4, 0.74, 0.26, 0.55, 1.55, 0.13], src: "MonoDIS, one camera, nuScenes test: nuScenes paper, table 4; published NDS 38.4." },
  { v: [55.6, 0.297, 0.257, 0.445, 0.245, 0.188], src: "CenterPoint trained on a quarter of the training set, nuScenes validation: VoxelNeXt paper (Chen et al., CVPR 2023), table 8; published NDS 63.5. Validation, not test: do not compare with the other presets." }
];
const NDS_IDS = ["ld6NdsMap", "ld6NdsAte", "ld6NdsAse", "ld6NdsAoe", "ld6NdsAve", "ld6NdsAae"];
const Nds = {
  init() {
    segInit("ld6NdsPre", 0, v => { this.load(v); this.render(); });
    NDS_IDS.forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.load(0); this.render();
  },
  load(i) { const p = NDS_PRESETS[i]; NDS_IDS.forEach((id, k) => { $("#" + id).value = p.v[k]; }); $("#ld6NdsSrc").textContent = p.src; },
  vals() {
    const g = (id, lo, hi) => { const v = parseFloat($("#" + id).value); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0; };
    return { map: g("ld6NdsMap", 0, 100) / 100, ate: g("ld6NdsAte", 0, 99), ase: g("ld6NdsAse", 0, 1), aoe: g("ld6NdsAoe", 0, 4), ave: g("ld6NdsAve", 0, 99), aae: g("ld6NdsAae", 0, 1) };
  },
  render() {
    const m = this.vals(), r = nds(m), names = ["translation", "scale", "orientation", "velocity", "attribute"];
    const clipped = names.filter((n, k) => r.tp[k] === 0);
    $("#ld6NdsRes").innerHTML = resHTML([
      ["NDS", f1(r.nds * 100), "of 100"],
      ["From mAP", f1(r.mapPart * 100), "5 × mAP ÷ 10: half the score"],
      ["From TP errors", f1((r.nds - r.mapPart) * 100), "scores " + r.tp.map(f2).join(", ")],
      ["Worth +1 NDS", "+2 mAP", "or −0.1 on any error below 1" + (clipped.length ? "; " + clipped.join(", ") + " is clipped at 0: no gain until it drops below 1" : "")]
    ]);
    const svg = $("#ld6NdsBar"); clear(svg);
    const acc = css("--accent"), mut = css("--muted"), line = css("--line"), tints = ["--good", "--hot", "--bad", "--muted", "--accent"].map(css);
    const x0 = 10, W = 340, y = 24, h = 26;
    svgEl("rect", { x: x0, y, width: W, height: h, fill: "none", stroke: line }, svg);
    let x = x0;
    svgEl("rect", { x, y, width: W * r.mapPart, height: h, fill: acc, opacity: 0.85 }, svg); x += W * r.mapPart;
    r.tp.forEach((t, k) => { const w = W * t / 10; svgEl("rect", { x, y, width: w, height: h, fill: tints[k], opacity: 0.55 }, svg); x += w; });
    svgEl("line", { x1: x0 + W / 2, y1: y - 4, x2: x0 + W / 2, y2: y + h + 4, stroke: mut, "stroke-dasharray": "2 2" }, svg);
    txt(svg, { x: x0, y: 16, "font-size": 10.5 }, "mAP half", `fill:${mut}`);
    txt(svg, { x: x0 + W / 2 + 4, y: 16, "font-size": 10.5 }, "TP half: T S O V A", `fill:${mut}`);
    txt(svg, { x: x0, y: 70, "font-size": 10.5 }, "0", `fill:${mut}`);
    txt(svg, { x: x0 + W, y: 70, "text-anchor": "end", "font-size": 10.5 }, "100", `fill:${mut}`);
    txt(svg, { x: Math.min(x0 + W - 4, Math.max(x0 + 20, x)), y: 88, "text-anchor": "middle", "font-size": 11 }, "NDS " + f1(r.nds * 100), `fill:${css("--ink")}`);
  }
};

/* ================= angle losses ================= */
const ANG = [["raw", "Raw |θp − θt|", "--bad"], ["sin", "sin (SECOND)", "--accent"], ["sincos", "sin, cos (CenterPoint)", "--good"], ["iou", "1 − IoU (car)", "--hot"], ["head", "1 − heading acc.", "--muted"]];
const Ang = {
  init() {
    ["ld6AngG", "ld6AngP"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  render() {
    const g = parseFloat($("#ld6AngG").value) * DEG, p = parseFloat($("#ld6AngP").value) * DEG;
    $("#ld6AngGo").textContent = Math.round(g / DEG) + "°"; $("#ld6AngPo").textContent = Math.round(p / DEG) + "°";
    const N = 360, xs = [], curves = {}; ANG.forEach(a => { curves[a[0]] = []; });
    for (let i = 0; i < N; i++) { const th = -Math.PI + 2 * Math.PI * i / N; xs.push(th); const L = angleLosses(th, g); ANG.forEach(a => curves[a[0]].push(L[a[0]])); }
    const svg = $("#ld6AngPlot"); clear(svg);
    const mut = css("--muted"), line = css("--line"), ink = css("--ink");
    const x0 = 30, x1 = 350, y0 = 190, y1 = 14, X = th => x0 + (th + Math.PI) / (2 * Math.PI) * (x1 - x0), Y = v => y0 - v * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    [-180, -90, 0, 90, 180].forEach(d => txt(svg, { x: X(d * DEG), y: y0 + 13, "text-anchor": "middle", "font-size": 10 }, d + "°", `fill:${mut}`));
    txt(svg, { x: (x0 + x1) / 2, y: 224, "text-anchor": "middle", "font-size": 10.5 }, "predicted yaw", `fill:${mut}`);
    ANG.forEach(a => {
      const c = curves[a[0]], mx = Math.max(...c) || 1;
      svgEl("polyline", { points: c.map((v, i) => `${X(xs[i]).toFixed(1)},${Y(v / mx).toFixed(1)}`).join(" "), fill: "none", stroke: css(a[2]), "stroke-width": a[0] === "raw" ? 2.4 : 1.8, "stroke-dasharray": a[0] === "head" ? "4 3" : "none" }, svg);
    });
    svgEl("line", { x1: X(g), y1: y1, x2: X(g), y2: y0, stroke: ink, "stroke-width": 1.2 }, svg);
    txt(svg, { x: X(g) + (g > 2.6 ? -3 : 3), y: y1 + 8, "text-anchor": g > 2.6 ? "end" : "start", "font-size": 10 }, "true", `fill:${ink}`);
    const flip = wrapPi(g + Math.PI);
    svgEl("line", { x1: X(flip), y1: y1, x2: X(flip), y2: y0, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
    txt(svg, { x: X(flip) + (flip > 2.6 ? -3 : 3), y: y1 + 8, "text-anchor": flip > 2.6 ? "end" : "start", "font-size": 10 }, "flipped", `fill:${mut}`);
    svgEl("circle", { cx: X(p), cy: y0, r: 4.5, fill: ink }, svg);
    $("#ld6AngKey").innerHTML = ANG.map(a => `<span><i style="background:${css(a[2])}"></i>${a[1]}</span>`).join("");
    const L = angleLosses(p, g), h = 1e-4, Lp = angleLosses(p + h, g), Lm = angleLosses(p - h, g);
    const short = Math.sign(wrapPi(g - p));
    const dir = (k) => { const d = (Lp[k] - Lm[k]) / (2 * h); if (Math.abs(d) < 1e-6) return "flat"; const push = -Math.sign(d); return push === short ? "the short way" : "the long way"; };
    $("#ld6AngRes").innerHTML = resHTML([
      ["Error on the circle", Math.round(Math.abs(wrapPi(p - g)) / DEG) + "°", "raw loss " + f2(L.raw / DEG) + "° (" + f2(L.raw) + " rad), gradient: " + dir("raw")],
      ["sin (SECOND)", f3(L.sin), "gradient: " + dir("sin") + (Math.abs(wrapPi(p - g)) > Math.PI / 2 ? "; heads for the flipped yaw" : "")],
      ["sin, cos", f3(L.sincos), "gradient: " + dir("sincos")],
      ["1 − IoU, heading", f3(L.iou) + ", " + f3(L.head), "IoU loss: " + dir("iou") + "; heading term 1 − APH weight"]
    ]);
  }
};

/* ================= grid and collision budget ================= */
const Grd = {
  s: { half: 54, voxel: 0.075, stride: 8, dens: 1, dmin: 0.4 },
  init() {
    segInit("ld6GrdR", 54, v => { this.s.half = v; this.render(); });
    segInit("ld6GrdV", 0.075, v => { this.s.voxel = v; this.render(); });
    segInit("ld6GrdS", 8, v => { this.s.stride = v; this.render(); });
    segInit("ld6GrdD", 1, v => { this.s.dens = v; this.render(); });
    segInit("ld6GrdM", 0.4, v => { this.s.dmin = v; this.render(); });
    this.render();
  },
  render() {
    const s = this.s, g = gridBudget({ half: s.half, voxel: s.voxel, stride: s.stride, classes: 10, channels: 512 });
    const c = g.cell, st = collisionStudy(s.dens, c, 20, s.dmin);
    const rCar = cpRadius(4.5 / c, 1.8 / c, 0.1, 2), rPed = cpRadius(0.6 / c, 0.6 / c, 0.1, 2);
    $("#ld6GrdRes").innerHTML = resHTML([
      ["BEV cell", f3(c) + " m", comma(g.voxels) + " voxels per side → " + comma(g.cells) + " × " + comma(g.cells) + " cells"],
      ["Memory per frame", sig(g.featMB, 3) + " MB", "BEV features; heatmaps " + sig(g.heatMB, 3) + " MB"],
      ["Heatmap radius", rCar + " / " + rPed + " cells", "car / pedestrian: " + f2(rCar * c) + " / " + f2(rPed * c) + " m"],
      ["People colliding", f1(st.share * 100) + "%", "Poisson bound " + f1(st.poisson * 100) + "%; " + Math.round(st.perPatch) + " people per patch"],
      ["Collision-free below", f2(safeCell(s.dmin)) + " m", "for people " + s.dmin + " m apart; cars side by side: " + f2(safeCell(1.8)) + " m" + (c < safeCell(1.8) ? " (this grid is safe for cars)" : " (cars can collide)")]
    ]);
    this.draw(c);
  },
  draw(c) {
    const s = this.s, svg = $("#ld6GrdSvg"); clear(svg);
    const pts = crowd(1, s.dens, 10, s.dmin), r = mulberry32(1001), ox = r() * c, oy = r() * c;
    const col = collisionShare(pts, c, ox, oy);
    const S = 20, x0 = 10, y0 = 10, line = css("--line"), ink = css("--ink"), bad = css("--bad"), mut = css("--muted");
    svgEl("rect", { x: x0, y: y0, width: 200, height: 200, fill: "none", stroke: line }, svg);
    if (c * S >= 3) {
      for (let k = -ox; k <= 10; k += c) if (k > 0) svgEl("line", { x1: x0 + k * S, y1: y0, x2: x0 + k * S, y2: y0 + 200, stroke: line, "stroke-width": 0.6 }, svg);
      for (let k = -oy; k <= 10; k += c) if (k > 0) svgEl("line", { x1: x0, y1: y0 + 200 - k * S, x2: x0 + 200, y2: y0 + 200 - k * S, stroke: line, "stroke-width": 0.6 }, svg);
    }
    pts.forEach((p, i) => svgEl("circle", { cx: x0 + p[0] * S, cy: y0 + 200 - p[1] * S, r: col.collided[i] ? 3.2 : 2.4, fill: col.collided[i] ? bad : ink }, svg));
    txt(svg, { x: 110, y: 219, "text-anchor": "middle", "font-size": 10 }, "10 × 10 m, seed 1: red = shares a cell", `fill:${mut}`);
  }
};

/* ================= cheat sheet ================= */
const CARDS = [
  ["Points on target (M1)?", "Rows ≈ angle subtended ÷ row spacing (16.7's formula), points per row ≈ width angle ÷ azimuth step, so n ≈ HW / (R² δ Δφ) ∝ 1/R². HDL-32E at 20 Hz: δ = 1.333°, Δφ = 0.332°. Car from behind at 30 m: about 2 rows, 22 points."],
  ["The flat-ground cut-off?", "The shallowest downward beam meets the road at h_s / tan|ε|; beyond it nothing lower than the sensor is hit. HDL-32E at 1.84 m: −1.33° → 79 m. At 0.5 m: 21.5 m."],
  ["A 3D box in driving datasets?", "Centre (x, y, z), size (l, w, h), yaw about the vertical axis; nuScenes adds velocity and an attribute. State the frame: ego x forward, y left, z up. KITTI labels live in the camera frame (rotation_y about the camera's y)."],
  ["Rotated IoU (M2)?", "Clip one rectangle by the other's four half-planes (Sutherland–Hodgman), shoelace the polygon, divide by the union; 3D multiplies by the height overlap. Small yaw: IoU ≈ (1 − kθ)/(1 + kθ), k = (l² + w²)/4lw."],
  ["How strict is IoU 0.7 on a car?", "Equal boxes shifted by d along side s: (s − d)/(s + d). 0.7 allows 0.32 m sideways, 0.79 m along, 16.5° of yaw, each alone. 0.1 m + 5° → 0.86 BEV. Pedestrians use 0.5 (0.2 m offset = 0.5)."],
  ["KITTI AP R11 against R40?", "R11 = {0, 0.1, …, 1} includes recall 0, where precision is free: one correct box scores 9.09%. R40 = {1/40, …, 1}; KITTI switched on 8 October 2019. Never compare the two."],
  ["NDS (M4)?", "(5 mAP + Σ max(1 − mTP, 0)) / 10 over ATE, ASE, AOE, AVE, AAE at 2 m matching; mAP by centre distance at 0.5, 1, 2, 4 m. 1 mAP point = 0.5 NDS; −0.1 error = +1 NDS; errors ≥ 1 are clipped."],
  ["Waymo APH?", "AP with each true positive weighted by 1 − |Δθ|/π (wrapped): a flipped heading counts 0. 3D IoU 0.7 vehicles, 0.5 pedestrians and cyclists. LEVEL_2 adds boxes with ≤ 5 points or marked hard."],
  ["VoxelNet → SECOND → PointPillars?", "VoxelNet: per-voxel PointNet (VFE) + dense 3D convs, 225 ms (170 in 3D convs). SECOND: sparse/submanifold convs, 20–40 fps, sin(Δθ) loss, direction classifier, GT sampling. PointPillars: vertical pillars → pseudo-image → 2D convs, 62 Hz."],
  ["The sin(Δθ) loss (M3)?", "smoothL1(sin(θp − θt)): π-periodic, zero at 0 and π (same footprint), no jump at ±π. Blind to a flipped heading (and flat at 90°), so a direction classifier picks the half-turn. Alternative: regress (sin θ, cos θ), decode with atan2."],
  ["CenterPoint?", "Class heatmaps in BEV, Gaussian radius max(f(wl), 2); regress offset, height, log size, (sin, cos) yaw, velocity with L1. Greedy tracking: back-project by −vΔt, match closest, keep 3 frames (63.8 AMOTA). Second stage at the 4 face centres + centre."],
  ["The BEV collision limit (M5)?", "Same-class centres in one cell share a peak. Safe if c√2 < d_min: cars (1.8 m) below 1.27 m, crowds (0.4 m) below 0.28 m. Poisson bound 1 − e^(−λc²). CenterPoint nuScenes: 0.075 × 8 = 0.6 m cells; ~11% of people collide at 1 per m²."],
  ["Fully sparse detectors?", "Dense BEV grows with range²; points do not. Sparse nets have no feature at the empty object centre (\"center feature missing\"): FSD groups points into instances, VoxelNeXt predicts from the nearest voxel with sparse max-pool instead of NMS."]
];

/* ================= quiz ================= */
const QS = [
  { id: "bev", type: "single", diff: 1,
    stem: "<p>Why do most LiDAR detectors predict boxes on a bird's-eye-view grid rather than in a range image or in 3D?</p>",
    options: [
      ["Because LiDAR points have no height information.", "They do: z is measured. Height is encoded in the features (pillars) or by 3D convolutions before collapsing."],
      ["On the ground plane objects rarely overlap and keep their metric size at every range, so a 2D detector with fixed-size targets applies.", "Correct. In a range image a car shrinks with distance and occludes others; in BEV a car is always about 4.5 × 1.8 m, and objects on a road do not stack."],
      ["Because BEV grids are sparse, so they need less memory than the point cloud.", "A dense BEV grid is mostly empty but stored densely; it is larger than the cloud at long range, which is why fully sparse detectors exist."],
      ["Because benchmarks score only the 2D footprint.", "KITTI and Waymo score 3D IoU; nuScenes uses centre distance plus size, orientation and velocity errors."]
    ], correct: [1],
    explain: "<p>BEV removes perspective scale change and overlap, so the detection problem becomes a 2D one with metric, size-consistent objects. Height survives in the channels.</p>" },
  { id: "rows30", type: "numeric", diff: 2,
    stem: "<p>The shared street's LiDAR has 32 beams evenly spaced from −30.67° to +10.67°. Using 16.7's formula (rows = angle subtended ÷ angle between rows, angle = 2 arctan(H/2R)), how many rows land on a 1.7 m pedestrian at 30 m?</p>",
    answer: 2.43, tol: 0.06, unit: "rows",
    mistakes: { "2.52": "That uses 16.7's rounded 1.29° spacing (−30° to +10°); with the sheet's 41.33° over 31 gaps the spacing is 1.333°.", "0.04": "That divides the angle in radians (0.0567) by the spacing in degrees. Convert to degrees first: 3.25°.", "1.22": "That uses the half-angle arctan(0.85/30) = 1.62°; the object subtends 2 arctan(H/2R) = 3.25°." },
    explain: "<p>Spacing \\(41.33°/31 = 1.333°\\). Angle \\(2\\arctan(0.85/30) = 3.25°\\). Rows \\(3.25/1.333 = 2.43\\). The exact ray cast at 30 m gives 2 rows on this pedestrian: the formula is an average over where the beams fall.</p>" },
  { id: "cutoff", type: "numeric", diff: 2,
    stem: "<p>A LiDAR is mounted 1.84 m above flat, level ground. Its beams nearest the horizon are at 0.00° and −1.33°. Beyond what range (in metres) does it return no points at all from a 1.5 m tall car?</p>",
    answer: 79.1, tol: 1.0, unit: "m",
    mistakes: { "1.38": "That divides 1.84 by 1.33 as if the angle were the slope. Use tan(1.33°) = 0.0232.", "14.6": "That would be 0.34 m (1.84 − 1.5) / tan 1.33°, the range where the beam passes the car's roof height; the beam still hits the car's body until it reaches the road." },
    explain: "<p>The −1.33° beam meets the road at \\(1.84/\\tan 1.33° = 79.1\\) m; beyond that it is in the road, and the 0° beam passes at 1.84 m, above the car. Every lower beam hits the road even sooner. So nothing lower than the sensor gets a point beyond 79 m on flat ground.</p>" },
  { id: "flip", type: "single", diff: 1,
    stem: "<p>A predicted car box has exactly the right centre and size, but its yaw is off by 180°. Which statement is right?</p>",
    options: [
      ["Its 3D IoU is 0, so KITTI counts a miss.", "A rectangle turned by π covers the same area: IoU is 1."],
      ["Its 3D IoU is 1 and it is a true positive for AP, but Waymo's APH gives it weight 0 and nuScenes' orientation error is π.", "Correct. IoU is blind to the flip; APH weights by 1 − |Δθ|/π = 0, and AOE measures the 180° error."],
      ["nuScenes does not match it because centre distance includes heading.", "Centre distance ignores heading; it matches at every threshold."],
      ["It is perfect on every benchmark, because heading is not labelled.", "Heading is labelled with direction; APH and AOE use it."]
    ], correct: [1],
    explain: "<p>Footprints are π-symmetric, headings are not. That is why heading-aware metrics and a direction classifier exist.</p>" },
  { id: "pedshift", type: "numeric", diff: 2,
    stem: "<p>A 0.6 × 0.6 × 1.7 m pedestrian box is predicted with perfect size, height and yaw but shifted sideways. At what shift (in metres) does its 3D IoU fall to 0.5, the KITTI and Waymo pedestrian threshold?</p>",
    answer: 0.2, tol: 0.005, unit: "m",
    mistakes: { "0.3": "That is half the width; IoU at 0.3 m is (0.3)/(0.9) = 0.33.", "0.1": "At 0.1 m the IoU is 0.5/0.7 = 0.71, still above 0.5." },
    explain: "<p>For equal boxes shifted along one side of length \\(s\\), IoU \\(= (s - d)/(s + d)\\). Setting it to 0.5 with \\(s = 0.6\\): \\(0.6 - d = 0.3 + 0.5d\\), so \\(d = 0.2\\) m. A 20 cm error is a miss, which is why nuScenes matches by centre distance.</p>" },
  { id: "r11", type: "single", diff: 1,
    stem: "<p>What was wrong with KITTI's 11-point AP that the 40-point version fixed?</p>",
    options: [
      ["It used IoU 0.5 for cars instead of 0.7.", "The IoU thresholds did not change."],
      ["Its recall levels included 0, where the interpolated precision is almost always 1, so a single correct box per difficulty scored 9.09%.", "Correct. R40 = {1/40, …, 1} drops recall 0 and samples the curve more finely (Simonelli et al., 2019; KITTI switched on 8 October 2019)."],
      ["It ignored hard examples.", "Difficulty levels are reported separately in both versions."],
      ["It averaged over classes with different weights.", "Both versions report AP per class and difficulty."]
    ], correct: [1],
    explain: "<p>Interpolated precision at recall 0 is the precision of the top box, so R11 gave every detector a free 1/11. Check which variant a paper reports before comparing.</p>" },
  { id: "ndsnum", type: "numeric", diff: 2,
    stem: "<p>A detector has mAP 0.40 and errors mATE 0.35 m, mASE 0.26, mAOE 0.45 rad, mAVE 1.20 m/s, mAAE 0.20. What is its NDS (in %)?</p>",
    answer: 47.4, tol: 0.15, unit: "%",
    mistakes: { "45.4": "That uses 1 − 1.20 = −0.20 for the velocity score. Scores are clipped at 0: max(1 − 1.2, 0) = 0.", "52.3": "That gives mAP weight 1 like the others: (0.4 + 2.74) / 6. mAP has weight 5 of 10." },
    explain: "<p>Scores: 0.65, 0.74, 0.55, max(−0.2, 0) = 0, 0.80, sum 2.74. NDS \\(= (5 \\cdot 0.40 + 2.74)/10 = 47.4\\%\\). The velocity term is clipped: reducing mAVE from 1.20 to 1.00 would change nothing.</p>" },
  { id: "ndsfacts", type: "multi", diff: 3,
    stem: "<p>Which statements about the nuScenes detection metrics are true? Select all that apply.</p>",
    options: [
      ["mAP matches by 2D centre distance on the ground, averaged over thresholds of 0.5, 1, 2 and 4 m.", "True: IoU is not used for matching."],
      ["The true-positive errors are computed on matches at a 2 m centre distance.", "True: dist_th_tp is 2.0 in the official configuration."],
      ["Scale error is 1 − IoU after aligning centre and orientation.", "True: ASE isolates size from placement."],
      ["Orientation error is ignored for every static class.", "False: it is evaluated over 360° for all classes except barriers (180°) and traffic cones (ignored)."],
      ["Predictions beyond 50 m are removed for pedestrians.", "False: pedestrians, bicycles and motorcycles are evaluated to 40 m; vehicles to 50 m; cones and barriers to 30 m."]
    ], correct: [0, 1, 2],
    explain: "<p>See the devkit's detection README and <code>detection_cvpr_2019.json</code>: class ranges 50/40/30 m, distance thresholds 0.5–4 m, TP threshold 2 m, min recall and precision 0.1, mAP weight 5.</p>" },
  { id: "rawyaw", type: "code", diff: 2,
    stem: "<p>A colleague's yaw loss, with yaws in radians in [−π, π):</p><pre><code>def yaw_loss(pred_yaw, gt_yaw):\n    return (pred_yaw - gt_yaw).abs().mean()</code></pre><p>What happens for a car with true yaw 3.1 rad predicted at −3.1 rad?</p>",
    options: [
      ["The loss is about 0.08 rad, correctly small.", "The two angles are 0.08 rad apart on the circle, but the code subtracts the numbers: 6.2 rad."],
      ["The loss is 6.2 rad, the maximum, and its gradient pushes the prediction the long way round through 0, although the box is almost right.", "Correct. The number line is not the circle. Wrap the difference, use sin(Δθ) with a direction classifier, or regress (sin, cos)."],
      ["The loss is 0 because the boxes have the same footprint.", "That would be true of sin(Δθ) at Δθ = π, not of this code, and here Δθ is not π anyway."],
      ["It raises an error because the angles have opposite signs.", "Nothing in the code checks signs."]
    ], correct: [1],
    explain: "<p>\\(|{-3.1} - 3.1| = 6.2\\) rad, while the angular error is \\(2\\pi - 6.2 = 0.08\\) rad. This is the discontinuity SECOND's sine-error loss removed.</p>" },
  { id: "dircls", type: "single", diff: 2,
    stem: "<p>Why does SECOND add a direction classifier to its sin(θp − θt) regression?</p>",
    options: [
      ["To speed up training by replacing the regression.", "It complements the regression, which still gives the precise angle."],
      ["Because the sine loss is zero at Δθ = π, so the regression cannot tell a heading from its opposite; a two-way classifier picks the half-turn.", "Correct. The sine handles the box axis smoothly; the classifier handles the direction."],
      ["Because sin(Δθ) cannot represent angles larger than 90°.", "It represents the axis over the full circle modulo π; only the direction is lost."],
      ["To estimate velocity direction.", "Velocity is a separate head in later detectors; SECOND has none."]
    ], correct: [1],
    explain: "<p>Decoding: take the regressed angle modulo π and add π if its sign disagrees with the predicted direction. CenterPoint avoids the classifier by regressing (sin θ, cos θ).</p>" },
  { id: "pillars", type: "order", diff: 1,
    stem: "<p>Put PointPillars' pipeline in order.</p>",
    items: ["Group points into vertical pillars on a 0.16 m ground grid", "Decorate each point to 9 numbers (x, y, z, reflectance, offsets to the pillar mean and centre)", "Encode each pillar with a shared linear layer and a max over its points", "Scatter pillar features back to their grid cells as a pseudo-image", "Run 2D convolutions and an anchor head with sin residual and direction classifier"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>Points → pillars → per-point decoration → per-pillar PointNet → pseudo-image → 2D backbone and SSD-style head. Only the encoder touches points; everything after is 2D.</p>" },
  { id: "collide", type: "single", diff: 3,
    stem: "<p>A CenterPoint-style detector uses 0.6 m BEV cells. In a crowd, two people's centres can be as close as 0.4 m. What follows?</p>",
    options: [
      ["No collisions are possible, because 0.4 m is less than the 0.6 m cell.", "Backwards: a cell can hold two points up to its diagonal, 0.85 m, apart. Closeness makes collisions possible."],
      ["Collisions are possible, because two centres in one cell can be up to 0.6·√2 = 0.85 m apart; only cells under 0.4/√2 = 0.28 m are collision-free. Colliding people share one peak and one can never be detected.", "Correct. The widget measures about 11% of people colliding at 1 person per m² with these settings."],
      ["Collisions do not matter, because NMS separates the two people after decoding.", "Both share one peak, so there is only one candidate to begin with; NMS cannot create the second."],
      ["Collisions only affect cars, because their boxes are larger.", "Larger objects have centres farther apart: cars side by side are 1.8 m apart, collision-free below 1.27 m cells."]
    ], correct: [1],
    explain: "<p>Safe cell \\(c &lt; d_{\\min}/\\sqrt2\\). Fixes: a finer stride for small classes, a separate head, or a sparse head that does not use a common grid.</p>" },
  { id: "cpfacts", type: "multi", diff: 3,
    stem: "<p>Which statements about CenterPoint are true? Select all that apply.</p>",
    options: [
      ["It regresses yaw as (sin θ, cos θ) with an L1 loss.", "True: no direction classifier is needed."],
      ["It tracks by moving each detection back by its predicted velocity and matching greedily to the closest track, keeping unmatched tracks for 3 frames.", "True: about 1 ms, 63.8 AMOTA on the nuScenes test set."],
      ["Its second stage reads BEV features at the box centre and the four side-face centres, because top and bottom centres project to the centre.", "True: table 9 reports +1.8 vehicle and +2.6 pedestrian L2 mAPH on Waymo validation for about 6 ms."],
      ["Its heatmap Gaussians grow with object size without a lower limit.", "False: σ = max(f(wl), τ) with τ = 2 cells; at 0.6 m cells cars and pedestrians both get the minimum."],
      ["Centres helped vehicles more than pedestrians in its Waymo ablation.", "False: pedestrians gained 8.3 L2 mAPH (54.4 → 62.7), vehicles 0.4 (66.1 → 66.5)."]
    ], correct: [0, 1, 2],
    explain: "<p>CenterPoint is CenterNet in BEV plus velocity, greedy tracking and a light face-centre second stage; its biggest win over anchors is on small objects.</p>" },
  { id: "sparse", type: "single", diff: 3,
    stem: "<p>Fully sparse detectors (FSD, VoxelNeXt) cannot simply attach a CenterPoint head. Why?</p>",
    options: [
      ["Sparse convolutions cannot output class scores.", "They can; the issue is where the features exist."],
      ["LiDAR sees surfaces, so an object's centre usually has no points; a sparse network computes no feature there, so there is nowhere to put the centre peak.", "Correct: \"center feature missing\". FSD groups points into instances; VoxelNeXt predicts from the nearest occupied voxel."],
      ["Their BEV maps are too coarse to hold Gaussians.", "They avoid forming a dense BEV map at all."],
      ["Centre heatmaps require anchors, which sparse networks lack.", "Centre heatmaps are anchor-free."]
    ], correct: [1],
    explain: "<p>Dense heads fill the empty centre by diffusing features through convolutions; sparse networks keep only occupied sites. That is also what makes their cost scale with points instead of range².</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oe-points", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive how many points the nuScenes LiDAR (HDL-32E, 32 beams over +10.67° to −30.67°, 20 Hz, about 21,700 firings per laser per second, mounted at 1.84 m) puts on a pedestrian 0.6 m wide and 1.7 m tall at 30 m and at 60 m. Then explain what happens beyond 80 m on flat ground, and what you would do about it for a 120 m requirement.",
    model: "<p><b>Spacing.</b> Rows are \\(41.33°/31 = 1.333°\\) apart. Each laser fires every \\(360° \\times 20 / 21{,}700 = 0.332°\\) of azimuth.</p><p><b>30 m.</b> Vertical angle \\(2\\arctan(0.85/30) = 3.25°\\): 2.43 rows. Width \\(0.6/30\\) rad = 1.15°: 3.5 points per row. About 8.5 points on average; an exact ray cast at 30 m gives 6 on 2 rows.</p><p><b>60 m.</b> Both angles halve: 1.22 rows, 1.7 points per row, about 2 points; ray cast 1. Density falls as \\(1/R^2\\).</p><p><b>Beyond 80 m.</b> The beams nearest the horizon are 0° (at 1.84 m height forever, over a 1.7 m head) and −1.33°, which reaches the road at \\(1.84/\\tan 1.33° = 79\\) m. Beyond that, on flat ground, no beam hits anything lower than the sensor: zero points, whatever the formula's average (0.6 rows at 128 m) says.</p><p><b>For 120 m.</b> No network recovers points that were never measured. Options: a LiDAR with dense beams near the horizon or a dedicated long-range unit; radar (range and Doppler, works in fog); a long-range narrow camera (the front camera shows this pedestrian 15 px tall at 128 m); and track objects from where they were first detected. Then evaluate recall per range bin.</p>",
    must: ["Correct row spacing and azimuth step", "Points fall as 1/R² with numbers at both ranges", "The flat-ground cut-off from the shallowest downward beam"],
    nice: ["Distinguishes the formula's average from an exact beam count"],
    senior: ["Turns the result into a sensor decision and a per-range evaluation plan"],
    flags: ["Divides the field by 32 instead of 31", "Claims a better network can detect objects with zero points"],
    follow: ["How does a 10 Hz spin change the count?", "What if the road rises 1% ahead?", "Why do automotive LiDARs bunch beams near the horizon?"] },
  { id: "oe-grids", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare VoxelNet, SECOND, PointPillars and CenterPoint: what each changed, why, and what it cost or bought.",
    model: "<p><b>VoxelNet (2017/18):</b> learned per-voxel features with a small PointNet (VFE), dense 3D convolutions to compress height, a BEV anchor RPN. End to end, but 225 ms per frame, 170 ms in the 3D convolutions over mostly empty voxels; its raw yaw residual treats 0 and π as far apart.</p><p><b>SECOND (2018):</b> same pipeline with sparse and submanifold convolutions, so compute follows occupied voxels: 20 fps (40 fps small). Added the sin(Δθ) loss with a direction classifier and ground-truth sampling, both still standard.</p><p><b>PointPillars (2019):</b> removed the vertical voxel axis: pillars encoded by a simplified PointNet, scattered to a pseudo-image, then only 2D convolutions and an SSD-style head: 62 Hz and easy to deploy. Costs fine vertical detail and small-object resolution (0.16 m pillars).</p><p><b>CenterPoint (2021):</b> kept those backbones but replaced anchors with BEV centre heatmaps, regressing size, height, (sin, cos) yaw and velocity at the peak; tracking by greedy matching with predicted velocity, and a light face-centre second stage. Gains mostly on pedestrians (Waymo L2 mAPH 54.4 → 62.7 against anchors), and velocity for planning. Limit: two objects cannot share a cell, so the cell size (0.6 m in the nuScenes config) bounds crowded small classes.</p>",
    must: ["VoxelNet's dense 3D convs as the bottleneck", "SECOND's sparse convolution and sin loss with direction classifier", "PointPillars' 2D pseudo-image and speed", "CenterPoint's centre heatmaps"],
    nice: ["Quotes timings or ablation numbers with their source"],
    senior: ["Explains the deployment reason PointPillars persisted and the collision limit of centre heads"],
    flags: ["Says PointPillars uses 3D convolutions", "Says CenterPoint is anchor-based"],
    follow: ["Why is a pillar enough on roads?", "What would you change for 200 m range?", "Where does PointRCNN fit?"] },
  { id: "oe-debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A LiDAR detector trained on a fleet with 64-beam sensors mounted at 2.0 m is deployed on a new vehicle with a 32-beam sensor at 1.6 m, in another country. Car AP at IoU 0.7 drops from 78 to 41, pedestrians less. Diagnose and propose fixes.",
    model: "<p><b>Measure before guessing.</b> Break AP down by range bin and by error type: are cars missed (recall) or found but failing IoU 0.7 (localization or size)? Plot predicted against true box sizes and the IoU of matched pairs.</p><p><b>Likely causes.</b> (1) <i>Point statistics:</i> half the rows, a different ring pattern and a lower mount give fewer points per object at each range and a nearer flat-ground cut-off (the shallowest downward beam reaches the road sooner); the model's learned density cues shift. (2) <i>Size prior:</i> another country's cars differ in size; under IoU 0.7 a correct centre with a 3.9 m prior on 4.8 m cars is a miss (IoU about 0.53). Train-in-Germany measured 13.2 → 47.1 moderate AP3D by normalizing sizes. Pedestrians vary less across countries and use IoU 0.5, which fits the smaller drop. (3) <i>Frames and calibration:</i> a wrong extrinsic or a ground-height offset (the mount changed by 0.4 m) shifts every box in z.</p><p><b>Fixes.</b> Check calibration and the ground plane first (cheap). Re-scale training boxes to the target's size statistics; simulate the new sensor by dropping beams and re-projecting to the new mount; fine-tune on a few hundred labelled target frames; use ground-truth sampling with target-domain objects. Re-evaluate per range bin, at nuScenes-style centre distance too, to separate placement from size.</p>",
    must: ["Breaks the drop down by range and error type", "Names beam count and mounting height as distribution shift", "Names the size prior and its effect under IoU 0.7"],
    nice: ["Computes an IoU for a size mismatch", "Proposes beam-dropping simulation"],
    senior: ["Orders the investigation by cost and plans target labels and per-platform validation"],
    flags: ["Jumps to a bigger model", "Ignores calibration and frames"],
    follow: ["How would you simulate 32 beams from 64-beam data?", "What changes if the new sensor has uneven spacing?", "How many target labels would you budget?"] },
  { id: "oe-truck", code: "S", label: "System design", diff: 3,
    prompt: "Design the LiDAR perception for a highway truck that must detect stopped vehicles and pedestrians out to 200 m, at 10 Hz on an automotive GPU.",
    model: "<p><b>Requirement first.</b> At 90 km/h with 0.5 s latency and 4 m/s² braking, stopping takes about 90 m (lesson 16.7); 200 m adds margin and covers higher speeds. Classes: vehicles (large), pedestrians and debris (small, rare).</p><p><b>Sensor.</b> Check points on target at 200 m: an evenly spaced 32-beam unit gives nothing beyond 79 m on flat ground. Use long-range LiDARs with dense beams near the horizon (or a narrow-field unit), mounted high, plus radar for range-rate in spray and fog, and a long-range camera for classification.</p><p><b>Representation.</b> A dense BEV grid to ±200 m at 0.8 m cells is 500 × 500, seven times ±75 m, mostly empty: use a fully sparse backbone (FSD or VoxelNeXt style) whose cost follows points, or a dense near-field grid plus a sparse far-field branch. Vehicles are collision-free under 1.27 m cells; pedestrians on a highway are rare and isolated, so crowds matter less than in a city.</p><p><b>Head and time.</b> Centre or instance-based heads with velocity; multi-sweep input with ego-motion compensation and a time channel; tracking to confirm far detections over several frames before braking. Fusion with radar and camera in BEV for classes LiDAR sees with only a few points.</p><p><b>Data and evaluation.</b> Labels to 200 m (Argoverse 2 style), auto-labelled offboard with full sequences; recall per 25 m bin for each class, false braking rate per hour, latency at the 99th percentile; simulation for rare debris.</p>",
    must: ["Starts from stopping distance and points on target at range", "Rejects a dense grid at 200 m with a number", "Adds radar and/or camera for far, sparse objects"],
    nice: ["Chooses a fully sparse backbone and justifies it", "Uses tracking to confirm far detections"],
    senior: ["Defines per-range-bin metrics and false-braking budget as the acceptance criteria"],
    flags: ["Assumes a 32-beam sensor sees 200 m", "Picks a model before checking the sensor"],
    follow: ["How do you label to 200 m?", "What latency budget for each stage?", "How would you handle a stopped car in a curve?"] },
  { id: "oe-paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through the CenterPoint paper: the problem with anchors it addresses, the design, the evidence, and its limitations.",
    model: "<p><b>Problem.</b> Anchor heads place rotated boxes at each BEV cell and assign by rotated IoU. Small objects get few positives (a 0.2 m offset halves a pedestrian's IoU), turning objects fit neither of two yaw anchors, and more yaws mean more anchors and false positives.</p><p><b>Design.</b> CenterNet in BEV: per-class heatmaps with a Gaussian at each centre (radius max(f(wl), 2) cells), penalty-reduced focal loss; at peaks, L1 regression of sub-cell offset, height, log size, (sin, cos) yaw and velocity from two consecutive BEV maps. Tracking: back-project detections by their velocity, greedy closest matching, keep unmatched tracks for 3 frames. Second stage: features at the centre and four side-face centres, an IoU-guided score and refinement.</p><p><b>Evidence.</b> Validation ablations: on Waymo L2 mAPH pedestrians 54.4 → 62.7 and vehicles 66.1 → 66.5 against anchors (table 5); on nuScenes 52.6/63.0 → 56.4/64.8 mAP/NDS (table 6). Test: 58.0 mAP / 65.5 NDS on nuScenes, 71.8 / 66.4 vehicle/pedestrian L2 mAPH on Waymo; tracking 63.8 AMOTA for about 1 ms; second stage +1.8/+2.6 for about 6 ms.</p><p><b>Limits.</b> Two same-class centres in one cell share a peak (0.6 m cells in the nuScenes config: crowds collide); the dense BEV grid grows with range² (fully sparse successors fix both cost and the empty-centre problem); greedy tracking swaps identities at sudden manoeuvres; the public code's radius function is the CenterNet copy with its quirk, so every common class gets the minimum radius.</p>",
    must: ["Anchor problems with small and rotated objects", "Heatmap plus regression targets including velocity", "Ablation numbers showing gains mostly on pedestrians"],
    nice: ["Explains greedy tracking with back-projection", "Explains the face-centre second stage"],
    senior: ["Names the collision limit and range² cost as the structural limits and what followed (VoxelNeXt, FSD)"],
    flags: ["Calls CenterPoint anchor-based", "Claims a Kalman filter is used"],
    follow: ["How would you choose the cell size for a crowded city?", "Why is the velocity head trained at the current centre?", "What does the second stage fix that the first cannot?"] }
];

Course.lesson({
  id: "m15-l06",
  setup() {
    const W = [["#ld6Pot", Pot], ["#ld6Iou", Iou], ["#ld6Nds", Nds], ["#ld6Ang", Ang], ["#ld6Grd", Grd]].filter(([id]) => $(id));
    W.forEach(([, w]) => w.init());
    Course.onTheme(() => W.forEach(([, w]) => w.render()));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
