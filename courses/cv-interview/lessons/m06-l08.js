/* Lesson 6.8 · Anchor-free detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const iou = (a, b) => { const iw = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), ih = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (iw <= 0 || ih <= 0) return 0; const I = iw * ih; return I / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - I); };

/* ================= assignment visualizer ================= */
const As = (function () {
  const W = 640, H = 384, LEVELS = [3, 4, 5, 6, 7];
  const RANGE = { 3: [0, 64], 4: [64, 128], 5: [128, 256], 6: [256, 512], 7: [512, Infinity] };
  const GT = [
    { n: "car", b: [40, 150, 400, 350], c: "#2f6fdb" },
    { n: "person", b: [300, 60, 380, 330], c: "#d9822b" },
    { n: "sign", b: [520, 60, 620, 200], c: "#2a9d6f" },
    { n: "dog", b: [460, 296, 512, 340], c: "#8e44ad" },
    { n: "bird", b: [200, 40, 216, 52], c: "#c2185b" }
  ];
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  let method = 0, level = 0;
  function locs(l) { const s = 1 << l, out = []; for (let i = 0; i < Math.ceil(H / s); i++) for (let j = 0; j < Math.ceil(W / s); j++) out.push([Math.floor(s / 2) + j * s, Math.floor(s / 2) + i * s]); return out; }
  function retina() {
    const pos = [], perObj = GT.map(() => 0);
    LEVELS.forEach(l => {
      const s = 1 << l;
      locs(l).forEach(([x, y]) => {
        const cnt = GT.map(() => 0);
        [1, Math.pow(2, 1 / 3), Math.pow(2, 2 / 3)].forEach(sc => [0.5, 1, 2].forEach(r => {
          const size = 4 * s * sc, w = size / Math.sqrt(r), h = size * Math.sqrt(r), a = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
          let best = -1, bi = 0; GT.forEach((g, k) => { const v = iou(a, g.b); if (v > bi) { bi = v; best = k; } });
          if (bi >= 0.5) { cnt[best]++; perObj[best]++; }
        }));
        const m = Math.max(...cnt); if (m > 0) pos.push({ x, y, l, k: cnt.indexOf(m) });
      });
    });
    return { pos, perObj, unit: "anchors" };
  }
  function fcos(useRange, center) {
    const pos = [], perObj = GT.map(() => 0); let amb = 0;
    LEVELS.forEach(l => {
      const s = 1 << l;
      locs(l).forEach(([x, y]) => {
        const cand = [];
        GT.forEach((g, k) => {
          const b = g.b, lt = x - b[0], tp = y - b[1], rt = b[2] - x, bt = b[3] - y;
          if (Math.min(lt, tp, rt, bt) <= 0) return;
          if (center) { const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; if (Math.abs(x - cx) >= 1.5 * s || Math.abs(y - cy) >= 1.5 * s) return; }
          const m = Math.max(lt, tp, rt, bt);
          if (useRange && (m < RANGE[l][0] || m > RANGE[l][1])) return;
          cand.push(k);
        });
        if (!cand.length) return;
        if (cand.length > 1) amb++;
        const k = cand.reduce((a, b) => area(GT[b].b) < area(GT[a].b) ? b : a);
        perObj[k]++; pos.push({ x, y, l, k, amb: cand.length > 1 });
      });
    });
    return { pos, perObj, amb, unit: "locations" };
  }
  function atss() {
    const best = new Map(), perObj = GT.map(() => 0);
    const all = LEVELS.map(l => ({ l, s: 1 << l, L: locs(l) }));
    GT.forEach((g, k) => {
      const cx = (g.b[0] + g.b[2]) / 2, cy = (g.b[1] + g.b[3]) / 2, cand = [];
      all.forEach(({ l, s, L }) => {
        L.map((p, idx) => ({ p, idx, d: (p[0] - cx) ** 2 + (p[1] - cy) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 9).forEach(c => {
          const h = 4 * s, a = [c.p[0] - h, c.p[1] - h, c.p[0] + h, c.p[1] + h];
          cand.push({ key: l + ":" + c.idx, x: c.p[0], y: c.p[1], l, v: iou(a, g.b) });
        });
      });
      const n = cand.length, m = cand.reduce((a, c) => a + c.v, 0) / n, sd = Math.sqrt(cand.reduce((a, c) => a + (c.v - m) ** 2, 0) / (n - 1)), t = m + sd;
      g.thr = t;
      cand.forEach(c => {
        const inside = c.x > g.b[0] && c.x < g.b[2] && c.y > g.b[1] && c.y < g.b[3];
        if (c.v >= t && inside) { const cur = best.get(c.key); if (!cur || cur.v < c.v) best.set(c.key, { x: c.x, y: c.y, l: c.l, k, v: c.v }); }
      });
    });
    const pos = [...best.values()]; pos.forEach(p => perObj[p.k]++);
    return { pos, perObj, unit: "anchors" };
  }
  function gaussRadius(h, w, mo) {
    const b1 = h + w, c1 = w * h * (1 - mo) / (1 + mo), r1 = (b1 + Math.sqrt(b1 * b1 - 4 * c1)) / 2;
    const b2 = 2 * (h + w), c2 = (1 - mo) * w * h, r2 = (b2 + Math.sqrt(b2 * b2 - 16 * c2)) / 2;
    const a3 = 4 * mo, b3 = -2 * mo * (h + w), c3 = (mo - 1) * w * h, r3 = (b3 + Math.sqrt(b3 * b3 - 4 * a3 * c3)) / 2;
    return Math.min(r1, r2, r3);
  }
  function render() {
    const useRange = $("#asR").checked, center = $("#asC").checked;
    const svg = $("#svgAs"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk") }, svg);
    let res;
    if (method === 3) {
      const g = svgEl("g", {}, svg), perObj = GT.map(() => 1), pos = [];
      GT.forEach((o, k) => {
        const b = o.b, w = (b[2] - b[0]) / 4, h = (b[3] - b[1]) / 4, r = Math.max(0, Math.floor(gaussRadius(h, w, 0.7))), sg = (2 * r + 1) / 6;
        const ci = Math.floor((b[0] + b[2]) / 8), cj = Math.floor((b[1] + b[3]) / 8);
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const v = Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg)); if (v < 0.02) continue;
          svgEl("rect", { x: (ci + dx) * 4, y: (cj + dy) * 4, width: 4, height: 4, fill: o.c, "fill-opacity": (0.75 * v).toFixed(3) }, g);
        }
        o.rad = r; pos.push({ x: ci * 4 + 2, y: cj * 4 + 2, l: 2, k });
      });
      res = { pos, perObj, unit: "points" };
    } else res = method === 0 ? retina() : method === 1 ? fcos(useRange, center) : atss();
    if (level && method !== 3) locs(level).forEach(([x, y]) => svgEl("circle", { cx: x, cy: y, r: level === 3 ? 0.9 : 1.4, fill: css("--muted"), "fill-opacity": 0.45 }, svg));
    GT.forEach(o => {
      const b = o.b;
      svgEl("rect", { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: o.c, "stroke-width": 2 }, svg);
      const t = txt(svg, { x: b[0] + 3, y: b[1] - 4, class: "ks-t" }, o.n); t.style.fill = o.c;
    });
    const R = { 2: 3, 3: 2.4, 4: 3.4, 5: 4.6, 6: 5.8, 7: 7 };
    res.pos.filter(p => method === 3 || !level || p.l === level).forEach(p => {
      svgEl("circle", { cx: p.x, cy: p.y, r: R[p.l], fill: GT[p.k].c, stroke: css("--surface"), "stroke-width": 0.6 }, svg);
      if (p.amb) svgEl("circle", { cx: p.x, cy: p.y, r: R[p.l] + 2.6, fill: "none", stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    });
    const shown = res.pos.filter(p => method === 3 || !level || p.l === level).length;
    const none = res.perObj.filter(v => v === 0).length;
    const lvTxt = method === 3 ? "single stride-4 map" : level ? `P${level} only: ${shown} shown` : "all levels";
    const extra = method === 1 ? ["Ambiguous locations", String(res.amb), useRange ? "inside more than one box, after size ranges" : "inside more than one box, no size ranges"]
      : method === 2 ? ["Adaptive thresholds", GT.map(o => o.thr.toFixed(2)).join(" · "), "mean + std of candidate IoUs, per object"]
      : method === 3 ? ["Gaussian radius", GT.map(o => o.rad).join(" · ") + " cells", "per object, at stride 4"]
      : ["IoU threshold", "0.5", "fixed for every object"];
    $("#asRes").innerHTML = resCells([
      ["Positives", `${res.perObj.reduce((a, b) => a + b, 0)} ${res.unit}`, lvTxt],
      ["Per object", res.perObj.join(" · "), GT.map(o => o.n).join(" · ")],
      ["Objects with none", String(none), none ? GT.filter((o, k) => res.perObj[k] === 0).map(o => o.n).join(", ") + " never trained as positive" : "every object has a positive"],
      extra
    ]);
  }
  function init() {
    segInit("asM", method, v => { method = v; render(); });
    segInit("asL", level, v => { level = v; render(); });
    $("#asR").addEventListener("change", render); $("#asC").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= centerness ================= */
const Ct = (function () {
  let fx = 0.3, fy = 0.4, drag = false;
  const RANGES = [[3, 0, 64], [4, 64, 128], [5, 128, 256], [6, 256, 512], [7, 512, Infinity]];
  const ctr = (l, t, r, b) => Math.sqrt(Math.min(l, r) / Math.max(l, r) * Math.min(t, b) / Math.max(t, b));
  function box() { const w = +$("#ctW").value, h = +$("#ctH").value; return [320 - w / 2, 150 - h / 2, 320 + w / 2, 150 + h / 2]; }
  function render() {
    const w = +$("#ctW").value, h = +$("#ctH").value; $("#ctWOut").textContent = w; $("#ctHOut").textContent = h;
    const b = box(), svg = $("#svgCt"); svg.innerHTML = "";
    const g = svgEl("g", {}, svg), C = 8;
    for (let y = b[1]; y < b[3] - 0.01; y += C) for (let x = b[0]; x < b[2] - 0.01; x += C) {
      const cx = Math.min(x + C / 2, b[2] - 0.5), cy = Math.min(y + C / 2, b[3] - 0.5);
      const v = ctr(cx - b[0], cy - b[1], b[2] - cx, b[3] - cy);
      svgEl("rect", { x, y, width: Math.min(C, b[2] - x), height: Math.min(C, b[3] - y), fill: css("--accent"), "fill-opacity": (0.08 + 0.62 * v).toFixed(3) }, g);
    }
    svgEl("rect", { x: b[0], y: b[1], width: w, height: h, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    const x = b[0] + fx * w, y = b[1] + fy * h, l = x - b[0], t = y - b[1], r = b[2] - x, bb = b[3] - y;
    const arr = (x2, y2, lab, lx, ly) => { svgEl("line", { x1: x, y1: y, x2, y2, stroke: css("--hot"), "stroke-width": 2 }, svg); const tt = txt(svg, { x: lx, y: ly, "text-anchor": "middle", class: "ks-t" }, lab); tt.style.fill = css("--hot"); };
    arr(b[0], y, `l ${l.toFixed(0)}`, (x + b[0]) / 2, y - 6);
    arr(b[2], y, `r ${r.toFixed(0)}`, (x + b[2]) / 2, y - 6);
    arr(x, b[1], `t ${t.toFixed(0)}`, x + 26, (y + b[1]) / 2 + 4);
    arr(x, b[3], `b ${bb.toFixed(0)}`, x + 26, (y + b[3]) / 2 + 4);
    svgEl("circle", { cx: x, cy: y, r: 7, fill: css("--hot"), stroke: css("--surface"), "stroke-width": 2, style: "cursor:grab" }, svg);
    const c = ctr(l, t, r, bb), m = Math.max(l, t, r, bb), lv = RANGES.find(R => m >= R[1] && m <= R[2]);
    $("#ctRes").innerHTML = resCells([
      ["Targets (l, t, r, b)", `${l.toFixed(0)}, ${t.toFixed(0)}, ${r.toFixed(0)}, ${bb.toFixed(0)}`, "distances to the four sides, in pixels"],
      ["Centerness", c.toFixed(3), `√(${Math.min(l, r).toFixed(0)}/${Math.max(l, r).toFixed(0)} · ${Math.min(t, bb).toFixed(0)}/${Math.max(t, bb).toFixed(0)})`],
      ["Level", `P${lv[0]}`, `max = ${m.toFixed(0)} px, range ${lv[1]}–${lv[2] === Infinity ? "∞" : lv[2]}`],
      ["Ranking score", (0.8 * c).toFixed(3), "a class score of 0.80 × centerness"]
    ]);
  }
  function setFrom(e) {
    const p = svgPt($("#svgCt"), e), b = box();
    fx = Math.min(0.98, Math.max(0.02, (p.x - b[0]) / (b[2] - b[0]))); fy = Math.min(0.98, Math.max(0.02, (p.y - b[1]) / (b[3] - b[1])));
    render();
  }
  function init() {
    const svg = $("#svgCt");
    svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", e => { drag = true; svg.setPointerCapture(e.pointerId); setFrom(e); });
    svg.addEventListener("pointermove", e => { if (drag) setFrom(e); });
    svg.addEventListener("pointerup", () => { drag = false; });
    svg.addEventListener("pointercancel", () => { drag = false; });
    ["#ctW", "#ctH"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Costs of anchors", "Sizes, ratios and IoU thresholds to tune; 9 outputs per location; poor coverage of tiny or elongated objects."],
  ["Two anchor-free families", "Keypoints on heatmaps (CornerNet, CenterNet) and dense per-location regression (FCOS)."],
  ["FCOS targets", "l = x − x₀, t = y − y₀, r = x₁ − x, b = y₁ − y; predicted as exp(β_k · o)."],
  ["FCOS size ranges", "P3–P7: max(l, t, r, b) in 0–64, 64–128, 128–256, 256–512, 512–∞. Ties: smallest-area box."],
  ["Centerness", "√(min(l, r)/max(l, r) · min(t, b)/max(t, b)); BCE-trained; multiplied into the score. +3.6 AP in ablation."],
  ["FCOS vs RetinaNet", "41.5 vs 39.1 AP (R101, test-dev) with 9× fewer outputs."],
  ["CenterNet", "Stride-4 heatmap per class + 2 offset + 2 size channels; peaks by 3 × 3 max-pool; no NMS."],
  ["CenterNet speed/accuracy", "28.1 AP at 142 FPS (R18) to 45.1 AP (Hourglass-104, multi-scale)."],
  ["Penalty-reduced focal loss", "Negatives weighted by (1 − Y)^β, β = 4, near the Gaussian peak; α = 2."],
  ["CornerNet", "Top-left and bottom-right corner heatmaps, embeddings to pair them, corner pooling; 42.2 AP."],
  ["ATSS", "9 nearest anchors per level; positive if IoU ≥ mean + std and center inside the box."],
  ["ATSS's finding", "With the same assignment, anchor-based and anchor-free detectors perform alike; 1 anchor per location suffices."]
];

/* ================= questions ================= */
const QS = [
  { id: "what", type: "single", diff: 1,
    stem: "<p>What does FCOS predict at each feature location?</p>",
    options: [
      ["Offsets relative to 9 anchors", "That is RetinaNet."],
      ["K class scores, four distances (l, t, r, b) from the location to the box sides, and a centerness score", "Correct."],
      ["Two corner heatmaps and embeddings", "That is CornerNet."],
      ["A segmentation mask", "No."]
    ], correct: [1],
    explain: "One prediction per location instead of one per anchor." },
  { id: "ctr", type: "numeric", diff: 1,
    stem: "<p>A location has FCOS targets l = 20, r = 60, t = 30, b = 30. What is its centerness? Three decimals.</p>",
    answer: 0.577, tol: 0.003, unit: "",
    mistakes: { 0.333: "Take the square root of the product.", 0.667: "Use min/max for each pair: 20/60 and 30/30." },
    explain: "√(20/60 · 30/30) = √(1/3) ≈ 0.577." },
  { id: "lvl", type: "numeric", diff: 1,
    stem: "<p>A location inside a box has targets (l, t, r, b) = (40, 100, 70, 20). On which FCOS level (give the number k of P<sub>k</sub>) is it positive?</p>",
    answer: 4, tol: 0.1, unit: "",
    mistakes: { 3: "max(l, t, r, b) = 100, which is in 64–128: P4.", 5: "P5 covers 128–256." },
    explain: "The level is chosen by the maximum distance, 100, in P4's range." },
  { id: "amb", type: "single", diff: 2,
    stem: "<p>In FCOS, a location lies inside two ground-truth boxes on the same level. Which box does it regress?</p>",
    options: [
      ["The one with the higher IoU", "There is no anchor to compute IoU with."],
      ["The one with the smallest area", "Correct."],
      ["Both, with averaged targets", "No."],
      ["Neither; it is ignored", "It is assigned."]
    ], correct: [1],
    explain: "Size ranges per level already remove most ambiguity; the minimal-area rule handles the rest." },
  { id: "why", type: "single", diff: 2,
    stem: "<p>Why does FCOS need centerness?</p>",
    options: [
      ["To normalize the regression targets", "Targets use exp and a per-level scale."],
      ["Locations near a box's border see little of the object and predict poor boxes; multiplying the class score by the predicted centerness ranks these boxes lower so NMS removes them.", "Correct."],
      ["To decide the FPN level", "That is done by max(l, t, r, b)."],
      ["To replace the classification branch", "It complements it."]
    ], correct: [1],
    explain: "In the ablation, the centerness branch raised AP from 33.5 to 37.1 (ResNet-50, minival)." },
  { id: "nms", type: "single", diff: 2,
    stem: "<p>How does CenterNet produce its final detections without NMS?</p>",
    options: [
      ["It uses soft-NMS instead.", "No NMS of any kind."],
      ["It keeps heatmap locations whose value is the maximum of their 3 × 3 neighborhood (a max-pool comparison), takes the top 100, and reads size and offset at each peak.", "Correct."],
      ["It uses bipartite matching at test time.", "That is DETR at training time."],
      ["It thresholds IoU between predicted boxes.", "That would be NMS."]
    ], correct: [1],
    explain: "One peak per object by construction of the training target." },
  { id: "ch", type: "numeric", diff: 1,
    stem: "<p>How many output channels does CenterNet's head have for COCO's 80 classes (heatmap + offset + size)?</p>",
    answer: 84, tol: 0.1, unit: "",
    mistakes: { 82: "Offset and size each have 2 channels.", 80: "Add the 2 offset and 2 size channels." },
    explain: "80 heatmap channels + 2 offset + 2 size = 84." },
  { id: "atss", type: "single", diff: 2,
    stem: "<p>What was ATSS's main finding about anchor-based versus anchor-free detectors?</p>",
    options: [
      ["Anchor-free detectors are always more accurate.", "Not the finding."],
      ["The essential difference between RetinaNet and FCOS is how positive and negative training samples are defined; with the same definition they perform almost identically, and one anchor per location is enough.", "Correct."],
      ["Anchors are needed for small objects.", "No."],
      ["Centerness explains the whole gap.", "It was one of several controlled factors."]
    ], correct: [1],
    explain: "ATSS then proposed an adaptive, nearly hyperparameter-free assignment." },
  { id: "thr", type: "numeric", diff: 2,
    stem: "<p>ATSS candidates for one object have IoUs 0.6, 0.5, 0.4, 0.3 and 0.2. Using the population standard deviation, what is the threshold? Three decimals.</p>",
    answer: 0.541, tol: 0.003, unit: "",
    mistakes: { 0.4: "That is only the mean; add the standard deviation.", 0.558: "That uses the sample (n − 1) standard deviation; the question asks for the population one.", 0.42: "Standard deviation, not variance: √0.02 ≈ 0.141." },
    explain: "Mean 0.4; variance (0.04 + 0.01 + 0 + 0.01 + 0.04)/5 = 0.02; std ≈ 0.141; threshold ≈ 0.541." },
  { id: "corner", type: "multi", diff: 2,
    stem: "<p>Which are part of CornerNet? Select all that apply.</p>",
    options: [
      ["Heatmaps for top-left and bottom-right corners", "Correct."],
      ["Embeddings to group corners of the same object", "Correct."],
      ["Corner pooling", "Correct: corners often lie outside the object."],
      ["Anchors at three aspect ratios", "It is anchor-free."],
      ["A centerness branch", "That is FCOS."]
    ], correct: [0, 1, 2],
    explain: "Offsets recover the discretization error of each corner." },
  { id: "bird", type: "single", diff: 2,
    stem: "<p>A 16 × 12 pixel object in an RetinaNet-style detector (smallest anchor 32 × 32, positive at IoU ≥ 0.5) gets no positive anchors. Why, and which assignment avoids this?</p>",
    options: [
      ["The object is too small for FPN; no assignment helps.", "FCOS, ATSS or a center heatmap still give it positives."],
      ["Even a perfectly centered 32 × 32 anchor has IoU 192/1024 ≈ 0.19 with it. Inside-box rules (FCOS), adaptive thresholds (ATSS) or center points (CenterNet) still assign positives.", "Correct."],
      ["Because of NMS.", "NMS runs at test time."],
      ["Because the focal loss ignores small objects.", "No."]
    ], correct: [1],
    explain: "A lower fixed IoU threshold or extra small anchors are the anchor-based fixes." },
  { id: "code", type: "code", diff: 3,
    stem: "<p>An FCOS reimplementation trains, but boxes are systematically shifted up and to the left by about half a stride. What is the likely bug?</p><pre>def locations(h, w, stride):\n    xs = torch.arange(w) * stride\n    ys = torch.arange(h) * stride\n    y, x = torch.meshgrid(ys, xs, indexing=\"ij\")\n    return torch.stack([x.flatten(), y.flatten()], 1)</pre>",
    options: [
      ["meshgrid must use indexing='xy'.", "With 'ij' and (ys, xs) the order is consistent."],
      ["Locations should be at the centers of their receptive fields, ⌊s/2⌋ + j·s, not at j·s; targets computed from the corner are biased by half a stride relative to where the features look.", "Correct: add stride // 2."],
      ["stride must be a float.", "Not the cause."],
      ["The locations should be normalized to [0, 1].", "FCOS uses pixel coordinates."]
    ], correct: [1],
    explain: "FCOS maps location (x, y) to (⌊s/2⌋ + xs, ⌊s/2⌋ + ys)." },
  { id: "coll", type: "single", diff: 2,
    stem: "<p>What is CenterNet's main structural failure mode, and how common was it on COCO?</p>",
    options: [
      ["Duplicate detections, very common", "Peaks prevent duplicates."],
      ["Center collisions: two objects of the same class with centers in the same stride-4 cell yield one detection; fewer than 0.1% of COCO objects", "Correct."],
      ["Inability to detect large objects", "Size is regressed."],
      ["Requiring NMS for crowds", "It uses no NMS."]
    ], correct: [1],
    explain: "Crowded domains (pedestrians, cells) may see more collisions; a smaller stride helps." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["DenseBox", "CornerNet", "FCOS", "ATSS", "YOLOX"],
    start: [2, 4, 0, 3, 1],
    explain: "2015 → 2018 → 2019 → 2020 (CVPR) → 2021." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "fcos", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how FCOS detects objects without anchors: targets, level assignment, ambiguity handling, centerness and losses.",
    model: `<ul>
<li><b>Architecture:</b> ResNet + FPN P3–P7, shared head per level (classification tower, regression tower), outputs per location: K class logits, 4 distances, 1 centerness.</li>
<li><b>Targets:</b> location (x, y) = (⌊s/2⌋ + js, ⌊s/2⌋ + is); positive if inside a box: l = x − x₀, t = y − y₀, r = x₁ − x, b = y₁ − y; predicted as exp(β_k · o) with a learned per-level scale.</li>
<li><b>Levels:</b> positive on P_k only if max(l, t, r, b) ∈ [m_{k−1}, m_k] (0, 64, 128, 256, 512, ∞); separates overlapping objects of different sizes (ambiguous positives 23% → 7% on COCO).</li>
<li><b>Ambiguity:</b> remaining multi-box locations take the smallest-area box.</li>
<li><b>Centerness:</b> √(min(l,r)/max(l,r) · min(t,b)/max(t,b)), BCE-trained, multiplied into the class score at test time to suppress off-center boxes (33.5 → 37.1 AP).</li>
<li><b>Losses:</b> focal loss (classes), IoU/GIoU loss (boxes, positives), BCE (centerness), normalized by positives.</li>
</ul>
<p>Result: 41.5 vs RetinaNet's 39.1 AP (R101, test-dev) with 9× fewer outputs; later improvements (center sampling, GIoU, centerness on the regression branch) add more.</p>`,
    must: ["Per-location targets", "Size ranges per level", "Centerness and its use at inference"],
    nice: ["Ambiguity rule", "Loss composition", "Reported gains"],
    senior: ["Connection to ATSS's conclusion", "Per-level scale for shared heads"],
    flags: ["Says FCOS has no hyperparameters at all", "Thinks centerness is used for level assignment"],
    follow: ["Why exp for distances?", "What does center sampling change?", "How would FCOS handle a 20:1 text line?"] },
  { id: "atss", code: "M", label: "Derivation", diff: 3,
    prompt: "Walk through ATSS's assignment rule and argue why mean + standard deviation of candidate IoUs is a sensible threshold. Give a numeric example.",
    model: `<p><b>Rule:</b> for each GT, on each level select k = 9 anchors nearest the GT center → kL candidates; compute IoUs; t = mean + std; positives: IoU ≥ t and anchor center inside the GT; conflicts → highest IoU.</p>
<p><b>Why it adapts:</b></p>
<ul>
<li>The mean measures how well anchors fit this object: high mean (a good fit exists) → higher threshold, fewer but better positives; low mean (e.g. tiny or odd-shaped objects) → lower threshold, so the object still gets positives.</li>
<li>The std measures how concentrated the good fits are: a high std means one level clearly fits best, so the threshold rises above the other levels and selects mostly that level, an automatic level assignment.</li>
<li>Assuming roughly normal IoUs, mean + std keeps about the top 16% of candidates, i.e. ~0.2kL positives per object regardless of size, a fairer allocation across scales.</li>
</ul>
<p><b>Example:</b> IoUs 0.6, 0.5, 0.4, 0.3, 0.2: mean 0.4, population std 0.141, t = 0.541 → one positive. A small object with IoUs 0.3, 0.25, 0.2, 0.1, 0.05: mean 0.18, std ≈ 0.093, t ≈ 0.27 → still one positive (0.3), whereas a fixed 0.5 would give none.</p>
<p><b>Conclusion of the paper:</b> with this rule, anchor-based (1 anchor/location) and anchor-free models perform alike; the number of anchors no longer matters.</p>`,
    must: ["Correct algorithm steps", "Interpretation of mean and std", "Worked example"],
    nice: ["Small-object example vs fixed threshold", "Top ~16% argument"],
    senior: ["Why the center-inside constraint is needed", "Sensitivity to k"],
    flags: ["Says ATSS uses a learned threshold", "Ignores per-level candidate selection"],
    follow: ["What happens with very elongated objects?", "How does SimOTA differ?", "Why not choose positives by predicted quality during training?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switch a pedestrian detector for a crowded train station from RetinaNet to CenterNet. Throughput doubles, but recall in dense crowds drops noticeably. Diagnose and propose fixes.",
    model: `<ul>
<li><b>Center collisions:</b> pedestrians in crowds overlap heavily; same-class centers within one stride-4 cell (or within the Gaussian peak region, where only one 3 × 3 maximum survives) produce a single detection. Measure: fraction of GT pairs whose centers map to the same or adjacent cells.</li>
<li><b>Peak suppression:</b> the 3 × 3 max-pool decoding acts like NMS with a fixed radius; close peaks are merged. Try smaller pooling or output stride 2 for crowded scenes.</li>
<li><b>Gaussian radius:</b> large radii blur neighboring targets together; cap the radius for heavily overlapping instances.</li>
<li><b>Occlusion:</b> boxes of occluded people have centers on another person; use visible-part or head centers as auxiliary keypoints.</li>
<li><b>Alternatives:</b> FCOS/ATSS with center sampling, set-prediction detectors (no NMS, learned de-duplication), or crowd-specific NMS for anchor-based models.</li>
<li><b>Evaluate:</b> recall vs crowd density, not just overall AP; check the top-100 cap is not cutting detections in dense frames.</li>
</ul>`,
    must: ["Center collision explanation", "Peak extraction as implicit NMS", "Measurement by crowd density"],
    nice: ["Stride/radius changes", "Top-k cap"],
    senior: ["Head/visible-box auxiliary targets", "Considering set-prediction detectors"],
    flags: ["Blames the backbone without evidence", "Adds NMS to CenterNet as the fix"],
    follow: ["How would you quantify collisions in your dataset?", "What does stride 2 cost?", "Would DETR help here?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare anchor-based (RetinaNet), dense anchor-free (FCOS), keypoint (CenterNet) detection and ATSS-style assignment in terms of hyperparameters, accuracy, speed and failure modes.",
    model: `<ul>
<li><b>RetinaNet:</b> 9 anchors/location, IoU 0.5/0.4 thresholds; tuning anchors per dataset; misses tiny/elongated objects; heavier head and assignment; mature.</li>
<li><b>FCOS:</b> 1 prediction/location, size ranges per level, centerness; fewer outputs, better AP (41.5 vs 39.1); ambiguity in overlaps handled by ranges and min-area rule.</li>
<li><b>CenterNet:</b> one positive per object on a stride-4 heatmap; no NMS; very fast and simple; extends to 3D and pose; center collisions in crowds; high-resolution output costs memory.</li>
<li><b>ATSS:</b> an assignment rule usable with anchors or points; adaptive thresholds by IoU statistics; nearly hyperparameter-free; showed assignment explains the RetinaNet–FCOS gap.</li>
</ul>
<p><b>Choice:</b> FCOS/ATSS-style dense heads (or YOLOX-style dynamic assignment) as general defaults; CenterNet-style when speed, simplicity or keypoint/3D extensions matter and crowds are moderate; anchors when legacy pipelines or rotated anchors in specific domains are needed.</p>`,
    must: ["Mechanism and hyperparameters of each", "Accuracy/speed trade-offs", "Failure modes"],
    nice: ["Reported numbers", "Extensions (3D, pose)"],
    senior: ["Assignment as the controlled variable", "Choosing by data characteristics"],
    flags: ["Claims anchor-free has no priors", "Says CenterNet needs NMS"],
    follow: ["Which would you deploy on a microcontroller?", "How do you handle rotated boxes in each?", "How do dynamic assigners like SimOTA fit in?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l08",
  setup() {
    As.init(); Ct.init();
    Course.onTheme(() => { As.render(); Ct.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
