/* Lesson 16.1 · The system design interview */
(function () {
"use strict";
const { $, css, svgEl, segInit, makeStore } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const money = (n) => "$" + (n >= 100 ? comma(n) : f2(n));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const num = (id, def) => { const v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : def; };

/* ================= shared formulas (M1–M5) ================= */
const RES = [[1280, 720, "720p"], [1920, 1080, "1080p"], [3840, 2160, "4K"]];
const BITRATE = [5, 8, 35];            /* YouTube's recommended SDR upload rates at 24–30 fps (Mbit/s), 4K at the low end of 35–45 */
const L4_PRICE = 0.7068;               /* Google Cloud g2-standard-4, on-demand, read 28 Dec 2026 */
const EFF = 36.3;                      /* assumption: 30% of the L4's dense FP16 peak (121 TFLOP/s) */
const VITB = 17.6;                     /* ViT-B/16 at 224 px, GMACs (lesson 10.3) */
const DECODE_MS_PER_MP = 5;            /* JPEG decode on one core, lesson 5.5 */
const UPLOAD_MP = 2;                   /* assumption for the decode estimate */
const HOURS_MONTH = 730;

function perGpu(gmacs, effTflops) { return effTflops * 1e12 / (2 * gmacs * 1e9); }
function sizeSystem(p) {
  const r = {};
  if (p.mode === 0) { r.avg = p.cams * p.fps; r.peak = r.avg; }
  else { r.avg = p.uploads / 86400; r.peak = r.avg * p.peakFactor; }
  r.X = perGpu(p.gmacs, p.eff);
  r.gpus = Math.max(1, Math.ceil(r.peak / (r.X * p.util)));
  r.rho = r.peak / (r.gpus * r.X);
  r.p99q = Math.log(100) / (r.X - r.peak / r.gpus) * 1000;
  r.gpuMonth = r.gpus * p.gpuPrice * HOURS_MONTH;
  if (p.mode === 0) {
    r.ingestMbps = p.cams * p.bitrate;
    r.gbDay = p.cams * p.bitrate * 1e6 * 86400 / 8 / 1e9;
  } else {
    r.ingestMbps = r.peak * p.mbPerImage * 8;
    r.gbDay = p.uploads * p.mbPerImage / 1000;
    r.decodeCores = r.peak * DECODE_MS_PER_MP * UPLOAD_MP / 1000;
  }
  r.tbStored = r.gbDay * p.retention / 1000;
  r.storMonth = r.gbDay * p.retention * 1e9 / Math.pow(2, 30) * p.storPrice;
  r.imgsMonth = r.avg * 86400 * 365 / 12;
  r.per1k = r.gpuMonth / (r.imgsMonth / 1000);
  return r;
}
function rhoMax(mu, Tms) { return 1 - Math.log(100) / (mu * Tms / 1000); }
function idxBytes(kind, d) { return { flat32: 4 * d, hnswSQ8: d + 8 * 32, ivfpq: 64 + 8 }[kind]; }
function labelHours(n, a, t, k, r) { return n * a * t * k / 3600 * (1 + r); }
function wilson(p, n) { const z = 1.96, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [c - h, c + h]; }

/* ================= the design loop diagram ================= */
const Loop = {
  render() {
    const svg = $("#sd1Loop"); if (!svg) return; clear(svg);
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), soft = css("--accent-soft"), surf = css("--surface"), line = css("--line");
    const cx = 230, cy = 140, R = 92;
    const loop = ["Data", "Model", "Evaluation", "Deployment", "Monitoring", "Iteration"];
    const pts = loop.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / loop.length; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
    const arrow = (x1, y1, x2, y2, col) => {
      svgEl("line", { x1, y1, x2, y2, stroke: col, "stroke-width": 1.6 }, svg);
      const a = Math.atan2(y2 - y1, x2 - x1), s = 7;
      svgEl("polygon", { points: `${x2},${y2} ${x2 - s * Math.cos(a - 0.4)},${y2 - s * Math.sin(a - 0.4)} ${x2 - s * Math.cos(a + 0.4)},${y2 - s * Math.sin(a + 0.4)}`, fill: col }, svg);
    };
    const shorten = (p, q, d) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy); return [p[0] + dx / L * d, p[1] + dy / L * d]; };
    for (let i = 0; i < loop.length; i++) {
      const p = pts[i], q = pts[(i + 1) % loop.length];
      const a = shorten(p, q, 30), b = shorten(q, p, 30);
      arrow(a[0], a[1], b[0], b[1], acc);
    }
    pts.forEach((p, i) => {
      svgEl("rect", { x: p[0] - 44, y: p[1] - 13, width: 88, height: 26, rx: 6, fill: i === 0 ? soft : surf, stroke: acc, "stroke-width": 1.2 }, svg);
      txt(svg, { x: p[0], y: p[1] + 4.5, "text-anchor": "middle", "font-size": 12.5 }, loop[i], `fill:${ink}`);
    });
    [["1 Clarify", 22], ["2 Requirements", 62]].forEach(([s, y]) => {
      svgEl("rect", { x: 6, y: y - 13, width: 100, height: 26, rx: 6, fill: surf, stroke: line, "stroke-width": 1.2 }, svg);
      txt(svg, { x: 56, y: y + 4.5, "text-anchor": "middle", "font-size": 12 }, s, `fill:${ink}`);
    });
    arrow(56, 35, 56, 49, mut);
    arrow(106, 62, pts[0][0] - 46, pts[0][1] + 4, mut);
    txt(svg, { x: cx, y: cy + 4, "text-anchor": "middle", "font-size": 11.5 }, "the loop runs", `fill:${mut}`);
    txt(svg, { x: cx, y: cy + 19, "text-anchor": "middle", "font-size": 11.5 }, "for the system's life", `fill:${mut}`);
  }
};

/* ================= requirements-to-numbers calculator ================= */
const Req = {
  mode: 0, res: 1,
  init() {
    segInit("sd1RqMode", 0, v => { this.mode = v; this.render(); });
    segInit("sd1RqRes", 1, v => { this.res = v; $("#sd1RqBr").value = BITRATE[v]; this.render(); });
    $("#sd1RqMod").addEventListener("change", () => { const v = $("#sd1RqMod").value; if (v !== "custom") $("#sd1RqG").value = v; this.render(); });
    $("#sd1RqG").addEventListener("input", () => { const v = $("#sd1RqG").value; $("#sd1RqMod").value = (v === "4.1" || v === "17.6") ? v : "custom"; this.render(); });
    ["sd1RqCams", "sd1RqFps", "sd1RqBr", "sd1RqUp", "sd1RqPk", "sd1RqMb", "sd1RqEff", "sd1RqU", "sd1RqPr", "sd1RqRet", "sd1RqSp"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  params() {
    return {
      mode: this.mode, cams: +$("#sd1RqCams").value, fps: +$("#sd1RqFps").value, bitrate: num("#sd1RqBr", 8),
      uploads: num("#sd1RqUp", 5) * 1e6, peakFactor: +$("#sd1RqPk").value, mbPerImage: num("#sd1RqMb", 0.5),
      gmacs: num("#sd1RqG", VITB), eff: num("#sd1RqEff", EFF), util: +$("#sd1RqU").value,
      gpuPrice: Math.max(0, parseFloat($("#sd1RqPr").value) || 0), retention: +$("#sd1RqRet").value,
      storPrice: Math.max(0, parseFloat($("#sd1RqSp").value) || 0)
    };
  },
  render() {
    document.querySelectorAll("#sd1Req .sd1-cam").forEach(e => { e.hidden = this.mode !== 0; });
    document.querySelectorAll("#sd1Req .sd1-up").forEach(e => { e.hidden = this.mode !== 1; });
    $("#sd1RqCamso").textContent = comma(+$("#sd1RqCams").value);
    $("#sd1RqFpso").textContent = $("#sd1RqFps").value;
    $("#sd1RqPko").textContent = (+$("#sd1RqPk").value).toFixed(1) + "×";
    $("#sd1RqUo").textContent = Math.round(+$("#sd1RqU").value * 100) + "%";
    $("#sd1RqReto").textContent = $("#sd1RqRet").value + " d";
    const p = this.params(), r = sizeSystem(p);
    const rows = [
      ["Load at peak", comma(r.peak) + " img/s", "average " + (r.avg < 100 ? f1(r.avg) : comma(r.avg)) + " img/s"],
      ["GPUs (M1)", String(r.gpus), comma(r.X) + " img/s each; " + Math.round(r.rho * 100) + "% busy at peak"],
      ["Queueing p99 (M2)", f1(r.p99q) + " ms", "M/M/1 at the peak load per GPU"],
      ["Compute per month", money(r.gpuMonth), money(r.per1k * 1000) + " per million images"],
      ["Ingest bandwidth", r.ingestMbps >= 1000 ? f2(r.ingestMbps / 1000) + " Gbit/s" : comma(r.ingestMbps) + " Mbit/s", p.mode === 0 ? "all streams, sent to one place" : "at peak"],
      ["Stored per day", r.gbDay >= 1000 ? f1(r.gbDay / 1000) + " TB" : comma(r.gbDay) + " GB", "at retention: " + (r.tbStored >= 1000 ? f2(r.tbStored / 1000) + " PB" : comma(r.tbStored) + " TB")],
      ["Storage per month", money(r.storMonth), "at the retention period"],
      p.mode === 1 ? ["JPEG decode", f1(r.decodeCores) + " cores", "at peak, ~" + UPLOAD_MP + " MP per upload"] : ["Video decode", "hardware", "NVDEC on the GPU (the L4 has 4)"]
    ];
    $("#sd1RqRes2").innerHTML = resHTML(rows);
    const ratio = r.storMonth / Math.max(r.gpuMonth, 1e-9);
    let msg;
    if (ratio > 2) msg = `Storage costs ${f1(ratio)}× the GPUs: retention and where the video lives decide this design, not the model.`;
    else if (ratio < 0.5) msg = `Compute costs ${f1(1 / Math.max(ratio, 1e-9))}× the storage: model cost and utilization are the levers here.`;
    else msg = "Compute and storage cost about the same: both need a design decision.";
    if (r.rho < 0.3) msg += ` The GPUs are mostly idle (${Math.round(r.rho * 100)}% at peak); share them with other models, or batch work to them.`;
    $("#sd1RqOut").textContent = msg;
  }
};

/* ================= 45-minute planner ================= */
const PHASES = ["Clarify", "Requirements and numbers", "Data", "Model", "Evaluation", "Deployment", "Monitoring and iteration", "Deep dive and wrap-up"];
const AREAS = [
  { name: "Problem navigation", phases: [0, 1], min: 5 },
  { name: "Numbers", phases: [1], min: 3 },
  { name: "Training data", phases: [2], min: 5 },
  { name: "Modeling", phases: [3], min: 6 },
  { name: "Evaluation", phases: [4], min: 5 },
  { name: "Deployment", phases: [5], min: 4 },
  { name: "Monitoring", phases: [6], min: 3 },
  { name: "Depth", phases: [7], min: 5 }
];
const PLANS = [
  [4, 4, 7, 8, 6, 5, 4, 7],
  [2, 0, 3, 25, 4, 7, 0, 4],
  [10, 8, 15, 10, 2, 0, 0, 0]
];
function coverage(m) {
  const cov = AREAS.map(a => Math.min(1, a.phases.reduce((s, i) => s + m[i], 0) / a.min));
  return { cov, score: cov.reduce((s, c) => s + c, 0) / cov.length, total: m.reduce((s, v) => s + v, 0) };
}
const Plan = {
  m: PLANS[0].slice(), setPre: null,
  init() {
    const box = $("#sd1PlRows");
    box.innerHTML = PHASES.map((p, i) => `<label class="ctl"><span>${p}</span><input type="range" id="sd1PlM${i}" min="0" max="25" step="1"><output id="sd1PlM${i}o"></output></label>`).join("");
    PHASES.forEach((_, i) => $("#sd1PlM" + i).addEventListener("input", () => { this.m[i] = +$("#sd1PlM" + i).value; this.setPre(3); this.render(); }));
    this.setPre = segInit("sd1PlPre", 0, v => { if (v < 3) this.m = PLANS[v].slice(); this.render(); });
    this.render();
  },
  render() {
    PHASES.forEach((_, i) => { $("#sd1PlM" + i).value = this.m[i]; $("#sd1PlM" + i + "o").textContent = this.m[i] + " min"; });
    const c = coverage(this.m);
    $("#sd1PlBars").innerHTML = AREAS.map((a, i) => { const v = c.cov[i], cls = v >= 1 ? "ok" : v >= 0.5 ? "mid" : "low";
      return `<div class="sd1-brow"><span class="sd1-bl">${a.name}</span><span class="sd1-bt"><span class="sd1-bf sd1-${cls}" style="width:${Math.round(v * 100)}%"></span></span><span class="sd1-bv">${Math.round(v * 100)}%</span></div>`; }).join("");
    const empty = AREAS.filter((_, i) => c.cov[i] === 0).map(a => a.name.toLowerCase());
    let out = `Total ${c.total} min${c.total !== 45 ? (c.total > 45 ? ` — ${c.total - 45} over the round` : ` — ${45 - c.total} unplanned`) : ""}. Coverage score ${Math.round(c.score * 100)}%.`;
    if (empty.length) out += ` Not reached at all: ${empty.join(", ")}.`;
    $("#sd1PlOut").textContent = out;
  }
};

/* ================= worked example step-through ================= */
const NEW_IMG_DAY = 100000, PEAK = 3, RAM_GB = 64;
function walkNumbers(qPerDay, nImg, d) {
  const X = perGpu(VITB, EFF), avg = qPerDay / 86400, peak = avg * PEAK;
  const gpus = Math.max(1, Math.ceil(peak / (X * 0.7)));
  const flat = nImg * idxBytes("flat32", d) / 1e9, hnsw = nImg * idxBytes("hnswSQ8", d) / 1e9, pq = nImg * idxBytes("ivfpq", d) / 1e9;
  const index = hnsw <= RAM_GB ? "hnsw" : (pq <= RAM_GB ? "ivfpq" : "shard");
  return {
    X, avg, peak, gpus, load: peak / (gpus * X), flat, hnsw, pq, index,
    scan: nImg * 4 * d / 20e9, embedH: nImg / X / 3600, embedCost: nImg / X / 3600 * L4_PRICE, newSec: NEW_IMG_DAY / X,
    w2000: wilson(0.8, 2000), w200: wilson(0.8, 200), labelH: labelHours(2000, 1, 60, 2, 0.1)
  };
}
const Walk = {
  step: 0, setStep: null,
  init() {
    this.setStep = segInit("sd1WkStep", 0, v => { this.step = v; this.render(); });
    $("#sd1WkPrev").addEventListener("click", () => { this.step = Math.max(0, this.step - 1); this.setStep(this.step); this.render(); });
    $("#sd1WkNext").addEventListener("click", () => { this.step = Math.min(7, this.step + 1); this.setStep(this.step); this.render(); });
    ["sd1WkQ", "sd1WkN"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    $("#sd1WkD").addEventListener("change", () => this.render());
    this.render();
  },
  steps(n, nImg, d) {
    const gb = (x) => x >= 100 ? comma(x) + " GB" : (x >= 10 ? f1(x) : f2(x)) + " GB";
    const half = (w) => f1((w[1] - w[0]) / 2 * 100);
    const idxDecision = n.index === "hnsw"
      ? `HNSW with 32 links over 8-bit codes: ${gb(n.hnsw)}, fits in a ${RAM_GB} GB slice of RAM per replica; measure its recall@10 against exact search (target 0.95).`
      : n.index === "ivfpq"
        ? `HNSW over 8-bit codes would need ${gb(n.hnsw)}, more than ${RAM_GB} GB. Use IVF-PQ with 64-byte codes (${gb(n.pq)}) and exact re-ranking of the top 100 from full vectors on SSD.`
        : `Even 72 bytes per vector is ${gb(n.pq)}: shard the index over several machines by vector id, search all shards and merge (lesson 8.5).`;
    return [
      { t: "Clarify", q: "Upload or live camera? What is a failure? What labels exist?", dec: "Uploaded photo, online, cloud. A missing exact match is the main failure; a wrong similar item is cheap. No labelled user photos; catalogue photos and purchase logs exist.", nb: "Error cost: a lost sale, not harm. So high recall at 10, no human review.", weak: "\"I'd use a ViT with triplet loss and FAISS.\" A model before any requirement." },
      { t: "Requirements as numbers", q: "How much, how fast?", dec: `Assume ${f1(nImg / 1e6)} M catalogue images, ${f1(n.avg * 86400 / 1e6)} M searches a day, peak ${PEAK}× the average, p99 under 300 ms on the server.`, nb: `${n.avg < 100 ? f1(n.avg) : comma(n.avg)} searches/s on average, ${comma(n.peak)} at peak.`, weak: "\"It needs to be fast and scale.\" Nothing the interviewer can check." },
      { t: "Data", q: "Where do positive pairs come from, and what is the risk?", dec: "Catalogue photos of one product (free, studio only); query photos joined to purchases (noisy, biased to what the old system found); a few thousand annotated user photos (clean, covers the studio-to-phone gap). Split by product.", nb: `Annotating 2,000 user photos: ${f1(n.labelH)} h at 60 s each, 2 annotators, 10% adjudication (assumptions).`, weak: "\"Train on the catalogue images.\" Studio-to-studio pairs never show the phone-photo gap." },
      { t: "Model", q: "Which model, and what does it cost?", dec: "A frozen DINOv2 or SigLIP 2 baseline in a day; then ViT-B/16 fine-tuned with a metric loss and phone-like augmentations; optional object crop before embedding.", nb: `~${comma(n.X)} img/s per L4 (assumed efficiency): ${n.gpus} GPU${n.gpus > 1 ? "s" : ""} at ${Math.round(n.load * 100)}% for the peak, plus one spare. Catalogue embedding: ${f1(n.embedH)} GPU-hours, ${money(n.embedCost)}.`, weak: "Ten minutes on attention heads, none on cost or a baseline." },
      { t: "Index", q: "Can we scan, or do we need an approximate index?", dec: idxDecision, nb: `Flat FP32: ${gb(n.flat)}; one exact scan at 20 GB/s takes ${n.scan >= 1 ? f1(n.scan) + " s" : comma(n.scan * 1000) + " ms"}. HNSW-SQ8 ${gb(n.hnsw)}; IVF-PQ ${gb(n.pq)}.`, weak: "\"FAISS will handle it.\" No size, no recall target." },
      { t: "Evaluation", q: "How will we know it works?", dec: "Product-level recall@10 on a frozen set of real user photos of held-out products, by category; index recall against exact search; p99 in a load test at the peak; then an A/B test on add-to-cart per search session.", nb: `2,000 queries at recall 0.80: ±${half(n.w2000)} points (Wilson 95%).`, weak: "\"We'll check the accuracy.\" No metric, no test set, no size." },
      { t: "Launch and cold start", q: "How do we release, and what about new products?", dec: "Query path (decode, embed, search, re-rank) and indexing path (embed and insert new photos). Shadow traffic, then the A/B test; text search stays as the fallback. New categories: per-category gate and a general-model fallback.", nb: `${comma(NEW_IMG_DAY)} new images a day: ${comma(n.newSec)} GPU-seconds to embed, inserted online.`, weak: "Launch not mentioned." },
      { t: "Monitoring and the loop", q: "How do we see it break, and how does it improve?", dec: "Low-similarity rate, zero-click rate, query-embedding drift, daily index recall on a sample, and a weekly audit of random queries. Failed and low-similarity queries feed next month's labelling.", nb: `A 200-query weekly audit at recall 0.80: ±${half(n.w200)} points, enough to see a large drop.`, weak: "Ends at \"deploy the model\"." }
    ];
  },
  render() {
    const nImg = num("#sd1WkN", 10) * 1e6, q = num("#sd1WkQ", 5) * 1e6, d = +$("#sd1WkD").value;
    const n = walkNumbers(q, nImg, d), s = this.steps(n, nImg, d)[this.step];
    $("#sd1WkCard").innerHTML = `<h4>Step ${this.step + 1} of 8 · ${s.t}</h4>
      <dl><dt>Question</dt><dd>${s.q}</dd><dt>Decision</dt><dd>${s.dec}</dd><dt>The number</dt><dd>${s.nb}</dd><dt>A weak alternative</dt><dd>${s.weak}</dd></dl>`;
    $("#sd1WkPrev").disabled = this.step === 0; $("#sd1WkNext").disabled = this.step === 7;
  }
};

/* ================= answer self-check ================= */
const CK_ITEMS = [
  ["Asked clarifying questions that change the design (online or batch, edge or cloud, volumes, labels)", 2],
  ["Stated what each error type costs, and which is worse", 2],
  ["Gave the peak load and the hardware count as numbers", 2],
  ["Gave a latency budget, bandwidth, storage or money as numbers", 1],
  ["Said where labels come from, what they cost and how they are biased", 2],
  ["Split the data honestly (by site, time, product or patient)", 1],
  ["Proposed a simple baseline first, then a model justified by the budget", 1],
  ["Gave architecture details: input resolution, loss, training recipe", 1],
  ["Defined the offline metric, the test set and its size, and a launch gate", 2],
  ["Described serving: where it runs, batching, the index or the queue", 1],
  ["Described the release: shadow, canary or A/B test, and rollback", 2],
  ["Listed monitoring signals and an audit", 1],
  ["Named failure modes and how each would be seen", 1],
  ["Closed the loop: how production failures become new data", 1]
];
const CK_PROMPTS = [
  { p: "Design a system that counts customers entering and leaving 500 stores, two entrance cameras each, for daily footfall reports to store managers.", key: 2, hint: "the error that matters is a biased count, not a missed frame: say how you would measure counting error against hand counts per store, and whether a 2% bias is acceptable." },
  { p: "Design visual inspection for a bottling line running 20 bottles per second, where defects are rare and few defect images exist.", key: 1, hint: "a missed defect against a false reject: put a cost on each, because it sets the threshold and the alarms per shift." },
  { p: "Design a system that reads the meter value from photos that utility customers upload with their monthly reading.", key: 8, hint: "the gate is field-level accuracy on real customer photos, and the share sent to human review at a chosen confidence threshold." }
];
const Chk = {
  prompt: 0, store: null, ticks: {},
  init() {
    this.store = makeStore("m16-l01");
    this.ticks = this.store.get("sd1ck", {}) || {};
    segInit("sd1CkP", 0, v => { this.prompt = v; this.render(); });
    $("#sd1CkList").innerHTML = CK_ITEMS.map((it, i) => `<label class="check"><input type="checkbox" id="sd1Ck${i}"> ${it[1] === 2 ? "★ " : ""}${it[0]}</label>`).join("");
    CK_ITEMS.forEach((_, i) => $("#sd1Ck" + i).addEventListener("change", () => { this.save(); this.render(); }));
    $("#sd1CkClear").addEventListener("click", () => { CK_ITEMS.forEach((_, i) => { $("#sd1Ck" + i).checked = false; }); this.save(); this.render(); });
    this.render(true);
  },
  save() { this.ticks[this.prompt] = CK_ITEMS.map((_, i) => $("#sd1Ck" + i).checked ? 1 : 0); this.store.set("sd1ck", this.ticks); },
  render(load) {
    const pr = CK_PROMPTS[this.prompt];
    if (load !== false) { const t = this.ticks[this.prompt] || []; CK_ITEMS.forEach((_, i) => { $("#sd1Ck" + i).checked = !!t[i]; }); }
    $("#sd1CkPrompt").textContent = "Prompt: " + pr.p;
    const tot = CK_ITEMS.reduce((s, it) => s + it[1], 0);
    let got = 0; const miss = [];
    CK_ITEMS.forEach((it, i) => { if ($("#sd1Ck" + i).checked) got += it[1]; else miss.push(i); });
    miss.sort((a, b) => CK_ITEMS[b][1] - CK_ITEMS[a][1]);
    $("#sd1CkRes").innerHTML = resHTML([
      ["Coverage", Math.round(got / tot * 100) + "%", got + " of " + tot + " points"],
      ["Starred items", CK_ITEMS.filter((it, i) => it[1] === 2 && $("#sd1Ck" + i).checked).length + " of " + CK_ITEMS.filter(it => it[1] === 2).length, "requirements, data, evaluation, release"]
    ]);
    let out = miss.length ? "Missing: " + miss.slice(0, 4).map(i => (CK_ITEMS[i][1] === 2 ? "★ " : "") + CK_ITEMS[i][0].toLowerCase()).join("; ") + (miss.length > 4 ? "; and " + (miss.length - 4) + " more." : ".") : "Every item covered.";
    out += " For this prompt, " + pr.hint;
    $("#sd1CkOut").textContent = out;
  }
};

/* ================= flashcards ================= */
const CARDS = [
  ["The eight steps of a CV design answer, in order?", "Clarify → requirements as numbers → data → model → evaluation → deployment → monitoring → iteration (back to data). Each step needs a number from the one before: the error cost picks the metric, the load picks the model's budget, the evaluation plan picks the data you collect."],
  ["Five clarifying questions that change a vision design?", "Online or batch? Edge or cloud (may pixels leave)? What does each error cost? What labels exist? What volumes (images/s, gallery size)? Ask in ~3 minutes; state assumptions with numbers for the rest."],
  ["What do published guides say is scored?", "Anand (interviewing.io, Meta MLE): problem navigation, training data, feature engineering, modeling, evaluation and deployment; weights shift for generalists vs specialists. Hello Interview: structured thinking, baseline first, metrics tied to business, senior: core challenge, cost, monitoring. Xu: red flags are answering before understanding, over-engineering, stubbornness."],
  ["GPUs for a load (M1)?", "X = F_eff / (2·MACs) images/s per GPU; G = ⌈λ_peak / (X·u)⌉, plus a spare. 200 cameras × 5 fps with ViT-B/16 (17.6 GMACs) at 36.3 TFLOP/s: X ≈ 1,031, G = ⌈1.39⌉ = 2."],
  ["Utilization allowed by a p99 target (M2)?", "M/M/1: t99 = ln100/(μ − λ) ≤ T ⇒ ρ ≤ 1 − ln100/(μT). μ = 1,031/s, T = 20 ms: 0.78. μ = 162/s (6.16 ms), T = 50 ms: 0.43. A batching window w leaves T − w."],
  ["Video storage per camera (M3)?", "bit rate × 86,400 / 8. At 8 Mbit/s (1080p): 86.4 GB per camera per day. 200 cameras × 30 days = 518 TB, ~$9,656/month at $0.020/GiB-month: nine times the GPUs for that system."],
  ["Index memory for 10 M × 768-D (M4)?", "Flat FP32 4d: 30.7 GB (1.5 s per exact scan at 20 GB/s). HNSW (M = 32) over SQ8, d + 8M: 10.2 GB. IVF-PQ 64-byte codes + 8-byte ids: 0.72 GB, then exact re-ranking of the top 100."],
  ["Labelling cost (M5)?", "Hours = n·a·t·k/3600·(1 + review). 2,000 user photos × 60 s × 2 annotators × 1.1 = 73 h, ~$1,100 at an assumed $15/h. Extreme clicking ~7 s per box vs ~35 s drawn: the time per label is the biggest lever."],
  ["A 45-minute plan for a vision round?", "Clarify 4, numbers 4, data 7, model 8, evaluation 6, deployment 5, monitoring 4, deep dive 7. Published budgets (Xu; Hello Interview) leave a third or more for depth and at most about a quarter for the model."],
  ["Recovering from a redirect?", "Restate the change as a number and name the decision it breaks; change only what breaks and say what stays; return to the plan and say what is still uncovered."],
  ["Product search: the main risk and the metric?", "Risk: studio catalogue photos vs phone query photos; fix with annotated user photos split by product. Metric: product-level recall@10 on held-out products (2,000 queries: ±1.8 points at 0.80), index recall vs exact search separately, then an A/B test on add-to-cart."],
  ["Five failure patterns of weak answers?", "Jumping to the architecture; no numbers; no evaluation plan; ignoring the data; no failure modes. Habits: question first, formulas on the board, test set and gate before serving, label sources and bias, three post-launch failures with their signals."]
];

/* ================= quiz ================= */
const QS = [
  { id: "first", type: "single", diff: 1,
    stem: "<p>The prompt is \"Design a system that flags damaged parcels on our sorting conveyors.\" Which clarifying question changes the design the most?</p>",
    options: [
      ["\"Should we use PyTorch or TensorFlow?\"", "Both answers lead to the same design. A framework question wastes the first minutes."],
      ["\"What happens when we miss a damaged parcel, and what happens when we stop a good one?\"", "Correct. The error costs pick the metric, the threshold and whether a human reviews flagged parcels."],
      ["\"Which backbone does your team prefer?\"", "Too early: the backbone is chosen against the budget, after requirements and data."],
      ["\"Can I use a vision transformer?\"", "Asks permission for a model before knowing the problem: the red flag of answering before understanding."]
    ], correct: [1],
    explain: "<p>A clarifying question is worth asking when its two answers lead to different designs. Error cost changes the metric, threshold, review step and test-set size.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the steps of the framework in the order this lesson recommends.</p>",
    items: ["Clarify the problem and the cost of errors", "Turn requirements into numbers", "Data and labels", "Model", "Evaluation plan and launch gate", "Deployment and release", "Monitoring", "Iteration back to data"],
    start: [3, 0, 6, 1, 4, 2, 7, 5],
    explain: "<p>Each step needs a number from the one before: error costs pick the metric, the load picks the model's budget, the evaluation plan decides which data to collect, and monitoring feeds the next round of data.</p>" },
  { id: "load", type: "numeric", diff: 1,
    stem: "<p>A chain has 300 stores with 8 cameras each. The system analyses 5 frames per second per camera. What is the load, in images per second?</p>",
    answer: 12000, tol: 1, unit: "images/s",
    mistakes: { "2400": "That is 300 × 8 cameras, without the 5 frames per second.", "1500": "That is 300 stores × 5 fps, without the 8 cameras per store." },
    explain: "<p>\\(\\lambda = N f = 300 \\times 8 \\times 5 = 12{,}000\\). Cameras give a flat load, so this is also the peak.</p>" },
  { id: "gpus", type: "numeric", diff: 2,
    stem: "<p>The load is 12,000 images per second. One GPU serves 1,031 images per second of your model, and you plan for 70% utilization at peak. How many GPUs (before adding a spare)?</p>",
    answer: 17, tol: 0, unit: "GPUs",
    mistakes: { "12": "That is ⌈12,000 / 1,031⌉ at 100% utilization: queueing would make the tail latency explode.", "11.6": "GPUs come in whole numbers: round up.", "16": "12,000 / (1,031 × 0.7) = 16.6: rounding down leaves the GPUs above 70% at peak." },
    explain: "<p>\\(G = \\lceil 12{,}000 / (1{,}031 \\times 0.7) \\rceil = \\lceil 16.6 \\rceil = 17\\), then one spare for failures and rolling updates.</p>" },
  { id: "storage", type: "numeric", diff: 2,
    stem: "<p>A camera encodes 720p video at 4 Mbit/s. How many gigabytes of video does it produce per day? (1 GB = 10<sup>9</sup> bytes.)</p>",
    answer: 43.2, tol: 0.3, unit: "GB",
    mistakes: { "345.6": "That is in gigabits: divide by 8 to get bytes.", "0.5": "That is the bytes per second (0.5 MB), not per day." },
    explain: "<p>\\(4\\times10^6 \\times 86{,}400 / 8 = 4.32\\times10^{10}\\) bytes = 43.2 GB. The bit rate, not the frames analysed, sets storage.</p>" },
  { id: "dominant", type: "single", diff: 2,
    stem: "<p>Your sizing for 200 cameras shows 2 GPUs at about $1,000 a month, and 30 days of video storage at about $9,700 a month. What is the best next move in the interview?</p>",
    options: [
      ["Pick a smaller model to cut the GPU bill.", "The GPUs are about a tenth of the bill; halving them changes little."],
      ["Ask what the video is kept for, and propose processing at the edge with only events or short clips stored centrally.", "Correct. The dominant cost is storage and transport, so retention and where processing runs are the decisions that matter."],
      ["Add more GPUs for redundancy first.", "A spare is right, but it does not address the cost that dominates."],
      ["Ignore storage; it is an infrastructure concern.", "Interviewers grade the whole system. Storage here is nine times the compute."]
    ], correct: [1],
    explain: "<p>Find the dominant cost and spend design time on it. For camera systems it is often bandwidth and storage, which argues for edge processing and short retention.</p>" },
  { id: "weak", type: "multi", diff: 2,
    stem: "<p>Which of these are signs of a weak design answer? Select all that apply.</p>",
    options: [
      ["Naming a model architecture in the first minute.", "Correct. Answering before understanding the requirements is a named red flag (Xu)."],
      ["Saying \"it must be fast and scalable\" without numbers.", "Correct. Unchecked adjectives give the interviewer nothing to evaluate."],
      ["Stating an assumption with a number when the interviewer says \"you decide\".", "That is the strong move: a stated number can be corrected."],
      ["Ending at \"deploy the model\" with no monitoring.", "Correct. Monitoring and the loop are where production experience shows."],
      ["Proposing a frozen-embedding baseline before fine-tuning.", "A baseline first is what published guides expect."],
      ["Training and testing on images split at random when products have several photos each.", "Correct. Photos of one product land on both sides: the test set leaks, and recall looks better than it will be."]
    ], correct: [0, 1, 3, 5],
    explain: "<p>The five failure patterns: jumping to the architecture, no numbers, no evaluation plan, ignoring the data, no failure modes. A leaky split is an evaluation failure.</p>" },
  { id: "rhomax", type: "numeric", diff: 3,
    stem: "<p>One GPU serves a request in 4 ms on average (\\(\\mu = 250\\) per second). Queueing plus service must stay under a p99 of 40 ms. Using the M/M/1 model, what is the highest utilization \\(\\rho\\) you can plan for? Give two decimals.</p>",
    answer: 0.54, tol: 0.015, unit: "",
    mistakes: { "0.9": "That is \\(1 - 4/40\\): it uses the mean service time, not the p99 factor \\(\\ln 100 \\approx 4.6\\).", "0.46": "That is \\(\\ln 100/(\\mu T)\\), the headroom; the utilization is one minus it." },
    explain: "<p>\\(\\rho_{\\max} = 1 - \\ln 100/(\\mu T) = 1 - 4.605/(250 \\times 0.04) = 1 - 0.46 = 0.54\\). Only ten service times fit in the budget, so almost half the capacity must stay free.</p>" },
  { id: "bug", type: "code", diff: 2,
    stem: "<p>A colleague sizes an upload service with this function. Uploads arrive at 3 million per day with an evening peak of 4 times the average. What is the main error?</p><pre><code>def gpus_needed(uploads_per_day, gmacs, eff_tflops, util=0.7):\n    load = uploads_per_day / 86400            # images per second\n    per_gpu = eff_tflops * 1e12 / (2 * gmacs * 1e9)\n    return math.ceil(load / (per_gpu * util))</code></pre>",
    options: [
      ["The factor 2 is wrong: one MAC is one FLOP.", "One multiply-accumulate is two floating-point operations; the factor 2 is right."],
      ["It sizes for the average load, not the peak: multiply by the peak-to-average ratio of 4.", "Correct. Sized for the average, the service is overloaded every evening and the queue grows for hours."],
      ["math.ceil should be round.", "Rounding down could leave the GPUs above the target utilization; ceil is right."],
      ["86,400 should be 3,600.", "There are 86,400 seconds in a day; the division is right."]
    ], correct: [1],
    explain: "<p>Size for the peak: \\(\\lambda_{\\text{peak}} = k\\,U/86{,}400\\). Cameras are the exception, because their load is flat.</p>" },
  { id: "index", type: "single", diff: 3,
    stem: "<p>A gallery holds 50 million vectors of 512 dimensions. How much RAM does HNSW with 32 links per node over 8-bit scalar-quantized vectors need, by lesson 8.5's formula \\(d + 8M\\) bytes per vector?</p>",
    options: [
      ["25.6 GB", "That is \\(d\\) bytes per vector: it forgets the 256 bytes of links."],
      ["38.4 GB", "Correct. \\((512 + 256) \\times 5\\times10^7 = 3.84\\times10^{10}\\) bytes."],
      ["102.4 GB", "That is FP32 vectors (\\(4d\\)) without links."],
      ["115.2 GB", "That is HNSW over FP32 vectors, \\(4d + 8M\\)."]
    ], correct: [1],
    explain: "<p>At 512 dimensions the links are a third of each row. The graph's links are memory too; a compressed vector does not compress them.</p>" },
  { id: "redirect", type: "single", diff: 1,
    stem: "<p>Halfway through your cloud design, the interviewer says: \"Now assume the photos may not leave the phone.\" What is the best response?</p>",
    options: [
      ["Start the design again from the beginning.", "Most of the design (problem, data, evaluation) still holds; restarting wastes time."],
      ["Restate the constraint as a budget (milliseconds and megabytes on the device), say which decisions it breaks (model size, where search runs), change those, and say what stays.", "Correct. A redirect is information: change only what breaks."],
      ["Argue that the cloud is better.", "Stubbornness is a named red flag; the interviewer is testing how you adapt."],
      ["Ignore it and finish the cloud design first.", "The interviewer chose the redirect; follow it, then return to your plan."]
    ], correct: [1],
    explain: "<p>Three moves: restate as a number, change only what breaks, return to the plan.</p>" },
  { id: "eval", type: "multi", diff: 3,
    stem: "<p>For the product-search design, which evaluation choices are sound? Select all that apply.</p>",
    options: [
      ["A frozen test set of real user photos of products not used in training.", "Correct. It matches production queries and keeps the test products unseen."],
      ["Catalogue photos used as queries against the other catalogue photos.", "Studio-to-studio queries hide the phone-photo gap, the main risk of this product."],
      ["Index recall against exact search, measured separately from product recall@10.", "Correct. It tells index loss from model loss (lesson 8.5)."],
      ["An A/B test of add-to-cart per search session after offline gates pass.", "Correct. The offline metric is a proxy; the business outcome is measured online."],
      ["A test set of 50 queries, because labels are expensive.", "At recall 0.80 the 95% interval of 50 queries is about ±11 points: too wide to compare models."]
    ], correct: [0, 2, 3],
    explain: "<p>Sample the test set like production, split so that it cannot leak, size it for the difference you need to see, and measure each stage's loss separately.</p>" },
  { id: "time", type: "single", diff: 3,
    stem: "<p>At minute 35 of 45 you are still discussing the model. Evaluation, release and monitoring are not covered. What do you do?</p>",
    options: [
      ["Finish the model discussion properly; depth is what senior candidates show.", "Areas never reached score nothing, and the later areas carry the senior signal."],
      ["Say you want to cover the rest, give each remaining step in one or two sentences with its key number, and offer to go deeper where the interviewer wants.", "Correct. A complete shallow pass plus one deep part beats a perfect first half."],
      ["Ask the interviewer for more time.", "The round is fixed; manage it yourself."],
      ["Skip evaluation; it is obvious.", "Evaluation is one of the scored areas in every published description."]
    ], correct: [1],
    explain: "<p>Keep the eight steps visible and tick them; when time runs short, compress, do not drop.</p>" },
  { id: "feat", type: "single", diff: 1,
    stem: "<p>An interviewer using a rubric with a \"feature engineering\" area asks you about features for a defect detector. What is the most useful answer?</p>",
    options: [
      ["Hand-crafted features such as HOG and colour histograms.", "A step back to before deep learning; the network learns features from pixels."],
      ["The input design: resolution and crops for small defects, which frames or images to analyse, preprocessing that matches training, and metadata such as line, camera and product type.", "Correct. For vision, the area is answered by the input pipeline and the non-image signals."],
      ["Say that feature engineering does not apply to vision.", "The area is scored; answer its intent."],
      ["List as many augmentations as possible.", "A long list without reasons is what guides say interviewers do not reward."]
    ], correct: [1],
    explain: "<p>Rubrics written for ranking systems keep a features area; in vision it means the input and the metadata.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "footfall", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that counts customers entering and leaving 500 stores, each with two entrance cameras, and delivers daily footfall per store to managers.",
    model: `<p><b>Clarify.</b> Batch output (daily), so latency is loose; counts, not identities, so no face recognition; error cost is a biased count (a store's traffic misreported), not a missed frame. Can video leave the store? Assume no, or only aggregated counts (privacy, bandwidth).</p>
<p><b>Numbers.</b> 1,000 cameras. At 10 analysed fps: 10,000 frames/s, flat while stores are open. Streaming 1080p at 8 Mbit/s to the cloud would be 8 Gbit/s and 86.4 GB per camera per day. So: edge processing on a small box per store, sending counts (kilobytes a day).</p>
<p><b>Data.</b> Overhead entrance views; label boxes or heads on a few thousand frames from varied stores, lighting and crowding; ground-truth counts by people on sampled hours for evaluation. Split by store.</p>
<p><b>Model.</b> A small person/head detector (lesson 6.9) plus a tracker (lesson 14.4) and a virtual line; count line crossings by direction. Quantize for the edge device (5.4).</p>
<p><b>Evaluation.</b> Counting error per store-day against hand counts on sampled hours: bias (mean signed error) and spread; slices by store layout, time of day, crowd density. Gate: bias within ±2% (agreed with the business).</p>
<p><b>Deployment and monitoring.</b> Staged rollout by store; per-camera health (frames received, detections per hour against the same weekday); drift after camera moves or lighting changes; monthly audit of sampled hours; failing stores feed labelling.</p>`,
    must: ["Asks whether video may leave the store, and computes bandwidth or storage to decide edge versus cloud", "Uses detection plus tracking and line crossing, not per-frame detection counts", "Evaluates counting bias against human counts per store, split by store"],
    nice: ["Gives the load and an edge hardware budget as numbers", "Per-camera health monitoring and a periodic audit"],
    senior: ["Points out that bias matters more than per-frame accuracy for a daily total, and that random errors average out while systematic ones do not"],
    flags: ["Streams all video to the cloud without computing the cost", "Proposes face recognition to count unique visitors without raising the law"],
    follow: ["How do you handle groups entering side by side?", "A store moves its camera: how do you notice?", "Managers want hourly counts in real time: what changes?"] },
  { id: "dropafterupdate", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You launched a new embedding model for visual product search. Offline, exact-search recall@10 rose from 0.78 to 0.83. After launch, add-to-cart from visual search fell by 6%. What could have happened, and how do you find out?",
    model: `<p><b>Separate the stages</b> (lesson 8.5): measure on the same labelled queries (1) exact search with the new model, (2) the production index without re-ranking, (3) the full production path.</p>
<p><b>Likely causes.</b> (a) The index still uses the old model's quantizers (IVF centroids, PQ codebooks) or graph: index recall against exact search collapses. (b) Mixed vectors: part of the catalogue still embedded by the old model, so old and new vectors are compared. (c) Preprocessing skew: the serving path resizes or normalizes differently from training (lesson 0.1). (d) The offline set does not match production queries (catalogue photos, or a different category mix), so the offline gain is not real for users. (e) Re-ranking or filters tuned to the old score scale. (f) An A/B artefact: check the test's sample ratio and novelty effects.</p>
<p><b>How.</b> Index recall on a sample against exact search; check the model version of every stored vector; compare serving and training preprocessing on the same images; recompute offline recall on recent real queries; per-category breakdown.</p>`,
    must: ["Separates model quality, index loss and the full path", "Names stale quantizers or mixed old/new embeddings", "Checks whether the offline set matches production queries"],
    nice: ["Training–serving preprocessing skew", "Re-ranker or thresholds calibrated to the old score scale"],
    senior: ["Proposes a release process that re-indexes fully, shadows the new index, and gates on index recall before the A/B test"],
    flags: ["Concludes the A/B test is wrong without checking the pipeline", "Retrains the model again as the first step"],
    follow: ["How do you switch models with zero downtime?", "Could you avoid re-embedding the catalogue?", "Which monitoring signal would have caught this before the A/B test?"] },
  { id: "evening", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Every evening, the p99 latency of your embedding service jumps from 40 ms to 400 ms. GPU utilization at those times is 85 to 90%. Nothing else changes. Explain and fix.",
    model: `<p><b>Queueing.</b> In the evening peak each GPU runs near capacity. Waiting time grows like 1/(1 − ρ) (lesson 5.5); the p99 of an M/M/1 queue is ln100/(μ − λ). Example: μ = 250/s; at ρ = 0.5 the p99 is 37 ms, at ρ = 0.9 it is 184 ms, at 0.95 it is 368 ms. A tenfold jump between 50% and 95% load is what the model predicts.</p>
<p><b>Check.</b> Plot p99 against load per GPU; check queue depth and batch sizes; confirm the service time itself did not grow (no new preprocessing, no thermal throttling).</p>
<p><b>Fix.</b> Size for the peak with ρ_max = 1 − ln100/(μT) (M2), add GPUs or schedule them for the evening (autoscaling must start before the peak, since GPU machines start slowly); enable dynamic batching to raise μ under load; cap the batching window; shed or defer non-urgent traffic (for example catalogue re-embedding) at peak.</p>`,
    must: ["Identifies queueing near full utilization as the cause", "Uses the 1/(1 − ρ) growth or the M/M/1 p99 formula", "Proposes sizing for the peak with a utilization target"],
    nice: ["Dynamic batching to raise throughput under load", "Moving batch work out of the peak"],
    senior: ["Computes the target utilization from the p99 budget, and notes that autoscaling lag requires a pre-scaled floor"],
    flags: ["Blames the model and proposes a new architecture", "Proposes running GPUs at 100% to save money"],
    follow: ["Why does batching help under load but hurt at night?", "How much headroom for a 4 ms service time and a 40 ms p99?", "How would fan-out to 5 services change the picture?"] },
  { id: "sizing", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the number of GPUs for N cameras at f analysed frames per second, a model with C MACs per image and a GPU sustaining F FLOP/s, under a p99 target T for queueing plus service. Then apply it to 500 cameras at 4 fps, C = 17.6 GMACs, F = 36.3 TFLOP/s, T = 20 ms.",
    model: `<p><b>Load</b> λ = N f. <b>Service rate</b> per GPU μ = F/(2C). <b>Utilization limit</b> from M/M/1: t99 = ln100/(μ − λ_g) ≤ T gives ρ ≤ ρ_max = 1 − ln100/(μT). <b>GPUs</b> G = ⌈λ/(μ ρ_max)⌉, plus a spare.</p>
<p><b>Numbers.</b> λ = 2,000/s. μ = 36.3×10¹² / (2 × 17.6×10⁹) ≈ 1,031/s. μT = 20.6, ρ_max = 1 − 4.605/20.6 ≈ 0.78. G = ⌈2,000/(1,031 × 0.78)⌉ = ⌈2.49⌉ = 3, plus one spare = 4.</p>
<p><b>Caveats.</b> F is an assumption (30% of an L4's dense FP16 peak); measure the real throughput on the deployed engine. Batching raises μ; near-constant service times queue less than M/M/1 (M/D/1).</p>`,
    must: ["λ = N f and μ = F/(2C), with the factor 2 explained", "ρ_max = 1 − ln100/(μT) derived from the M/M/1 p99", "G = ⌈λ/(μ ρ_max)⌉ with the correct numbers (3, plus a spare)"],
    nice: ["States that F is an assumption to replace by a measurement", "Mentions the batching window reducing T"],
    senior: ["Explains why slow models need more headroom: fewer service times fit in the budget"],
    flags: ["Sizes at 100% utilization", "Confuses MACs and FLOPs"],
    follow: ["What changes with a 5 ms batching window?", "How does the result change for a model of 6 ms per image?", "When would you put the model on the cameras instead?"] },
  { id: "batchonline", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A retailer wants automatic attribute tags (colour, pattern, category) for its 10 million catalogue images, and also for the 5 million photos customers upload each day to its search. Compare the two designs.",
    model: `<p><b>Catalogue: batch.</b> No user waits; optimize throughput per dollar: large batches, spot or preemptible machines, a bigger model or even a vision–language model if it is more accurate. Cost: 10 M images at ~1,031 img/s per GPU (ViT-B-sized model, assumed efficiency) is ~2.7 GPU-hours; even a model 50 times heavier is affordable. Human review of low-confidence tags is possible because volume is one-off plus new products. Evaluation: per-attribute accuracy on a labelled sample, by category.</p>
<p><b>Uploads: online.</b> 5 M/day, ~174/s at a 3× peak; a p99 budget inside the search request; replicas sized for the peak at a utilization from M2; a small, fast model; no human review in the loop. Inputs are phone photos, so the tagger must be evaluated on user photos, not catalogue images: same task, different distribution.</p>
<p><b>Shared.</b> One label taxonomy; the catalogue tags can train or distil the online model (lesson 12.3's auto-labelling idea), and a weekly audit of upload tags catches drift.</p>`,
    must: ["Batch optimizes throughput per dollar, online optimizes tail latency at peak", "Computes or estimates the load for each", "Notes the distribution difference between catalogue and user photos"],
    nice: ["Big model offline distilled into a small online model", "Human review only on the batch side"],
    senior: ["Uses the batch system's output as training data for the online one, with a plan to measure the online model on real uploads"],
    flags: ["Uses the same serving setup for both", "Evaluates the online tagger on catalogue images only"],
    follow: ["How would you re-tag the catalogue after a taxonomy change?", "What if uploads must be tagged on the phone?", "How do you price the batch job on spot machines?"] }
];

Course.lesson({
  id: "m16-l01",
  setup() {
    if ($("#sd1Loop")) Loop.render();
    if ($("#sd1Req")) Req.init();
    if ($("#sd1Plan")) Plan.init();
    if ($("#sd1Walk")) Walk.init();
    if ($("#sd1Chk")) Chk.init();
    Course.onTheme(() => { if ($("#sd1Loop")) Loop.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
