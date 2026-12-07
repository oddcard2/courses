/* Lesson 10.4 · Data-efficient ViTs */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const a = Object.assign({}, attrs); if (style) a.style = style; const t = svgEl("text", a, svg); t.textContent = s; return t; };
const fmtD = (d) => (d > 0 ? "+" : d < 0 ? "−" : "±") + Math.abs(d).toFixed(1);

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
function softmax(z, t) { const s = z.map(v => v / (t || 1)), m = Math.max(...s), e = s.map(v => Math.exp(v - m)), S = e.reduce((a, b) => a + b, 0); return e.map(v => v / S); }

/* ================= DeiT's ablation tables (reported numbers only) ================= */
const Abl = (function () {
  const L = (id, t) => `<a href="#${id}">lesson ${t}</a>`;
  const T = [
    { name: "Recipe", cols: ["224 px", "↑384 px"], base: 0, src: "DeiT's ablation table (DeiT-B, ImageNet-1k top-1, 300 epochs at 224 px, then fine-tuned at 384 px). The default is 81.8 ± 0.2 and 83.1 ± 0.1.",
      rows: [
        ["Default DeiT-B", [81.8, 83.1], "The full recipe: AdamW, RandAugment, Mixup, CutMix, random erasing, stochastic depth, repeated augmentation; no dropout, no EMA."],
        ["SGD for the 300-epoch training", [74.5, 77.3], `SGD with momentum instead of AdamW for the main training. ViTs were trained with Adam-type optimizers from the start; this row shows why (${L("m04-l02", "4.2")}).`],
        ["SGD for the 384 px fine-tuning", [81.8, 83.1], "Only the short fine-tuning uses SGD: no difference. The optimizer matters for training from scratch, not for a few epochs of fine-tuning."],
        ["No RandAugment, no AutoAugment", [79.6, 80.4], `No automatic augmentation policy (${L("m04-l04", "4.4")}). A 2.2-point loss at 224 px, 2.7 at 384 px.`],
        ["AutoAugment instead of RandAugment", [81.2,81.9], `The searched policy is slightly worse than RandAugment's two-parameter random policy (${L("m04-l04", "4.4")}).`],
        ["No Mixup", [78.7, 79.8], `Mixup blends two images and their labels (${L("m04-l04", "4.4")}). −3.1 at 224 px.`],
        ["No CutMix", [80.0, 80.6], `CutMix pastes a box from another image and mixes the labels by area (${L("m04-l04", "4.4")}). −1.8 at 224 px.`],
        ["No Mixup and no CutMix", [75.8, 76.7], "No label mixing at all: −6.0 at 224 px, more than the two single losses together (4.9), because each method partly replaces the other."],
        ["No random erasing", [4.3, 0.1], `Training failed (marked as not training well; the paper suspects the hyperparameters were not adapted). Random erasing is in ${L("m04-l04", "4.4")}.`, true],
        ["No stochastic depth", [3.4, 0.1], `Training failed. Stochastic depth randomly skips residual blocks during training (${L("m03-l06", "3.6")}); DeiT says it helps transformers converge.`, true],
        ["No repeated augmentation", [76.5, 77.4], `Each batch holds 3 augmented copies of each image (${L("m04-l04", "4.4")}). −5.3 at 224 px, one of the largest effects.`],
        ["With dropout", [81.3, 83.1], `ViT used dropout 0.1; DeiT drops it. −0.5 at 224 px, nothing after fine-tuning (${L("m04-l01", "4.1")}).`],
        ["With EMA of the weights", [81.9, 83.1], `An exponential moving average of the weights (${L("m04-l02", "4.2")}): +0.1 at 224 px, nothing after fine-tuning.`]
      ] },
    { name: "Distillation", cols: ["Ti 224", "S 224", "B 224", "B ↑384"], base: 0, src: "DeiT's table 3 (ImageNet-1k top-1, 300 epochs, teacher RegNetY-16GF at 82.9%).",
      rows: [
        ["No teacher", [72.2, 79.8, 81.8, 83.1], "DeiT trained on the true labels only."],
        ["Soft distillation (τ 3, λ 0.1)", [72.2, 79.8, 81.8, 83.2], `Cross-entropy with the label plus τ²·KL to the teacher at τ = 3, weight 0.1 (${L("m04-l06", "4.6")}): no gain at 224 px for any size.`],
        ["Hard distillation, class token only", [74.3, 80.9, 83.0, 84.0], "½·CE with the label plus ½·CE with the teacher's top class, both on the class token's head."],
        ["Two tokens: class head only", [73.9, 80.9, 83.0, 84.2], "The model trained with a distillation token, evaluated with the class head alone."],
        ["Two tokens: distillation head only", [74.6, 81.1, 83.1, 84.4], "The same model, evaluated with the distillation head alone."],
        ["Two tokens: both heads fused", [74.5, 81.2, 83.4, 84.5], "The same model, both heads fused at test time: DeiT⚗. Best for S and B; for Ti the distillation head alone is 0.1 higher."]
      ] },
    { name: "Teacher", cols: ["Student 224", "Student ↑384"], base: null, src: "DeiT's table 2: DeiT-B with a distillation token, hard distillation, 300 epochs. Baseline without a teacher: 81.8 and 83.1 (table 3). The tick marks each teacher's own accuracy.",
      rows: [
        ["DeiT-B teacher (81.8%)", [81.9, 83.1], "A transformer teacher of the same architecture: the student gains almost nothing (+0.1).", false, 81.8],
        ["RegNetY-4GF teacher (80.0%)", [82.7, 83.6], "A CNN teacher 1.8 points weaker than the student's own baseline still adds 0.9; the student ends 2.7 points above its teacher.", false, 80.0],
        ["RegNetY-8GF teacher (81.7%)", [82.7, 83.8], "As accurate as the DeiT-B teacher, but a CNN: +0.9 instead of +0.1.", false, 81.7],
        ["RegNetY-12GF teacher (82.4%)", [83.1, 84.1], "A stronger CNN teacher helps a little more.", false, 82.4],
        ["RegNetY-16GF teacher (82.9%)", [83.1, 84.2], "DeiT's default teacher (84 M parameters).", false, 82.9]
      ] }
  ];
  let tab = 0, col = 0, sel = 0;
  function colSeg() {
    const seg = $("#d4aC"); seg.innerHTML = T[tab].cols.map((c, i) => `<button type="button" data-v="${i}">${c}</button>`).join("");
    segInit("d4aC", col, v => { col = v; render(); });
  }
  function render() {
    const t = T[tab], vals = t.rows.map(r => r[1][col]), ok = t.rows.filter(r => !r[3]).map(r => r[1][col]);
    const marks = t.rows.map(r => r[4]).filter(v => v !== undefined);
    const baseV = t.base === null ? [81.8, 83.1][col] : t.rows[t.base][1][col];
    const lo = Math.floor(Math.min(...ok, ...marks, baseV) - 1.5), hi = Math.ceil(Math.max(...ok, ...marks, baseV) + 0.3);
    const pct = v => Math.max(0, Math.min(100, 100 * (v - lo) / (hi - lo)));
    $("#d4aRows").innerHTML = t.rows.map((r, i) => {
      const v = r[1][col], d = v - baseV, failed = r[3];
      const colr = failed ? "var(--bad)" : (Math.abs(d) < 0.05 ? "var(--muted)" : d < 0 ? "var(--bad)" : "var(--good)");
      const isBase = t.base === i;
      const fill = failed ? `<span class="d4-rf d4-rfail"></span>` : `<span class="d4-rf" style="width:${pct(v).toFixed(1)}%;background:${isBase ? "var(--accent)" : colr}"></span>`;
      const mark = r[4] !== undefined ? `<span class="d4-rt" style="left:${pct(r[4]).toFixed(1)}%" title="teacher"></span>` : "";
      const vtxt = failed ? `${v.toFixed(1)} <span class="d4-rd" style="color:var(--bad)">failed</span>` : `${v.toFixed(1)}${isBase ? "" : ` <span class="d4-rd" style="color:${colr}">${fmtD(d)}</span>`}`;
      return `<button type="button" class="d4-row" data-i="${i}" aria-pressed="${i === sel}"><span class="d4-rl">${r[0]}</span><span class="d4-rb">${fill}<span class="d4-r0" style="left:${pct(baseV).toFixed(1)}%"></span>${mark}</span><span class="d4-rv">${vtxt}</span></button>`;
    }).join("");
    document.querySelectorAll("#d4aRows .d4-row").forEach(b => b.addEventListener("click", () => { sel = +b.dataset.i; render(); }));
    const r = t.rows[Math.min(sel, t.rows.length - 1)], v = r[1][col];
    $("#d4aDet").innerHTML = `<b>${r[0]}</b> · ${t.cols[col]}: ${v.toFixed(1)}%` + (r[3] ? " (did not train)" : (t.base === sel ? " (reference)" : ` (${fmtD(v - baseV)} against ${t.base === null ? "no teacher" : "the reference"})`)) + `. ${r[2]}`;
    $("#d4aCap").textContent = `Bars start at ${lo}% and end at ${hi}%; the dark line marks the reference (${baseV.toFixed(1)}%)${t.base === null ? ", the DeiT-B student without a teacher" : ""}. Rows that failed to train are hatched. Source: ${t.src}`;
    return { lo, hi, baseV };
  }
  function init() {
    segInit("d4aT", tab, v => { tab = v; col = 0; sel = 0; colSeg(); render(); });
    colSeg(); render();
  }
  return { init, render, T };
})();

/* ================= label against teacher under crops and CutMix ================= */
const Kd = (function () {
  const CL = ["cat", "dog", "fox", "couch", "car"];
  const CAT = { cx: 0.75, cy: 0.40, rx: 0.12, ry: 0.10 }, COUCH = { x0: 0.04, x1: 0.96, y0: 0.48, y1: 0.9 }, DOG = { cx: 0.42, cy: 0.52, rx: 0.24, ry: 0.18 };
  const inCat = (x, y) => ((x - CAT.cx) / CAT.rx) ** 2 + ((y - CAT.cy) / CAT.ry) ** 2 <= 1;
  const inCouch = (x, y) => x >= COUCH.x0 && x <= COUCH.x1 && y >= COUCH.y0 && y <= COUCH.y1;
  const inDog = (x, y) => ((x - DOG.cx) / DOG.rx) ** 2 + ((y - DOG.cy) / DOG.ry) ** 2 <= 1;
  /* what is at an image point: 0 cat, 1 dog, 3 couch, -1 wall, -2 grass (box from image B) */
  function at(x, y, box) {
    if (box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) return inDog(x, y) ? 1 : -2;
    return inCat(x, y) ? 0 : inCouch(x, y) ? 3 : -1;
  }
  const G = 72; /* grid for the cat's visible share */
  let catPts = null;
  function catPoints() { if (catPts) return catPts; catPts = []; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const x = (i + 0.5) / G, y = (j + 0.5) / G; if (inCat(x, y)) catPts.push([x, y]); } return catPts; }
  /* analyze a view: view = [x, y, w, h] in image units (the crop), box = CutMix box or null */
  function analyze(view, box) {
    const n = 36, cnt = { 0: 0, 1: 0, 3: 0 };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = at(view[0] + view[2] * (i + 0.5) / n, view[1] + view[3] * (j + 0.5) / n, box); if (cnt[k] !== undefined) cnt[k]++; }
    const s = k => cnt[k] / (n * n), e = k => Math.min(1, s(k) / 0.06);
    const ec = e(0), ed = e(1), eh = e(3);
    const z = [7.0 * ec + 0.8 * ed, 1.5 * ec + 7.0 * ed, 3.0 * ec + 2.5 * ed, 3.0 * eh, 0.5];
    const pts = catPoints(); let vis = 0;
    for (const [x, y] of pts) if (x >= view[0] && x <= view[0] + view[2] && y >= view[1] && y <= view[1] + view[3] && !(box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3])) vis++;
    const lam = box ? 1 - (box[2] - box[0]) * (box[3] - box[1]) : 1;
    const label = [lam, 1 - lam, 0, 0, 0];
    const p1 = softmax(z), top = p1.indexOf(Math.max(...p1));
    return { z, pSoft: softmax(z, 3), top, label, lam, catVis: vis / pts.length, shares: [s(0), s(1), s(3)] };
  }
  /* torchvision RandomResizedCrop on a unit square, and timm's CutMix box with lambda correction */
  function rrc(u) { for (let k = 0; k < 10; k++) { const a = 0.08 + 0.92 * u(), ar = Math.exp(Math.log(3 / 4) + Math.log(16 / 9) * u()), w = Math.sqrt(a * ar), h = Math.sqrt(a / ar); if (w <= 1 && h <= 1) return [u() * (1 - w), u() * (1 - h), w, h]; } return [0, 0, 1, 1]; }
  function cutBox(u) { const lam = u(), r = Math.sqrt(1 - lam), cx = u(), cy = u(); return [Math.max(0, cx - r / 2), Math.max(0, cy - r / 2), Math.min(1, cx + r / 2), Math.min(1, cy + r / 2)]; }
  const mcCache = {};
  function monteCarlo(kind) {
    if (mcCache[kind]) return mcCache[kind];
    const u = rngU(kind === 1 ? 101 : 202), M = 2000; let hidden = 0, notCat = 0, err = 0;
    for (let i = 0; i < M; i++) {
      const view = kind === 1 ? rrc(u) : [0, 0, 1, 1], box = kind === 2 ? cutBox(u) : null, A = analyze(view, box);
      if (A.catVis < 0.1) hidden++; if (A.top !== 0) notCat++; err += Math.abs(A.label[0] - A.catVis);
    }
    return (mcCache[kind] = { hidden: hidden / M, notCat: notCat / M, err: err / M });
  }
  let mode = 0, custom = null, drawU = rngU(7);
  function current() {
    const px = +$("#d4kX").value / 100, py = +$("#d4kY").value / 100, sz = +$("#d4kS").value / 100;
    if (mode === 0) return { view: [0, 0, 1, 1], box: null };
    if (custom) return custom;
    if (mode === 1) { const w = Math.sqrt(sz); return { view: [px * (1 - w), py * (1 - w), w, w], box: null }; }
    const r = Math.sqrt(sz), cx = px, cy = py; return { view: [0, 0, 1, 1], box: [Math.max(0, cx - r / 2), Math.max(0, cy - r / 2), Math.min(1, cx + r / 2), Math.min(1, cy + r / 2)] };
  }
  function drawScene(cur) {
    const svg = $("#d4kScene"); svg.innerHTML = "";
    const P = 10, S = 280, X = (v) => P + S * v;
    const wall = css("--sunk"), couch = css("--good"), cat = css("--hot"), dog = css("--accent"), grass = css("--good-soft"), ink = css("--ink"), line = css("--line"), bg = css("--surface");
    svgEl("rect", { x: P, y: P, width: S, height: S, fill: wall, stroke: line }, svg);
    svgEl("rect", { x: X(COUCH.x0), y: X(COUCH.y0), width: S * (COUCH.x1 - COUCH.x0), height: S * (COUCH.y1 - COUCH.y0), rx: 10, fill: couch, opacity: 0.55 }, svg);
    svgEl("ellipse", { cx: X(CAT.cx), cy: X(CAT.cy), rx: S * CAT.rx, ry: S * CAT.ry, fill: cat, opacity: 0.9 }, svg);
    /* cat ears and the words, so the scene reads without colour */
    svgEl("path", { d: `M ${X(CAT.cx - 0.085)} ${X(CAT.cy - 0.06)} l 6 -22 l 14 14 z M ${X(CAT.cx + 0.085)} ${X(CAT.cy - 0.06)} l -6 -22 l -14 14 z`, fill: cat, opacity: 0.9 }, svg);
    txt(svg, { x: X(CAT.cx), y: X(CAT.cy) + 5, "text-anchor": "middle", "font-size": 15 }, "cat", `fill:${bg};font-weight:600`);
    txt(svg, { x: X(0.22), y: X(0.72) + 5, "text-anchor": "middle", "font-size": 14 }, "couch", `fill:${ink}`);
    if (cur.box) {
      const b = cur.box, id = "d4kClip";
      const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id }, defs); svgEl("rect", { x: X(b[0]), y: X(b[1]), width: S * (b[2] - b[0]), height: S * (b[3] - b[1]) }, cp);
      const g = svgEl("g", { "clip-path": `url(#${id})` }, svg);
      svgEl("rect", { x: P, y: P, width: S, height: S, fill: grass }, g);
      svgEl("ellipse", { cx: X(DOG.cx), cy: X(DOG.cy), rx: S * DOG.rx, ry: S * DOG.ry, fill: dog, opacity: 0.9 }, g);
      txt(g, { x: X(DOG.cx), y: X(DOG.cy) + 5, "text-anchor": "middle", "font-size": 15 }, "dog", `fill:${bg};font-weight:600`);
      svgEl("rect", { x: X(b[0]), y: X(b[1]), width: S * (b[2] - b[0]), height: S * (b[3] - b[1]), fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    }
    if (cur.view[2] < 1 || cur.view[3] < 1) {
      const v = cur.view, x0 = X(v[0]), y0 = X(v[1]), x1 = X(v[0] + v[2]), y1 = X(v[1] + v[3]);
      svgEl("path", { d: `M ${P} ${P} h ${S} v ${S} h ${-S} z M ${x0} ${y0} V ${y1} H ${x1} V ${y0} z`, fill: bg, opacity: 0.72, "fill-rule": "evenodd" }, svg);
      svgEl("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: "none", stroke: ink, "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    }
  }
  function drawBars(A) {
    const svg = $("#d4kBars"); svg.innerHTML = "";
    const mu = css("--muted"), ink = css("--ink"), line = css("--line");
    const C = [["label (class head)", css("--accent")], ["teacher, soft τ = 3", css("--hot")], ["teacher, hard (dist. head)", css("--good")]];
    const X0 = 62, W = 228, Y0 = 56, RH = 46;
    C.forEach((c, k) => { const y = 12 + 15 * k; svgEl("rect", { x: X0, y: y - 9, width: 11, height: 11, rx: 2, fill: c[1] }, svg); txt(svg, { x: X0 + 17, y, "font-size": 12 }, c[0], `fill:${mu}`); });
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: X0 + W * v, x2: X0 + W * v, y1: Y0 - 4, y2: Y0 + RH * 5, stroke: line }, svg); txt(svg, { x: X0 + W * v, y: Y0 + RH * 5 + 14, "text-anchor": "middle", "font-size": 11 }, String(v), `fill:${mu}`); });
    CL.forEach((name, i) => {
      const y = Y0 + RH * i, vals = [A.label[i], A.pSoft[i], A.top === i ? 1 : 0];
      txt(svg, { x: X0 - 8, y: y + 22, "text-anchor": "end", "font-size": 13 }, name, `fill:${ink};${i === 0 ? "font-weight:600" : ""}`);
      vals.forEach((v, k) => { svgEl("rect", { x: X0, y: y + 4 + 12 * k, width: Math.max(0.5, W * v), height: 10, rx: 2, fill: C[k][1] }, svg);
        if (v >= 0.005) txt(svg, { x: X0 + W * v + 4, y: y + 13 + 12 * k, "font-size": 10.5 }, v.toFixed(2), `fill:${mu}`); });
    });
  }
  function render() {
    const cur = current(), A = analyze(cur.view, cur.box);
    $("#d4kXo").textContent = $("#d4kX").value + "%"; $("#d4kYo").textContent = $("#d4kY").value + "%"; $("#d4kSo").textContent = $("#d4kS").value + "%";
    ["#d4kX", "#d4kY", "#d4kS", "#d4kR"].forEach(s => { $(s).disabled = mode === 0; });
    drawScene(cur); drawBars(A);
    const lab = cur.box ? `cat ${A.lam.toFixed(2)} · dog ${(1 - A.lam).toFixed(2)}` : "cat 1.00";
    const so = A.pSoft.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([p, i]) => `${CL[i]} ${p.toFixed(2)}`).join(" · ");
    $("#d4kRes").innerHTML = resHTML([
      ["Cat visible", (100 * A.catVis).toFixed(0) + "%", "share of the cat's area the student can see"],
      ["Class head target", lab, cur.box ? "CutMix label: 1 − box area for cat" : "the dataset label"],
      ["Distillation head target", CL[A.top], A.top === 0 ? "teacher agrees with the label" : "teacher follows what the view shows"],
      ["Soft teacher, τ = 3", so, "top two classes"]
    ]);
    if (mode === 0) $("#d4kMc").innerHTML = "Choose Random crop or CutMix for statistics over 2,000 random draws on this image.";
    else { const m = monteCarlo(mode); $("#d4kMc").innerHTML = `2,000 random ${mode === 1 ? "RandomResizedCrops" : "CutMix boxes"}: cat under 10% visible in <b>${(100 * m.hidden).toFixed(0)}%</b> · teacher's top class not cat in <b>${(100 * m.notCat).toFixed(0)}%</b> · mean |label's cat weight − visible share| <b>${m.err.toFixed(2)}</b>`; }
    return { A, cur };
  }
  function init() {
    segInit("d4kV", mode, v => { mode = v; custom = null; render(); });
    ["#d4kX", "#d4kY", "#d4kS"].forEach(s => $(s).addEventListener("input", () => { custom = null; render(); }));
    $("#d4kR").addEventListener("click", () => {
      if (mode === 1) { const v = rrc(drawU); custom = { view: v, box: null }; $("#d4kS").value = Math.round(100 * v[2] * v[3]); $("#d4kX").value = v[2] < 1 ? Math.round(100 * v[0] / (1 - v[2])) : 50; $("#d4kY").value = v[3] < 1 ? Math.round(100 * v[1] / (1 - v[3])) : 50; }
      else if (mode === 2) { const b = cutBox(drawU); custom = { view: [0, 0, 1, 1], box: b }; $("#d4kS").value = Math.max(8, Math.round(100 * (b[2] - b[0]) * (b[3] - b[1]))); $("#d4kX").value = Math.round(50 * (b[0] + b[2])); $("#d4kY").value = Math.round(50 * (b[1] + b[3])); }
      render();
    });
    render();
  }
  return { init, render, analyze, monteCarlo };
})();

/* ================= LayerScale at initialization (measured) ================= */
const Ls = (function () {
  const N = 16, D = 192, H = 3, DH = 64, F = 768, LMAX = 48;
  const EPS = [1, 0.1, 1e-4, 1e-6], EPSN = ["none", "0.1", "10⁻⁴", "10⁻⁶"];
  function makeNet(seed, init) {
    const u = rngU(seed), g = gauss(u);
    const W = (n, m) => { const a = new Float64Array(n * m);
      if (init === 1) { const s = Math.sqrt(6 / (n + m)); for (let i = 0; i < a.length; i++) a[i] = (2 * u() - 1) * s; }
      else { for (let i = 0; i < a.length; i++) { let v; do { v = g(); } while (Math.abs(v) > 2); a[i] = 0.02 * v; } }
      return a; };
    const blocks = []; for (let l = 0; l < LMAX; l++) blocks.push({ qkv: W(D, 3 * D), o: W(D, D), f1: W(D, F), f2: W(F, D) });
    const x0 = new Float64Array(N * D), v = new Float64Array(N * D); for (let i = 0; i < x0.length; i++) x0[i] = g(); for (let i = 0; i < v.length; i++) v[i] = g();
    return { blocks, x0, v };
  }
  const B = { h: new Float64Array(N * D), qkv: new Float64Array(N * 3 * D), att: new Float64Array(N * D), ao: new Float64Array(N * D), f: new Float64Array(N * F), fo: new Float64Array(N * D), s: new Float64Array(N) };
  function ln(x, y) { for (let n = 0; n < N; n++) { let m = 0, s = 0; const o = n * D; for (let j = 0; j < D; j++) m += x[o + j]; m /= D; for (let j = 0; j < D; j++) { const t = x[o + j] - m; s += t * t; } s = 1 / Math.sqrt(s / D + 1e-6); for (let j = 0; j < D; j++) y[o + j] = (x[o + j] - m) * s; } }
  function mm(a, k, W, m, y) { y.fill(0); for (let n = 0; n < N; n++) { const o = n * m, ao = n * k; for (let i = 0; i < k; i++) { const av = a[ao + i], row = i * m; for (let j = 0; j < m; j++) y[o + j] += av * W[row + j]; } } }
  const gelu = x => 0.5 * x * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
  function block(x, b, eps) {
    ln(x, B.h); mm(B.h, D, b.qkv, 3 * D, B.qkv); B.att.fill(0); const q = B.qkv, s = B.s, sc = 1 / Math.sqrt(DH);
    for (let hh = 0; hh < H; hh++) for (let i = 0; i < N; i++) {
      let mx = -1e300; for (let j = 0; j < N; j++) { let t = 0; const qi = i * 3 * D + hh * DH, kj = j * 3 * D + D + hh * DH; for (let c = 0; c < DH; c++) t += q[qi + c] * q[kj + c]; s[j] = t * sc; if (s[j] > mx) mx = s[j]; }
      let S = 0; for (let j = 0; j < N; j++) { s[j] = Math.exp(s[j] - mx); S += s[j]; }
      for (let j = 0; j < N; j++) { const p = s[j] / S, vj = j * 3 * D + 2 * D + hh * DH, ai = i * D + hh * DH; for (let c = 0; c < DH; c++) B.att[ai + c] += p * q[vj + c]; }
    }
    mm(B.att, D, b.o, D, B.ao); for (let i = 0; i < x.length; i++) x[i] += eps * B.ao[i];
    ln(x, B.h); mm(B.h, D, b.f1, F, B.f); for (let i = 0; i < B.f.length; i++) B.f[i] = gelu(B.f[i]); mm(B.f, F, b.f2, D, B.fo); for (let i = 0; i < x.length; i++) x[i] += eps * B.fo[i];
  }
  function variance(x) { let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= x.length; let s = 0; for (let i = 0; i < x.length; i++) s += (x[i] - m) ** 2; return s / x.length; }
  /* a measurement that can be advanced a few blocks at a time */
  function job(init, ei) {
    const net = makeNet(1, init), eps = EPS[ei], h = 1e-6, x = Float64Array.from(net.x0), xp = net.x0.map((v, i) => v + h * net.v[i]), prev = new Float64Array(x.length);
    let vn = 0; for (const t of net.v) vn += t * t; vn = Math.sqrt(vn);
    const out = [{ l: 0, var: variance(x), gain: 1, upd: NaN }];
    return { out, done: false, step(k) { for (let r = 0; r < k && out.length <= LMAX; r++) { const l = out.length - 1; prev.set(x); block(x, net.blocks[l], eps); block(xp, net.blocks[l], eps);
      let dn = 0, du = 0, pn = 0; for (let i = 0; i < x.length; i++) { dn += (xp[i] - x[i]) ** 2; du += (x[i] - prev[i]) ** 2; pn += prev[i] * prev[i]; }
      out.push({ l: l + 1, var: variance(x), gain: Math.sqrt(dn) / (h * vn), upd: Math.sqrt(du / pn) }); } this.done = out.length > LMAX; } };
  }
  const cache = {}; let init = 1, ei = 0, depth = 48, timer = null;
  const key = (i, e) => i + ":" + e;
  function ensure(i, e) { const k = key(i, e); if (!cache[k]) cache[k] = job(i, e); return cache[k]; }
  function pump() {
    timer = null;
    const need = [ensure(init, 0), ensure(init, ei)].filter(j => !j.done);
    if (need.length) { need[0].step(3); timer = setTimeout(pump, 0); }
    render();
  }
  function plot(svgId, series, getter, opts) {
    const svg = $(svgId); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 52, W = 290, Y0 = 26, Hh = 156;
    const pts = series.flatMap(s => s.data.filter(d => d.l <= depth && isFinite(getter(d))).map(getter));
    let lo, hi, ty;
    if (opts.log) { const mn = Math.max(1e-9, Math.min(...pts, 1)); lo = Math.min(-1, Math.floor(Math.log10(mn))); hi = 0; ty = v => Y0 + Hh * (hi - Math.log10(Math.max(v, 1e-12))) / (hi - lo); }
    else { lo = 0; hi = Math.max(1.5, ...pts) * 1.08; ty = v => Y0 + Hh * (hi - v) / (hi - lo); }
    const tx = l => X0 + W * l / depth;
    svgEl("rect", { x: X0, y: Y0, width: W, height: Hh, fill: "none", stroke: line }, svg);
    txt(svg, { x: X0, y: 15, "font-size": 12.5 }, opts.title, `fill:${ink};font-weight:600`);
    const ticks = opts.log ? (() => { const st = hi - lo > 4 ? 2 : 1; const a = []; for (let e = hi; e >= lo; e -= st) a.push(Math.pow(10, e)); return a; })() : (() => { const st = hi > 12 ? 5 : hi > 4 ? 1 : 0.25; const a = []; for (let v = 0; v <= hi; v += st) a.push(v); return a; })();
    ticks.forEach(v => { const y = ty(v); svgEl("line", { x1: X0, x2: X0 + W, y1: y, y2: y, stroke: line, "stroke-dasharray": "2 3" }, svg);
      txt(svg, { x: X0 - 5, y: y + 4, "text-anchor": "end", "font-size": 11 }, opts.log ? (v === 1 ? "1" : "1e" + Math.round(Math.log10(v))) : (Number.isInteger(v) ? String(v) : v.toFixed(2)), `fill:${mu}`); });
    [0, depth / 2, depth].forEach(l => txt(svg, { x: tx(l), y: Y0 + Hh + 15, "text-anchor": "middle", "font-size": 11 }, String(l), `fill:${mu}`));
    txt(svg, { x: X0 + W / 2, y: Y0 + Hh + 30, "text-anchor": "middle", "font-size": 11 }, "block", `fill:${mu}`);
    series.forEach(s => { const d = s.data.filter(p => p.l <= depth && isFinite(getter(p))); if (d.length < 2) return;
      svgEl("polyline", { points: d.map(p => `${tx(p.l).toFixed(1)},${ty(getter(p)).toFixed(1)}`).join(" "), fill: "none", stroke: s.color, "stroke-width": s.w }, svg); });
  }
  function render() {
    const base = ensure(init, 0), sel = ensure(init, ei), series = [{ data: base.out, color: css("--muted"), w: 2 }];
    if (ei !== 0) series.push({ data: sel.out, color: css("--accent"), w: 2.5 });
    plot("#d4lVar", series, d => d.var, { title: "Variance of the stream", log: false });
    plot("#d4lUpd", series, d => d.upd, { title: "Update relative to the stream", log: true });
    const at = (j, l) => j.out[l];
    const busy = !(base.done && sel.done);
    const val = (j, f, dg) => (at(j, depth) ? f(at(j, depth)).toFixed(dg) : "…");
    const rows = [
      [`Stream variance after ${depth} blocks`, val(base, d => d.var, 2) + (ei ? " → " + val(sel, d => d.var, 3) : ""), ei ? `none → ε = ${EPSN[ei]} (input: ${base.out[0].var.toFixed(2)})` : `no LayerScale (input: ${base.out[0].var.toFixed(2)})`],
      ["Update of block 1", (at(base, 1) ? at(base, 1).upd.toFixed(3) : "…") + (ei ? " → " + (at(sel, 1) ? at(sel, 1).upd.toExponential(1) : "…") : ""), "‖x₁ − x₀‖ / ‖x₀‖"],
      [`Update of block ${depth}`, val(base, d => d.upd, 3) + (ei ? " → " + (at(sel, depth) ? at(sel, depth).upd.toExponential(1) : "…") : ""), "late blocks change the stream less"],
      ["Input-output gain", val(base, d => d.gain, 3) + (ei ? " → " + val(sel, d => d.gain, 3) : ""), busy ? `measuring… block ${Math.min(base.out.length, sel.out.length) - 1} of ${LMAX}` : `after ${depth} blocks; 1 = identity`]
    ];
    $("#d4lRes").innerHTML = resHTML(rows);
  }
  function start() { if (timer) clearTimeout(timer); timer = setTimeout(pump, 0); }
  function init_() {
    segInit("d4lI", init, v => { init = v; start(); render(); });
    segInit("d4lE", ei, v => { ei = v; start(); render(); });
    segInit("d4lD", depth, v => { depth = v; render(); });
    Course.onCleanup(() => { if (timer) clearTimeout(timer); timer = null; });
    start();
  }
  return { init: init_, render, cache, isDone() { return [key(init, 0), key(init, ei)].every(k => cache[k] && cache[k].done); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["DeiT in one line", "ViT-B architecture, ImageNet-1k only, a new recipe: 81.8% at 224 px (83.1% at 384) against 77.9% for ViT-B/16 with ViT's recipe. 300 epochs in 53 h on one 8-GPU node."],
  ["ViT's recipe → DeiT's", "Weight decay 0.3 → 0.05, dropout 0.1 → none. Added RandAugment, Mixup α 0.8, CutMix α 1.0, random erasing 0.25, repeated augmentation, stochastic depth 0.1, label smoothing 0.1. Learning rate 5·10⁻⁴ × batch/512, 5 warmup epochs."],
  ["Largest ablation losses (DeiT-B, 224 px)", "SGD instead of AdamW −7.3; no Mixup and no CutMix −6.0; no repeated augmentation −5.3; no RandAugment −2.2. Without random erasing or stochastic depth training failed (4.3%, 3.4%)."],
  ["Soft vs hard distillation in DeiT", "Soft: (1 − λ)·CE(y) + λτ²·KL with τ 3, λ 0.1: no gain (81.8%). Hard: ½·CE(y) + ½·CE(teacher's argmax): 83.0% with one token. Teacher labels are not smoothed."],
  ["Distillation token", "A second learned token whose head is trained on the teacher's hard label. Cosine with [CLS]: 0.06 at the input, 0.93 at the output. Fused at test time (paper: sum of softmaxes; code: mean of logits): DeiT-B 83.4%."],
  ["Why a CNN teacher", "Distillation transfers a function, not an accuracy. RegNetY-4GF (80.0%) → student 82.7%; a DeiT-B teacher (81.8%) → 81.9%. The distilled student disagrees with the CNN on 10.2% of images instead of 13.3%."],
  ["Why hard labels help with augmentation", "The teacher runs on the student's exact augmented view. About half of random crops miss a small object, and CutMix's area label is off by about 1/3 for small objects; the teacher's top class follows what is visible."],
  ["LayerScale", "x + diag(λ)·f(LN(x)), one λ per channel, starting at ε: 0.1 up to 18 blocks, 10⁻⁵ at 24, 10⁻⁶ deeper (CaiT); 10⁻⁴ in DeiT III. Stream variance v₀ + Lε²c: every block starts near the identity."],
  ["Class attention (CaiT)", "Self-attention on patches only, then 2 blocks where only the class token is a query and patches are frozen. O(N) instead of O(N²); DeiT-S 12+2 layers: 80.8% against 79.9%."],
  ["AugReg", "Augmentation, regularization and compute ≈ 10× more data (ImageNet-21k matches JFT-300M). Helps on ImageNet-1k; hurts on ImageNet-21k with short schedules. Transfer beats training from scratch on small data."],
  ["DeiT III", "3-Augment (grayscale, solarization or blur, plus colour jitter and flip), BCE with binarized mixed targets, LAMB, LayerScale 10⁻⁴, low-resolution pretraining. ImageNet-1k only: ViT-B 83.8%, ViT-H 85.2%."],
  ["Distillation at scale", "Consistent and patient: DeiT-B⚗ 83.4% → 84.2% from 300 to 1,000 epochs. TinyViT stores top-K teacher logits and an augmentation seed per view: 21 M parameters, 84.8% at 224 px."]
];

/* ================= questions ================= */
const QS = [
  { id: "what", type: "single", diff: 1,
    stem: "<p>ViT-B/16 trained on ImageNet-1k alone reached 77.9%; DeiT-B, on the same data, 81.8% at 224 px. What did DeiT change?</p>",
    options: [
      ["It used larger patches to reduce the number of tokens.", "DeiT-B uses the same 16×16 patches and the same 12 layers of width 768."],
      ["The training recipe: augmentation, label mixing, regularization and optimizer settings, with the architecture essentially unchanged.", "Correct. Same ViT-B architecture; the gain came from training, before any teacher was added."],
      ["It added convolutions inside every transformer block.", "That is the hybrid route of lesson 10.2; DeiT kept the plain transformer."],
      ["It pretrained on ImageNet-21k before fine-tuning on ImageNet-1k.", "DeiT used ImageNet-1k only; that was the point of the paper."]
    ], correct: [1],
    explain: "<p>DeiT's contribution is a recipe (and the distillation token, which adds one token). The 81.8% is without a teacher.</p>" },
  { id: "lr", type: "numeric", diff: 1,
    stem: "<p>DeiT scales its learning rate as 5·10⁻⁴ × batch / 512. What learning rate does it use at a batch of 2,048?</p>",
    answer: 0.002, tol: 0.00001, unit: "",
    mistakes: { "0.004": "That uses 256 as the base (Goyal et al.'s rule); DeiT uses 512.", "0.0005": "That is the rate at batch 512; scale it by 2,048 / 512 = 4.", "0.001": "That is the rate at DeiT-B's batch of 1,024." },
    explain: "<p>5·10⁻⁴ × 2,048 / 512 = 2·10⁻³.</p>" },
  { id: "abl", type: "multi", diff: 2,
    stem: "<p>In DeiT's ablation (DeiT-B, 224 px, default 81.8%), which changes cost <b>5 points or more</b> while training still converged? Select all that apply.</p>",
    options: [
      ["SGD instead of AdamW for the 300-epoch training", "Correct: 74.5%, −7.3."],
      ["No Mixup and no CutMix", "Correct: 75.8%, −6.0."],
      ["No repeated augmentation", "Correct: 76.5%, −5.3."],
      ["No CutMix (Mixup kept)", "80.0%, −1.8: Mixup partly takes over."],
      ["No RandAugment and no AutoAugment", "79.6%, −2.2."],
      ["Adding dropout", "81.3%, −0.5, and 83.1% after fine-tuning, the same as the default."]
    ], correct: [0, 1, 2],
    explain: "<p>Removing random erasing or stochastic depth gave 4.3% and 3.4%, but those runs failed to train, so they are not \"costs\" in the same sense.</p>" },
  { id: "collapse", type: "single", diff: 2,
    stem: "<p>Without stochastic depth, DeiT-B reached 3.4% top-1. What is the best reading of this row?</p>",
    options: [
      ["Stochastic depth is worth about 78 points.", "A collapse is not a measure of value: other ingredients' rows are within a few points."],
      ["With all other hyperparameters fixed at values tuned for the full recipe, training failed; the row shows fragility, and a fair ablation would re-tune the learning rate.", "Correct. The paper itself suggests the hyperparameters were not adapted."],
      ["Stochastic depth must be computed at test time too.", "Stochastic depth is off at test time; this has nothing to do with evaluation."],
      ["The result is a typo.", "It is reported, and the 384 px column (0.1%) is consistent with a failed run."]
    ], correct: [1],
    explain: "<p>Leave-one-out tables measure what a tuned recipe depends on. CaiT later showed the same fragility in depth, and that a larger drop-path rate rescues deeper models.</p>" },
  { id: "token", type: "single", diff: 1,
    stem: "<p>What is DeiT's distillation token trained on?</p>",
    options: [
      ["The true label, like the class token.", "Two tokens on the same label converged to the same vector (cosine 0.999) and gave no gain."],
      ["The teacher's top class on the same augmented image the student sees, through its own linear head.", "Correct: hard distillation on a separate output."],
      ["The teacher's feature map, matched with an L2 loss.", "DeiT distils outputs, not features."],
      ["Nothing: it is a fixed token that carries the teacher's logits as input.", "The teacher only provides targets; the token is a learned parameter."]
    ], correct: [1],
    explain: "<p>Class head: true label (with smoothing). Distillation head: teacher's argmax (no smoothing). At test time the two heads are fused.</p>" },
  { id: "weakteacher", type: "single", diff: 2,
    stem: "<p>A RegNetY-4GF teacher with 80.0% top-1 trained a DeiT-B student to 82.7%, above both the teacher and the student's own 81.8% without a teacher. Which explanation fits DeiT's evidence best?</p>",
    options: [
      ["The teacher's labels are more accurate than ImageNet's.", "On full images the teacher is wrong 20% of the time; the true label is still used on the class head."],
      ["Distillation transfers the teacher's function on augmented views, including a CNN's preferences, and the student combines it with the true labels; accuracy is not what is transferred.", "Correct. A same-architecture DeiT-B teacher of 81.8% gave only 81.9%, and distilled students agree more with CNNs."],
      ["The teacher acts like extra training data from another dataset.", "It sees the same ImageNet images."],
      ["Any second loss term regularizes, whatever the teacher.", "The DeiT-B teacher adds a second term too and gains only 0.1."]
    ], correct: [1],
    explain: "<p>Disagreement with the CNN: 13.3% for plain DeiT-B, 10.2% for the distilled one. The paper reads this as inherited inductive bias; it is an interpretation of agreement numbers.</p>" },
  { id: "cutmixerr", type: "numeric", diff: 3,
    stem: "<p>CutMix with λ ~ Uniform(0, 1): a box of area 1 − λ from image B is pasted at a uniformly random place in image A (ignore clipping), and A's class keeps label weight λ. A's object is tiny (treat it as a point at a uniform random position). What is the expected absolute difference between A's label weight and whether A's object is visible (1 or 0)? Give a decimal.</p>",
    answer: 0.3333, tol: 0.01, unit: "",
    mistakes: { "0.5": "That is the probability the object is covered on average, not the label error.", "0.25": "E[λ(1 − λ)] is 1/6; the error is 2λ(1 − λ) conditioned on λ, so 1/3.", "0.1667": "That is E[λ(1 − λ)]; both cases (covered and not) contribute it, so double it." },
    explain: "<p>With box area A = 1 − λ: covered with probability A, error λ = 1 − A; not covered with probability 1 − A, error A. E[error | A] = 2A(1 − A), and its mean over A ~ U(0, 1) is 2(1/2 − 1/3) = 1/3. With clipping, simulation gives 0.365.</p>" },
  { id: "lsvar", type: "numeric", diff: 2,
    stem: "<p>A pre-LN ViT has input variance v₀ = 1. At initialization each block's branch adds output variance c = 0.4, uncorrelated with the stream. With LayerScale ε = 0.1, what is the stream variance after 36 blocks?</p>",
    answer: 1.144, tol: 0.005, unit: "",
    mistakes: { "15.4": "That is without LayerScale (ε = 1): 1 + 36 × 0.4.", "2.44": "LayerScale multiplies the output by ε, so the variance by ε² = 0.01, not ε.", "1.4": "Multiply by the number of blocks: 36 × 0.01 × 0.4 = 0.144." },
    explain: "<p>Var(x_L) = v₀ + L·ε²·c = 1 + 36 × 0.01 × 0.4 = 1.144.</p>" },
  { id: "teacherview", type: "code", diff: 3,
    stem: "<p>A team adds DeiT-style hard distillation. Accuracy does not improve. What is the main problem?</p><pre><code>with torch.no_grad():\n    t_logits = teacher(resize_center_crop(images))   # computed once per image\nx, y_mix = mixup_cutmix(rand_augment(rrc(images)), labels)\ncls_out, dist_out = student(x)\nloss = 0.5 * soft_ce(cls_out, y_mix) \\\n     + 0.5 * F.cross_entropy(dist_out, t_logits.argmax(1))</code></pre>",
    options: [
      ["The teacher labels a different view than the student sees, so its label cannot follow crops and CutMix; it adds little beyond the true label.", "Correct. DeiT runs the teacher on the student's augmented batch x, every step (consistency)."],
      ["F.cross_entropy cannot take class indices from argmax.", "It can; integer targets are its standard input."],
      ["The distillation term needs τ² because it uses a temperature.", "Hard distillation has no temperature."],
      ["The class head should also be trained on the teacher's label.", "DeiT keeps the true label on the class head on purpose."]
    ], correct: [0],
    explain: "<p>Fix: <code>t_logits = teacher(x)</code> under <code>no_grad</code>, after all augmentation. To avoid the cost, store logits per view together with the augmentation seed (TinyViT).</p>" },
  { id: "bcebug", type: "code", diff: 3,
    stem: "<p>Someone copies DeiT III's binary cross-entropy into a DeiT recipe:</p><pre><code>mixup_fn = Mixup(mixup_alpha=0.8, cutmix_alpha=1.0,\n                 label_smoothing=0.1, num_classes=1000)\nx, t = mixup_fn(x, y)\nt = (t &gt; 0).float()                  # binarize, as in DeiT III\nloss = F.binary_cross_entropy_with_logits(model(x), t)</code></pre><p>What happens?</p>",
    options: [
      ["It works as in DeiT III.", "DeiT III sets label smoothing to 0; here it is 0.1."],
      ["Label smoothing gives every class a target of about 0.0001, which is above 0, so every target becomes 1 and the model is trained to say all 1,000 classes are present.", "Correct. Binarizing requires smoothing to be off."],
      ["Mixup targets are always 0 or 1, so the binarization does nothing.", "Mixup targets are fractional (λ and 1 − λ), plus the smoothing mass."],
      ["BCE cannot be used with CutMix.", "It can: DeiT III and ResNet strikes back do exactly that."]
    ], correct: [1],
    explain: "<p>With smoothing ε and K classes, the off value is ε/K = 0.0001 > 0. Either set <code>label_smoothing=0</code> or threshold above the off value.</p>" },
  { id: "ca", type: "single", diff: 2,
    stem: "<p>Why does a CaiT class-attention block cost O(N) in the number of patch tokens, while a self-attention block costs O(N²)?</p>",
    options: [
      ["It uses smaller heads.", "Head size does not change the order in N."],
      ["Only the class token forms a query, so there is one row of N + 1 attention scores instead of N + 1 rows, and the frozen patches are not recomputed.", "Correct: the scores cost 2(N + 1)d instead of 2(N + 1)²d."],
      ["It attends only to a local window.", "The class token attends to all patches."],
      ["It uses linear attention with a kernel feature map.", "It uses ordinary softmax attention with a single query."]
    ], correct: [1],
    explain: "<p>For width 384 and 196 patches: about 60 M multiply-adds per class-attention block against 378 M per self-attention block.</p>" },
  { id: "augreg", type: "single", diff: 3,
    stem: "<p>AugReg found that augmentation and regularization helped on ImageNet-1k (300 epochs) but hurt most ViTs on ImageNet-21k with a 30-epoch budget. What explains the difference?</p>",
    options: [
      ["ImageNet-21k images are lower quality.", "Not the reason given or needed."],
      ["On ImageNet-1k the model sees each image hundreds of times and overfits, so regularization helps; on ImageNet-21k for 30 epochs it is still underfitting, and making the task harder only slows learning.", "Correct. With 300 epochs on ImageNet-21k, AugReg helped more models again."],
      ["Regularization does not work for transformers.", "It helped on ImageNet-1k."],
      ["Mixup is incompatible with 21,000 classes.", "It works with any number of classes."]
    ], correct: [1],
    explain: "<p>Regularize to the overfitting gap. The largest models fit fastest and were the exception at 30 epochs.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order (first arXiv version), earliest first.</p>",
    items: ["Knowledge distillation with temperature (Hinton et al.)", "ViT (Dosovitskiy et al.)", "DeiT", "CaiT", "DeiT III"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>2015 → October 2020 → December 2020 → March 2021 → April 2022.</p>" },
  { id: "fusion", type: "multi", diff: 3,
    stem: "<p>Which statements about DeiT's two tokens are true? Select all that apply.</p>",
    options: [
      ["Two class tokens trained on the same true label converged to the same vector and gave no gain.", "Correct: cosine 0.999."],
      ["For DeiT-B at 224 px, the fused heads (83.4%) beat each head alone.", "Correct: class head 83.0%, distillation head 83.1%."],
      ["The class and distillation tokens end up identical at the last layer.", "Cosine 0.93: similar, not identical."],
      ["The paper fuses by adding softmax outputs, while the released code averages the logits.", "Correct. Both are late fusion and rarely disagree."],
      ["The distillation token roughly doubles the cost of attention.", "197 → 198 tokens: about 1% more."]
    ], correct: [0, 1, 3],
    explain: "<p>A token adds information only if its target differs. The fusion is a cheap two-member ensemble whose members disagree on 5% of images.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "deitwhy", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how DeiT trained a ViT competitively on ImageNet-1k alone. Which ingredients mattered most, and why does a ViT need them more than a CNN?",
    model: `<ul>
<li><b>The problem:</b> ViT has little built-in locality or translation equivariance, so on 1.28 M images it overfits (ViT-B/16 77.9%, ViT-L/16 76.5%: the larger model was worse).</li>
<li><b>Recipe:</b> AdamW with lr 5·10⁻⁴ × batch/512, 5 warmup epochs, cosine, 300 epochs; weight decay 0.05 instead of 0.3, no dropout; RandAugment, Mixup, CutMix, random erasing, repeated augmentation; stochastic depth 0.1, label smoothing 0.1.</li>
<li><b>What mattered</b> (DeiT-B, 224 px, 81.8% default): AdamW over SGD (−7.3 without), label mixing (−6.0 without both), repeated augmentation (−5.3); runs without random erasing or stochastic depth failed with the other settings fixed.</li>
<li><b>Why:</b> augmentation turns the invariances a CNN has by construction into training examples; regularization limits memorization.</li>
<li><b>Distillation token:</b> hard labels from a RegNetY-16GF teacher, run on the same augmented view: 83.4% at 224 px; a CNN teacher passes on part of its bias.</li>
</ul>`,
    must: ["Weak inductive bias → needs data or constraints", "Augmentation and regularization ingredients", "At least two ablation numbers"],
    nice: ["Why weight decay and dropout were reduced", "Repeated augmentation's mechanics"],
    senior: ["Reads the failed rows as fragility, not value; notes interactions (Mixup and CutMix)"],
    flags: ["Says DeiT changed the architecture substantially", "Claims stochastic depth is worth 78 points"],
    follow: ["Would you use this recipe on ImageNet-21k?", "Why did soft distillation give nothing?", "What did DeiT III simplify?"] },
  { id: "labelnoise", code: "M", label: "Derivation", diff: 3,
    prompt: "Estimate how often RandomResizedCrop misses a small object, and the average label error CutMix makes on a small object. Then explain what a teacher that sees the view does to this error.",
    model: `<ul>
<li><b>Crop:</b> for a point object at a uniform position, P(in crop) = crop area s, whatever the crop's position. So P(miss) = 1 − E[s]. With s ~ U(0.08, 1) that is 0.46; torchvision's aspect-ratio rejection lowers E[s] to about 0.48, so about half the crops miss.</li>
<li><b>CutMix:</b> box area A = 1 − λ, λ ~ U(0, 1). Covered with probability A (error λ = 1 − A), else error A. E[error | A] = 2A(1 − A); E = 2(1/2 − 1/3) = 1/3. Clipping pushes it to about 0.37 in simulation.</li>
<li><b>Teacher:</b> run on the same view, its argmax follows what is visible, so on these views it replaces a wrong label by a mostly right one; on clean views the true label stays on the class head because the teacher is wrong ~17% of the time.</li>
</ul>`,
    must: ["P(in crop) = area for a uniform point", "CutMix error 2A(1 − A) → 1/3", "Teacher must see the same view"],
    nice: ["Effect of aspect-ratio rejection and clipping", "Centre objects are missed far less (about 11%)"],
    senior: ["Connects to why hard distillation beat soft in DeiT and to BCE binarization in DeiT III"],
    flags: ["Assumes the label is always right after augmentation", "Uses precomputed teacher labels on unaugmented images"],
    follow: ["How would you make CutMix label-aware for small objects?", "What changes for an object at the image centre?", "How does TinyViT keep consistency offline?"] },
  { id: "repro", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You reproduce DeiT-S and get 74% instead of 79.8%. Training is stable. What do you check, in what order?",
    model: `<ul>
<li><b>Data pipeline first:</b> Mixup and CutMix on, with a soft-target loss (not hard CE on argmax of the mixed label); RandAugment magnitude 9; random erasing 0.25; repeated augmentation with the right sampler (3 repeats spread across GPUs, epoch length unchanged). Without label mixing DeiT-B lost 6 points; without repeated augmentation 5.3.</li>
<li><b>Optimizer:</b> AdamW (not SGD), learning rate scaled with the <i>global</i> batch (5·10⁻⁴ × batch/512), 5 warmup epochs, cosine to 300 epochs, weight decay 0.05 with norms, biases, position embedding and class token excluded.</li>
<li><b>Regularization:</b> stochastic depth 0.1, label smoothing 0.1, dropout off.</li>
<li><b>Evaluation:</b> resize to 256 then centre-crop 224 (crop ratio 0.875), bicubic interpolation, ImageNet normalization.</li>
<li><b>Method:</b> diff the config against the official one line by line; check the effective batch in a multi-GPU setup; then ablate one change at a time.</li>
</ul>`,
    must: ["Label mixing with soft-target loss", "Global batch and learning-rate scaling", "Evaluation preprocessing"],
    nice: ["Repeated-augmentation sampler details", "Weight-decay exclusions"],
    senior: ["Systematic config diff before guessing; knows the ablation magnitudes to prioritize"],
    flags: ["Blames random seeds for a 6-point gap", "Changes the architecture first"],
    follow: ["How sensitive is DeiT to the learning rate?", "Why exclude position embeddings from weight decay?", "What would you expect from 1,000 epochs?"] },
  { id: "edge", code: "S", label: "System design", diff: 2,
    prompt: "You need a small ViT (≤ 25 M parameters) for an edge device. You have 300k labelled images of a specialized domain, 3 M unlabelled ones, and a large CNN already in production. Design the training plan.",
    model: `<ul>
<li><b>Initialization:</b> start from a public pretrained small ViT (supervised ImageNet-21k / AugReg or DeiT III, or self-supervised, module 11); AugReg shows from-scratch training on this much data falls short.</li>
<li><b>Recipe:</b> a DeiT/DeiT III-style recipe checked against the domain (augmentations that change labels; small-object classes and CutMix); stochastic depth; layer-wise learning-rate decay for fine-tuning (lesson 4.5).</li>
<li><b>Teacher:</b> the production CNN, run on the student's exact augmented views (online, or offline with stored logits and augmentation seeds), on labelled and unlabelled images; true labels kept on a separate head or term; long schedules.</li>
<li><b>Deployment:</b> choose resolution by token count and latency; fuse or drop the distillation head; quantize and benchmark on the device.</li>
<li><b>Evaluation:</b> compare with the CNN at equal latency; per-class and small-object checks.</li>
</ul>`,
    must: ["Pretrained initialization", "Consistent distillation from the CNN", "Latency-based evaluation"],
    nice: ["Use of the unlabelled images through the teacher", "Offline logits with augmentation seeds"],
    senior: ["Argues why a CNN teacher may add a useful bias; plans an ablation of hard against soft"],
    flags: ["Trains from scratch", "Precomputes teacher labels on unaugmented images"],
    follow: ["Hard or soft distillation here, and why?", "What if the teacher is biased on a subgroup?", "How do you choose the input resolution?"] },
  { id: "recipes", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare the DeiT, DeiT III and AugReg views of training a ViT without huge data. What does each change, and when would you follow which?",
    model: `<ul>
<li><b>DeiT (2020):</b> ImageNet-1k only; heavy augmentation (RandAugment, Mixup, CutMix, erasing, repeated augmentation), stochastic depth, smoothing, AdamW; optional CNN teacher with a distillation token. 81.8% (B), 83.4% distilled.</li>
<li><b>AugReg (2021):</b> a measurement study across data sizes and budgets: augmentation + regularization ≈ 10× data; helps on ImageNet-1k, hurts on ImageNet-21k with short budgets; augmentation more reliably useful than regularization; transfer beats from scratch; pick checkpoints by upstream validation.</li>
<li><b>DeiT III (2022):</b> simpler and stronger supervised recipe: 3-Augment, BCE with binarized targets, LAMB, LayerScale, low-resolution pretraining, simple random crop on ImageNet-21k. ViT-B 83.8% on ImageNet-1k only; comparable to MAE and BEiT.</li>
<li><b>Choosing:</b> with a usable checkpoint, fine-tune it (AugReg). Training from scratch on ImageNet-1k-sized data: DeiT III. A strong teacher of another family available: add DeiT-style consistent distillation, trained long.</li>
</ul>`,
    must: ["Each work's main change", "Regime dependence (data and budget)", "A decision rule"],
    nice: ["Numbers for each", "Why BCE needs binarized targets without smoothing"],
    senior: ["Notes supervised baselines matter when judging self-supervised methods"],
    flags: ["Treats one recipe as universally best"],
    follow: ["Why did DeiT III use a simple random crop on ImageNet-21k?", "Would you keep repeated augmentation on ImageNet-21k?", "What does LayerScale buy at 12 layers?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l04",
  setup() {
    Abl.init(); Kd.init(); Ls.init();
    Course.onTheme(() => { Abl.render(); Kd.render(); Ls.render(); });
    window.__d4 = { Abl, Kd, Ls };
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
