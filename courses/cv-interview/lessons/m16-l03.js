/* Lesson 16.3 · Model selection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const money = (n) => n >= 1e6 ? "$" + (n / 1e6).toFixed(2) + " M" : n >= 1000 ? "$" + comma(n) : n >= 1 ? "$" + n.toFixed(2) : "$" + n.toFixed(n >= 0.01 ? 2 : 4);
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const H_MONTH = 730, D_MONTH = 365 / 12;
const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) ? v : d; };
const volLabel = (v) => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, "") + " million" : comma(v);

/* ---------- shared cost formulas (M1, M2) ---------- */
function trainCost(gmacs, images, epochs, fwdOnly, peakTF, mfu) {
  const flop = (fwdOnly ? 1 : 3) * 2 * gmacs * 1e9 * images * epochs;
  return { flop, gpuh: flop / (peakTF * 1e12 * mfu) / 3600 };
}
function tiered(units, tiers) {
  let cost = 0, prev = 0;
  for (const [upto, p] of tiers) { const u = Math.min(units, upto) - prev; if (u <= 0) break; cost += u * p / 1000; prev = upto; }
  return cost;
}
const GEMINI = 1000 * ((1120 + 100) * 0.25 + 50 * 1.5) / 1e6; // $ per 1,000 images: 1,120 image + 100 prompt tokens at $0.25/M, 50 output at $1.50/M
function apiMonthly(perDay, api) { const u = perDay * D_MONTH; return api.tiers ? tiered(u, api.tiers) : u * api.p / 1000; }
function selfMonthly(perDay, s) {
  const peak = perDay / 86400 * s.r;
  const n = Math.max(s.m, Math.ceil(peak / (s.X * s.u) - 1e-9));
  return { n, cost: n * s.c * H_MONTH + s.F };
}
function crossover(api, s) {
  for (let e = 1; e <= 9; e += 0.001) { const v = Math.pow(10, e); if (selfMonthly(v, s).cost < apiMonthly(v, api)) return v; }
  return null;
}

/* ================= options-ladder chooser ================= */
const Lad = (function () {
  const LAT = [5, 20, 50, 200, 1000, Infinity], LATL = ["5 ms", "20 ms", "50 ms", "200 ms", "1 s", "offline, no limit"];
  const LAB = [0, 100, 1000, 10000], LABL = ["none", "about 100", "about 1,000", "10,000 or more"];
  const VOL = [1e3, 1e4, 1e5, 1e6, 1e7];
  const RUNGS = ["1. Hosted API", "2. Open model, zero-shot", "3. Foundation features + light head", "4. Fine-tuned backbone or detector", "5. Small model distilled from a large one"];
  let v = 0, w = 0;
  function evaluate(s) {
    const out = [];
    const add = (r, kind, t) => out[r].push([kind, t]);
    for (let i = 0; i < 5; i++) out.push([]);
    const mo = s.vol * D_MONTH * GEMINI / 1000;
    // rung 1
    if (s.w !== 2) add(0, "x", s.w === 0 ? "the model must run on the device" : "the model must run on your own servers");
    if (!s.leave) add(0, "x", "images may not leave your premises");
    if (s.lat < 200) add(0, "x", `a network round trip plus a model answer takes longer than ${s.lat} ms (5.5, 12.6)`);
    if (s.vol >= 1e6) add(0, "!", `about ${money(mo)} a month at $${GEMINI.toFixed(2)} per 1,000: check the crossover (part 2)`);
    else add(0, "·", `about ${money(mo)} a month at $${GEMINI.toFixed(2)} per 1,000 images`);
    add(0, "·", "pin the model version and validate text answers (12.7)");
    // rung 2
    if (s.v === 2) add(1, "x", "free-form questions need a vision–language model, not a detector or CLIP");
    const need2 = s.w === 0 ? 50 : 20;
    if (s.lat < need2) add(1, "x", s.w === 0 ? `on an edge module even DINO-X Edge needs about 50 ms (20.1 images/s on an Orin NX)` : `YOLO-World runs at about 19 ms per image on a V100 (52 images/s)`);
    if (s.v === 0) add(1, "!", "for fixed classes zero-shot is a floor or a teacher, rarely the final model");
    if (s.labels === 0) add(1, "·", "no training labels needed; you still need an evaluation set");
    if (s.closed) add(1, "·", "licences: Grounding DINO Apache-2.0, YOLO-World GPL-3.0, SAM 3 Meta's SAM License");
    // rung 3
    if (s.labels === 0) add(2, "x", "needs about 100 labelled images to train the head");
    if (s.v === 2) add(2, "x", "a trained head answers fixed questions only");
    if (s.v === 1) add(2, "!", "a trained head is closed-set; for open phrases use an image–text backbone's text embeddings as the head (12.1)");
    if (s.w === 0 && s.lat <= 20) add(2, "!", "a ViT backbone on an edge device may miss this budget: measure, and check operator support (10.6)");
    if (s.closed) add(2, "·", "DINOv2 Apache-2.0, DINOv3 its own licence (11.5)");
    // rung 4
    if (s.labels === 0) add(3, "x", "needs labelled images");
    else if (s.labels < 1000) add(3, "!", "about 100 labels is little for fine-tuning: try LP-FT (4.5) or rung 3 first");
    if (s.v === 2) add(3, "x", "a closed-set model cannot answer free-form questions");
    if (s.v === 1) add(3, "!", "every new phrase needs new labels and a retraining");
    if (s.lat <= 5) add(3, "·", "D-FINE-N 2.12 ms and RF-DETR Nano 2.3 ms on a T4: on the edge, measure");
    if (s.closed) add(3, "·", "Ultralytics YOLO is AGPL-3.0: license it, or pick Apache-2.0 D-FINE, RT-DETR or RF-DETR Nano to Large");
    // rung 5
    if (s.v === 2) add(4, "x", "distillation needs a fixed list of concepts");
    if (s.v === 1) add(4, "!", "only for a stable list of phrases; re-distil when it grows");
    if (s.labels < 1000) add(4, "!", "auditing the teacher's labels needs a few thousand human labels (12.6's example audited 2,000)");
    if (s.w !== 0 && s.vol < 1e5) add(4, "!", "at this volume the distillation pipeline may not pay off");
    add(4, "·", "the teacher runs offline: any of rungs 1–3, latency does not matter there");
    return out.map(r => ({ status: r.some(x => x[0] === "x") ? "out" : r.some(x => x[0] === "!") ? "caveat" : "fits", reasons: r }));
  }
  function state() {
    return { v, w, lat: LAT[+$("#ms3LadL").value], labels: LAB[+$("#ms3LadN").value], vol: VOL[+$("#ms3LadQ").value], leave: $("#ms3LadP").checked, closed: $("#ms3LadC").checked };
  }
  function recommend(ev, s) {
    const fit = ev.findIndex(r => r.status === "fits"), cav = ev.findIndex(r => r.status === "caveat");
    let t;
    if (fit >= 0) {
      t = `Try rung ${fit + 1} first: ${RUNGS[fit].slice(3)}.`;
      if (fit < 4 && ev[4].status === "fits" && (s.vol >= 1e6 || s.w === 0) && fit !== 0) t += " Plan rung 5 beside it as volume grows: distil into a small model and keep the large one as a teacher.";
      else if (fit === 0 && s.vol >= 1e6) t += " At this volume, compare with self-hosting before committing.";
    } else if (cav >= 0) t = `No rung fits outright. Closest: rung ${cav + 1} (${RUNGS[cav].slice(3)}), after resolving its warnings; most often that means collecting labels.`;
    else t = "No rung fits: relax a constraint (the budget, where it runs, whether images may leave) or reframe the task.";
    return t;
  }
  function render() {
    const s = state();
    $("#ms3LadLo").textContent = LATL[+$("#ms3LadL").value];
    $("#ms3LadNo").textContent = LABL[+$("#ms3LadN").value];
    $("#ms3LadQo").textContent = volLabel(s.vol);
    const ev = evaluate(s);
    const badge = { fits: "fits", caveat: "fits with warnings", out: "ruled out" };
    $("#ms3LadOut").innerHTML = `<div class="scroll-x"><table class="ms3-tab ms3-ladres"><thead><tr><th>Rung</th><th>Verdict</th><th>Why</th></tr></thead><tbody>` +
      ev.map((r, i) => `<tr class="ms3-${r.status}"><td>${RUNGS[i]}</td><td><span class="ms3-badge">${badge[r.status]}</span></td><td><ul class="ms3-why">${r.reasons.map(x => `<li><b>${x[0] === "x" ? "✗" : x[0] === "!" ? "!" : "·"}</b> ${x[1]}</li>`).join("")}</ul></td></tr>`).join("") +
      `</tbody></table></div>`;
    $("#ms3LadRec").textContent = recommend(ev, s);
  }
  function init() {
    segInit("ms3LadV", v, x => { v = x; render(); });
    segInit("ms3LadW", w, x => { w = x; render(); });
    $("#ms3LadL").value = "1";
    ["#ms3LadL", "#ms3LadN", "#ms3LadQ"].forEach(id => $(id).addEventListener("input", render));
    ["#ms3LadP", "#ms3LadC"].forEach(id => $(id).addEventListener("change", render));
    render();
  }
  return { init, render, evaluate, recommend };
})();

/* ================= training-cost estimator ================= */
const Tr = (function () {
  const GPUS = [
    { name: "T4 (65 TFLOPS)", peak: 65, price: 0.35 },
    { name: "L4 (121 TFLOPS dense)", peak: 121, price: 0.71 },
    { name: "V100 SXM2 (125 TFLOPS)", peak: 125, price: 0.79 },
    { name: "A100 40 GB (312 TFLOPS)", peak: 312, price: 1.99 },
    { name: "H100 SXM (989 TFLOPS dense)", peak: 989, price: 4.59 }
  ];
  const PRE = [
    { m: 4.1, n: 1281167, e: 90, f: false, g: 2, k: 8, pub: { gpuh: 256, txt: "Goyal et al.: 256 P100s for 1 hour = 256 GPU-hours" } },
    { m: 17.56, n: 1281167, e: 300, f: false, g: 2, k: 8, pub: { gpuh: 424, txt: "DeiT paper: 53 hours on one node of 8 GPUs = 424 GPU-hours" } },
    { m: 17.56, n: 20000, e: 30, f: false, g: 1, k: 1, pub: null },
    { m: 507, n: 20000, e: 1, f: true, g: 1, k: 1, pub: null }
  ];
  let pre = 1;
  function load(i) {
    pre = i; const p = PRE[i];
    $("#ms3TrM").value = p.m; $("#ms3TrN").value = p.n; $("#ms3TrE").value = p.e; $("#ms3TrF").checked = p.f;
    $("#ms3TrG").value = String(p.g); $("#ms3TrP").value = GPUS[p.g].price; $("#ms3TrK").value = p.k;
  }
  function render() {
    const g = GPUS[+$("#ms3TrG").value], mfu = +$("#ms3TrU").value / 100;
    $("#ms3TrUo").textContent = Math.round(mfu * 100) + "%";
    const m = num("#ms3TrM", 1), n = num("#ms3TrN", 1), e = num("#ms3TrE", 1), f = $("#ms3TrF").checked, price = num("#ms3TrP", 0), k = Math.max(1, Math.round(num("#ms3TrK", 1)));
    const r = trainCost(m, n, e, f, g.peak, mfu);
    const wall = r.gpuh / k;
    $("#ms3TrRes").innerHTML = resHTML([
      ["Compute", r.flop.toExponential(2).replace("e+", " × 10^") + " FLOPs", f ? "one forward pass per image (2 × MACs)" : "6 × MACs × images × epochs"],
      ["GPU-hours", r.gpuh < 10 ? r.gpuh.toFixed(2) : comma(r.gpuh), `${g.name.split(" (")[0]} at ${Math.round(mfu * 100)}% of ${g.peak} TFLOPS`],
      ["Wall-clock", wall < 1 ? (wall * 60).toFixed(1) + " min" : wall < 48 ? wall.toFixed(1) + " h" : (wall / 24).toFixed(1) + " days", `on ${k} GPU${k > 1 ? "s" : ""}, perfect scaling`],
      ["Money", money(r.gpuh * price), `at $${price} per GPU-hour`]
    ]);
    const p = PRE[pre];
    const same = p.pub && Math.abs(m - p.m) < 1e-9 && n === p.n && e === p.e && f === p.f;
    if (same) {
      const ach = r.flop / (p.pub.gpuh * 3600) / 1e12;
      $("#ms3TrChk").textContent = `Published: ${p.pub.txt}. Achieved ≈ ${ach.toFixed(1)} TFLOP/s per GPU. Your estimate on the selected GPU: ${comma(r.gpuh)} GPU-hours.`;
    } else $("#ms3TrChk").textContent = p.pub ? "Inputs changed from the published run: no published comparison." : "Illustrative workload: no published run to compare with.";
  }
  function init() {
    const sel = $("#ms3TrG");
    sel.innerHTML = GPUS.map((g, i) => `<option value="${i}">${g.name}</option>`).join("");
    segInit("ms3TrPre", pre, x => { load(x); render(); });
    load(pre);
    sel.addEventListener("change", () => { $("#ms3TrP").value = GPUS[+sel.value].price; render(); });
    ["#ms3TrM", "#ms3TrN", "#ms3TrE", "#ms3TrP", "#ms3TrU", "#ms3TrK"].forEach(id => $(id).addEventListener("input", render));
    $("#ms3TrF").addEventListener("change", render);
    render();
  }
  return { init, render, GPUS, PRE };
})();

/* ================= API against self-hosted crossover ================= */
const Xo = (function () {
  const APIS = [
    { name: "Cloud Vision labels", tiers: [[1000, 0], [5e6, 1.5], [Infinity, 1.0]] },
    { name: "Rekognition labels", tiers: [[1e6, 1.0], [5e6, 0.8], [35e6, 0.6], [Infinity, 0.25]] },
    { name: "Gemini 3.1 Flash-Lite", p: GEMINI },
    { name: "My price", p: null }
  ];
  const SELF = [
    { name: "D-FINE-S on a T4", X: 286.5, c: 0.35 },
    { name: "DeiT-B on a V100", X: 292, c: 0.79 },
    { name: "SAM 3 on an H200", X: 33.3, c: 10.60 }
  ];
  let ai = 0, si = 0;
  function apiNow() { return ai === 3 ? { p: num("#ms3XAp", 1) } : APIS[ai]; }
  function selfNow() { return { X: num("#ms3XT", 1), c: num("#ms3XP", 0), r: +$("#ms3XR").value, u: +$("#ms3XU").value / 100, m: +$("#ms3XM").value, F: num("#ms3XF", 0) }; }
  function render() {
    $("#ms3XRo").textContent = (+$("#ms3XR").value).toFixed(1) + "×";
    $("#ms3XUo").textContent = $("#ms3XU").value + "%";
    $("#ms3XMo").textContent = $("#ms3XM").value;
    const V = Math.pow(10, +$("#ms3XV").value);
    $("#ms3XVo").textContent = volLabel(V);
    $("#ms3XAp").disabled = ai !== 3;
    const api = apiNow(), s = selfNow();
    const X0 = crossover(api, s);
    // plot
    const svg = $("#ms3XSvg"); svg.innerHTML = "";
    const L = 58, R = 545, T = 14, B = 262, x0 = 2, x1 = 8;
    const ys = []; for (let e = x0; e <= x1; e += 0.02) { const v = Math.pow(10, e); ys.push([e, apiMonthly(v, api), selfMonthly(v, s).cost]); }
    const all = ys.flatMap(r => [r[1], r[2]]).filter(c => c > 0);
    const y0 = Math.floor(Math.log10(Math.max(1, Math.min(...all)))), y1 = Math.ceil(Math.log10(Math.max(...all)));
    const X = (e) => L + (e - x0) / (x1 - x0) * (R - L);
    const Y = (c) => B - (Math.log10(Math.max(c, Math.pow(10, y0))) - y0) / Math.max(1, y1 - y0) * (B - T);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line");
    for (let e = x0; e <= x1; e++) { svgEl("line", { x1: X(e), y1: T, x2: X(e), y2: B, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X(e), y: B + 14, "text-anchor": "middle" }, e >= 6 ? (Math.pow(10, e - 6)) + "M" : e >= 3 ? Math.pow(10, e - 3) + "k" : String(Math.pow(10, e))); }
    for (let e = y0; e <= y1; e++) { svgEl("line", { x1: L, y1: Y(Math.pow(10, e)), x2: R, y2: Y(Math.pow(10, e)), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: L - 4, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end" }, "$" + (e >= 6 ? Math.pow(10, e - 6) + "M" : e >= 3 ? Math.pow(10, e - 3) + "k" : Math.pow(10, e))); }
    txt(svg, { x: (L + R) / 2, y: B + 30, "text-anchor": "middle" }, "images per day (log)");
    txt(svg, { x: 12, y: (T + B) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(T + B) / 2})` }, "cost per month");
    const path = (k) => ys.map((r, i) => (i ? "L" : "M") + X(r[0]).toFixed(1) + " " + Y(r[k]).toFixed(1)).join(" ");
    svgEl("path", { d: path(1), fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    svgEl("path", { d: path(2), fill: "none", stroke: css("--hot"), "stroke-width": 2.2 }, svg);
    if (X0) { svgEl("line", { x1: X(Math.log10(X0)), y1: T, x2: X(Math.log10(X0)), y2: B, stroke: ink, "stroke-dasharray": "4 3" }, svg); }
    svgEl("line", { x1: X(Math.log10(V)), y1: T, x2: X(Math.log10(V)), y2: B, stroke: css("--good"), "stroke-width": 1.5 }, svg);
    const lg = [["API", css("--accent")], ["self-hosted", css("--hot")], ["your volume", css("--good")]];
    lg.forEach(([l, c], i) => { svgEl("rect", { x: L + 8 + i * 120, y: T + 4, width: 12, height: 4, fill: c }, svg); const t = txt(svg, { x: L + 24 + i * 120, y: T + 10 }, l); t.style.fill = ink; });
    const a = apiMonthly(V, api), so = selfMonthly(V, s);
    const cap = s.m * s.X * s.u / s.r * 86400;
    $("#ms3XRes").innerHTML = resHTML([
      ["API at your volume", money(a) + "/mo", `${money(V > 0 ? a / (V * D_MONTH) * 1000 : 0)} per 1,000 images`],
      ["Self-hosted at your volume", money(so.cost) + "/mo", `${so.n} GPU${so.n > 1 ? "s" : ""}; ${money(so.cost / (V * D_MONTH) * 1000)} per 1,000 images`],
      ["Crossover", X0 ? comma(X0) + " images/day" : "none below 1 billion/day", X0 ? "self-hosting cheaper above it" : "the API stays cheaper"],
      ["Minimum fleet's capacity", comma(cap) + " images/day", `${s.m} GPU${s.m > 1 ? "s" : ""} at ${Math.round(s.u * 100)}% of ${s.X} images/s at peak`]
    ]);
  }
  function loadSelf(i) { si = i; $("#ms3XT").value = SELF[i].X; $("#ms3XP").value = SELF[i].c; }
  function init() {
    segInit("ms3XA", ai, x => { ai = x; render(); });
    segInit("ms3XS", si, x => { loadSelf(x); render(); });
    loadSelf(si);
    ["#ms3XAp", "#ms3XT", "#ms3XP", "#ms3XR", "#ms3XU", "#ms3XM", "#ms3XF", "#ms3XV"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render, APIS, SELF };
})();

/* ================= latency budget splitter ================= */
const Lt = (function () {
  const F = [
    ["fw", "Frame wait", "ms"], ["dec", "Decode", "ms"], ["pre", "Preprocess", "ms"], ["rtt", "Network round trip", "ms"],
    ["kb", "Image upload size", "KB"], ["bw", "Uplink", "Mbit/s"], ["mod", "Model", "ms"], ["post", "Post-process", "ms"], ["app", "Application", "ms"], ["bud", "Budget", "ms"]
  ];
  const PRE = [
    { fw: 16.7, dec: 4, pre: 2, rtt: 0, kb: 0, bw: 10, mod: 3.49, post: 1, app: 5, bud: 50 },
    { fw: 16.7, dec: 4, pre: 2, rtt: 0, kb: 0, bw: 10, mod: 49.75, post: 1, app: 5, bud: 50 },
    { fw: 0, dec: 0, pre: 20, rtt: 60, kb: 300, bw: 10, mod: 800, post: 1, app: 10, bud: 1000 }
  ];
  const STAGES = [["fw", "frame wait", "--muted"], ["dec", "decode", "--accent"], ["pre", "preprocess", "--good"], ["net", "network", "--bad"], ["mod", "model", "--hot"], ["post", "post-process", "--accent"], ["app", "application", "--muted"]];
  let pre = 0;
  function values() { const o = {}; F.forEach(([k]) => { o[k] = Math.max(0, num("#ms3Lt_" + k, 0)); }); o.net = o.rtt + (o.bw > 0 ? o.kb * 8 / o.bw : 0); return o; }
  function compute(o) {
    const sum = STAGES.reduce((s, [k]) => s + o[k], 0);
    const compute = [o.dec, o.pre, o.mod, o.post], cmax = Math.max(...compute), csum = compute.reduce((s, x) => s + x, 0);
    return { sum, cmax, csum, fpsPipe: cmax > 0 ? 1000 / cmax : Infinity, fpsSerial: csum > 0 ? 1000 / csum : Infinity };
  }
  function render() {
    const o = values(), r = compute(o);
    const svg = $("#ms3LtSvg"); svg.innerHTML = "";
    const L = 10, W = 540, top = 40, h = 26, scale = W / Math.max(r.sum, o.bud) ;
    let x = L;
    STAGES.forEach(([k, lab, col], i) => {
      const w = o[k] * scale; if (w <= 0) return;
      svgEl("rect", { x, y: top, width: w, height: h, fill: css(col), "fill-opacity": k === "mod" ? 1 : 0.7, stroke: css("--surface"), "stroke-width": 1 }, svg);
      x += w;
    });
    const bx = L + o.bud * scale;
    svgEl("line", { x1: bx, y1: top - 12, x2: bx, y2: top + h + 12, stroke: css("--ink"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
    const bt = txt(svg, { x: Math.min(bx, L + W - 4), y: top - 16, "text-anchor": bx > L + W - 60 ? "end" : "middle" }, `budget ${o.bud} ms`); bt.style.fill = css("--ink");
    // legend
    let lx = L, ly = 96;
    STAGES.forEach(([k, lab, col]) => {
      if (o[k] <= 0) return;
      const label = `${lab} ${o[k] >= 10 ? o[k].toFixed(0) : o[k].toFixed(1)}`;
      const wdt = label.length * 6.6 + 22;
      if (lx + wdt > L + W) { lx = L; ly += 16; }
      svgEl("rect", { x: lx, y: ly - 9, width: 10, height: 10, fill: css(col), "fill-opacity": k === "mod" ? 1 : 0.7 }, svg);
      txt(svg, { x: lx + 14, y: ly }, label);
      lx += wdt;
    });
    svg.setAttribute("viewBox", `0 0 560 ${ly + 10}`);
    const slack = o.bud - r.sum;
    const big = STAGES.reduce((b, s) => o[s[0]] > o[b[0]] ? s : b, STAGES[0]);
    $("#ms3LtRes").innerHTML = resHTML([
      ["End-to-end latency", r.sum.toFixed(1) + " ms", slack >= 0 ? `${slack.toFixed(1)} ms under the budget` : `${(-slack).toFixed(1)} ms over the budget`],
      ["Model's share", (r.sum > 0 ? 100 * o.mod / r.sum : 0).toFixed(0) + "%", `largest stage: ${big[1]} (${o[big[0]].toFixed(1)} ms)`],
      ["Frames per second", isFinite(r.fpsPipe) ? r.fpsPipe.toFixed(1) : "—", `compute stages pipelined; ${isFinite(r.fpsSerial) ? r.fpsSerial.toFixed(1) : "—"} if run one after another`]
    ]);
  }
  function load(i) { pre = i; const p = PRE[i]; F.forEach(([k]) => { $("#ms3Lt_" + k).value = p[k]; }); }
  function init() {
    $("#ms3LtIn").innerHTML = F.map(([k, lab, u]) => `<label class="ctl"><span>${lab} (${u})</span><input type="number" id="ms3Lt_${k}" min="0" step="any"></label>`).join("");
    segInit("ms3LtPre", pre, x => { load(x); render(); });
    load(pre);
    F.forEach(([k]) => $("#ms3Lt_" + k).addEventListener("input", render));
    render();
  }
  return { init, render, compute, PRE, values };
})();

/* ================= cards ================= */
const CARDS = [
  ["Training FLOPs from a model's forward cost?", "\\(\\approx 6 \\times \\text{MACs} \\times \\text{images} \\times \\text{epochs}\\): 2 FLOPs per multiply-add, times 3 for forward plus the two backward products. About 8 with activation recomputation."],
  ["GPU-hours from FLOPs?", "FLOPs ÷ (dense peak × utilization × 3600). Vision training reaches about 20–40% of the dense peak: DeiT-B's published run implies 26.5 TFLOP/s per GPU, 21% of a V100."],
  ["Dense or sparse peak?", "Dense. NVIDIA lists L4 at 242 and H100 SXM at 1,979 TFLOPS \"with sparsity\"; dense is half (121 and 989). Using the sparse peak halves your GPU-hour estimate."],
  ["The options ladder", "1 hosted API · 2 open foundation model zero-shot · 3 frozen foundation features + light head · 4 fine-tuned backbone or detector · 5 small model distilled from a large one. Try the lowest rung that survives; climb for a measured shortfall."],
  ["Two passes of model selection", "Pass/fail first: licence (code, weights, data), data residency, runtime support, latency, memory. Then measure the survivors: accuracy on your data at the operating point, cost per 1,000 images, maintenance."],
  ["Crossover volume, API against your GPUs", "While the minimum fleet suffices: \\(V^* = (m\\,c\\,730 + F)/(30.4\\,p)\\) images per day. Throughput is not in it. Two T4s at $0.35 against $1.50 per 1,000: about 11,200 a day."],
  ["Size a serving fleet for…", "…the peak, at 60–80% utilization, with a minimum for redundancy. GPUs = max(m, ⌈peak rate ÷ (throughput × utilization)⌉). Average utilization sets the cost per image."],
  ["Latency against throughput in a pipeline", "Latency is the sum of all stages. Throughput is 1,000 ÷ the slowest pipelined stage. A fast model can still miss the budget if frame wait, decoding or the network dominate."],
  ["Price of one image through a VLM API", "(image tokens + prompt tokens) × input price + output tokens × output price. Gemini 3.1 Flash-Lite, 1,120 + 100 tokens in, 50 out: $0.38 per 1,000 images (December 2026)."],
  ["What to test before committing to a foundation model", "The zero-shot floor, the few-shot slope (10, 30, 100 labels per class against log n), and the failure slices. Extrapolate the slope no more than about 3× beyond the data."],
  ["Why shortlist only three?", "The winner's curse: on 300 images (SE ≈ 1.7 points at 90%), the best of ten equal models is on average about 2.7 points above the truth. Few candidates, frozen set, protocol written first."],
  ["A decision record holds", "Title; context with numbers and constraints; options; measurements; the decision (\"We will …\"); status; consequences and the conditions that would make you revisit it (Nygard, 2011)."]
];

/* ================= quiz ================= */
const QS = [
  { id: "frame", type: "single", diff: 1,
    stem: "<p>A transit operator wants the number of people on each crowded platform every minute. Annotators can label 2,000 images. Which framing gives the needed output with the cheapest labels and a metric that matches the product?</p>",
    options: [
      ["Object detection with a box per person, then count the boxes.", "It works, but boxes cost more than points, AP rewards localization the product never uses, and dense crowds make boxes overlap so NMS merges people."],
      ["Density-map regression from a point per person, measured by mean absolute count error.", "Correct. One click per person, a metric that is the product's number, and it degrades gracefully in dense crowds where boxes fail."],
      ["Instance segmentation, because masks separate touching people.", "Masks are the most expensive labels of all, and the product needs only a number."],
      ["Classify each image into 'empty', 'busy' and 'full'.", "Cheap, but it does not give the number the operator asked for."]
    ], correct: [1],
    explain: "<p>Choose the cheapest framing whose output is the product's output. Counting crowds is the classic case where density maps (Lempitsky and Zisserman, 2010) beat detect-then-count.</p>" },
  { id: "order1", type: "single", diff: 1,
    stem: "<p>You must choose a detector for a closed-source product on an edge device. Which step should come <i>before</i> benchmarking accuracy on your data?</p>",
    options: [
      ["Fine-tune all candidates on your training set.", "That is the expensive part of the benchmark itself; do it only for survivors of the cheap checks."],
      ["Check each candidate's code, weights and data licence, and whether it exports to the device's runtime within the latency budget.", "Correct. Hard constraints are pass/fail and cheap to check; a model that fails one is out however accurate."],
      ["Rank the candidates by COCO AP and keep the top one.", "Published AP shortlists; it cannot decide, and it ignores licence and runtime."],
      ["Compute a weighted score over all seven criteria.", "A weighted score lets accuracy buy back a licence failure. Filter on hard constraints first."]
    ], correct: [1],
    explain: "<p>Two passes: hard constraints (licence, data residency, runtime support, latency, memory), then a measured comparison of the survivors.</p>" },
  { id: "flops", type: "numeric", diff: 2,
    stem: "<p>ResNet-50 costs about 4.1 GMACs per 224-px image. Estimate the training compute for 90 epochs over ImageNet-1k's 1,281,167 images, in units of \\(10^{18}\\) FLOPs.</p>",
    answer: 2.84, tol: 0.05, unit: "× 10^18 FLOPs",
    mistakes: { "0.95": "That is 2 × MACs × images × epochs: the forward pass only. Training adds the backward pass, about twice the forward.", "1.42": "That is 3 × MACs: you counted forward plus backward but forgot that one MAC is two FLOPs.", "0.47": "That counts MACs once: no factor 2 for FLOPs and no factor 3 for training." },
    explain: "<p>\\(6 \\times 4.1\\times10^9 \\times 1{,}281{,}167 \\times 90 = 2.84 \\times 10^{18}\\) FLOPs. Goyal et al. ran it in 256 P100-hours, about 3.1 TFLOP/s per GPU.</p>" },
  { id: "gpuh", type: "numeric", diff: 2,
    stem: "<p>A run needs \\(4.05 \\times 10^{19}\\) FLOPs. You plan H100 SXM GPUs (dense BF16 peak 989 TFLOPS; NVIDIA's page lists 1,979 with sparsity) at 25% utilization. How many GPU-hours?</p>",
    answer: 45.5, tol: 1, unit: "GPU-hours",
    mistakes: { "22.7": "You used the sparse peak (1,979 TFLOPS). Dense training gets at most the dense peak.", "11.4": "Sparse peak and 50% utilization: four times too optimistic." },
    explain: "<p>\\(4.05\\times10^{19} / (989\\times10^{12} \\times 0.25 \\times 3600) = 45.5\\) GPU-hours. At Lambda's December 2026 price of $4.59 per H100-hour, about $209.</p>" },
  { id: "xover", type: "numeric", diff: 3,
    stem: "<p>Self-hosting needs a minimum of 2 GPUs at $0.50 per GPU-hour (730 hours a month), and your traffic never exceeds their capacity. An API costs $1.00 per 1,000 images. Ignoring fixed engineering costs and API tiers, above how many images <i>per day</i> is self-hosting cheaper? (Use 30.4 days per month.)</p>",
    answer: 24000, tol: 600, unit: "images/day",
    mistakes: { "12000": "That is the crossover for one GPU. The minimum fleet is two.", "730000": "That is per month. Divide by 30.4 for per day.", "730": "That is the fleet's monthly cost in dollars, not a volume." },
    explain: "<p>Fleet: \\(2 \\times 0.50 \\times 730 = \\$730\\) a month. API: \\(30.4\\,V \\times 0.001\\) a month. Equal at \\(V^* = 730 / 0.0304 \\approx 24{,}000\\) images a day. The GPUs' speed does not enter while the minimum fleet suffices.</p>" },
  { id: "lower", type: "multi", diff: 2,
    stem: "<p>Self-hosting a small detector currently breaks even with an API at 30,000 images a day, and traffic is far below the minimum fleet's capacity. Which changes <b>lower</b> the crossover volume? Select all.</p>",
    options: [
      ["A cheaper price per GPU-hour.", "Correct. The fleet's fixed monthly cost falls, so the API reaches it at a lower volume."],
      ["Reducing the minimum fleet from 2 GPUs to 1.", "Correct. It halves the fleet cost and roughly halves the crossover (at the price of redundancy)."],
      ["A model twice as fast.", "Below the minimum fleet's capacity, speed does not change the cost: the GPUs cost the same idle or busy."],
      ["The API vendor raises its price.", "Correct. A higher price per image reaches the fixed fleet cost sooner."],
      ["Adding the cost of an on-call engineer to the self-hosted side.", "That raises the fixed cost and moves the crossover up."]
    ], correct: [0, 1, 3],
    explain: "<p>\\(V^* = (m\\,c\\,730 + F)/(30.4\\,p)\\): lower \\(m\\), \\(c\\) or \\(F\\), or higher \\(p\\), lowers it. Throughput appears only once traffic fills the minimum fleet.</p>" },
  { id: "amdahl", type: "single", diff: 2,
    stem: "<p>An edge camera pipeline at 30 fps takes 32.2 ms end to end: 16.7 ms average frame wait, 4 ms decode, 2 ms preprocessing, 3.5 ms model, 1 ms NMS, 5 ms application logic. Which single change cuts latency the most?</p>",
    options: [
      ["Replace the model by one twice as fast.", "Saves 1.7 ms: the model is only 11% of the latency."],
      ["Run the camera at 60 fps.", "Correct. The average frame wait halves from 16.7 to 8.3 ms, saving 8.3 ms, five times what a faster model saves."],
      ["Quantize the model to INT8.", "At best a fraction of the 3.5 ms model stage."],
      ["Move NMS to the GPU.", "Saves at most 1 ms."]
    ], correct: [1],
    explain: "<p>Amdahl's law: speeding up a stage that is 11% of the total saves at most 11%. Write the budget per stage before choosing the model.</p>" },
  { id: "pipe", type: "single", diff: 3,
    stem: "<p>Decoding (4 ms, CPU), the model (10 ms, GPU) and post-processing (2 ms, CPU, separate thread) run as a pipeline over consecutive frames. What are the per-frame latency and the maximum sustained frame rate?</p>",
    options: [
      ["16 ms and 62.5 fps.", "62.5 fps would be the rate if stages ran one after another. Pipelined, they overlap across frames."],
      ["16 ms and 100 fps.", "Correct. Each frame still passes through all stages (sum = 16 ms), but a new frame can enter every 10 ms, set by the slowest stage."],
      ["10 ms and 100 fps.", "Latency is the sum of the stages a frame passes through, not the slowest stage."],
      ["10 ms and 62.5 fps.", "Both are swapped: the slowest stage sets the rate, the sum sets the latency."]
    ], correct: [1],
    explain: "<p>Latency adds up; throughput is limited by the bottleneck stage. A model can meet a frame-rate target and still miss a latency budget.</p>" },
  { id: "steps", type: "order", diff: 1,
    stem: "<p>Put the steps of a model selection in order.</p>",
    items: ["Frame the task (output, labels, metric)", "Apply hard constraints: licence, data residency, runtime, latency, memory", "Shortlist about three candidates across the ladder", "Freeze a benchmark from your own data and write the protocol", "Measure accuracy with intervals, latency on the target, cost, failure slices", "Write the decision record with conditions to revisit"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>Framing first, cheap pass/fail filters next, then a small, honest measurement, and a written decision.</p>" },
  { id: "curse", type: "single", diff: 3,
    stem: "<p>A colleague benchmarked ten open models on 300 of your images; the best scored 91.5% and the second 89.6%. They propose shipping the best. What is the most important concern?</p>",
    options: [
      ["The benchmark should have used AP instead of accuracy.", "The metric choice matters, but it is not the main problem here."],
      ["With ten candidates on 300 images (SE ≈ 1.7 points), the top score is biased upwards and a 1.9-point lead is within noise; confirm the top two or three on a larger frozen set with a paired test.", "Correct. The best of many noisy estimates is optimistic (the winner's curse), and the gap is about one standard error."],
      ["Ten candidates is too few; test thirty.", "More candidates make the winner's curse worse, not better."],
      ["The best model must be fine-tuned before any comparison.", "Possibly later, but it does not address whether the ranking is real."]
    ], correct: [1],
    explain: "<p>The expected maximum of ten equal noisy scores is about 1.54 standard errors above the truth. Shortlist few, freeze the set, write the protocol first, and use a paired test (16.4).</p>" },
  { id: "code1", type: "code", diff: 2,
    stem: "<p>This function sizes a production GPU fleet. What is the main problem?</p><pre><code>def gpus_needed(images_per_day, imgs_per_s_per_gpu, util=0.7):\n    rate = images_per_day / 86400\n    return math.ceil(rate / (imgs_per_s_per_gpu * util))</code></pre>",
    options: [
      ["It sizes for the average rate and allows zero or one GPU: it ignores peak traffic and a minimum fleet for redundancy.", "Correct. Multiply the rate by the peak-to-average ratio and take max(minimum, …). A fleet sized for the average misses its latency target at every peak."],
      ["util should be 1.0: GPUs should run at full capacity.", "At full utilization queueing delay explodes; 60–80% at peak is the usual target."],
      ["86400 should be 3600.", "There are 86,400 seconds in a day; the conversion is right."],
      ["ceil should be floor.", "Floor would under-provision; ceil is right."]
    ], correct: [0],
    explain: "<p>\\(n = \\max(m, \\lceil r\\,V/86400 \\,/\\, (X\\,u_p) \\rceil)\\) with peak ratio \\(r\\) and minimum \\(m\\).</p>" },
  { id: "lic", type: "single", diff: 1,
    stem: "<p>Your closed-source product will self-host an RF-DETR detector. Its README (December 2026) puts Nano to Large under Apache-2.0 and Atto, Femto, Pico, XL and 2XL under Roboflow's Platform Model License 1.0. What follows?</p>",
    options: [
      ["All sizes are Apache-2.0 because the package is.", "The package and some sizes are Apache-2.0; the others carry PML 1.0."],
      ["Nano to Large can be used under Apache-2.0; the XL sizes need Roboflow's enterprise add-on for commercial self-hosting.", "Correct. One family, two answers by size: check the licence of the exact checkpoint you ship."],
      ["Any open-source licence allows commercial self-hosting.", "Not true for PML 1.0 as described in the README, nor for non-commercial licences elsewhere (11.5)."],
      ["Licences apply only to code, never to weights.", "Weights often carry their own terms (SAM 3, DINOv3, RF-DETR's PML models)."]
    ], correct: [1],
    explain: "<p>Check code, weights and data licences per size and per version before you benchmark.</p>" },
  { id: "slope", type: "numeric", diff: 3,
    stem: "<p>A light head on frozen features reaches 60% accuracy with 10 labels per class and 72% with 40. Assuming accuracy grows linearly with \\(\\log n\\), what do you predict at 160 labels per class (in %)?</p>",
    answer: 84, tol: 0.6, unit: "%",
    mistakes: { "78": "That is one doubling (to 80 labels). 160 is two doublings above 40.", "120": "That extrapolates linearly in n (0.4 points per label), not in log n: it would pass 100% soon after.", "96": "That counts 40 → 160 as four doublings; it is two (× 2 × 2), the same factor of 4 as 10 → 40." },
    explain: "<p>10 → 40 is a factor of 4 (two doublings) and gained 12 points: 6 per doubling. 40 → 160 is another factor of 4: 72 + 12 = 84%. Within about 3× of the data the line is a fair guess; far beyond, saturation bends it (M4).</p>" },
  { id: "api", type: "multi", diff: 3,
    stem: "<p>Your volume is already above the crossover with a self-hosted model. In which situations might a hosted vision–language API still be the better choice? Select all.</p>",
    options: [
      ["The task needs free-form answers that only a large vision–language model gives, and you would have to host a 7 B model on data-centre GPUs.", "Correct. The crossover against a large model on an H200 is far higher than against a small detector on a T4."],
      ["The product is new and daily volume could be 100 or 1 million.", "Correct. The API's cost follows real volume; a reserved fleet does not, and launching on the API teaches you the real volume."],
      ["Patient images may not leave the hospital.", "Then the API is ruled out whatever it costs."],
      ["The end-to-end budget is 5 ms on a camera.", "A network round trip alone exceeds 5 ms; the API is ruled out."]
    ], correct: [0, 1],
    explain: "<p>Crossover arithmetic compares like with like. When the self-hosted option means a large model, or volume is uncertain, the API can win; privacy and tight budgets rule it out regardless of price.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "shelf", code: "S", label: "System design", diff: 2,
    prompt: "A retailer with 1,000 stores wants to detect empty shelf spaces from 20 photos per store per day taken by staff phones, and report them to store managers within 10 minutes. The catalogue changes monthly. Walk through your model choice, with numbers.",
    model: `<p><b>Frame.</b> The product output is "a gap here, for this product". Frame as detection of gaps and of products, with product identity by retrieval against catalogue images (8.5), so new SKUs are index entries, not retraining.</p>
<p><b>Numbers.</b> 1,000 × 20 = 20,000 images a day, about 0.23 per second on average; even at a 5× peak, about 1.2 per second. A 10-minute deadline is a loose latency budget: an API, a server model or batch processing all fit.</p>
<p><b>Ladder.</b> Rung 1: a VLM API asked "which shelf facings are empty?" gives a zero-shot floor in a day; at $0.38 per 1,000 images (Gemini 3.1 Flash-Lite, December 2026) that is about $230 a month. Rung 2: an open-vocabulary detector prompted with "empty shelf space" and "product". Rungs 3–4: a fine-tuned detector for gaps and products plus an embedding model for SKUs.</p>
<p><b>Crossover.</b> Against two small GPUs ($511 a month for two T4s at $0.35, GPU only), the API stays cheaper at this volume; the API also needs the photos to leave the stores, which the retailer must allow. Self-hosting wins only if accuracy forces rung 4.</p>
<p><b>Decide.</b> Build a frozen benchmark of 500–1,000 photos across store formats and lighting; measure gap recall at the precision managers tolerate, per store format. If the API meets it, launch there, collect its answers as weak labels, and revisit at a volume or accuracy trigger written into the decision record.</p>`,
    must: ["Frames the task (gap detection plus SKU identity) and justifies retrieval for a changing catalogue", "Turns requirements into numbers: images per day, peak rate, latency budget", "Compares at least two rungs, including an API or zero-shot baseline, with cost per month"],
    nice: ["Builds a frozen benchmark sliced by store format and lighting", "Mentions data leaving the stores as a constraint for the API"],
    senior: ["Writes revisit conditions (volume, accuracy, vendor change) into a decision record and plans to reuse API outputs as weak labels"],
    flags: ["Picks a detector architecture first without framing or numbers", "Trains a 5,000-way classifier for a monthly-changing catalogue", "Quotes COCO AP as the deciding number"],
    follow: ["The retailer forbids photos leaving the stores. What changes?", "Accuracy on low-light stores is 20 points lower. What do you do?", "Volume grows to 2 million photos a day. Redo the crossover."] },
  { id: "leader", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team picked the detector with the best COCO AP from a public leaderboard. In production on warehouse cameras, recall at the deployed threshold is 15 points lower than the team's validation suggested, and the device misses its frame-rate target. Diagnose.",
    model: `<p><b>Accuracy gap.</b> Likely causes, in order of checking: (1) the validation set was not like production (different cameras, angles, lighting): build a frozen benchmark sampled from production, split by site and time (16.4); (2) AP was compared, but the product runs at one threshold: compare recall at the required precision (6.1); (3) protocol differences: input resolution, preprocessing at serving differs from training (0.1-style skew, 16.5); (4) slices: small or occluded objects or night images dominate the misses (9.3).</p>
<p><b>Speed gap.</b> Leaderboard latency is often batch 1 on a T4 with TensorRT FP16, sometimes without NMS (6.9's table). On the device: a different runtime, unsupported operators falling back to the CPU, a larger input size, NMS on crowded frames, decoding and frame wait. Measure each stage end to end at p50 and p99 (5.5), then decide whether the model is the bottleneck at all.</p>
<p><b>Process fix.</b> Re-run the selection: hard constraints (export to the device runtime, latency on the device) first, then three candidates on the production-like benchmark at the deployed operating point, with a decision record.</p>`,
    must: ["Separates the accuracy gap from the latency gap", "Names distribution shift and the operating point (AP against recall at a threshold) as causes", "Measures latency end to end per stage on the device"],
    nice: ["Points to protocol differences in published speed numbers (batch, precision, NMS timed or not)", "Checks training–serving preprocessing skew"],
    senior: ["Fixes the process: production-like frozen benchmark, hard constraints first, decision record"],
    flags: ["Proposes simply training longer or a bigger model", "Assumes the leaderboard latency transfers to the device", "Blames the labels without checking the slices"],
    follow: ["The model's own stage is only 15% of latency. What now?", "How large must the benchmark be to see a 3-point recall difference? (16.4)", "The second-best model is AGPL. Does that matter?"] },
  { id: "three", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "A warehouse wants alerts when a pallet blocks an emergency exit, on 40 existing cameras. Compare a closed-set detector, an open-vocabulary model and a hosted vision–language model for this, including cost, latency and compression options.",
    model: `<p><b>Volume.</b> 40 cameras at 10 fps = 400 frames/s, 34.6 million frames a day; even at 1 fps, 3.5 million.</p>
<p><b>VLM API.</b> Understands "blocked exit" with no labels, but at $0.38 per 1,000 images all frames at 10 fps would cost about $13,000 a day, the latency includes a network round trip and a model answer (hundreds of milliseconds or more), images leave the site, and answers are text to validate. Good as an offline labeller or for rare uncertain frames.</p>
<p><b>Open-vocabulary detector or SAM 3.</b> No labels, prompts "pallet" and "exit door"; SAM 3 takes about 30 ms per image on an H200, DINO-X Edge 20.1 images/s on an Orin NX (12.6). Self-hosted, so images stay on site; compute per frame is high for 400 frames/s. Good as a teacher.</p>
<p><b>Closed-set detector.</b> Needs labels for two classes, then runs in a few milliseconds per frame (D-FINE-N 2.12 ms on a T4), cheap at 400 frames/s on a few edge boxes; "blocks the exit" becomes geometry: a pallet box overlapping the floor zone in front of the door.</p>
<p><b>Compression (12.7).</b> For the VLM: weight-only 4-bit at batch 1, FP8 or W8A8 at large batches, fewer visual tokens; for the detector: INT8 with calibration (5.4). These lower cost but none makes a 7 B model cheap at 400 frames/s.</p>
<p><b>Choice.</b> Distil: SAM 3 or the open-vocabulary model labels archived frames, people audit a sample, a small closed-set detector runs on the edge, and the large model handles uncertain frames offline (12.6's warehouse example).</p>`,
    must: ["Computes the frame volume and the API's cost at that volume", "Compares latency and data residency of the three options", "Recommends a combination (teacher plus distilled detector) with reasons"],
    nice: ["Turns 'blocks the exit' into geometry on detector outputs", "Mentions compression options from 12.7 and why they do not change the order of magnitude"],
    senior: ["Plans the audit of machine labels and evaluation on human labels only, with the large model as a fallback"],
    flags: ["Sends every frame to a VLM API", "Fine-tunes a detector without any baseline", "Ignores that images would leave the site"],
    follow: ["Exits are rearranged every month. Does your choice change?", "How would you measure false alarms per camera per day? (16.4)", "The edge boxes cannot run TensorRT. What then?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the daily volume at which self-hosting becomes cheaper than an API priced at p per image, with a minimum fleet of m GPUs at c per hour and a fixed monthly cost F. Then show when the GPU's throughput starts to matter, and give numbers.",
    model: `<p><b>Self-hosted cost.</b> GPUs needed: \\(n(V) = \\max(m, \\lceil r V/86400 / (X u_p) \\rceil)\\) for V images a day, peak ratio r, throughput X, utilization at peak u_p. Monthly: \\(S = n\\,c\\,730 + F\\).</p>
<p><b>API cost.</b> \\(A = 30.4\\,V\\,p\\) (ignoring tiers).</p>
<p><b>Crossover while n = m.</b> \\(V^* = (m\\,c\\,730 + F)/(30.4\\,p)\\). Example: m = 2, c = $0.35, F = 0, p = $1.50 per 1,000: \\(511/0.0456 \\approx 11{,}200\\) images a day. Throughput is absent.</p>
<p><b>When throughput matters.</b> Once \\(r V/86400 > m X u_p\\), the fleet grows with V and the self-hosted cost per image tends to \\(r c/(3600 X u_p)\\). For D-FINE-S on a T4 (X = 286.5, u_p = 0.7, r = 3) the minimum fleet carries about 11.6 million images a day, so throughput only matters above that; for SAM 3 on an H200 (X ≈ 33) it is about 1.3 million, nine times lower, and the fleet already grows at 1.5 million a day.</p>`,
    must: ["Writes the fleet size with peak and minimum", "Derives V* and notes throughput does not appear while n = m", "Gives a numeric example"],
    nice: ["States the high-volume per-image limit r c / (3600 X u_p)"],
    senior: ["Explains how fixed engineering cost and API tiers shift the crossover and why it should be crossed with margin"],
    flags: ["Uses average load to size the fleet", "Compares cost per image at full utilization with the API price and calls that the crossover"],
    follow: ["How do API tiers change the derivation?", "What does autoscaling to zero do to m?", "Add a 20% engineering overhead on the GPU cost. New V*?"] },
  { id: "bob", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Kornblith et al. found ImageNet accuracy correlates with transfer accuracy at r = 0.99 for fixed features, and Battle of the Backbones (2023) found supervised CNNs trained on large datasets best on most tasks. How should these findings shape how you choose a backbone for a product, and what are their limits?",
    model: `<p><b>What they say.</b> Kornblith et al. (16 networks, 12 datasets): ImageNet accuracy predicts transfer well, r = 0.99 for fixed features and 0.96 for fine-tuning, but regularizers that raise ImageNet accuracy can hurt fixed-feature transfer, and on two small fine-grained datasets pretraining barely helped. Battle of the Backbones (over 1,500 training runs): supervised CNNs trained on large data led on most tasks; self-supervised backbones were highly competitive at equal architecture and data size.</p>
<p><b>Use.</b> Published results are good for shortlisting: start from strong checkpoints with large pretraining data, include a supervised large-data CNN as a baseline, and do not assume the newest self-supervised ViT wins.</p>
<p><b>Limits.</b> Correlations across many models do not rank two close candidates on your data; the tasks are academic benchmarks, not your images; protocols are fixed by the authors (heads, resolution, budgets); models released after the study are not covered; licences, latency and runtime are outside their scope. Domain shift (medical, documents, satellites) can reverse rankings (11.5's domain models).</p>
<p><b>So.</b> Shortlist from such studies, then decide with a probe on a frozen benchmark from your own data, after hard constraints.</p>`,
    must: ["States both findings correctly, including Kornblith's exceptions", "Uses them for shortlisting, not deciding", "Names at least two limits (domain, protocol, scope)"],
    nice: ["Mentions LogME-style transferability estimates as a cheap first filter"],
    senior: ["Connects to the winner's curse and to licence and latency constraints outside the papers' scope"],
    flags: ["Concludes 'always use a CNN' or 'always use the best ImageNet model'", "Misstates r = 0.99 as covering fine-tuning"],
    follow: ["Your images are chest X-rays. What changes?", "How would you check a backbone's fixed-feature quality in an hour?", "Why might label smoothing hurt fixed-feature transfer?"] }
];

Course.lesson({
  id: "m16-l03",
  setup() {
    Lad.init(); Tr.init(); Xo.init(); Lt.init();
    Course.onTheme(() => { Xo.render(); Lt.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
