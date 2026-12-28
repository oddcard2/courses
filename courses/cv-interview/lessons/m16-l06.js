/* Lesson 16.6 · Domain case studies */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* ===== formulas BEGIN (pure functions, also run in Node by the checks) ===== */
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const sig = (n, d) => Number(n.toPrecision(d || 3)).toLocaleString("en-US", { maximumSignificantDigits: d || 3 });
const money = (n) => "$" + (n >= 100 ? comma(n) : n >= 0.01 || n === 0 ? f2(n) : sig(n, 2));

const HOURS_MONTH = 730;
const DAYS_MONTH = 365 / 12;
/* Gemini 3.1 Flash-Lite, paid tier, read 28 Dec 2026: $0.25 per 1M input tokens (image), $1.50 per 1M output tokens;
   a Gemini 3 image at the default media resolution is 1,120 tokens. Prompt (300) and output (400) tokens are assumptions. */
const GEM_IN = 0.25e-6, GEM_OUT = 1.5e-6, GEM_IMG = 1120;
function gemPerPage(promptTok, outTok) { return (GEM_IMG + promptTok) * GEM_IN + outTok * GEM_OUT; }

/* Case sizer: items per day, load, GPUs, money, bandwidth */
function sizeCase(p) {
  const r = {};
  r.perDay = p.N * p.r * p.H;
  r.avg = p.N * p.r / 3600;                 /* items per second while active */
  r.peak = r.avg * p.k;
  r.X = 1000 / p.ms;                         /* items per second per GPU */
  r.gpus = Math.max(1, Math.ceil(r.peak / (r.X * p.u)));
  r.rho = r.peak / (r.gpus * r.X);
  r.gpuMonth = r.gpus * p.price * HOURS_MONTH;
  r.perMonth = r.perDay * DAYS_MONTH;
  r.gpuPer1k = r.gpuMonth / (r.perMonth / 1000);
  r.apiMonth = r.perMonth / 1000 * p.api;
  r.bw = p.br > 0 ? p.N * p.br : r.peak * p.mb * 8;   /* Mbit/s into a central site */
  r.gbDay = p.br > 0 ? p.N * p.br * 1e6 * 86400 / 8 / 1e9 : r.perDay * p.mb / 1000;
  return r;
}

/* Review queue: logit-normal confidences for correct and wrong fields (an assumed score model) */
function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
const Phi = (z) => 0.5 * (1 + erf(z / Math.SQRT2));
const SD_C = 1.3, SD_W = 1.5, MU_W = 1.0;
function queue(p) {
  const L = Math.log(p.tau / (1 - p.tau));
  const muC = MU_W + p.sep;
  const Ac = 1 - Phi((L - muC) / SD_C), Aw = 1 - Phi((L - MU_W) / SD_W);
  const acc = p.a * Ac + (1 - p.a) * Aw;                    /* share of fields auto-accepted */
  const r = { Ac, Aw, acc };
  r.stp = Math.pow(acc, p.k);                                /* documents with no field sent to review */
  r.flagged = p.k * (1 - acc);                               /* fields reviewed per document */
  r.resid = (1 - p.a) * Aw + (1 - acc) * p.er;               /* wrong fields per field after review */
  r.docErr = 1 - Math.pow(1 - r.resid, p.k);
  r.secPerDoc = r.flagged * p.tf + (1 - r.stp) * p.topen;
  r.hours = p.docs * r.secPerDoc / 3600;
  r.fte = r.hours / 7;
  r.reviewDay = r.hours * p.rate;
  r.errDay = p.docs * p.k * r.resid * p.cErr;
  r.totalDay = r.reviewDay + r.errDay;
  return r;
}
function bestTau(p) {
  let best = null;
  for (let t = 0.5; t < 0.9995; t += 0.001) { const r = queue(Object.assign({}, p, { tau: t })); if (!best || r.totalDay < best.r.totalDay) best = { tau: t, r }; }
  return best;
}

/* False alarms: per-item false positive rate p over n items */
function alarms(p) {
  const r = {};
  r.n = p.n;
  r.fa = p.n * p.fp;                               /* expected false alarms per shift or day */
  r.p0 = Math.exp(p.n * Math.log1p(-p.fp));          /* chance of a shift with none */
  r.pNeed = p.budget / p.n;                          /* the rate that meets the budget on average */
  r.valN = 3 / r.pNeed;                              /* good items with zero alarms to show it (rule of three, 95%) */
  r.tp = p.n * p.prev * p.rec;
  r.prec = r.tp / (r.tp + r.fa);
  r.missed = p.n * p.prev * (1 - p.rec);
  return r;
}

/* M4: photos per store for a pixel density */
function shelfPhotos(p) {
  const dens = p.pxLong / p.shelfH;                  /* px per mm, long side spanning the shelf height */
  const widthMm = p.pxShort / dens;
  const effMm = widthMm * (1 - p.overlap);
  return { dens, widthMm, effMm, photos: Math.ceil(p.lenM * 1000 / effMm), productPx: p.productMm * dens, digitPx: p.digitMm * dens };
}

/* M5: Wilson interval and sample sizes */
const Z95 = 1.959964;
function wilson(x, n) { const z = Z95, p = x / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [c - h, c + h]; }
function nForMean(sd, half) { return Math.ceil(Math.pow(Z95 * sd / half, 2)); }
/* ===== formulas END ===== */

const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const pos = (id, def) => { const v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : def; };
const nonneg = (id) => { const v = parseFloat($(id).value); return isFinite(v) && v >= 0 ? v : 0; };

/* ================= case sizer ================= */
const PRESETS = [
  { name: "Documents", N: 1, r: 6000, H: 10, k: 2, ms: 50, api: gemPerPage(300, 400) * 1000, mb: 0.3, br: 0, mode: 1,
    unit: "pages", note: "60,000 invoice pages a day arriving over 10 working hours, peak twice the average. Own GPUs: an OCR pipeline at an assumed 50 GPU-ms per page. API: Gemini 3.1 Flash-Lite at the default image resolution (1,120 tokens) with an assumed 300-token prompt and 400-token JSON answer, $0.96 per 1,000 pages." },
  { name: "Smart city", N: 400, r: 18000, H: 24, k: 1, ms: 4.5, api: 0, mb: 0, br: 8, mode: 0,
    unit: "frames", note: "400 cameras, 5 frames analysed per second each, around the clock. 4.5 GPU-ms per frame: D-FINE-S's 3.49 ms on a T4 (TensorRT FP16, batch 1, its README) plus an assumed 1 ms for tracking and the re-ID embedding. Streams at 8 Mbit/s (YouTube's 1080p upload rate, a stand-in for the camera's setting)." },
  { name: "Retail shelves", N: 500, r: 62.5, H: 8, k: 1, ms: 12 * 3.49 + 150, api: 0, mb: 4, br: 0, mode: 0,
    unit: "photos", note: "500 stores, 500 shelf photos per store per night (M4), processed over 8 hours. Per photo: 12 detector tiles at D-FINE-S's 3.49 ms plus 150 product crops at an assumed 1 ms each for the embedding: 191.9 GPU-ms. 4 MB per 12-megapixel photo (an assumption)." },
  { name: "Inspection", N: 4, r: 14400, H: 16, k: 1, ms: 170, api: 0, mb: 1, br: 0, mode: 0,
    unit: "images", note: "4 lines, one part per second, 4 camera views per part, two shifts of 8 hours. 170 ms per image: PatchCore-1%'s inference time in the paper's table 5, on the authors' GPU, assumed here for a T4 (measure yours). 1 MB per image (an assumption). The line needs the answer before the next part, so the edge box is sized the same way." },
  { name: "Medical", N: 1, r: 25, H: 12, k: 2, ms: 60000, api: 0, mb: 200, br: 0, mode: 0,
    unit: "scans", note: "300 CT scans a day for a hospital group, over 12 hours, peak twice the average. 60 GPU-seconds per scan for sliding-window 3D inference with mirroring (an assumption; nnU-Net's real time depends on the volume, the configuration and the GPU: measure yours). 200 MB per scan (an assumption)." }
];
const T4_PRICE = 0.35;   /* Google Cloud T4 GPU attachment, on-demand, $ per hour, read 28 Dec 2026 (the VM is extra) */

const Sizer = {
  preset: 0, mode: 1,
  init() {
    this.setMode = segInit("cs6SzMode", 1, v => { this.mode = v; this.render(); });
    segInit("cs6SzCase", 0, v => { this.preset = v; this.load(v); this.render(); });
    ["cs6SzN", "cs6SzR", "cs6SzH", "cs6SzK", "cs6SzMs", "cs6SzPr", "cs6SzU", "cs6SzApi", "cs6SzMb", "cs6SzBr"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.load(0); this.render();
  },
  load(i) {
    const p = PRESETS[i];
    $("#cs6SzN").value = p.N; $("#cs6SzR").value = p.r; $("#cs6SzH").value = p.H; $("#cs6SzK").value = p.k;
    $("#cs6SzMs").value = +p.ms.toFixed(2); $("#cs6SzPr").value = T4_PRICE; $("#cs6SzU").value = 0.7;
    $("#cs6SzApi").value = +p.api.toFixed(3); $("#cs6SzMb").value = p.mb; $("#cs6SzBr").value = p.br;
    this.mode = p.mode; this.setMode(p.mode);
    $("#cs6SzNote").textContent = p.note;
  },
  params() {
    return { N: pos("#cs6SzN", 1), r: pos("#cs6SzR", 1), H: Math.min(24, pos("#cs6SzH", 1)), k: Math.max(1, pos("#cs6SzK", 1)),
      ms: pos("#cs6SzMs", 10), price: nonneg("#cs6SzPr"), u: Math.min(0.95, Math.max(0.1, pos("#cs6SzU", 0.7))),
      api: nonneg("#cs6SzApi"), mb: nonneg("#cs6SzMb"), br: nonneg("#cs6SzBr") };
  },
  render() {
    const p = this.params(), r = sizeCase(p), unit = PRESETS[this.preset].unit;
    $("#cs6SzUo").textContent = Math.round(p.u * 100) + "%";
    const api = this.mode === 1;
    const rows = [
      ["Volume", comma(r.perDay) + " " + unit + "/day", comma(r.perMonth) + " a month"],
      ["Load at peak", (r.peak < 10 ? sig(r.peak, 3) : comma(r.peak)) + " /s", "average " + (r.avg < 10 ? sig(r.avg, 3) : comma(r.avg)) + " /s while active"],
      api ? ["Hosted API", money(r.apiMonth) + "/month", money(p.api) + " per 1,000 " + unit]
          : ["GPUs", String(r.gpus), sig(r.X, 3) + " " + unit + "/s each; " + Math.round(r.rho * 100) + "% busy at peak"],
      api ? ["Own GPUs instead", money(r.gpuMonth) + "/month", r.gpus + " GPU" + (r.gpus > 1 ? "s" : "") + ", " + money(r.gpuPer1k) + " per 1,000"]
          : ["GPU cost", money(r.gpuMonth) + "/month", money(r.gpuPer1k) + " per 1,000 " + unit],
      ["Into a central site", r.bw >= 1000 ? f2(r.bw / 1000) + " Gbit/s" : sig(r.bw, 3) + " Mbit/s", p.br > 0 ? "all streams, around the clock" : "at peak"],
      ["Data per day", r.gbDay >= 1000 ? f1(r.gbDay / 1000) + " TB" : sig(r.gbDay, 3) + " GB", p.br > 0 ? "if every stream is sent and kept" : "raw inputs"]
    ];
    $("#cs6SzRes").innerHTML = resHTML(rows);
    let msg;
    if (p.br > 0 && r.bw > 500) msg = `The streams carry ${f2(r.bw / 1000)} Gbit/s and ${f1(r.gbDay / 1000)} TB a day: moving pixels, not computing on them, is the problem. Process at the edge and send counts and events (M2).`;
    else if (api) msg = r.apiMonth > r.gpuMonth ? `The API costs ${f1(r.apiMonth / Math.max(r.gpuMonth, 1e-9))}× the minimum GPU bill at this volume; it still needs no serving team. Compare with your fixed costs (16.3's crossover).` : `The API costs less than one always-on GPU at this volume: start with it, and revisit at a higher volume (16.3's crossover).`;
    else if (r.rho < 0.2 || r.gpuMonth < 600) msg = `${r.gpus === 1 ? "One GPU" : r.gpus + " GPUs"} at ${Math.round(r.rho * 100)}% at peak, ${money(r.gpuMonth)} a month: compute is not the issue here. The design time goes to data, evaluation and the people in the loop.`;
    else msg = `${r.gpus} GPUs at ${Math.round(r.rho * 100)}% at peak: compute is a real line in this budget. Check the GPU-ms per item by measuring it (lesson 5.5).`;
    $("#cs6SzOut").textContent = msg;
  }
};

/* ================= review-queue planner ================= */
const Queue = {
  init() {
    ["cs6QTau", "cs6QA", "cs6QSep", "cs6QDocs", "cs6QK", "cs6QTf", "cs6QRate", "cs6QErr"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    $("#cs6QBest").addEventListener("click", () => { const b = bestTau(this.params()); $("#cs6QTau").value = b.tau.toFixed(3); this.render(); });
    this.render();
  },
  params() {
    return { tau: +$("#cs6QTau").value, a: +$("#cs6QA").value, sep: +$("#cs6QSep").value, docs: pos("#cs6QDocs", 20000),
      k: Math.max(1, Math.round(pos("#cs6QK", 8))), tf: pos("#cs6QTf", 8), topen: 20, rate: nonneg("#cs6QRate"), cErr: nonneg("#cs6QErr"), er: 0.005 };
  },
  render() {
    const p = this.params(), r = queue(p), b = bestTau(p);
    $("#cs6QTauo").textContent = p.tau.toFixed(3);
    $("#cs6QAo").textContent = (p.a * 100).toFixed(1) + "%";
    $("#cs6QSepo").textContent = p.sep.toFixed(1);
    $("#cs6QRes").innerHTML = resHTML([
      ["Straight-through", (r.stp * 100).toFixed(1) + "%", "documents with no field sent to a person"],
      ["Fields reviewed", f2(r.flagged) + " / doc", (100 * (1 - r.acc)).toFixed(1) + "% of fields"],
      ["Reviewer hours", comma(r.hours) + " h/day", f1(r.fte) + " people at 7 productive hours"],
      ["Wrong fields left", (r.resid * 100).toFixed(2) + "%", (r.docErr * 100).toFixed(1) + "% of documents have one or more"],
      ["Cost per day", money(r.totalDay), "review " + money(r.reviewDay) + " + errors " + money(r.errDay)],
      ["Cheapest threshold", b.tau.toFixed(3), money(b.r.totalDay) + "/day, straight-through " + (b.r.stp * 100).toFixed(1) + "%"]
    ]);
    this.plot(p, b);
  },
  plot(p, b) {
    const svg = $("#cs6QPlot"); if (!svg) return; clear(svg);
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), good = css("--good"), line = css("--line");
    const W = 360, H = 210, x0 = 46, x1 = 346, y0 = 176, y1 = 14;
    const ts = []; for (let t = 0.5; t <= 0.9991; t += 0.0025) ts.push(t);
    const rs = ts.map(t => queue(Object.assign({}, p, { tau: t })));
    const ymax = Math.max(...rs.map(r => r.totalDay)) * 1.05 || 1;
    const X = t => x0 + (t - 0.5) / 0.5 * (x1 - x0), Y = v => y0 - v / ymax * (y0 - y1);
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    [0.5, 0.6, 0.7, 0.8, 0.9, 1.0].forEach(t => txt(svg, { x: X(t), y: y0 + 14, "text-anchor": "middle", "font-size": 11 }, t.toFixed(1), `fill:${mut}`));
    txt(svg, { x: (x0 + x1) / 2, y: H - 4, "text-anchor": "middle", "font-size": 11 }, "confidence threshold", `fill:${mut}`);
    [0, 0.5, 1].forEach(f => txt(svg, { x: x0 - 4, y: Y(f * ymax) + 4, "text-anchor": "end", "font-size": 10.5 }, "$" + sig(f * ymax, 2), `fill:${mut}`));
    const path = (key, col, w) => svgEl("polyline", { points: rs.map((r, i) => `${X(ts[i]).toFixed(1)},${Y(r[key]).toFixed(1)}`).join(" "), fill: "none", stroke: col, "stroke-width": w }, svg);
    path("reviewDay", good, 1.6); path("errDay", bad, 1.6); path("totalDay", acc, 2.6);
    const cur = queue(p);
    svgEl("line", { x1: X(p.tau), y1: y1, x2: X(p.tau), y2: y0, stroke: ink, "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx: X(b.tau), cy: Y(b.r.totalDay), r: 4, fill: acc }, svg);
    svgEl("circle", { cx: X(p.tau), cy: Y(cur.totalDay), r: 3.5, fill: ink }, svg);
    txt(svg, { x: x0 + 6, y: y1 + 10, "font-size": 11 }, "total", `fill:${acc}`);
    txt(svg, { x: x0 + 44, y: y1 + 10, "font-size": 11 }, "errors", `fill:${bad}`);
    txt(svg, { x: x0 + 90, y: y1 + 10, "font-size": 11 }, "review", `fill:${good}`);
  }
};

/* ================= false-alarm budget ================= */
const FA_MODES = [
  { n: 28800, budget: 5, prev: 0.001, unit: "parts per shift", per: "per shift", label: "Inspection: 1 part/s, 8-hour shift" },
  { n: 2000, budget: 0.1, prev: 0.0005, unit: "candidate events per camera per day", per: "per camera per day", label: "Video: candidate events per camera per day" }
];
const Alarm = {
  mode: 0,
  init() {
    segInit("cs6FaMode", 0, v => { this.mode = v; const m = FA_MODES[v]; $("#cs6FaN").value = m.n; $("#cs6FaB").value = m.budget; $("#cs6FaPrev").value = m.prev; this.render(); });
    ["cs6FaN", "cs6FaB", "cs6FaP", "cs6FaPrev", "cs6FaRec", "cs6FaCams"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  params() {
    return { n: pos("#cs6FaN", 1000), budget: pos("#cs6FaB", 1), fp: Math.pow(10, +$("#cs6FaP").value), prev: Math.min(0.5, nonneg("#cs6FaPrev")), rec: +$("#cs6FaRec").value };
  },
  render() {
    const m = FA_MODES[this.mode], p = this.params(), r = alarms(p);
    document.querySelectorAll("#cs6Alarm .cs6-vid").forEach(e => { e.hidden = this.mode !== 1; });
    $("#cs6FaNl").textContent = m.unit[0].toUpperCase() + m.unit.slice(1);
    $("#cs6FaPo").textContent = sig(p.fp, 2);
    $("#cs6FaReco").textContent = Math.round(p.rec * 100) + "%";
    const cams = Math.max(1, Math.round(pos("#cs6FaCams", 400)));
    const rows = [
      ["False alarms", sig(r.fa, 3) + " " + m.per, this.mode === 1 ? comma(r.fa * cams) + " a day across " + comma(cams) + " cameras" : "chance of a shift with none: " + (r.p0 < 0.001 ? "below 0.1%" : (r.p0 * 100).toFixed(1) + "%")],
      ["Rate for the budget", "≤ " + sig(r.pNeed, 2), "per item, to average " + sig(p.budget, 2) + " " + m.per],
      ["Validation to show it", comma(r.valN) + " items", "good items with zero alarms (rule of three, 95%)"],
      ["Precision of alarms", (r.prec * 100).toFixed(1) + "%", sig(r.tp, 3) + " true against " + sig(r.fa, 3) + " false"],
      ["Missed", sig(r.missed, 3) + " " + m.per, "at prevalence " + sig(p.prev * 100, 2) + "% and recall " + Math.round(p.rec * 100) + "%"]
    ];
    $("#cs6FaRes").innerHTML = resHTML(rows);
    const ok = r.fa <= p.budget;
    $("#cs6FaOut").textContent = ok ? `Within budget: ${sig(r.fa, 3)} false alarms ${m.per} against ${sig(p.budget, 2)}. To claim it, you need about ${comma(r.valN)} good items with no alarm in validation.`
      : `Over budget by ${f1(r.fa / p.budget)}×: lower the per-item false positive rate to ${sig(r.pNeed, 2)}, or add a second stage that re-checks alarms.`;
    this.plot(p, r);
  },
  plot(p, r) {
    const svg = $("#cs6FaPlot"); if (!svg) return; clear(svg);
    const mut = css("--muted"), acc = css("--accent"), bad = css("--bad"), line = css("--line"), ink = css("--ink");
    const x0 = 50, x1 = 346, y0 = 166, y1 = 14, lx0 = -6, lx1 = -1;
    const faMin = p.n * 1e-6, faMax = p.n * 1e-1;
    const ly0 = Math.floor(Math.log10(Math.max(faMin, 1e-4))), ly1 = Math.ceil(Math.log10(faMax));
    const X = lp => x0 + (lp - lx0) / (lx1 - lx0) * (x1 - x0);
    const Y = v => { const l = Math.log10(Math.max(v, Math.pow(10, ly0))); return y0 - (l - ly0) / (ly1 - ly0) * (y0 - y1); };
    svgEl("line", { x1: x0, y1: y0, x2: x1, y2: y0, stroke: line }, svg);
    svgEl("line", { x1: x0, y1: y0, x2: x0, y2: y1, stroke: line }, svg);
    for (let e = lx0; e <= lx1; e++) txt(svg, { x: X(e), y: y0 + 14, "text-anchor": "middle", "font-size": 10.5 }, "1e" + e, `fill:${mut}`);
    const step = Math.max(1, Math.ceil((ly1 - ly0) / 4));
    for (let e = ly0; e <= ly1; e += step) txt(svg, { x: x0 - 4, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end", "font-size": 10.5 }, e >= 0 ? comma(Math.pow(10, e)) : String(Math.pow(10, e)), `fill:${mut}`);
    txt(svg, { x: (x0 + x1) / 2, y: 196, "text-anchor": "middle", "font-size": 11 }, "false positive rate per item", `fill:${mut}`);
    svgEl("line", { x1: X(lx0), y1: Y(p.n * 1e-6), x2: X(lx1), y2: Y(p.n * 1e-1), stroke: acc, "stroke-width": 2.4 }, svg);
    svgEl("line", { x1: x0, y1: Y(p.budget), x2: x1, y2: Y(p.budget), stroke: bad, "stroke-dasharray": "5 4", "stroke-width": 1.4 }, svg);
    txt(svg, { x: x0 + 4, y: Y(p.budget) - 4, "font-size": 11 }, "budget", `fill:${bad}`);
    const lp = Math.log10(p.fp);
    svgEl("circle", { cx: X(lp), cy: Y(r.fa), r: 4, fill: ink }, svg);
  }
};

/* ================= case step-through with pushback ================= */
const STEPS = ["Requirements", "Data and labels", "Model", "Evaluation", "Deployment", "Monitoring", "Failure modes", "What a senior adds", "Pushback"];
const CASES = [
  { name: "Documents", rows: [
    ["Invoices from many suppliers, 20,000 a day (60,000 pages), 8 fields each; posted to the accounting system the same day.", "Straight-through rate and residual error per field, not a model metric; one A100-class GPU is not the constraint.", "\"It must be accurate\" with no number for review cost or error cost."],
    ["Historical invoices with the values clerks typed in: weak labels for every field, matched to OCR words; a gold set of 2,000 invoices labelled twice, split by supplier.", "2,000 invoices × 8 fields; a supplier never appears in both training and test.", "Random page split: the same supplier's template in train and test makes accuracy look high."],
    ["Hybrid: OCR for words and boxes, a vision–language model given the page and the OCR text, a fixed JSON schema, then rules (totals add up, dates parse, IBAN check digits, supplier in master data).", "Gemini 3.1 Flash-Lite at about $0.96 per 1,000 pages: $1,743 a month at 60,000 pages a day (sizer).", "An end-to-end model's text pasted straight into the ledger."],
    ["Field-level exact match after normalization, per field type and per supplier; straight-through rate and wrong fields left, at the chosen threshold.", "At the planner's defaults the cheapest threshold is 0.971: 47.1% straight-through, 0.19% wrong fields left.", "Character error rate on whole pages."],
    ["A review queue that shows the page region next to each flagged value; corrections stored as labels; thresholds per field type, versioned with the model.", "About 91 reviewer hours a day, 12.9 people at 7 productive hours (planner defaults).", "Accept or reject the whole document with one threshold."],
    ["Straight-through rate per supplier and per day; correction rate by reviewers; share of rule failures; new suppliers and layouts; a random audit of accepted documents.", "An audit of 200 accepted invoices a week (1,600 fields) expects about 3 wrong fields; it takes four weeks (about 12 expected) to catch a doubling 86% of the time with a 3% false alarm.", "Watch only the model's average confidence."],
    ["A new supplier layout, multi-page tables, handwritten notes, a currency or date format change, and text in the page meant for the model (prompt injection, lesson 12.7).", "One injected line can approve a payment if the model can act; it cannot if code decides.", "Let the model approve or pay."],
    ["Puts the threshold on money, per field; makes the reviewer queue the product; keeps the model out of the action path; treats corrections as the next training set.", "Review cost and error cost on one curve (M1).", "Talks only about which model reads best."],
    ["\"A vision–language model reads these perfectly. Why keep OCR and rules?\"", "Because a fluent wrong total passes format checks. OCR boxes give an anchor for each value and a highlight for reviewers; arithmetic and check digits are independent of the model; and the injected-text risk needs a schema and code that decides. I'd drop OCR only if, on our gold set, the model's errors are caught as often without it.", ""]
  ]},
  { name: "Smart city", rows: [
    ["Pedestrian and vehicle counts per approach, and vehicle travel times between intersections, from 400 existing cameras at 100 intersections; no identification of people.", "400 × 5 frames/s = 2,000 frames/s; 3.2 Gbit/s and 34.6 TB a day if all streams went to the cloud.", "\"Stream everything to the cloud and decide later.\""],
    ["Clips sampled across cameras, hours, seasons, night and rain; boxes for a few thousand frames; line-crossing counts by people for sampled camera-hours; cross-camera pairs from time-synchronized trips.", "Ground truth per camera-hour, not per frame: what the product reports.", "Only daytime frames from the five easiest cameras."],
    ["A small detector and a tracker on an edge box (lesson 14.4), line crossings for counts; a vehicle re-ID embedding on the box, matched centrally with camera topology and time gates (lesson 8.6).", "Assumed 4 cameras per Jetson Orin Nano Super kit ($399 on NVIDIA's store, December 2026): 100 boxes, $39,900 before housing and installation.", "Per-frame detection counts with no tracking."],
    ["Count error per camera-hour against human counts (bias and spread), sliced by camera, time of day and weather; travel-time error against vehicles of known route; false alarms per camera per day for any alerts.", "A count bias of 2% matters more than a frame-level recall of 95%.", "mAP on a random frame sample."],
    ["Blur faces and plates on the box before anything is stored; send counts, travel times and short-lived vectors; keep video only where a stated purpose needs it, for days, not months.", "Uplink of about 1 kbit/s per camera for counts: 0.4 Mbit/s for the city.", "Store all video \"in case\"."],
    ["Per-camera health: frames received, detections per hour against the same weekday, a camera moved or refocused; drift by season; clock synchronization (a clock error gives false certainty, 8.6).", "Alarm when a camera's hourly count falls far outside its weekday pattern.", "One dashboard total for the city."],
    ["A camera bumped or a lens dirty, snow, glare at low sun, crowds that defeat the tracker, clocks out of sync, function creep (someone asks to search for a person).", "Each failure has a per-camera signal, except function creep, which needs a design that cannot do it.", "No failure modes beyond \"the model is wrong\"."],
    ["Writes the purpose down and lets it bound identity lifetimes, retention and access; puts privacy into the architecture (blur on the box, no search by example); asks for the data protection impact assessment before building.", "Identity lifetime of minutes, video retention of days.", "Treats privacy as a policy document for later."],
    ["\"The police want to add face recognition to find wanted people. Just add it.\"", "That is a different system with a different legal basis, not a feature. In the EU, real-time remote biometric identification in public spaces for law enforcement is prohibited except in narrow, authorized cases, and private 1:N matching needs an Article 9 exception for everyone filmed. I'd say this system is built so it cannot do it, and that any such system needs its own legal review and design.", ""]
  ]},
  { name: "Retail shelves", rows: [
    ["Planogram compliance and out-of-stock gaps for 500 stores, from one shelf walk a night; 5,000 SKUs, about 4% replaced a month (an assumption).", "500 photos per store at 2 px/mm (M4): 250,000 photos a night.", "\"Detect products\" with no product metric."],
    ["Shelf photos from many stores and lighting; class-agnostic product boxes (SKU-110K-style, 147.4 objects per image); catalogue packshots for retrieval; a test set of store photos labelled with SKU per facing.", "New SKUs need packshots, not detector labels.", "Box labels for each of 5,000 classes."],
    ["Class-agnostic dense detector on tiles (one-stage; lesson 6.4) + crop embedding matched to the catalogue index (lesson 8.5), with an \"unknown\" threshold; price-tag OCR (lesson 12.5).", "About 192 GPU-ms per photo: 3 T4s for the night's photos at 70% load (sizer).", "One 5,000-class detector retrained monthly."],
    ["Compliance per shelf against the planogram, out-of-stock recall and precision per facing, SKU top-1 among recognized facings, unknown rate, all per store and category.", "Report per store: the product is a store's compliance score.", "COCO mAP on shelf crops."],
    ["Process overnight in the cloud; push tasks to store staff in the morning; re-index new SKUs the day they arrive.", "A new SKU is an index insert of a few packshot vectors.", "Retrain and redeploy for every new SKU."],
    ["Unknown rate per category (new packaging), recognition confidence by store, photo quality (blur, glare, coverage), staff feedback on wrong tasks.", "A jump in unknowns in one category flags new packaging.", "Monitor only GPU utilization."],
    ["Look-alike variants (flavours, sizes), reflections on bottles, hidden facings, wrong planogram version, a missing price tag read as out of stock.", "Variants decide most errors: add a fine-grained re-ranker for confusable groups.", "Assume the planogram file is right."],
    ["Frames detection plus retrieval so the catalogue can change; sets resolution by the smallest thing to read (price tags, not products); measures what the store manager acts on.", "Tags need about 4 px/mm, products 2 px/mm: 6× the photos (M4).", "Picks the biggest detector."],
    ["\"Why not train one detector with 5,000 classes? It's simpler.\"", "Because the catalogue changes: about 200 SKUs a month under the assumption, each needing labelled shelf boxes and a retrain before it is recognized. With retrieval, a new SKU is recognized the day its packshots are indexed, and the detector stays class-agnostic, which is also easier on SKU-110K-style dense shelves. A closed-set head is fine for a stable top-100 if it measures better.", ""]
  ]},
  { name: "Inspection", rows: [
    ["One part per second on each of 4 lines, 4 views per part, 28,800 parts per 8-hour shift per line; defects about 0.1% (an assumption); at most 5 false rejects per shift.", "Per-item false positive rate ≤ 1.7 × 10⁻⁴ (M3).", "\"Catch all defects\" with no false-reject budget."],
    ["Thousands of good parts free; defects rare and varied: a few dozen examples of known types; the reject bin and operator decisions as labels; split by production day and batch.", "Showing 1.7 × 10⁻⁴ needs about 17,280 good parts with no alarm.", "Use MVTec-style test sets (467 good images) to claim a production rate."],
    ["Anomaly detection trained on good parts (PatchCore-style memory bank of patch features) as the first stage, a supervised classifier for frequent known defects, and a second look (more views, or a person) for alarms.", "PatchCore-1% at about 0.17 s per image: 4 GPUs for 16 images per second at 68% load (sizer).", "Supervised detector on 30 defect images only."],
    ["Recall per defect type at the false-reject budget; false rejects per shift on weeks of good production; image AUROC only as a screen.", "MVTec AD's 467 good test images can only show a rate below 0.64%.", "Report AUROC 99% and stop."],
    ["Edge box per line with a fixed latency budget; a reject gate; images of all alarms and a sample of passes stored; thresholds versioned per product variant.", "Answer before the next part: under 1 s per part including 4 views.", "Send images to a cloud API."],
    ["False rejects per shift as a control chart; alarm rate per camera; lighting and focus checks with a reference part; re-inspection results of rejected parts.", "A doubling of alarms in one shift points to lighting before the model.", "Wait for the monthly quality report."],
    ["New product variant or supplier material (normal looks different), lighting drift, dust on the lens, a defect type that looks normal to features, operators overriding alarms.", "A new variant needs its own memory bank of good parts.", "One model for all variants without checking."],
    ["Turns the false-reject budget into a per-item rate and a validation size; keeps a supervised path for known defects; designs the human re-check into throughput.", "Rule of three: 3 / p good items.", "Quotes the benchmark."],
    ["\"PatchCore gets 99% AUROC on MVTec. Why not just deploy it?\"", "AUROC averages over all thresholds; we will run at one, at about 1.7 × 10⁻⁴ false positives per image, and MVTec's test set cannot measure rates that small. On MVTec AD 2, with harder lighting and tiny defects, methods stay below 60% AU-PRO. So we run it on weeks of our own good parts at the chosen threshold, count false rejects per shift, and check recall on our defect types.", ""]
  ]},
  { name: "Medical", rows: [
    ["Kidney tumour segmentation on CT to measure volume for a radiologist, who reviews every result; 300 scans a day across 5 hospitals; the tool aids, it does not decide.", "Volume error within an agreed tolerance; 60 GPU-seconds per scan is an assumption to measure.", "\"Segment tumours\" with no clinical use stated."],
    ["A few hundred labelled CT volumes from several hospitals and scanner vendors; labels by radiologists with a second reader on a subset; split by patient, and hold out one hospital.", "139 patients for a mean Dice interval of ±0.02 at an SD of 0.12 (M5).", "Split by slice: one patient's slices in train and test."],
    ["nnU-Net as the baseline (lesson 7.3): it configures itself from the data; a new architecture must beat it on our data, not on a paper's.", "Up to three configurations (2D, 3D full resolution, cascade) × five folds: up to fifteen trainings before choosing.", "A new transformer because a paper shows +1 Dice."],
    ["Dice and a boundary metric (NSD), plus what the clinician uses: volume error, tumour detected or missed, false tumours per scan; per hospital, scanner, sex and age group; inter-reader agreement as the ceiling.", "35 patients per subgroup for ±0.04 on mean Dice; lesion sensitivity needs about 127 lesions to show a lower bound of 90% at 95% observed.", "One mean Dice over all patients."],
    ["On-premises in each hospital, read and write DICOM, the result shown to the radiologist for edit; model versions as regulated changes.", "No images leave the hospital.", "A public cloud endpoint for patient scans without agreements."],
    ["Per-site and per-scanner metrics on cases radiologists edited; edit size as a label; protocol changes; a periodic audit set read by two radiologists.", "Radiologist edits are free labels with selection bias: add a random audit.", "Count only clicks on \"accept\"."],
    ["A new scanner or protocol, contrast phase differences, children or rare anatomy, cysts read as tumours, under-segmentation of small tumours, performance gaps by group.", "Audit by subgroup before release and per site after.", "Assume one hospital's test set represents all."],
    ["Asks the clinical question first; splits by patient and site; sizes the validation study; plans the regulatory path (MDR Rule 11, FDA change-control plans) before choosing a model.", "Validation size from the interval needed, not from data at hand.", "Leaves regulation to the end."],
    ["\"Dice is 0.90 on the test set. Can we ship?\"", "Not yet. I'd ask how the test set was split (patients and a held-out hospital?), what the interval on 0.90 is, how small tumours and each subgroup do, and whether volume error is within the clinical tolerance. Then the regulatory status: as software informing diagnosis it is at least class IIa under the EU MDR, so release follows that process, and later updates are planned changes.", ""]
  ]}
];
const Drill = {
  c: 0, s: 0,
  init() {
    this.setC = segInit("cs6DrCase", 0, v => { this.c = v; this.render(); });
    this.setS = segInit("cs6DrStep", 0, v => { this.s = v; this.render(); });
    $("#cs6DrPrev").addEventListener("click", () => { this.s = (this.s + STEPS.length - 1) % STEPS.length; this.setS(this.s); this.render(); });
    $("#cs6DrNext").addEventListener("click", () => { this.s = (this.s + 1) % STEPS.length; this.setS(this.s); this.render(); });
    this.render();
  },
  render() {
    const row = CASES[this.c].rows[this.s], card = $("#cs6DrCard");
    if (this.s === STEPS.length - 1) {
      card.innerHTML = `<h4>${CASES[this.c].name} · the interviewer pushes back</h4><p class="cs6-q"><b>Interviewer:</b> ${row[0]}</p><p class="small muted">Say your answer out loud first, then reveal one strong reply.</p><button class="btn sm" type="button" id="cs6DrReveal">Reveal a strong reply</button><p class="cs6-a" id="cs6DrAns" hidden><b>You:</b> ${row[1]}</p>`;
      $("#cs6DrReveal").addEventListener("click", () => { $("#cs6DrAns").hidden = false; $("#cs6DrReveal").hidden = true; });
    } else {
      card.innerHTML = `<h4>${CASES[this.c].name} · ${this.s + 1} ${STEPS[this.s]}</h4><dl><dt>Decision</dt><dd>${row[0]}</dd><dt>Number</dt><dd>${row[1]}</dd><dt>Weak answer</dt><dd>${row[2]}</dd></dl>`;
    }
  }
};

/* ================= flashcards ================= */
const CARDS = [
  ["The case template, in order?", "Requirements and their numbers → data and labels → model choice → evaluation and thresholds → deployment → monitoring → failure modes → what a senior adds; then expect pushback. The same template for every domain; the depth goes where the domain is hard."],
  ["Documents: the two numbers the business cares about?", "Straight-through rate (documents with no field reviewed) and wrong fields left after review, both at the chosen threshold. Planner defaults: cheapest at τ = 0.971, 47.1% straight-through, 0.19% wrong fields, ~88 reviewer hours a day."],
  ["Straight-through rate with k fields (M1)?", "STP = (a·A_c + (1 − a)·A_w)^k under independence: one flagged field sends the whole document to a person, so STP falls fast with k. Residual error = (1 − a)·A_w + review misses."],
  ["Why keep OCR and rules next to a vision–language model?", "A fluent wrong value passes format checks. OCR words and boxes anchor each value and highlight it for reviewers; arithmetic, dates and check digits are independent of the model; a fixed schema and code-made decisions blunt prompt injection (12.7)."],
  ["Smart city: why the edge (M2)?", "400 cameras × 8 Mbit/s = 3.2 Gbit/s, 34.6 TB a day. Counts and events need ~1 kbit/s per camera (0.4 Mbit/s for the city). Privacy too: blur on the box, keep vectors minutes, video days."],
  ["Privacy by design for city video, as of December 2026?", "Purpose first; no face recognition (EU AI Act Art. 5 bans real-time RBI in public for law enforcement outside narrow cases; GDPR Art. 9 for 1:N); DPIA for large-scale monitoring of public areas (Art. 35(3)(c)); EDPB: a few days of storage is often enough."],
  ["Retail: why detection + retrieval?", "The catalogue changes (~200 SKUs a month in the example). A class-agnostic detector finds facings; an embedding matched to packshots names them; a new SKU is an index insert. SKU-110K: 147.4 objects per image; RetinaNet 0.455 AP against 0.045 for Faster R-CNN."],
  ["Shelf resolution (M4)?", "Set by the smallest thing to read. 4000 px over a 2 m shelf = 2 px/mm: a 6 cm product is 120 px, a 5 mm price digit only 10 px. 600 m of shelf, 20% overlap: 500 photos; tags at 4 px/mm need 3,000."],
  ["Inspection: the false-reject budget (M3)?", "Alarms per shift = n·p. 28,800 parts and 5 false rejects: p ≤ 1.74 × 10⁻⁴. Rule of three: ~17,280 good parts with zero alarms to show it. MVTec AD's 467 good test images can only show p ≤ 0.64%."],
  ["PatchCore in one line, and its numbers?", "kNN distance of each patch feature (frozen WideResNet-50, blocks 2+3) to a coreset memory bank of good patches. MVTec AD image AUROC 99.1% (25% coreset); 0.17 s per image at 1%; 95.4% with 16 good images (10%)."],
  ["Medical: split, baseline, metrics?", "Split by patient and hold out a hospital; nnU-Net as the baseline (best in 33 of 53 tasks, DKFZ's count); Dice + NSD plus volume error, lesions missed, false lesions per scan; per site, scanner, sex and age; inter-reader agreement as the ceiling."],
  ["Validation size for a medical claim (M5)?", "Mean Dice ± E: n = (1.96·σ/E)²: σ 0.12, E 0.02 → 139 patients; per subgroup ±0.04 → 35 each. Lesion sensitivity with lower bound ≥ 90% at 95% observed: ~127 lesions; lesions in one patient are correlated (design effect)."]
];

/* ================= quiz ================= */
const QS = [
  { id: "template", type: "order", diff: 1,
    stem: "<p>Put the parts of the case template in the order this lesson uses.</p>",
    items: ["Requirements and their numbers", "Data and labels", "Model choice", "Evaluation and thresholds", "Deployment", "Monitoring", "Failure modes", "What a senior adds"],
    start: [2, 5, 0, 7, 3, 1, 6, 4],
    explain: "<p>The order follows lesson 16.1's framework: each part needs a number from the one before. Failure modes and the senior view close the design, and the interviewer's pushback tests it.</p>" },
  { id: "stp", type: "numeric", diff: 2,
    stem: "<p>An extractor auto-accepts 95% of fields at your threshold. An invoice has 8 fields, and one flagged field sends the invoice to review. Assuming fields are independent, what share of invoices go straight through? Give a percentage.</p>",
    answer: 66.3, tol: 0.6, unit: "%",
    mistakes: { "95": "That is the per-field rate; every one of the 8 fields must pass.", "60": "That subtracts 8 × 5%; the probabilities multiply: 0.95⁸.", "5": "That is the share of fields flagged, not documents passing." },
    explain: "<p>\\(0.95^8 = 0.663\\): 66.3%. Straight-through falls quickly with the number of fields, which is why thresholds are set per field type and why low-value fields get loose thresholds.</p>" },
  { id: "docmetric", type: "single", diff: 1,
    stem: "<p>Which metric should gate the release of an invoice extractor?</p>",
    options: [
      ["Character error rate over whole pages.", "A page can have a low CER and a wrong total; the business books fields, not characters."],
      ["Field-level exact match after an agreed normalization, per field type, reported with the straight-through rate at the chosen threshold.", "Correct. It is what the accounting system receives, at the operating point the queue will run."],
      ["ANLS on DocVQA.", "A reading benchmark with partial credit; a one-digit error in an amount gets most of the credit (lesson 12.5)."],
      ["The model's average confidence.", "Confidence is a signal for routing, not a measure of correctness."]
    ], correct: [1],
    explain: "<p>Measure what the product delivers: exact fields, at the review rate you will run.</p>" },
  { id: "inject", type: "multi", diff: 2,
    stem: "<p>Your invoice pipeline gives each page to a vision–language model. Which measures reduce the risk of instructions hidden in a page? Select all that apply.</p>",
    options: [
      ["The model only fills a fixed JSON schema; separate code decides approval and payment.", "Correct. The model cannot act, whatever the page says."],
      ["Values are checked against rules and against the OCR words in their boxes.", "Correct. An injected value that disagrees with the page's visible text or arithmetic is caught."],
      ["Hidden text (present in the PDF layer, invisible when rendered) is flagged for review.", "Correct. A common hiding place for injected instructions."],
      ["A longer system prompt telling the model to ignore instructions in documents.", "It helps a little at best: instructions and page text share one token stream, so it is not a boundary (lesson 12.7)."],
      ["Raising the confidence threshold.", "An injected instruction can produce a confident output; confidence does not measure trust."]
    ], correct: [0, 1, 2],
    explain: "<p>Treat page text as untrusted data. Architecture (schema, code that decides, validation) helps; prompting does not create a boundary.</p>" },
  { id: "bandwidth", type: "numeric", diff: 1,
    stem: "<p>A city has 250 cameras streaming at 6 Mbit/s each. How much bandwidth, in Gbit/s, would sending every stream to a cloud region need?</p>",
    answer: 1.5, tol: 0.01, unit: "Gbit/s",
    mistakes: { "1500": "That is in Mbit/s; divide by 1,000.", "0.1875": "That converts to bytes; bandwidth is quoted in bits." },
    explain: "<p>\\(250 \\times 6 = 1{,}500\\) Mbit/s = 1.5 Gbit/s, around the clock, whatever the model analyses. That is why counts are computed at the edge.</p>" },
  { id: "privacy", type: "multi", diff: 2,
    stem: "<p>Which choices make a pedestrian-counting system for city streets private by design? Select all that apply.</p>",
    options: [
      ["Blur faces and plates on the edge box before anything is stored or sent.", "Correct. Hygiene by default: it costs little accuracy for counting."],
      ["Send counts and short-lived vectors; keep video for days, only where a stated purpose needs it.", "Correct. Minimization and storage limitation; the EDPB's summary of its video guidelines says a few days of storage is often enough."],
      ["Store all video for a year in case it becomes useful.", "No purpose, no proportionality: the opposite of storage limitation."],
      ["No endpoint that searches for a person by example.", "Correct. A search-by-example function turns counting into tracking (lesson 8.6)."],
      ["Add face recognition to deduplicate pedestrians.", "Counts do not need identity; 1:N face matching is biometric processing needing an Article 9 exception for everyone filmed."]
    ], correct: [0, 1, 3],
    explain: "<p>Let the purpose bound identity, retention and functions, and build a system that cannot do more than its purpose.</p>" },
  { id: "count", type: "single", diff: 3,
    stem: "<p>A counting system reports a bias of +6% (it overcounts) at one camera in the evening and is unbiased elsewhere. Frame-level detection recall there is 97%. What is the most likely cause to check first?</p>",
    options: [
      ["The detector misses people at night.", "Missing people would undercount, not overcount."],
      ["The tracker breaks tracks (for example under headlights or crowding), so one person crosses the line as two tracks.", "Correct. Overcounting with good detection points to identity switches and fragmented tracks near the line."],
      ["The model needs more parameters.", "Capacity is not indicated by a location- and time-specific bias."],
      ["The ground truth is wrong at all cameras.", "The bias appears at one camera and time only."]
    ], correct: [1],
    explain: "<p>Counts are a product of detection and tracking; per-camera, per-hour bias against human counts is the metric that finds this.</p>" },
  { id: "retailframe", type: "single", diff: 1,
    stem: "<p>A retailer's catalogue of 5,000 SKUs replaces about 200 SKUs a month. Which framing fits best?</p>",
    options: [
      ["A 5,000-class detector retrained each month.", "Each new SKU needs labelled shelf boxes and a release before it is recognized."],
      ["A class-agnostic product detector plus an embedding matched against catalogue packshots, with an unknown threshold.", "Correct. A new SKU is an index insert; the detector does not change."],
      ["A vision–language model asked to list every product on each photo.", "Hundreds of dense products per photo and changing SKU names; cost and reliability are poor at 250,000 photos a night."],
      ["OCR of every package's text.", "Useful as a signal for look-alikes, but many packages share words and many are not readable at shelf distance."]
    ], correct: [1],
    explain: "<p>When the vocabulary changes, put the vocabulary in an index, not in the classifier's weights (lessons 8.5, 16.3).</p>" },
  { id: "shelfpx", type: "numeric", diff: 2,
    stem: "<p>A 12-megapixel photo (4000 × 3000 px) is taken in portrait so that the 4000 px span a 2 m shelf height. How many pixels wide is a 75 mm product face?</p>",
    answer: 150, tol: 1, unit: "px",
    mistakes: { "112.5": "That uses 3000 px over 2 m; the long side spans the shelf height.", "37.5": "That divides 75 by 2 instead of multiplying by 2 px/mm." },
    explain: "<p>4000 px / 2000 mm = 2 px/mm, so 75 mm is 150 px: enough for an embedding at a 224-pixel input after resizing, not enough to read 5 mm price digits (10 px).</p>" },
  { id: "rate", type: "numeric", diff: 2,
    stem: "<p>A line makes 2 parts per second over an 8-hour shift. The plant accepts at most 6 false rejects per shift. What per-part false positive rate must the inspection reach? Give the answer as a number (for example 0.0001).</p>",
    answer: 0.000104, tol: 0.000002, unit: "",
    mistakes: { "0.000208": "That uses one part per second: the line makes 57,600 parts per shift.", "0.75": "That is false rejects per hour, not a rate per part." },
    explain: "<p>\\(n = 2 \\times 3600 \\times 8 = 57{,}600\\) parts; \\(p \\le 6/57{,}600 = 1.04\\times10^{-4}\\). Showing it with zero alarms needs about \\(3/p \\approx 28{,}800\\) good parts.</p>" },
  { id: "auroc", type: "single", diff: 3,
    stem: "<p>An anomaly detector reports 99.1% image-level AUROC on MVTec AD. The line needs a false positive rate of 2 × 10⁻⁴ per image. What can you conclude?</p>",
    options: [
      ["It meets the requirement: 99.1% AUROC means fewer than 1% of good images are flagged.", "AUROC is not one minus the false positive rate; it is the chance that a defective image outscores a good one, averaged over all thresholds."],
      ["Little: AUROC averages over thresholds, and MVTec AD has only 467 good test images, which can at best show a rate below about 0.64%.", "Correct. You need weeks of your own good parts at the chosen threshold."],
      ["It fails the requirement, since 0.9% of images are misclassified.", "AUROC does not give an error rate at any threshold."],
      ["Use pixel AUROC instead.", "Also threshold-free, and per pixel rather than per part."]
    ], correct: [1],
    explain: "<p>Benchmarks screen methods; the production rate is measured at the operating point on your own data, with a sample big enough for the rate (rule of three).</p>" },
  { id: "medsplit", type: "single", diff: 1,
    stem: "<p>You have 400 labelled CT scans from 320 patients at 4 hospitals. How should the test set be built?</p>",
    options: [
      ["Random 20% of slices.", "Slices of one patient land in train and test: near-duplicates leak."],
      ["Random 20% of scans.", "Some patients have two scans; their anatomy leaks between sets."],
      ["By patient, with one hospital held out entirely as a second test set.", "Correct. Patient-level splits prevent leakage; the held-out hospital estimates performance at a new site."],
      ["The 80 hardest scans chosen by a radiologist.", "A useful stress set, but not an estimate of performance on the patients the tool will see."]
    ], correct: [2],
    explain: "<p>Split by the unit that leaks (the patient) and test at a site the model has not seen, because deployment brings new scanners and protocols.</p>" },
  { id: "medsize", type: "numeric", diff: 3,
    stem: "<p>Per-patient Dice has a standard deviation of about 0.15. How many patients do you need for a 95% interval on mean Dice of ±0.03 (normal approximation)?</p>",
    answer: 97, tol: 1, unit: "patients",
    mistakes: { "10": "That forgets to square: (1.96 × 0.15 / 0.03)² = 96.04.", "25": "That uses ±0.06 or z = 1." },
    explain: "<p>\\(n = (1.96 \\times 0.15 / 0.03)^2 = 96.04\\), round up to 97. Halving the margin quadruples n; every subgroup you want to report needs its own n.</p>" },
  { id: "transfer", type: "code", diff: 3,
    stem: "<p>A colleague estimates how many reviewers a document pipeline needs:</p><pre><code>def reviewers(docs_per_day, fields, field_accept_rate, sec_per_doc=60):\n    stp = field_accept_rate                 # share of docs with no review\n    reviewed = docs_per_day * (1 - stp)\n    return reviewed * sec_per_doc / 3600 / 7</code></pre><p>With 8 fields and a 97% field accept rate, what is the main error?</p>",
    options: [
      ["Dividing by 7 is wrong; reviewers work 8 hours.", "Seven productive hours is a stated assumption; it is not the main error."],
      ["The straight-through rate is the per-field rate; it should be the rate to the power of the number of fields, 0.97⁸ ≈ 0.78, so reviewed documents are about 7 times more than estimated.", "Correct. 22% of documents reach a person, not 3%."],
      ["The function should use the number of wrong fields, not reviewed documents.", "Review effort follows flagged fields and documents, not only wrong ones."],
      ["sec_per_doc should depend on the threshold only.", "It depends on how many fields are flagged per document; a refinement, not the main error."]
    ], correct: [1],
    explain: "<p>One flagged field sends the document to review, so \\(\\text{STP} = (\\text{accept rate})^k\\): \\(0.97^8 = 0.784\\), 21.6% reviewed against 3%.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "welds", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that inspects spot welds on car bodies at the end of a body-in-white line: about 4,000 welds per body, one body per minute, two shifts a day. A missed bad weld is a safety issue; a false reject stops the line for a manual check.",
    model: `<p><b>Clarify and numbers.</b> 4,000 welds × 60 bodies/h × 16 h = 3.84 M weld inspections a day. What does a false reject cost (a stop, minutes of a worker)? Agree a budget, say 2 false stops per shift: per-weld false positive rate ≤ 2 / (4,000 × 480) ≈ 1.0 × 10⁻⁶. Showing that takes about 3 / p ≈ 2.9 M good welds with no alarm, most of a day's 3.84 M: production volume in shadow mode, not a test set, and over weeks so that lighting, tips and steel lots vary.</p>
<p><b>Data.</b> Good welds are plentiful; bad welds are rare and varied. Use destructive test results and existing ultrasonic checks as labels; collect images under fixed lighting from robots or fixed cameras.</p>
<p><b>Model.</b> Anomaly detection on good welds (memory bank of patch features, PatchCore-style) as the first stage, plus a supervised classifier for known defect types; a second stage for alarms (another view, a higher-resolution crop, or ultrasonic re-test) so that the first stage can run at higher recall.</p>
<p><b>Evaluation.</b> Recall per defect type against destructive tests; false alarms per shift measured over weeks at the chosen threshold; per robot cell and per weld location.</p>
<p><b>Deployment and monitoring.</b> Edge per cell; images stored for all alarms and a random sample; false alarm control chart per shift; lighting checks with a reference panel; re-check outcomes as labels.</p>`,
    must: ["Turns the false-stop budget into a per-weld false positive rate", "Uses anomaly detection or a two-stage design because defects are rare", "Validation on production volumes at the chosen threshold, not AUROC on a benchmark"],
    nice: ["A second stage or human re-check for alarms", "Slices by cell, weld location and lighting"],
    senior: ["Notes that a 10⁻⁶ rate cannot be shown on a small test set (rule of three) and plans weeks of shadow running"],
    flags: ["Quotes AUROC as the acceptance metric", "Supervised detector trained on a handful of defects only"],
    follow: ["How would you set the second stage's threshold?", "A new steel supplier changes the weld's look: what happens?", "Where do labels for missed defects come from?"] },
  { id: "parking", code: "S", label: "System design", diff: 2,
    prompt: "A city wants on-street parking occupancy per block, updated every minute, from 1,200 existing street cameras, to guide drivers in an app. Design it.",
    model: `<p><b>Clarify.</b> Occupancy per block, not per car identity: no identification needed. Can video leave the camera site? Assume not, for privacy and bandwidth.</p>
<p><b>Numbers.</b> 1,200 cameras × 8 Mbit/s = 9.6 Gbit/s if streamed; one frame per 10 s per camera is enough for occupancy: 120 frames/s for the city. Edge boxes or the camera's own processor; send counts per block (bytes per minute).</p>
<p><b>Data.</b> Frames sampled across cameras, hours, seasons, rain and night; labels: parking-space polygons per camera (done once per camera view) and occupied or free per space on sampled frames.</p>
<p><b>Model.</b> A small vehicle detector or a per-space classifier on crops; per-camera calibration of space polygons; temporal smoothing over a few frames.</p>
<p><b>Evaluation.</b> Per-space accuracy and per-block occupancy error against human labels, per camera, night and weather; product metric: the share of app suggestions where a space was actually free.</p>
<p><b>Privacy and monitoring.</b> Blur faces and plates on the edge; no video stored centrally; per-camera health (camera moved breaks polygons: detect with a background or keypoint check); seasonal drift.</p>`,
    must: ["Computes bandwidth and chooses edge processing", "Avoids identity: occupancy per space or block", "Evaluates per camera and condition against human labels"],
    nice: ["Low frame rate justified by the product's update interval", "Detects camera moves that invalidate space polygons"],
    senior: ["Links the product metric (a free space actually found) to the model metric, and notes that occlusion by passing traffic needs temporal smoothing"],
    flags: ["Reads licence plates without a reason", "Streams all video to the cloud"],
    follow: ["How do you label spaces for 1,200 cameras cheaply?", "Snow hides the lines: what then?", "Drivers report wrong suggestions: how do you use that?"] },
  { id: "stpdrop", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your invoice pipeline's straight-through rate fell from 72% to 45% overnight. Accuracy on the gold set is unchanged. What do you check, in what order?",
    model: `<p><b>Where.</b> Slice the drop by supplier, field and rule: is it one big supplier, one field, one rule?</p>
<p><b>Likely causes.</b> (1) A large supplier changed its invoice layout or format (date, currency): its fields now fall below threshold. (2) A rule fires more (a master-data update removed suppliers; a tax rate changed). (3) An upstream change: scanner resolution, a PDF generator now rasterizes text, a new email channel compresses images. (4) A model or prompt version changed (check the release log and pinned API versions). (5) Confidence calibration shifted after an update, so the same accuracy gives lower scores.</p>
<p><b>Why the gold set did not move.</b> It is frozen and does not contain the new layout: it measures the old distribution. Add recent pages to a rolling audit set.</p>
<p><b>Fix.</b> For a layout change: route that supplier to review, add its corrected fields as labels, re-check thresholds per field; for calibration: refit on recent reviewed fields.</p>`,
    must: ["Slices the drop by supplier, field and rule", "Considers a distribution change not covered by the frozen gold set", "Checks model, prompt and upstream versions"],
    nice: ["Confidence calibration as a cause even with unchanged accuracy", "A rolling audit set of recent production pages"],
    senior: ["Explains why STP is more sensitive than accuracy: one field below threshold sends the whole document to review"],
    flags: ["Lowers the threshold globally to restore STP", "Retrains immediately without finding the cause"],
    follow: ["How would you alert on this before it hit the queue?", "The supplier's new layout is permanent: how fast can you adapt?", "What if the drop came with no change in any slice?"] },
  { id: "newhospital", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A kidney-tumour segmentation model with mean Dice 0.88 on your internal test set reaches 0.79 at a newly connected hospital, and radiologists there edit most results. How do you investigate and what do you change?",
    model: `<p><b>Check the input first.</b> Scanner vendor and model, slice thickness and spacing, contrast phase, reconstruction kernel, field of view; compare their distribution with training. Check preprocessing parity: spacing resampling, intensity clipping, orientation from DICOM headers (lesson 0.1's class of bugs).</p>
<p><b>Then the population.</b> Age, tumour size, more cysts, different referral patterns; Dice drops sharply on small tumours, so a shift to smaller tumours alone lowers mean Dice.</p>
<p><b>Then the labels.</b> Are the radiologists' edits following a different protocol (for example including the cyst wall)? Inter-reader agreement sets the ceiling.</p>
<p><b>Measure properly.</b> Have two radiologists label a sample from the new site; compute Dice, NSD, volume error and missed tumours per slice of the data above, with intervals.</p>
<p><b>Change.</b> Fix preprocessing bugs; add the site's labelled cases to training (fine-tune or retrain nnU-Net with the site in the data); per-site monitoring of edit size; under a regulated device, treat the update as a planned change.</p>`,
    must: ["Checks acquisition and preprocessing differences before the model", "Slices by tumour size and other case mix", "Labels a sample from the new site to measure, with intervals"],
    nice: ["Label protocol differences between sites", "Uses radiologist edit size as a monitoring signal"],
    senior: ["Notes that the original split should have held out a hospital, and that the update follows the device's change process"],
    flags: ["Tunes the threshold on the new hospital's edited cases and reports Dice on the same cases", "Blames the radiologists"],
    follow: ["How many cases from the new site do you need?", "Can you use the edits as training labels?", "How would you have predicted this before connecting the hospital?"] },
  { id: "anovssup", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A new product line starts next month. You will have 20,000 images of good parts and about 40 images of defects of three known types. Compare anomaly detection, supervised defect detection and a combination, and derive what false-positive rate you need for a line making 1 part per second with a budget of 3 false rejects per 8-hour shift.",
    model: `<p><b>Anomaly detection (PatchCore-style).</b> Trained on good parts only: no defect labels, catches unseen defect types, fast to set up (memory bank of patch features). Weaknesses: anything unusual alarms (new variant, lighting, dust), subtle defects that look normal to the features are missed, and the threshold must be set on good production. PatchCore reaches 99.1% image AUROC on MVTec AD, and 95.4% with 16 good images, but AUROC is not the operating point.</p>
<p><b>Supervised.</b> Learns exactly the known defect types and can be precise for them; 40 images in three types is too few to cover their variation, and unseen types are missed.</p>
<p><b>Combination.</b> Anomaly stage for coverage; supervised head for known types (better precision); alarms re-checked; defects found become supervised labels over time.</p>
<p><b>Rate.</b> n = 3,600 × 8 = 28,800 parts; p ≤ 3 / 28,800 = 1.04 × 10⁻⁴; to show it with zero alarms, about 3/p = 28,800 good parts, one full shift; with 20,000 good images available, hold out at least a shift's worth of production for validation, separate from the memory bank.</p>`,
    must: ["States the strengths and weaknesses of each, including unseen defect types", "Computes p ≤ 1.04 × 10⁻⁴", "Sizes the validation with the rule of three"],
    nice: ["Keeps validation images separate from the memory bank", "A path where found defects become supervised labels"],
    senior: ["Explains why AUROC on a benchmark does not answer the question, and plans a shadow run on production"],
    flags: ["Trains a supervised detector on 40 images and reports its accuracy on the same distribution", "Picks a threshold from AUROC"],
    follow: ["The first week's alarm rate is ten times the budget: what next?", "How do you handle two product variants?", "When would you drop the anomaly stage?"] }
];

Course.lesson({
  id: "m16-l06",
  setup() {
    if ($("#cs6Size")) Sizer.init();
    if ($("#cs6Queue")) Queue.init();
    if ($("#cs6Alarm")) Alarm.init();
    if ($("#cs6Drill")) Drill.init();
    Course.onTheme(() => { if ($("#cs6Queue")) Queue.render(); if ($("#cs6Alarm")) Alarm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
