/* Lesson 16.7 · More domain case studies */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* ===== formulas BEGIN (pure functions, also run in Node by the checks) ===== */
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const sig = (n, d) => Number(n.toPrecision(d || 3)).toLocaleString("en-US", { maximumSignificantDigits: d || 3 });
const money = (n) => "$" + (n >= 100 ? comma(n) : n >= 0.01 || n === 0 ? f2(n) : sig(n, 2));
const DEG = Math.PI / 180;
const HOURS_MONTH = 730;
const DAYS_MONTH = 365 / 12;

/* M1: stopping distance and pixels on target (pinhole camera) */
function range(p) {
  const r = {};
  r.v = p.kmh / 3.6;                                   /* m/s */
  r.react = r.v * p.lat;                               /* travelled before braking starts */
  r.brake = r.v * r.v / (2 * p.dec);
  r.stop = r.react + r.brake;
  r.need = r.stop + p.margin;                          /* range at which the object must be detected */
  r.f = (p.W / 2) / Math.tan(p.hfov / 2 * DEG);        /* focal length in pixels */
  r.px = r.f * p.H / r.need;                           /* object height in pixels at that range */
  r.maxR = r.f * p.H / p.minPx;                        /* farthest range with at least minPx */
  r.fNeed = p.minPx * r.need / p.H;
  r.hfovNeed = 2 * Math.atan((p.W / 2) / r.fNeed) / DEG;
  r.ang = 2 * Math.atan(p.H / 2 / r.need) / DEG;       /* angle the object subtends, degrees */
  r.beams = r.ang / p.lidar;                           /* LiDAR rows on the object, rows evenly spaced */
  r.time = r.need / r.v;                               /* seconds of warning at that range */
  return r;
}

/* M2: tiles with overlap, compute per revisit, waiting for a clear view */
function tiling(p) {
  const r = {};
  r.side = Math.sqrt(p.area) * 1000 / p.gsd;           /* pixels along one side of a square region */
  r.px = r.side * r.side;
  r.stride = p.tile - p.ov;
  r.perSide = Math.max(1, Math.ceil((r.side - p.ov) / r.stride));
  r.tiles = r.perSide * r.perSide;
  r.overhead = r.tiles * p.tile * p.tile / r.px - 1;   /* extra pixels processed because of overlap */
  r.gbDate = r.px * p.bands * p.bytes / 1e9;           /* one acquisition date */
  r.gpuH = r.tiles * p.ms / 1000 / 3600;               /* one pair of dates through the model */
  r.cost = r.gpuH * p.price;
  r.img = p.area * p.imgPrice;                          /* imagery for one date */
  r.perYear = 365 / p.revisit;
  r.costYear = r.cost * r.perYear;
  r.waitDays = p.revisit / p.clear;                    /* mean time to the first clear pass (geometric) */
  r.passes = Math.floor(p.window / p.revisit);
  r.pNone = Math.pow(1 - p.clear, r.passes);           /* no clear pass inside the window */
  return r;
}

/* M3: a detector every k frames (or only on loss) with a tracker on every frame */
function frames(p) {
  const r = {};
  r.budget = 1000 / p.fps;
  r.T = p.track * p.thr; r.D = p.det * p.thr;          /* thermal slow-down on the model stages */
  r.detPerFrame = p.mode === 1 ? p.loss : 1 / p.k;
  r.avg = p.other + r.T + r.D * r.detPerFrame;         /* mean ms of work per frame */
  r.worst = p.other + r.T + r.D;                       /* a frame that also runs the detector */
  r.headroom = r.budget - r.avg;
  r.drops = r.worst > r.budget ? p.fps * r.detPerFrame : 0;   /* frames per second that miss the display */
  r.mJ = p.watts * (r.T + r.D * r.detPerFrame);        /* W × ms = mJ per frame, model stages only */
  r.mW = r.mJ * p.fps;                                 /* mJ per frame × frames per second = mW */
  r.pctHour = r.mW / 1000 / p.wh * 100;                /* battery share per hour, model stages only */
  r.newDelay = p.mode === 1 ? Infinity : (p.k - 1) / 2 * r.budget;   /* mean wait for a new object, ms */
  const m = Math.ceil(p.late / r.budget - 1e-9);
  r.pLate = p.mode === 1 ? 1 : Math.max(0, (p.k - m) / p.k);         /* waits at least `late` ms */
  r.gapFrames = p.mode === 1 ? 1 : (p.k + 1) / 2;      /* frames without a track after a loss */
  r.lostShare = Math.min(1, p.loss * r.gapFrames);
  return r;
}

/* M4: cost per generated image, own GPUs against a hosted API */
function gen(p) {
  const r = {};
  r.sec = p.t0 + p.steps * p.ts * (p.cfg ? 2 : 1) + p.extra;   /* GPU-seconds per image */
  r.perReqImgs = p.cand / p.acc;                       /* generations per request: some fail the filters */
  r.imgDay = p.req * r.perReqImgs;
  r.imgMonth = r.imgDay * DAYS_MONTH;
  r.peak = r.imgDay / 86400 * p.peak;                  /* images per second at peak */
  r.gpus = Math.max(1, Math.ceil(r.peak * r.sec / p.u));
  r.ownMonth = r.gpus * p.price * HOURS_MONTH;         /* always on, sized for the peak */
  r.ownImg = r.ownMonth / r.imgMonth;
  r.apiMonth = r.imgMonth * p.api;
  r.ownReq = r.ownImg * r.perReqImgs;
  r.apiReq = p.api * r.perReqImgs;
  r.latency = r.sec * r.perReqImgs;                    /* a request's generations one after another on one GPU */
  return r;
}
function crossover(p) {                                /* smallest requests/day where own GPUs cost less */
  const own = (q) => gen(Object.assign({}, p, { req: q }));
  let lo = 1, hi = 1;
  while (hi < 1e9 && !(own(hi).ownMonth < own(hi).apiMonth)) { lo = hi; hi *= 2; }
  if (hi >= 1e9) return null;
  for (let i = 0; i < 60 && hi - lo > 1; i++) { const m = Math.floor((lo + hi) / 2); if (own(m).ownMonth < own(m).apiMonth) hi = m; else lo = m; }
  return hi;
}

/* M5: every independent layer misses, against conditions that hit several layers at once */
function missProb(conds) {
  const total = conds.reduce((s, c) => s + c.share * c.p.reduce((a, b) => a * b, 1), 0);
  const n = conds[0].p.length, marg = [];
  for (let i = 0; i < n; i++) marg.push(conds.reduce((s, c) => s + c.share * c.p[i], 0));
  return { total, marg, naive: marg.reduce((a, b) => a * b, 1) };
}
function milesToShow(rate, conf) { return -Math.log(1 - (conf || 0.95)) / rate; }   /* zero events (rule of three) */
/* ===== formulas END ===== */

const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const pos = (id, def) => { const v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : def; };
const nonneg = (id) => { const v = parseFloat($(id).value); return isFinite(v) && v >= 0 ? v : 0; };
const ms1 = (x) => (Math.abs(x) < 1 ? f2(x) : f1(x)) + " ms";

/* ================= perception range calculator ================= */
const RNG_PRESETS = [
  { kmh: 7.2, lat: 0.3, dec: 2, margin: 0.5, note: "A warehouse or sidewalk robot at 2 m/s: 0.3 s from photons to brakes and 2 m/s² of braking (both assumptions), half a metre of margin." },
  { kmh: 50, lat: 0.5, dec: 6.5, margin: 10, note: "A car in town at 50 km/h. 0.5 s from photons to brakes (perception, planning and actuation) and 6.5 m/s² of braking are assumptions; a dry road allows more, a wet one less. 10 m of margin." },
  { kmh: 90, lat: 0.5, dec: 4, margin: 10, note: "A loaded truck at 90 km/h. Trucks brake more gently: 4 m/s² is an assumption. Same 0.5 s and 10 m." },
  { kmh: 130, lat: 0.5, dec: 6.5, margin: 10, note: "A car on a motorway at 130 km/h, with the town preset's assumptions: 0.5 s, 6.5 m/s², 10 m." }
];
const Range = {
  init() {
    segInit("cs7RgPre", 3, v => { this.load(v); this.render(); });
    ["cs7RgV", "cs7RgL", "cs7RgD", "cs7RgM", "cs7RgW", "cs7RgF", "cs7RgH", "cs7RgPx", "cs7RgLi"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.load(3); this.render();
  },
  load(i) {
    const p = RNG_PRESETS[i];
    $("#cs7RgV").value = p.kmh; $("#cs7RgL").value = p.lat; $("#cs7RgD").value = p.dec; $("#cs7RgM").value = p.margin;
    $("#cs7RgNote").textContent = p.note;
  },
  params() {
    return { kmh: pos("#cs7RgV", 50), lat: nonneg("#cs7RgL"), dec: pos("#cs7RgD", 6.5), margin: nonneg("#cs7RgM"),
      W: pos("#cs7RgW", 1920), hfov: Math.min(170, pos("#cs7RgF", 60)), H: pos("#cs7RgH", 1.7), minPx: pos("#cs7RgPx", 30), lidar: pos("#cs7RgLi", 1.29) };
  },
  render() {
    const p = this.params(), r = range(p);
    $("#cs7RgFo").textContent = Math.round(p.hfov) + "°";
    const ok = r.px >= p.minPx;
    $("#cs7RgRes").innerHTML = resHTML([
      ["Stopping distance", f1(r.stop) + " m", f1(r.react) + " m before braking + " + f1(r.brake) + " m braking"],
      ["Must detect by", f1(r.need) + " m", "with the margin; " + f1(r.time) + " s of warning at this speed"],
      ["Focal length", comma(r.f) + " px", comma(p.W) + " px over " + Math.round(p.hfov) + "°"],
      ["Object at that range", f1(r.px) + " px tall", ok ? "at least the " + sig(p.minPx, 3) + " px you need" : "below the " + sig(p.minPx, 3) + " px you need"],
      ["Reliable up to", f1(r.maxR) + " m", "where the object is " + sig(p.minPx, 3) + " px tall"],
      ["Widest lens that works", f1(r.hfovNeed) + "°", (r.hfovNeed >= p.hfov ? "this " + Math.round(p.hfov) + "° lens is enough" : "narrower than this " + Math.round(p.hfov) + "° lens") + " for " + sig(p.minPx, 3) + " px at " + f1(r.need) + " m"],
      ["LiDAR rows on it", f2(r.beams), "at " + sig(p.lidar, 3) + "° between rows"]
    ]);
    $("#cs7RgOut").textContent = ok
      ? `The camera resolves the object at ${f1(r.need)} m with ${f1(r.px)} px. Check the detector's recall at that height, by range bin, at night and in rain.`
      : `At ${f1(r.need)} m the object is only ${f1(r.px)} px tall: this camera is reliable to ${f1(r.maxR)} m. Narrow the lens to ${f1(r.hfovNeed)}° (a second, long-range camera) or add a sensor that ranges directly.`;
    this.plot(p, r);
  },
  plot(p, r) {
    const svg = $("#cs7RgPlot"); if (!svg) return; clear(svg);
    const mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), good = css("--good"), line = css("--line");
    const x0 = 46, x1 = 346, y0 = 176, y1 = 14;
    const dmax = Math.max(20, Math.ceil(r.need * 1.6 / 10) * 10);
    const ymax = Math.max(p.minPx * 3, r.f * p.H / Math.max(dmax * 0.15, 0.5));
    const pxAt = d => r.f * p.H / d;
    const ytop = Math.min(ymax, Math.max(p.minPx * 4, pxAt(dmax * 0.25)));
    const X = d => x0 + d / dmax * (x1 - x0), Y = v => y0 - Math.min(v, ytop) / ytop * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    for (let i = 0; i <= 4; i++) { const d = dmax * i / 4; txt(svg, { x: X(d), y: y0 + 14, "text-anchor": "middle", "font-size": 11 }, sig(d, 3), `fill:${mut}`); }
    txt(svg, { x: (x0 + x1) / 2, y: 206, "text-anchor": "middle", "font-size": 11 }, "range (m)", `fill:${mut}`);
    [0, 0.5, 1].forEach(f => txt(svg, { x: x0 - 4, y: Y(f * ytop) + 4, "text-anchor": "end", "font-size": 10.5 }, sig(f * ytop, 2), `fill:${mut}`));
    txt(svg, { x: x0 + 4, y: y1 - 2, "font-size": 10.5 }, "object height (px)", `fill:${mut}`);
    const pts = []; for (let d = dmax * 0.02; d <= dmax; d += dmax / 150) pts.push(`${X(d).toFixed(1)},${Y(pxAt(d)).toFixed(1)}`);
    svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: acc, "stroke-width": 2.4 }, svg);
    svgEl("line", { x1: x0, y1: Y(p.minPx), x2: x1, y2: Y(p.minPx), stroke: bad, "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: x1 - 2, y: Y(p.minPx) - 4, "text-anchor": "end", "font-size": 11 }, "needed", `fill:${bad}`);
    svgEl("line", { x1: X(r.need), y1: y1, x2: X(r.need), y2: y0, stroke: good, "stroke-dasharray": "3 3", "stroke-width": 1.4 }, svg);
    txt(svg, { x: X(r.need) + 4, y: y1 + 22, "font-size": 11 }, "must detect", `fill:${good}`);
    svgEl("circle", { cx: X(r.need), cy: Y(r.px), r: 4, fill: r.px >= p.minPx ? good : bad }, svg);
  }
};

/* ================= tiling and revisit planner ================= */
const TILE_PRESETS = [
  { area: 100000, gsd: 10, bands: 4, bytes: 2, revisit: 5, clear: 0.33, window: 30, imgPrice: 0,
    note: "A 100,000 km² region from Sentinel-2's four 10 m bands, stored as 16-bit integers (lesson 0.1); revisit 5 days at the equator with two satellites (ESA). Clear share 0.33: the 67% average cloud cover NASA reports, used as a stand-in for your region's chance of a clear pass. Copernicus data are free." },
  { area: 10000, gsd: 0.5, bands: 4, bytes: 2, revisit: 1, clear: 0.33, window: 30, imgPrice: 0,
    note: "New buildings across a 10,000 km² metropolitan region at 0.5 m (LEVIR-CD's resolution), four bands, 16-bit. One acquisition a day is an assumption for a tasked commercial constellation. Commercial imagery is sold per km² by quote: enter yours." },
  { area: 5000, gsd: 0.5, bands: 3, bytes: 1, revisit: 1, clear: 0.33, window: 3, imgPrice: 0,
    note: "Damage after a disaster: 5,000 km² at 0.5 m (xBD's imagery is below 0.8 m), 8-bit RGB, one tasked pass a day (an assumption), and an answer needed within 3 days." }
];
const Tile = {
  init() {
    segInit("cs7TlPre", 0, v => { this.load(v); this.render(); });
    ["cs7TlA", "cs7TlG", "cs7TlT", "cs7TlO", "cs7TlB", "cs7TlBy", "cs7TlMs", "cs7TlPr", "cs7TlR", "cs7TlC", "cs7TlW", "cs7TlIp"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.load(0); this.render();
  },
  load(i) {
    const p = TILE_PRESETS[i];
    $("#cs7TlA").value = p.area; $("#cs7TlG").value = p.gsd; $("#cs7TlB").value = p.bands; $("#cs7TlBy").value = p.bytes;
    $("#cs7TlR").value = p.revisit; $("#cs7TlC").value = p.clear; $("#cs7TlW").value = p.window; $("#cs7TlIp").value = p.imgPrice;
    $("#cs7TlNote").textContent = p.note;
  },
  params() {
    const tile = Math.max(16, Math.round(pos("#cs7TlT", 512)));
    return { area: pos("#cs7TlA", 1000), gsd: pos("#cs7TlG", 10), tile, ov: Math.min(tile - 1, Math.round(nonneg("#cs7TlO"))),
      bands: Math.max(1, Math.round(pos("#cs7TlB", 4))), bytes: pos("#cs7TlBy", 2), ms: pos("#cs7TlMs", 20), price: nonneg("#cs7TlPr"),
      revisit: pos("#cs7TlR", 5), clear: Math.min(1, Math.max(0.01, +$("#cs7TlC").value)), window: pos("#cs7TlW", 30), imgPrice: nonneg("#cs7TlIp") };
  },
  render() {
    const p = this.params(), r = tiling(p);
    $("#cs7TlCo").textContent = Math.round(p.clear * 100) + "%";
    $("#cs7TlRes").innerHTML = resHTML([
      ["Pixels per date", sig(r.px, 3), comma(r.side) + " px on a side (square region)"],
      ["Tiles per date", comma(r.tiles), comma(r.perSide) + " × " + comma(r.perSide) + ", stride " + r.stride + " px; overlap adds " + Math.round(r.overhead * 100) + "%"],
      ["Data per date", r.gbDate >= 1000 ? f1(r.gbDate / 1000) + " TB" : sig(r.gbDate, 3) + " GB", p.bands + " band" + (p.bands > 1 ? "s" : "") + " × " + sig(p.bytes, 2) + (p.bytes === 1 ? " byte" : " bytes") + " per value"],
      ["Model, one pair of dates", sig(r.gpuH, 3) + " GPU-h", money(r.cost) + " at " + money(p.price) + " per GPU-hour"],
      ["Imagery, one date", p.imgPrice > 0 ? money(r.img) : "free or not entered", p.imgPrice > 0 ? money(p.imgPrice) + " per km² × " + comma(p.area) + " km²" : "enter your quote per km²"],
      ["Mean wait for a clear pass", f1(r.waitDays) + " days", "revisit " + sig(p.revisit, 3) + " d ÷ clear share " + Math.round(p.clear * 100) + "%"],
      ["No clear pass in " + sig(p.window, 3) + " days", f1(r.pNone * 100) + "%", r.passes + " pass" + (r.passes === 1 ? "" : "es") + " in the window, clouds independent between passes"]
    ]);
    const cheap = r.cost < 100 && (p.imgPrice === 0 || r.img > r.cost * 10);
    let msg = cheap ? `The model costs ${money(r.cost)} per revisit: compute is not the constraint. ` : `The model costs ${money(r.cost)} per revisit: worth measuring the GPU-ms per tile. `;
    msg += r.pNone > 0.2 ? `But ${f1(r.pNone * 100)}% of the time no clear optical pass arrives in ${sig(p.window, 3)} days: plan radar (which sees through cloud) or a longer window.` : `Clouds leave ${f1(r.pNone * 100)}% of windows without a clear pass; mosaic the clear pixels of several passes.`;
    $("#cs7TlOut").textContent = msg;
    this.plot(p);
  },
  plot(p) {
    const svg = $("#cs7TlPlot"); if (!svg) return; clear(svg);
    const mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), line = css("--line");
    const x0 = 46, x1 = 346, y0 = 156, y1 = 14;
    const dmax = Math.max(p.window * 2, p.revisit * 4);
    const X = d => x0 + d / dmax * (x1 - x0), Y = v => y0 - v * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    for (let i = 0; i <= 4; i++) { const d = dmax * i / 4; txt(svg, { x: X(d), y: y0 + 14, "text-anchor": "middle", "font-size": 11 }, sig(d, 3), `fill:${mut}`); }
    txt(svg, { x: (x0 + x1) / 2, y: 186, "text-anchor": "middle", "font-size": 11 }, "days since the event", `fill:${mut}`);
    [0, 0.5, 1].forEach(f => txt(svg, { x: x0 - 4, y: Y(f) + 4, "text-anchor": "end", "font-size": 10.5 }, Math.round(f * 100) + "%", `fill:${mut}`));
    txt(svg, { x: x0 + 4, y: y1 - 2, "font-size": 10.5 }, "chance of a clear view so far", `fill:${mut}`);
    const pts = []; let prevY = Y(0);
    pts.push(`${X(0)},${prevY}`);
    for (let n = 1; n * p.revisit <= dmax; n++) {
      const d = n * p.revisit, y = Y(1 - Math.pow(1 - p.clear, n));
      pts.push(`${X(d).toFixed(1)},${prevY.toFixed(1)}`, `${X(d).toFixed(1)},${y.toFixed(1)}`); prevY = y;
    }
    pts.push(`${X(dmax).toFixed(1)},${prevY.toFixed(1)}`);
    svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    svgEl("line", { x1: X(p.window), y1: y1, x2: X(p.window), y2: y0, stroke: bad, "stroke-dasharray": "4 3", "stroke-width": 1.4 }, svg);
    txt(svg, { x: X(p.window) + 4, y: y0 - 8, "font-size": 11 }, "deadline", `fill:${bad}`);
  }
};

/* ================= AR frame-budget planner ================= */
const FR_DEVICES = [
  { track: 5.3, note: "Hand landmark model \"Full\" (1.98 M parameters): 5.3 ms on an iPhone 11 (MediaPipe Hands paper, table 3)." },
  { track: 11.1, note: "The same model: 11.1 ms on a Samsung S20 (MediaPipe Hands paper, table 3)." },
  { track: 16.1, note: "The same model: 16.1 ms on a Pixel 3 (MediaPipe Hands paper, table 3), a phone of 2018 that a five-year support window may still include." }
];
const Frames = {
  fps: 30, mode: 0,
  init() {
    segInit("cs7FrDev", 0, v => { $("#cs7FrT").value = FR_DEVICES[v].track; $("#cs7FrNote").textContent = FR_DEVICES[v].note; this.render(); });
    segInit("cs7FrFps", 0, v => { this.fps = v === 0 ? 30 : 60; this.render(); });
    segInit("cs7FrMode", 0, v => { this.mode = v; this.render(); });
    ["cs7FrT", "cs7FrD", "cs7FrO", "cs7FrK", "cs7FrW", "cs7FrTh", "cs7FrLo", "cs7FrBat"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    $("#cs7FrNote").textContent = FR_DEVICES[0].note;
    this.render();
  },
  params() {
    return { fps: this.fps, mode: this.mode, track: nonneg("#cs7FrT"), det: nonneg("#cs7FrD"), other: nonneg("#cs7FrO"),
      k: Math.max(1, Math.round(+$("#cs7FrK").value)), watts: nonneg("#cs7FrW"), thr: +$("#cs7FrTh").value,
      loss: Math.min(1, nonneg("#cs7FrLo")), wh: pos("#cs7FrBat", 13), late: 100 };
  },
  render() {
    const p = this.params(), r = frames(p);
    $("#cs7FrKo").textContent = p.k; $("#cs7FrTho").textContent = p.thr.toFixed(2) + "×";
    $("#cs7FrK").disabled = p.mode === 1;
    $("#cs7FrRes").innerHTML = resHTML([
      ["Frame budget", ms1(r.budget), p.fps + " fps"],
      ["Mean work per frame", ms1(r.avg), "headroom " + (r.headroom >= 0 ? ms1(r.headroom) : "−" + ms1(-r.headroom))],
      ["Frame that also detects", ms1(r.worst), r.worst > r.budget ? "over budget: " + sig(r.drops, 3) + " dropped frames a second unless the detector runs in parallel" : "fits the budget"],
      ["Model energy", f1(r.mJ) + " mJ/frame", comma(r.mW) + " mW, " + f1(r.pctHour) + "% of a " + sig(p.wh, 3) + " Wh battery per hour"],
      ["New object noticed after", p.mode === 1 ? "not until tracking is lost" : ms1(r.newDelay) + " on average", p.mode === 1 ? "no detector runs while the first object is tracked" : f1(r.pLate * 100) + "% wait 100 ms or more"],
      ["Frames without a track", f2(r.lostShare * 100) + "%", "loss rate " + sig(p.loss, 2) + " per frame × " + f1(r.gapFrames) + " frames to recover"]
    ]);
    let msg;
    if (r.avg > r.budget) msg = `The mean work (${ms1(r.avg)}) exceeds the ${ms1(r.budget)} budget: lower the frame rate on this device tier, use a smaller model, or skip work on alternate frames.`;
    else if (r.worst > r.budget) msg = `The mean fits, but detection frames take ${ms1(r.worst)} against ${ms1(r.budget)}: run the detector asynchronously (on another core or accelerator, over several frames) or use a smaller detector.`;
    else msg = `Every frame fits with ${ms1(r.budget - r.worst)} to spare on detection frames. Check the throttled case: set the slow-down to 1.5×.`;
    $("#cs7FrOut").textContent = msg;
    this.plot(p, r);
  },
  plot(p, r) {
    const svg = $("#cs7FrPlot"); if (!svg) return; clear(svg);
    const mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), line = css("--line"), warn = css("--hot");
    const n = 12, x0 = 40, x1 = 350, y0 = 150, y1 = 14;
    const ymax = Math.max(r.budget, r.worst) * 1.15;
    const Y = v => y0 - v / ymax * (y0 - y1), bw = (x1 - x0) / n;
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    [0, 0.5, 1].forEach(f => txt(svg, { x: x0 - 4, y: Y(f * ymax) + 4, "text-anchor": "end", "font-size": 10.5 }, sig(f * ymax, 2), `fill:${mut}`));
    txt(svg, { x: x0, y: y1 - 2, "font-size": 10.5 }, "ms per frame", `fill:${mut}`);
    for (let i = 0; i < n; i++) {
      const det = p.mode === 0 ? i % p.k === 0 : i === 0;
      const x = x0 + i * bw + 2, w = bw - 4;
      let y = y0;
      const seg = (v, col) => { const h = v / ymax * (y0 - y1); svgEl("rect", { x, y: y - h, width: w, height: h, fill: col }, svg); y -= h; };
      seg(p.other, line); seg(r.T, acc); if (det) seg(r.D, warn);
      txt(svg, { x: x + w / 2, y: y0 + 13, "text-anchor": "middle", "font-size": 10 }, String(i + 1), `fill:${mut}`);
    }
    svgEl("line", { x1: x0, y1: Y(r.budget), x2: x1, y2: Y(r.budget), stroke: bad, "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: x1, y: Y(r.budget) - 4, "text-anchor": "end", "font-size": 11 }, "budget", `fill:${bad}`);
    txt(svg, { x: x0, y: 182, "font-size": 11 }, "other", `fill:${mut}`);
    txt(svg, { x: x0 + 46, y: 182, "font-size": 11 }, "tracker", `fill:${acc}`);
    txt(svg, { x: x0 + 104, y: 182, "font-size": 11 }, "detector", `fill:${warn}`);
    txt(svg, { x: x1, y: 182, "text-anchor": "end", "font-size": 11 }, "frame number", `fill:${mut}`);
  }
};

/* ================= cost-per-generation planner ================= */
const DPM_TS = (0.88 - 0.34) / 17, DPM_T0 = 0.34 - 8 * DPM_TS;   /* fitted to the ADD paper's table 2: 25 steps 0.88 s, 8 steps 0.34 s */
const GEN_PRESETS = [
  { mode: 0, steps: 25, ts: DPM_TS, t0: DPM_T0, api: 0.02, note: "Stable Diffusion 1.5 at 512 × 512 with DPM-Solver, 25 steps: 0.88 s (ADD paper, table 2). Per step and fixed time are fitted to its 25- and 8-step times (0.88 s and 0.34 s)." },
  { mode: 0, steps: 1, ts: 0.04, t0: 0.05, api: 0.02, note: "A step-distilled model at 512 × 512: progressive distillation's 1, 2 and 4 steps take 0.09, 0.13 and 0.21 s in the same table, so 0.04 s per step plus 0.05 s. ADD-M's single step also takes 0.09 s." },
  { mode: 1, steps: 25, ts: DPM_TS, t0: DPM_T0, api: 0.02, note: "Imagen 4 Fast on the Gemini API: $0.02 per image (paid tier, read December 2026). Standard is $0.04, Ultra $0.06; Gemini 2.5 Flash Image $0.039 per 1024 × 1024 image." }
];
const Gen = {
  mode: 0,
  init() {
    this.setMode = segInit("cs7GnMode", 0, v => { this.mode = v; this.render(); });
    segInit("cs7GnPre", 0, v => { this.load(v); this.render(); });
    ["cs7GnS", "cs7GnTs", "cs7GnT0", "cs7GnX", "cs7GnPr", "cs7GnU", "cs7GnC", "cs7GnA", "cs7GnR", "cs7GnPk", "cs7GnApi"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    $("#cs7GnCfg").addEventListener("change", () => this.render());
    this.load(0); this.render();
  },
  load(i) {
    const p = GEN_PRESETS[i];
    $("#cs7GnS").value = p.steps; $("#cs7GnTs").value = +p.ts.toFixed(4); $("#cs7GnT0").value = +p.t0.toFixed(4); $("#cs7GnApi").value = p.api;
    this.mode = p.mode; this.setMode(p.mode);
    $("#cs7GnNote").textContent = p.note;
  },
  params() {
    return { mode: this.mode, steps: Math.max(1, Math.round(pos("#cs7GnS", 25))), ts: nonneg("#cs7GnTs"), t0: nonneg("#cs7GnT0"), cfg: $("#cs7GnCfg").checked,
      extra: nonneg("#cs7GnX"), price: nonneg("#cs7GnPr"), u: Math.min(0.95, Math.max(0.1, +$("#cs7GnU").value)),
      cand: Math.max(1, Math.round(pos("#cs7GnC", 4))), acc: Math.min(1, Math.max(0.05, +$("#cs7GnA").value)),
      req: pos("#cs7GnR", 100000), peak: Math.max(1, pos("#cs7GnPk", 3)), api: nonneg("#cs7GnApi") };
  },
  render() {
    const p = this.params(), r = gen(p), x = crossover(p);
    $("#cs7GnUo").textContent = Math.round(p.u * 100) + "%";
    $("#cs7GnAo").textContent = Math.round(p.acc * 100) + "%";
    const own = this.mode === 0;
    $("#cs7GnRes").innerHTML = resHTML([
      ["GPU time per image", f2(r.sec) + " s", p.steps + " step" + (p.steps > 1 ? "s" : "") + " × " + sig(p.ts * (p.cfg ? 2 : 1), 3) + " s + " + sig(p.t0 + p.extra, 3) + " s"],
      ["Generations per request", f2(r.perReqImgs), p.cand + " options ÷ " + Math.round(p.acc * 100) + "% that pass the filters"],
      ["Images a month", sig(r.imgMonth / 1e6, 3) + " M", sig(r.peak, 3) + " per second at peak"],
      own ? ["Own GPUs", money(r.ownMonth) + "/month", r.gpus + " GPU" + (r.gpus > 1 ? "s" : "") + " sized for the peak; " + money(r.ownImg) + " per image"]
          : ["Hosted API", money(r.apiMonth) + "/month", money(p.api) + " per image"],
      own ? ["Hosted API instead", money(r.apiMonth) + "/month", money(p.api) + " per image"]
          : ["Own GPUs instead", money(r.ownMonth) + "/month", r.gpus + " GPU" + (r.gpus > 1 ? "s" : "") + "; " + money(r.ownImg) + " per image"],
      ["Per request", money(own ? r.ownReq : r.apiReq), "cost of all generations behind one seller's options"],
      ["Latency, one request", f1(r.latency) + " s", "generations one after another on one GPU (" + f2(r.sec) + " s each)"]
    ]);
    $("#cs7GnOut").textContent = x === null ? "At these prices own GPUs never cost less than the API." :
      `Own GPUs cost less from about ${comma(x)} requests a day; ${p.req >= x ? "you are above it" : "you are below it, so the API is cheaper"}. The comparison holds only if both produce images your sellers accept equally often.`;
    this.plot(p, x);
  },
  plot(p, x) {
    const svg = $("#cs7GnPlot"); if (!svg) return; clear(svg);
    const mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), line = css("--line"), ink = css("--ink");
    const x0 = 52, x1 = 346, y0 = 166, y1 = 14, lr0 = 2, lr1 = 7;
    const qs = []; for (let l = lr0; l <= lr1 + 1e-9; l += 0.02) qs.push(Math.pow(10, l));
    const rs = qs.map(q => gen(Object.assign({}, p, { req: q })));
    const vals = rs.flatMap(r => [r.ownMonth, r.apiMonth]).filter(v => v > 0);
    const ly0 = Math.floor(Math.log10(Math.min(...vals))), ly1 = Math.ceil(Math.log10(Math.max(...vals)));
    const X = q => x0 + (Math.log10(q) - lr0) / (lr1 - lr0) * (x1 - x0);
    const Y = v => y0 - (Math.log10(Math.max(v, Math.pow(10, ly0))) - ly0) / Math.max(1, ly1 - ly0) * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    for (let e = lr0; e <= lr1; e++) txt(svg, { x: X(Math.pow(10, e)), y: y0 + 14, "text-anchor": "middle", "font-size": 10.5 }, e < 3 ? String(Math.pow(10, e)) : e < 6 ? Math.pow(10, e - 3) + "k" : Math.pow(10, e - 6) + "M", `fill:${mut}`);
    txt(svg, { x: (x0 + x1) / 2, y: 196, "text-anchor": "middle", "font-size": 11 }, "requests per day", `fill:${mut}`);
    const step = Math.max(1, Math.ceil((ly1 - ly0) / 4));
    for (let e = ly0; e <= ly1; e += step) txt(svg, { x: x0 - 4, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end", "font-size": 10.5 }, "$" + (e >= 6 ? Math.pow(10, e - 6) + "M" : e >= 3 ? Math.pow(10, e - 3) + "k" : String(Math.pow(10, e))), `fill:${mut}`);
    txt(svg, { x: x0 + 4, y: y1 - 2, "font-size": 10.5 }, "cost per month", `fill:${mut}`);
    const path = (key, col, w) => svgEl("polyline", { points: rs.map((r, i) => `${X(qs[i]).toFixed(1)},${Y(r[key]).toFixed(1)}`).join(" "), fill: "none", stroke: col, "stroke-width": w }, svg);
    path("ownMonth", acc, 2.2); path("apiMonth", bad, 2.2);
    txt(svg, { x: x0 + 8, y: y1 + 12, "font-size": 11 }, "own GPUs", `fill:${acc}`);
    txt(svg, { x: x0 + 80, y: y1 + 12, "font-size": 11 }, "hosted API", `fill:${bad}`);
    if (x !== null && x >= Math.pow(10, lr0) && x <= Math.pow(10, lr1)) svgEl("line", { x1: X(x), y1: y1, x2: X(x), y2: y0, stroke: mut, "stroke-dasharray": "3 3" }, svg);
    if (p.req >= Math.pow(10, lr0) && p.req <= Math.pow(10, lr1)) { const r = gen(p); svgEl("circle", { cx: X(p.req), cy: Y(p.mode === 0 ? r.ownMonth : r.apiMonth), r: 4, fill: ink }, svg); }
  }
};

/* ================= case step-through with pushback ================= */
const STEPS = ["Requirements", "Data and labels", "Model", "Evaluation", "Deployment", "Monitoring", "Failure modes", "What a senior adds", "Pushback"];
const CASES = [
  { name: "Driving", rows: [
    ["A highway assistant that must stop for a pedestrian or a stopped object in its lane at up to 130 km/h, day and night, in rain; the operational design domain written down first.", "118.4 m to stop at 130 km/h (0.5 s, 6.5 m/s²); detect by 128.4 m (M1).", "\"Detect everything around the car\" with no range or speed."],
    ["Fleet drives, labelled in 3D on LiDAR (nuScenes: 1,000 scenes of 20 s, 1.4 M boxes, 23 classes); rare cases mined by triggers (disagreement between sensors, hard braking); split by drive and by city.", "Range bins up to the 128 m requirement, not only the 50 m where most labels sit.", "Random frame split: neighbouring frames of one drive in train and test."],
    ["Multi-camera bird's-eye-view detection (lesson 15.7) and LiDAR detection (15.6), fused, with a long-range narrow camera and radar; tracking over time (14.4).", "A 1920 px, 60° camera shows a 1.7 m pedestrian at 22 px at 128 m; 46° or narrower gives 30 px.", "One wide camera because \"the model will learn\"."],
    ["Recall and precision per range bin, class, light and weather; then closed-loop tests in simulation and on track for the scenarios the safety case names.", "nuScenes matches by centre distance (0.5, 1, 2 and 4 m), not IoU.", "One mAP over all ranges."],
    ["On the vehicle, fixed compute and a deterministic latency budget; new models first in shadow mode on the fleet; staged updates with rollback (lesson 16.5).", "The 0.5 s from photons to brakes includes perception: its p99, not its mean.", "Update the whole fleet at once."],
    ["Triggers on the fleet (sensor disagreement, late detections, driver takeovers) send clips back; sensor health (dirt, calibration drift); per-region rates.", "Each trigger is a label request, which closes the loop (lesson 16.2).", "Wait for crash reports."],
    ["Unusual objects (debris, an overturned truck), glare and rain, dirt on a lens, calibration drift, construction zones, a cause that blinds two sensors at once (fog).", "Fog in 1% of driving can make the stack miss 6× more often than independent layers predict (M5).", "\"Three sensors, so the risk is cubed.\""],
    ["Derives sensors from physics; writes the safety case with ISO 26262 for malfunctions and ISO 21448 (SOTIF) for performance limits; plans scenario and simulation testing because miles alone cannot prove safety.", "Zero fatalities in 275 M miles shows a rate below 1.09 per 100 M at 95% (rule of three).", "\"We'll test it on the road for a year.\""],
    ["\"Humans drive with two eyes. Why not cameras only?\"", "It may be enough, but show it with numbers. At 128 m a pedestrian is 22 px on our wide camera, so we need a long-range camera; depth from one camera at that range is uncertain (lesson 15.4); and a sensor with a different failure cause, like radar in fog, cuts the common-cause term that dominates the miss rate. I'd compare both stacks per range bin, at night and in rain, and let the safety case decide.", ""]
  ]},
  { name: "Satellites", rows: [
    ["New buildings each month across a 10,000 km² metro region, and damaged buildings within 3 days of a disaster; outputs are polygons with a confidence for a GIS team.", "At 0.5 m: 40 billion pixels per date; at 10 m a house is one or two pixels.", "\"Use free Sentinel-2\" for single buildings."],
    ["Before-and-after pairs labelled with change polygons (LEVIR-CD: 637 pairs, 31,333 building changes; xBD: 850,736 buildings, four damage levels); many no-change pairs with hard negatives (season, shadows, construction).", "Split by region, not by crop: LEVIR-CD's 20 regions are all in Texas.", "Random 256 × 256 crops of the same scene in train and test."],
    ["A Siamese encoder on co-registered pairs with feature differences (FC-Siam-diff, BIT, ChangeFormer), on overlapping tiles (lesson 6.6), with cloud and shadow masks.", "LEVIR-CD F1: FC-Siam-diff 86.31, BIT 89.31, ChangeFormer 90.40.", "Subtract the two images and threshold."],
    ["Object-level precision and recall of changed buildings, per region and season; precision at our real change rate, not the benchmark's.", "At 0.5% of tiles changing, a 1% false alarm rate gives two false alarms per true change.", "Pixel F1 on a benchmark split."],
    ["Batch pipeline: orthorectify, co-register, mask clouds, tile with overlap, run, stitch, vectorize, send to review.", "199,809 tiles of 512 px per date for 10,000 km² at 0.5 m: about 1.1 GPU-hours per pair of dates (assumed 20 ms per tile pair).", "Resize the scene to the model's input."],
    ["Review outcomes per region; false-change rate by season and sensor; share of the area with a clear view each month.", "Clear-view share per month is a data-availability metric, not a model metric.", "Track only model F1."],
    ["Clouds and their shadows, seasons and snow, different sun or viewing angles, a new sensor, misregistration at building edges, changes nobody defined (a roof repainted?).", "A one-pixel registration error at 0.5 m puts a false 0.5 m band along every edge.", "Assume the two dates look alike except for real change."],
    ["Sees that compute is cheap and that imagery, clouds and review time decide; defines what counts as change with the customer; adds radar for cloudy deadlines.", "With a clear share of 0.33 and one pass a day, 30% of 3-day windows get no clear optical view.", "Optimizes the network first."],
    ["\"ChangeFormer gets F1 90.4 on LEVIR-CD. Can we ship it?\"", "Not on that number. LEVIR-CD is buildings in 20 Texas regions from Google Earth, so our roofs, seasons and sensors differ; its pixel F1 doesn't tell us object-level precision at our change rate, where false alarms dominate. I'd build a test set split by region, measure precision and recall per building at our prevalence, and only then compare models.", ""]
  ]},
  { name: "On-device AR", rows: [
    ["Hand and face effects in a camera app at 30 fps (60 where the phone allows) on phones from the last five years; ten-minute sessions without overheating; no frames leave the phone.", "33.3 ms per frame at 30 fps, 16.7 ms at 60.", "\"Real time\" with no device list."],
    ["Hands and faces across skin tones, lighting, motion blur and occlusion; landmarks labelled per frame plus video for temporal stability; split by person.", "Per-tier test devices: the slowest supported phone sets the budget.", "One test phone: the newest."],
    ["A small detector plus a landmark model that tracks from the previous frame's landmarks (BlazeFace, MediaPipe Hands); quantized for the phone's accelerator (lessons 5.4, 5.5).", "Landmark model 5.3 ms on an iPhone 11, 16.1 ms on a Pixel 3.", "A large detector on every frame."],
    ["Landmark error, jitter between frames, tracking-loss rate; p95 frame time and power per device tier after ten minutes; error per skin tone and light level.", "At 2 W while the models run, 12.2 mJ per frame: about 366 mW.", "Mean latency on a cold phone."],
    ["Models in the app or downloaded on first use; device tiers choose model size and frame rate; everything runs on the phone.", "Google Play warns users on mobile data above 200 MB; an iOS 16+ App Clip must stay under 15 MB.", "A server round trip for every frame."],
    ["Aggregated, opt-in telemetry: fps, dropped frames, thermal state, tracking losses, per device model; no images.", "A rise in dropped frames on one device model points to a runtime or driver change.", "Upload frames to debug."],
    ["Thermal throttling, low light, fast motion, two hands crossing, an operator the accelerator does not support (lesson 5.5), a new OS version.", "At a 1.5× slow-down, a Pixel 3 needs 33.4 ms on average against 33.3.", "Test for one minute and call it done."],
    ["Budgets per device tier at the throttled speed; treats energy as a requirement; uses tracking to skip detection; keeps privacy in the architecture.", "Detecting every frame costs 52% more model energy than every fifth frame.", "Picks the model by accuracy alone."],
    ["\"Phones are fast now. Why not run the detector on every frame?\"", "Because the budget is the slowest phone after ten minutes, not the newest one cold. Detecting every frame raises model energy from 12.2 to 18.6 mJ a frame, about 52% more, which is heat in a ten-minute session; on a throttled Pixel 3 the frame already overruns. Tracking from the previous landmarks is also steadier. I'd detect every few frames, or when tracking is lost, plus a periodic check for new hands.", ""]
  ]},
  { name: "Generative feature", rows: [
    ["Studio-style backgrounds for sellers' product photos, 100,000 requests a day, 4 options each; the product itself must stay exactly as photographed; results in a few seconds.", "444,444 generations a day at a 90% filter pass rate; 15.4 per second at a 3× peak.", "\"Generate nice product photos\" with no rule about the product."],
    ["Sellers' photos with masks (from a promptable segmenter, lesson 7.7); a gold set of photos with human ratings; sellers' choices among options as preference data later.", "Ratings in pairs: a 95% interval of ±5 points on a win rate needs about 385 pairs.", "Judge quality by looking at ten examples."],
    ["Segment the product, keep its pixels, inpaint the background with a latent diffusion model (lesson 13.8), a step-distilled sampler (13.7) or a hosted image API; then shadows and colour harmonization.", "25 steps: 0.88 s at 512 × 512; one distilled step: 0.09 s (ADD paper, table 2).", "Regenerate the whole image, product included."],
    ["Product-region check (the product's pixels unchanged), mask quality, automatic screens (lesson 13.11), then pairwise human ratings; online: the share of requests where a seller keeps an option.", "Cost per accepted image, not per image.", "FID alone."],
    ["Own GPUs with a distilled model, or an API, chosen by volume and quality; safety filters on the prompt and the output; provenance on every output.", "Own: 20 A100s at 25 steps ($29,054 a month) or 2 at one step ($2,905); API: $270,370 a month at $0.02.", "No filters because the prompts are \"just backgrounds\"."],
    ["Acceptance rate, filter hit rates, complaints, p95 latency, cost per accepted image, per category and seller segment; abuse signals per account.", "A rise in the filter hit rate is an abuse or prompt-drift signal before it is a model problem.", "Track GPU utilization only."],
    ["The product altered (text, logos, shape), a mask cutting the product, wrong shadows or scale, unsafe or misleading content, invented brands, costs from retries.", "If 30% fail the filters, generations per request rise from 4.4 to 5.7.", "Assume the model never changes the product."],
    ["Composites the original product so the model cannot change it; plans human evaluation as the gate; budgets per accepted image; signs outputs (C2PA) and adds a watermark, knowing each can be removed.", "The EU AI Act's Article 50 marking duty falls under its general application date of 2 August 2026.", "Leaves provenance to legal."],
    ["\"The new model lowers FID by 2 points. Ship it?\"", "FID compares Inception-feature statistics against reference images; it doesn't check that our product stayed exact or that sellers like the result. I'd run the product-region check, a pairwise human study with an interval, the safety filters' rates and cost per accepted image, then an online test on acceptance before switching.", ""]
  ]}
];
const Drill = {
  c: 0, s: 0,
  init() {
    this.setC = segInit("cs7DrCase", 0, v => { this.c = v; this.render(); });
    this.setS = segInit("cs7DrStep", 0, v => { this.s = v; this.render(); });
    $("#cs7DrPrev").addEventListener("click", () => { this.s = (this.s + STEPS.length - 1) % STEPS.length; this.setS(this.s); this.render(); });
    $("#cs7DrNext").addEventListener("click", () => { this.s = (this.s + 1) % STEPS.length; this.setS(this.s); this.render(); });
    this.render();
  },
  render() {
    const row = CASES[this.c].rows[this.s], card = $("#cs7DrCard");
    if (this.s === STEPS.length - 1) {
      card.innerHTML = `<h4>${CASES[this.c].name} · the interviewer pushes back</h4><p class="cs7-q"><b>Interviewer:</b> ${row[0]}</p><p class="small muted">Say your answer out loud first, then reveal one strong reply.</p><button class="btn sm" type="button" id="cs7DrReveal">Reveal a strong reply</button><p class="cs7-a" id="cs7DrAns" hidden><b>You:</b> ${row[1]}</p>`;
      $("#cs7DrReveal").addEventListener("click", () => { $("#cs7DrAns").hidden = false; $("#cs7DrReveal").hidden = true; });
    } else {
      card.innerHTML = `<h4>${CASES[this.c].name} · ${this.s + 1} ${STEPS[this.s]}</h4><dl><dt>Decision</dt><dd>${row[0]}</dd><dt>Number</dt><dd>${row[1]}</dd><dt>Weak answer</dt><dd>${row[2]}</dd></dl>`;
    }
  }
};

/* ================= flashcards ================= */
const CARDS = [
  ["The dominant number in each of the four cases?", "Driving: the range at which an object must be detected (stopping distance + margin). Satellites: clear views per window and tiles per date. AR: milliseconds and millijoules per frame on the slowest supported phone. Generative: cost per accepted image."],
  ["Stopping distance (M1)?", "d = v·t + v²/(2a). 130 km/h (36.1 m/s), 0.5 s, 6.5 m/s²: 18.1 + 100.3 = 118.4 m; with 10 m of margin, detect by 128.4 m. Speed enters squared: 50 km/h needs only 21.8 m."],
  ["Pixels on target (M1)?", "h = f·H/Z with f = (W/2)/tan(HFOV/2). 1920 px over 60°: f = 1,663 px; a 1.7 m pedestrian at 128 m is 22 px. For 30 px at that range: f = 2,265 px, a 45.9° lens. nuScenes' 1600 px, 70° camera: 15 px."],
  ["ISO 26262, ISO 21448, ISO/PAS 8800 in one line each (December 2026)?", "26262 (2nd edition 2018): functional safety, hazards from malfunctions; does not address nominal performance. 21448 (2022), SOTIF: hazards from functional insufficiencies, including perception limits and foreseeable misuse. PAS 8800 (December 2024): safety of AI elements in road vehicles."],
  ["Why can't miles prove a driving system safe?", "Rule of three: zero events in n miles bounds the rate at 3/n (95%). Human rate ≈ 1.09 fatalities per 100 M miles (RAND, 2013 data): 275 M fatality-free miles to match it. A 100-car fleet at 25 mph around the clock drives 21.9 M miles a year: 12.6 years."],
  ["Independent layers and the common cause (M5)?", "If layers fail independently, P(all miss) = ∏pᵢ. A condition that degrades several at once (fog for camera and LiDAR) adds share × ∏pᵢ|condition, which dominates: in the example 1.0 × 10⁻⁴ against 1.7 × 10⁻⁵ predicted from the average rates."],
  ["Satellite tiles with overlap (M2)?", "Stride s = T − o; tiles per side ⌈(L − o)/s⌉. 512 px tiles with 64 px overlap process about 31% extra pixels ((512/448)² = 1.31). 1,000 km² at 0.5 m: 4 × 10⁹ px, 20,164 tiles per date."],
  ["Clouds and revisits?", "About 67% of Earth is cloud-covered at a time (NASA, MODIS). With a clear share q per pass, the wait is geometric: mean revisit/q; P(no clear pass in n passes) = (1 − q)ⁿ. q = 0.33, 3 daily passes: 30%. Radar sees through cloud."],
  ["LEVIR-CD and xBD facts?", "LEVIR-CD: 637 pairs of 1024 × 1024 Google Earth images at 0.5 m, 31,333 building changes, 20 regions in Texas, 2002–2018. xBD: 850,736 building polygons, 45,362 km², 19 events, damage 0–3 (no, minor, major, destroyed), imagery below 0.8 m."],
  ["Detect every k frames with a tracker (M3)?", "Mean work = other + T + D/k; a detection frame = other + T + D (it must fit, or run the detector in parallel). A new object waits (k − 1)/2 frames on average. MediaPipe Hands runs its palm detector only on the first frame or when tracking is lost."],
  ["Energy per frame on a phone?", "E = P × t: 2 W for 6.1 ms of model work = 12.2 mJ; × 30 fps = 366 mW. Heat, not the battery, usually ends the session first: design for the throttled speed (assume 1.5× slower, then measure)."],
  ["Cost per generated image (M4) and provenance?", "Seconds = t₀ + n·t_step (×2 per step with classifier-free guidance); cost per accepted image = cost × options ÷ pass rate. Provenance: a signed C2PA manifest (metadata can be stripped) plus an invisible watermark (removable by regeneration attacks); AI Act Art. 50 marking from 2 August 2026."]
];

/* ================= quiz ================= */
const QS = [
  { id: "rangeorder", type: "order", diff: 1,
    stem: "<p>Put the steps of sizing a driving camera in the order this lesson derives them.</p>",
    items: ["Speed, latency and braking → stopping distance", "Add a margin → range at which detection must happen", "Smallest object and the height in pixels the detector needs", "Required focal length or field of view", "Check the LiDAR or radar coverage at that range"],
    start: [3, 0, 4, 2, 1],
    explain: "<p>Physics first, then the object, then the optics: each step needs the number from the one before (M1). The second sensor is checked at the range the first step set.</p>" },
  { id: "stop", type: "numeric", diff: 1,
    stem: "<p>A truck drives at 90 km/h. Its system needs 0.5 s from seeing an obstacle to braking, and it brakes at 5 m/s². What is the stopping distance in metres?</p>",
    answer: 75, tol: 0.5, unit: "m",
    mistakes: { "62.5": "That is the braking distance alone; add the 12.5 m travelled during the 0.5 s.", "855": "That uses 90 as metres per second; convert: 90 km/h = 25 m/s.", "137.5": "That divides v² by a instead of 2a." },
    explain: "<p>\\(v = 25\\) m/s; \\(25 \\times 0.5 = 12.5\\) m before braking, \\(25^2 / (2 \\times 5) = 62.5\\) m braking: 75 m.</p>" },
  { id: "pxh", type: "numeric", diff: 1,
    stem: "<p>A camera has a focal length of 1,500 pixels. How many pixels tall is a 1.8 m person at 90 m (pinhole model)?</p>",
    answer: 30, tol: 0.3, unit: "px",
    mistakes: { "16.7": "That divides f by the distance and forgets the height: 1,500 × 1.8 / 90.", "0.0012": "That divides the height by f·Z; the pixel height is f·H/Z." },
    explain: "<p>\\(h = f H / Z = 1500 \\times 1.8 / 90 = 30\\) px. Halve the distance and the person doubles in pixels.</p>" },
  { id: "sotif", type: "single", diff: 2,
    stem: "<p>A camera-based pedestrian detector works as designed but misses pedestrians in low sun glare. No component has failed. Which standard's scope is this hazard?</p>",
    options: [
      ["ISO 26262 (functional safety).", "ISO 26262 addresses hazards from malfunctions of E/E systems; its own scope says it does not address nominal performance."],
      ["ISO 21448 (safety of the intended functionality, SOTIF).", "Correct. A performance limit of the intended function under a triggering condition (glare), with no fault, is what SOTIF covers."],
      ["ISO/PAS 8800 only.", "It covers safety-related properties of AI elements and is relevant, but the glare limitation of the function as a whole is the SOTIF question."],
      ["None: a software performance limit is not a safety topic.", "It is exactly the hazard SOTIF was written for."]
    ], correct: [1],
    explain: "<p>Malfunctions belong to ISO 26262; insufficiencies of a working function (perception limits, triggering conditions, foreseeable misuse) belong to ISO 21448. A perception design names both.</p>" },
  { id: "miles", type: "numeric", diff: 2,
    stem: "<p>You want to show, with 95% confidence and zero events observed, that a robotaxi's rate of a certain serious incident is below 1 per 10 million miles. How many million incident-free miles do you need (rule of three)?</p>",
    answer: 30, tol: 0.5, unit: "million miles",
    mistakes: { "10": "That shows nothing at 95%: zero events in 1/rate miles happen 37% of the time even at the target rate.", "300": "That is for 1 per 100 million miles." },
    explain: "<p>\\(n = 3 / \\text{rate} = 3 \\times 10^7\\) miles: 30 million (more exactly \\(-\\ln 0.05 = 2.996\\)). This is lesson 16.4's rule of three; for rare events the miles grow so fast that scenario and simulation testing must carry most of the safety case.</p>" },
  { id: "tiles", type: "numeric", diff: 2,
    stem: "<p>A square 20 km × 20 km area is imaged at 0.5 m. You run a model on 512 × 512 tiles with 64 px of overlap. How many tiles per date?</p>",
    answer: 8100, tol: 0, unit: "tiles",
    mistakes: { "6241": "That ignores the overlap: 40,000 / 512 rounded up is 79 per side, but the stride is 448.", "6084": "That uses 40,000 / 512 rounded down to 78 per side.", "7921": "That rounds 89.1 tiles per side down; the last partial tile is still needed." },
    explain: "<p>40,000 px per side; stride \\(512 - 64 = 448\\); \\(\\lceil (40{,}000 - 64)/448 \\rceil = \\lceil 89.1 \\rceil = 90\\) per side: 8,100 tiles, about 31% more pixels than the area itself.</p>" },
  { id: "clouds", type: "numeric", diff: 2,
    stem: "<p>A satellite passes every 5 days. The chance that a pass gives a clear view of your area is 25%, independently between passes. What is the chance, in percent, that no clear view arrives within 30 days?</p>",
    answer: 17.8, tol: 0.2, unit: "%",
    mistakes: { "0": "Six passes at 25% each do not guarantee one clear view; probabilities of failure multiply.", "75": "That is the chance for one pass; there are six passes in 30 days.", "13.3": "That uses seven passes; with passes on days 5, 10, …, 30 there are six." },
    explain: "<p>\\(30 / 5 = 6\\) passes; \\(0.75^6 = 0.178\\): 17.8%. Clouds persist, so independence is optimistic; a radar satellite removes this wait for change that radar can see.</p>" },
  { id: "falsechange", type: "multi", diff: 1,
    stem: "<p>Which of these produce false change between two satellite images of an unchanged area? Select all that apply.</p>",
    options: [
      ["A one-pixel misregistration between the two dates.", "Correct. Every edge then looks like change; co-register before comparing."],
      ["Summer vegetation against winter snow.", "Correct. Seasonal change is real change in pixels but not the change you were asked for."],
      ["Different sun elevation, so shadows move.", "Correct. Shadows of tall buildings change length and direction."],
      ["Using the same sensor at the same time of year.", "That reduces false change; it is a mitigation."],
      ["Cloud shadows on one date.", "Correct. Mask clouds and their shadows before the model sees the pair."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Most errors in change detection are pseudo-changes. The pipeline (orthorectification, co-registration, cloud masks, same-season pairs) prevents many of them before the model runs.</p>" },
  { id: "levir", type: "single", diff: 3,
    stem: "<p>A model reaches F1 90.4 on LEVIR-CD. Your task is new buildings across a country with other climates, where about 0.5% of tiles change in a month. What follows?</p>",
    options: [
      ["It will reach about F1 90 on your country.", "LEVIR-CD covers buildings in 20 regions of Texas; another climate and building style is a shifted distribution (lesson 9.4)."],
      ["Little about your precision: at a much lower change rate, the same false alarm rate gives far more false alarms per true change, and the geography differs. Measure on a test set split by region, at your prevalence.", "Correct. Benchmarks rank methods; your operating point needs your data."],
      ["F1 is independent of prevalence, so the number transfers.", "Precision depends on prevalence; so does F1."],
      ["Use pixel accuracy instead.", "With mostly unchanged pixels, accuracy is high for a model that predicts no change anywhere."]
    ], correct: [1],
    explain: "<p>At a 0.5% change rate, a 1% false alarm rate per tile gives about two false alarms per true change even at perfect recall (lesson 16.4's expected-cost view).</p>" },
  { id: "ark", type: "numeric", diff: 1,
    stem: "<p>On a phone, camera handling and rendering take 6 ms per frame, the landmark tracker 8 ms, and the detector 10 ms but only on every fourth frame. What is the mean work per frame in ms?</p>",
    answer: 16.5, tol: 0.05, unit: "ms",
    mistakes: { "24": "That runs the detector on every frame; it runs on one frame in four.", "14": "That leaves the detector out; add 10/4 = 2.5 ms." },
    explain: "<p>\\(6 + 8 + 10/4 = 16.5\\) ms: inside a 33.3 ms budget at 30 fps. The detection frame itself takes 24 ms, which would not fit at 60 fps (16.7 ms).</p>" },
  { id: "ar60", type: "multi", diff: 3,
    stem: "<p>At 60 fps your frames average 14.1 ms, but every fifth frame also runs the detector and takes 17.3 ms against a 16.7 ms budget. Which changes remove the dropped frames? Select all that apply.</p>",
    options: [
      ["Run the detector asynchronously, spread over several frames on another core or accelerator, using its result when ready.", "Correct. The display frame no longer waits for it; the cost is a result a few frames old, which the tracker bridges."],
      ["Run the detector on every frame so the load is even.", "Every frame then takes 17.3 ms: every frame drops."],
      ["A smaller detector that takes at most 3.3 ms.", "Correct. 8 + 5.3 + 3.3 = 16.6 ms fits (other work 8 ms, tracker 5.3 ms)."],
      ["Detect only when tracking is lost.", "Correct for dropped frames: detection frames become rare. You still need a way to notice a new hand while one is tracked."],
      ["Raise k from 5 to 10.", "Fewer detection frames drop, but each one still overruns: 6 a second instead of 12."]
    ], correct: [0, 2, 3],
    explain: "<p>The worst frame, not the mean, decides drops. Either make the detection frame fit, take the detector out of the display path, or run it rarely and accept the delay for new objects.</p>" },
  { id: "prov", type: "single", diff: 2,
    stem: "<p>What is the difference between a C2PA manifest and an invisible watermark for marking generated images?</p>",
    options: [
      ["They are the same thing in two formats.", "A manifest is signed metadata bound by a hash; a watermark is a signal inside the pixels."],
      ["A manifest is a signed record bound to the file by a cryptographic hash, which proves who made it and what changed but is lost if the metadata is stripped; a watermark lives in the pixels, survives some edits, but can be removed by regeneration attacks and carries little information.", "Correct. They fail differently, so systems use both: the C2PA specification treats watermarks as a soft binding to recover a lost manifest."],
      ["A watermark proves the image was not edited.", "A watermark survives edits by design; it cannot prove integrity. The hash in a manifest's hard binding can."],
      ["A manifest cannot be removed.", "Removing or corrupting metadata separates an asset from its manifest, as the specification itself notes."]
    ], correct: [1],
    explain: "<p>Signed provenance proves origin when present; a watermark helps detect origin when the metadata is gone. Neither is foolproof, which is why the design uses both and monitors.</p>" },
  { id: "gencode", type: "code", diff: 3,
    stem: "<p>A colleague estimates the monthly API bill for the background feature:</p><pre><code>def monthly_cost(requests_per_day, options=4, pass_rate=0.9, price=0.02):\n    images = requests_per_day * options * pass_rate\n    return images * price * 30</code></pre><p>What is the main error?</p>",
    options: [
      ["30 days should be 365/12.", "A small difference (1.4%), not the main error."],
      ["It multiplies by the pass rate; images that fail the filters must be regenerated, so generations per request are options ÷ pass rate: 4.44 at 90%, not 3.6. The estimate is 19% short of the real bill.", "Correct. Filtered images are paid for and replaced."],
      ["Options should not affect the cost.", "Every option shown is a generated image that is paid for."],
      ["The price should be per request, not per image.", "The API charges per image."]
    ], correct: [1],
    explain: "<p>Generations per request = options ÷ pass rate; \\(4/0.9 = 4.44\\) against \\(4 \\times 0.9 = 3.6\\): the estimate is 19% short, and the real bill 23% higher than the estimate. At a 70% pass rate the gap grows to 5.71 against 2.8.</p>" },
  { id: "common", type: "single", diff: 3,
    stem: "<p>Averaged over all driving, camera, LiDAR and radar miss a pedestrian 1.29%, 1.29% and 10% of the time. A colleague multiplies them: the stack misses with probability 1.7 × 10⁻⁵. What is the weakest step in that argument?</p>",
    options: [
      ["The rates are too low.", "The arithmetic, not the rates, is the issue here."],
      ["Independence: a condition such as fog or a dirty sensor housing degrades several sensors at once, so misses are correlated and the product underestimates the joint rate, often by a large factor.", "Correct. Estimate the joint miss rate per condition (M5), and look for common causes."],
      ["Radar cannot see pedestrians.", "Radar does detect people, with lower resolution; the issue is correlation, not radar."],
      ["The probabilities should be added, not multiplied.", "Adding gives the chance that at least one misses, not that all miss."]
    ], correct: [1],
    explain: "<p>With fog in 1% of driving and conditional miss rates of 30%, 30% and 10% in fog, and 1%, 1% and 10% otherwise, the averages are exactly those in the question, but the joint miss rate is about 1.0 × 10⁻⁴, six times the product (M5).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "robot", code: "S", label: "System design", diff: 2,
    prompt: "Design the perception for a sidewalk delivery robot that drives at up to 2 m/s among pedestrians, in a city, day and night. It must never hit a person and should rarely stop for nothing.",
    model: `<p><b>Requirements.</b> At 2 m/s with 0.3 s from photons to brakes and 2 m/s² of braking (assumptions to confirm on the hardware), stopping takes 0.6 + 1.0 = 1.6 m; with margin, detect people by about 2–3 m with certainty and track them from 10 m so the planner can slow early. Write the operational design domain: sidewalks, crossings, weather, night.</p>
<p><b>Sensors.</b> At these ranges any camera resolves a person with hundreds of pixels, so resolution is not the problem: coverage is (360°, low obstacles, children, pets, kerbs and drop-offs). Wide cameras plus a low-cost depth sensor or short-range LiDAR for geometry; the second modality also covers darkness.</p>
<p><b>Data.</b> Drives in many cities and seasons; rare cases by triggers (emergency stops, operator takeovers); split by city and drive.</p>
<p><b>Model.</b> Small detector and tracker on the robot's accelerator (lesson 5.5), free-space or occupancy from depth for unknown obstacles, so an object the detector has no class for still stops the robot.</p>
<p><b>Evaluation.</b> Recall of people within 3 m near 100% across lighting, false stops per hour as the product metric, closed-loop tests on scripted scenarios.</p>
<p><b>Safety and monitoring.</b> A simple geometric stop layer independent of the learned detector; per-city false-stop and takeover rates; remote operators as the fallback.</p>`,
    must: ["Computes the stopping distance and sees that range is not the constraint at 2 m/s", "Covers unknown obstacles with geometry, not only a detector", "False stops per hour as a product metric next to recall"],
    nice: ["Independent stop layer as a safety argument", "Splits data by city and drive"],
    senior: ["Notes that the hard part shifts from range (cars) to coverage and close-range rare cases, and writes the operational design domain first"],
    flags: ["Copies a highway sensor suite without the numbers", "Relies only on class labels for obstacles"],
    follow: ["How would you prove the false-stop rate?", "A child runs out from behind a parked car: what limits you?", "How do remote operators change the design?"] },
  { id: "flood", code: "S", label: "System design", diff: 3,
    prompt: "A relief agency asks for maps of flooded buildings within 24 hours of a flood anywhere in a 50,000 km² river basin. Design it.",
    model: `<p><b>Clarify.</b> What is mapped (flooded area, or flooded buildings), at what accuracy, for whom (responders), and how fast (24 h). Flood events come with cloud: optical imagery may be unavailable.</p>
<p><b>Data sources.</b> Radar (Sentinel-1-style SAR) sees through cloud and water appears dark and smooth, so flood extent is mapped from radar; very-high-resolution optical (tasked, below 1 m) gives buildings when clouds allow. With a 33% clear share per daily pass, a one-pass 24-hour window has a 67% chance of no clear optical view: radar is the primary path.</p>
<p><b>Numbers.</b> 50,000 km² at 10 m (radar) is 5 × 10⁸ px, 2,500 tiles of 512 px with 64 px overlap: under a GPU-minute. At 0.5 m optical it is 2 × 10¹¹ px and about one million tiles per date (tiling planner), about 5.5 GPU-hours at an assumed 20 ms per tile pair: spread over a few GPUs it fits the day, and tasking, transfer (600 GB of 8-bit RGB) and review dominate.</p>
<p><b>Model.</b> Water segmentation on radar (pre-event and post-event pair), a building footprint layer from before the event (existing maps or a model), intersected; optical change detection for damage where clear (xBD-style levels).</p>
<p><b>Evaluation.</b> Per-region and per-land-cover accuracy against past floods with reference maps; object-level recall of flooded buildings; split by event.</p>
<p><b>Deployment.</b> A ready pipeline (preprocessing, co-registration, tiling, stitching, vector export) run on trigger; human analysts review; outputs with confidence and source date.</p>`,
    must: ["Recognizes clouds and plans radar", "Sizes tiles and sees compute is cheap", "Splits evaluation by event and region"],
    nice: ["Pre-event building footprints intersected with water", "Outputs with source date and confidence"],
    senior: ["Turns the 24-hour requirement into a data-availability probability and designs for the cloudy case first"],
    flags: ["Assumes a clear optical image will arrive", "Evaluates on random crops of the training events"],
    follow: ["Radar confuses smooth tarmac with water: how do you handle it?", "How do you validate before the next flood?", "What does the analyst's screen show?"] },
  { id: "throttle", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your AR effect runs at a steady 30 fps in testing, but users of some Android phones report it becomes jerky after about five minutes. Telemetry shows dropped frames rising over a session on those models only. What do you check, and how do you fix it?",
    model: `<p><b>Hypothesis.</b> Thermal throttling: after minutes the chip lowers clocks, stage times rise (assume 1.5×, measure), and the detection frames, then the mean, exceed the 33.3 ms budget. On a Pixel 3-class phone with a 16.1 ms landmark model, a 1.5× slow-down already pushes the mean to about 33.4 ms.</p>
<p><b>Check.</b> Plot frame time and thermal state against session time per device model; reproduce with a ten-minute run in a warm room; check whether an operator falls back to the CPU on that chipset (lesson 5.5), which raises heat; compare OS and driver versions.</p>
<p><b>Fix.</b> Device tiers: a smaller landmark model and 30 fps or lower on slow tiers; adapt at run time to the thermal state (lower the frame rate or input size before frames drop); detect less often or only on loss; run the detector asynchronously; remove unsupported operators so everything stays on the accelerator.</p>
<p><b>Prevent.</b> Release gates with a ten-minute sustained test on the slowest supported device of each tier, and p95 frame time after warm-up as the metric.</p>`,
    must: ["Names thermal throttling and checks time-in-session per device model", "Fixes with per-tier models, adaptive quality or less frequent detection", "Measures sustained, not cold, performance"],
    nice: ["Checks operator fallback to the CPU", "Uses the thermal state API to adapt before drops"],
    senior: ["Makes the sustained p95 on the slowest tier a release gate"],
    flags: ["Blames the users' phones", "Tests on the newest phone only"],
    follow: ["How do you choose device tiers?", "What do you log without collecting images?", "Would 24 fps be acceptable?"] },
  { id: "buyorrun", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "For the product-background feature (100,000 requests a day, 4 options each), compare a hosted image API with self-hosting a distilled diffusion model. Derive the crossover and say what besides cost decides.",
    model: `<p><b>Costs.</b> Generations per request = 4 / 0.9 = 4.44; 444,444 a day, 13.5 M a month. API at $0.02: about $270,000 a month. Self-hosted 25-step SD 1.5 at 0.88 s per 512 px image: 20 A100s at $1.99 per hour (sized for a 3× peak at 70%): $29,054 a month; a one-step distilled model at 0.09 s: 2 GPUs, $2,905. Crossover: below about 540 requests a day the API is cheaper for either model, because one always-on A100 already costs $1,453 a month (the planner computes it).</p>
<p><b>But quality first.</b> The cheap numbers are for 512 px open models; a product feature may need larger models and resolutions that cost several times more per image (measure yours). Compare on our gold set with pairwise human ratings and acceptance in an online test.</p>
<p><b>Other factors.</b> Licence (SDXL-Turbo, for example, is released under a non-commercial community licence, with commercial use through Stability AI's membership), safety filters and provenance built in or ours to build, latency and availability, data handling (sellers' photos sent to a third party), lock-in, and the team to run GPUs.</p>`,
    must: ["Computes generations per request with the pass rate", "Sizes GPUs for the peak and finds the crossover", "Insists on equal quality before comparing cost"],
    nice: ["Mentions licence terms of distilled models", "Data handling and provenance responsibilities"],
    senior: ["Starts on the API to learn demand and quality, with a plan and a trigger volume to self-host"],
    flags: ["Compares cost per image without filters or peaks", "Ignores licence"],
    follow: ["How would you run the quality comparison?", "What if demand is very peaky?", "How does classifier-free guidance change the cost?"] },
  { id: "range", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive, for a truck at 90 km/h with 0.5 s latency and 4 m/s² braking, the range at which a 1.7 m pedestrian must be detected (10 m margin), the pixels it covers on a 1920 px, 60° camera, and the LiDAR rows on it with 1.29° between rows. Then explain why the stack's miss probability is not the product of the sensors' miss probabilities.",
    model: `<p><b>Stopping.</b> \\(v = 25\\) m/s; \\(25 \\times 0.5 = 12.5\\) m; \\(25^2/(2 \\times 4) = 78.1\\) m; stop in 90.6 m; detect by 100.6 m.</p>
<p><b>Pixels.</b> \\(f = 960 / \\tan 30° = 1{,}663\\) px; \\(h = 1663 \\times 1.7 / 100.6 = 28.1\\) px, just under a 30 px need; a 30 px requirement needs \\(f = 1{,}776\\) px, a 56.8° lens.</p>
<p><b>LiDAR.</b> The pedestrian subtends \\(2\\arctan(0.85/100.6) = 0.97°\\): about 0.75 rows, so zero or one row hits it: too sparse to classify; radar or a long-range LiDAR must cover the far range.</p>
<p><b>Common cause.</b> The product assumes independent misses. Fog, a dirty housing or glare can raise several sensors' miss rates at once. Writing the joint miss rate as a sum over conditions, share × product of conditional rates, shows that a rare condition with high conditional rates dominates (M5). So the safety case lists common causes and either adds a sensor whose failure cause differs or limits the operational design domain.</p>`,
    must: ["Correct stopping distance with the squared speed term", "Pinhole pixel height with f from the field of view", "Explains correlation through shared conditions"],
    nice: ["LiDAR rows from the angular size", "Proposes the operational design domain as a mitigation"],
    senior: ["Turns the result into a sensor choice per range bin and a list of common causes for the safety case"],
    flags: ["Forgets the reaction distance", "Multiplies miss rates without discussing independence"],
    follow: ["How does a wet road change the answer?", "What does a 120° camera give at 100 m?", "How would you measure the conditional miss rates?"] }
];

Course.lesson({
  id: "m16-l07",
  setup() {
    if ($("#cs7Rng")) Range.init();
    if ($("#cs7Tile")) Tile.init();
    if ($("#cs7Fr")) Frames.init();
    if ($("#cs7Gen")) Gen.init();
    if ($("#cs7Drill")) Drill.init();
    Course.onTheme(() => { if ($("#cs7Rng")) Range.render(); if ($("#cs7Tile")) Tile.render(); if ($("#cs7Fr")) Frames.render(); if ($("#cs7Gen")) Gen.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
