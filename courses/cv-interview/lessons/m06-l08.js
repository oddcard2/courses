/* Lesson 6.8 · Anchor-free detection and label assignment */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
function iou(a, b) { const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); const u = area(a) + area(b) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const sig = z => 1 / (1 + Math.exp(-z));
const OBJC = ["--accent", "--hot", "--good", "--w3", "--bad"];
const col = (k) => css(OBJC[k % OBJC.length]);

/* theme colour of a CSS variable as [r, g, b] */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;

/* Gaussian radius: the CenterNet code (its copy of CornerNet's function) and the exact roots of the same three conditions */
function radiusCode(h, w, t) {
  const b1 = h + w, c1 = w * h * (1 - t) / (1 + t), r1 = (b1 + Math.sqrt(b1 * b1 - 4 * c1)) / 2;
  const b2 = 2 * (h + w), c2 = (1 - t) * w * h, r2 = (b2 + Math.sqrt(b2 * b2 - 16 * c2)) / 2;
  const a3 = 4 * t, b3 = -2 * t * (h + w), c3 = (t - 1) * w * h, r3 = (b3 + Math.sqrt(b3 * b3 - 4 * a3 * c3)) / 2;
  return Math.min(r1, r2, r3);
}
function radiusExact(h, w, t) {
  const b1 = h + w, c1 = w * h * (1 - t) / (1 + t), r1 = (b1 - Math.sqrt(b1 * b1 - 4 * c1)) / 2;
  const b2 = 2 * (h + w), c2 = (1 - t) * w * h, r2 = (b2 - Math.sqrt(b2 * b2 - 16 * c2)) / 8;
  const a3 = 4 * t, b3 = -2 * t * (h + w), c3 = (t - 1) * w * h, r3 = (b3 + Math.sqrt(b3 * b3 - 4 * a3 * c3)) / (2 * a3);
  return { r1, r2, r3, r: Math.min(r1, r2, r3) };
}
/* IoU of a w × h box with itself shifted by d in x and in y */
const iouShift = (w, h, d) => { const i = Math.max(0, w - d) * Math.max(0, h - d); return i / (2 * w * h - i); };

/* ================= CenterNet heatmap: radius and 3 × 3 max-pool decoding ================= */
const Hm = (function () {
  const NX = 40, NY = 24, C = 16, OX = 0, OY = 0, THR = 0.3, CA = 0.9;
  let tIdx = 2, rule = 0;
  const TS = [0.3, 0.5, 0.7];
  function render() {
    const w = +$("#d68HmW").value, h = +$("#d68HmH").value, gap = +$("#d68HmG").value, cb = +$("#d68HmC").value;
    const t = TS[tIdx];
    $("#d68HmWo").textContent = `${w} cells (${w * 4} px)`; $("#d68HmHo").textContent = `${h} cells (${h * 4} px)`;
    $("#d68HmGo").textContent = `${gap} cell${gap === 1 ? "" : "s"} (${gap * 4} px)`; $("#d68HmCo").textContent = cb.toFixed(2);
    const rc = radiusCode(h, w, t), re = radiusExact(h, w, t);
    const r = Math.max(0, Math.floor(rule === 0 ? rc : re.r)), sg = (2 * r + 1) / 6;
    /* two objects of one class; centers in output cells */
    const ax = 12.4, ay = 12.3, bx = ax + gap, by = ay;
    const objs = [{ x: ax, y: ay, cf: CA }, { x: bx, y: by, cf: cb }].map(o => ({ ...o, ci: Math.floor(o.x), cj: Math.floor(o.y) }));
    const heat = [], who = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      let v = 0, k = -1;
      objs.forEach((o, n) => {
        const dx = i - o.ci, dy = j - o.cj;
        if (Math.abs(dx) > r || Math.abs(dy) > r) return;
        const g = o.cf * Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg));
        if (g > v) { v = g; k = n; }
      });
      heat.push(v); who.push(k);
    }
    const H = (i, j) => (i < 0 || j < 0 || i >= NX || j >= NY) ? -1 : heat[j * NX + i];
    const peaks = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const v = H(i, j); if (v < THR) continue;
      let ok = true; for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (H(i + dx, j + dy) > v) { ok = false; break; }
      if (ok) peaks.push({ i, j, v, k: who[j * NX + i] });
    }
    const svg = $("#d68HmSvg"); svg.innerHTML = "";
    const lo = rgbOf("--sunk"), hi = rgbOf("--accent");
    svgEl("rect", { x: OX, y: OY, width: NX * C, height: NY * C, fill: css("--sunk") }, svg);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const v = heat[j * NX + i]; if (v <= 0.005) continue;
      svgEl("rect", { x: OX + i * C, y: OY + j * C, width: C, height: C, fill: mix(lo, hi, Math.min(1, v)) }, svg);
    }
    for (let i = 0; i <= NX; i += 4) svgEl("line", { x1: OX + i * C, y1: OY, x2: OX + i * C, y2: OY + NY * C, stroke: css("--line"), "stroke-width": 0.5 }, svg);
    for (let j = 0; j <= NY; j += 4) svgEl("line", { x1: OX, y1: OY + j * C, x2: OX + NX * C, y2: OY + j * C, stroke: css("--line"), "stroke-width": 0.5 }, svg);
    objs.forEach((o, n) => {
      svgEl("rect", { x: OX + (o.x - w / 2) * C, y: OY + (o.y - h / 2) * C, width: w * C, height: h * C, fill: "none", stroke: col(n + 1), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
      svgEl("circle", { cx: OX + o.x * C, cy: OY + o.y * C, r: 3, fill: col(n + 1) }, svg);
      txt(svg, { x: OX + (o.x - w / 2) * C + 4, y: OY + (o.y - h / 2) * C - 5, class: "ks-t", style: `fill:${col(n + 1)};font-size:15px` }, n ? "B" : "A");
    });
    const dets = [];
    peaks.forEach(p => {
      svgEl("rect", { x: OX + p.i * C + 1, y: OY + p.j * C + 1, width: C - 2, height: C - 2, fill: "none", stroke: css("--ink"), "stroke-width": 2.5 }, svg);
      const o = objs[p.k], exact = p.i === o.ci && p.j === o.cj;
      const cx = exact ? o.x : p.i + 0.5, cy = exact ? o.y : p.j + 0.5;
      dets.push({ k: p.k, v: p.v });
      svgEl("rect", { x: OX + (cx - w / 2) * C, y: OY + (cy - h / 2) * C, width: w * C, height: h * C, fill: "none", stroke: css("--ink"), "stroke-width": 1.2, "stroke-opacity": 0.8 }, svg);
    });
    const sameCell = objs[0].ci === objs[1].ci && objs[0].cj === objs[1].cj;
    const bFound = dets.some(d => d.k === 1);
    const bVal = H(objs[1].ci, objs[1].cj), bOwn = who[objs[1].cj * NX + objs[1].ci] === 1;
    let why;
    if (sameCell) why = "collision: both centers fall in one stride-4 cell, so one heatmap peak serves both";
    else if (bFound) why = "both peaks survive the 3 × 3 max-pool";
    else if (cb < THR) why = `B's peak ${cb.toFixed(2)} is below the 0.30 score threshold`;
    else if (!bOwn) why = `swallowed: at B's center, A's Gaussian (${bVal.toFixed(2)}) is higher than B's peak (${cb.toFixed(2)})`;
    else why = "suppressed: A's higher peak lies in B's 3 × 3 neighbourhood";
    const ruleTxt = rule === 0 ? "CenterNet code" : "exact solution";
    $("#d68HmRes").innerHTML = resHTML([
      ["Radius used", `${r} cells · σ = ${sg.toFixed(2)}`, `${ruleTxt}, rounded down; σ = (2r + 1)/6 as in the code`],
      ["Code against exact", `${rc.toFixed(2)} · ${re.r.toFixed(2)}`, `radius for min IoU ${t}: CenterNet's formula against the exact root (shift-only case: ${re.r1.toFixed(2)})`],
      ["IoU after a shift of r", `${iouShift(w, h, Math.floor(rc)).toFixed(2)} · ${iouShift(w, h, re.r1).toFixed(2)}`, `box moved by the code radius ${Math.floor(rc)} / by ${re.r1.toFixed(2)} cells in x and y`],
      ["Detections", `${dets.length}`, why]
    ]);
  }
  function init() {
    if (!$("#d68Hm")) return;
    segInit("d68HmT", tIdx, v => { tIdx = v; render(); });
    segInit("d68HmR", rule, v => { rule = v; render(); });
    ["d68HmW", "d68HmH", "d68HmG", "d68HmC"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render: () => { if ($("#d68Hm")) render(); } };
})();

/* ================= FCOS regression targets and centerness ================= */
const Ct = (function () {
  let fx = 0.35, fy = 0.4, drag = false, score = 0;
  const RANGES = [[3, 0, 64], [4, 64, 128], [5, 128, 256], [6, 256, 512], [7, 512, Infinity]];
  const ctr = (l, t, r, b) => Math.sqrt(Math.min(l, r) / Math.max(l, r) * Math.min(t, b) / Math.max(t, b));
  const CX = 320, CY = 160;
  function box() { const w = +$("#d68CtW").value, h = +$("#d68CtH").value; return [CX - w / 2, CY - h / 2, CX + w / 2, CY + h / 2]; }
  function render() {
    const w = +$("#d68CtW").value, h = +$("#d68CtH").value, showCs = $("#d68CtS").checked;
    $("#d68CtWo").textContent = w + " px"; $("#d68CtHo").textContent = h + " px";
    const b = box(), svg = $("#d68CtSvg"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: 640, height: 320, fill: css("--sunk") }, svg);
    const g = svgEl("g", {}, svg), STEP = 8;
    for (let y = b[1]; y < b[3] - 0.01; y += STEP) for (let x = b[0]; x < b[2] - 0.01; x += STEP) {
      const cx = Math.min(x + STEP / 2, b[2] - 0.5), cy = Math.min(y + STEP / 2, b[3] - 0.5);
      const v = ctr(cx - b[0], cy - b[1], b[2] - cx, b[3] - cy);
      svgEl("rect", { x, y, width: Math.min(STEP, b[2] - x), height: Math.min(STEP, b[3] - y), fill: css("--accent"), "fill-opacity": (0.06 + 0.64 * v).toFixed(3) }, g);
    }
    svgEl("rect", { x: b[0], y: b[1], width: w, height: h, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    const x = b[0] + fx * w, y = b[1] + fy * h, l = x - b[0], t = y - b[1], r = b[2] - x, bb = b[3] - y;
    const c = ctr(l, t, r, bb), m = Math.max(l, t, r, bb), lv = RANGES.find(R => m >= R[1] && m <= R[2]), s = 1 << lv[0];
    const rad = 1.5 * s, cs = [Math.max(b[0], CX - rad), Math.max(b[1], CY - rad), Math.min(b[2], CX + rad), Math.min(b[3], CY + rad)];
    const inCs = x > cs[0] && x < cs[2] && y > cs[1] && y < cs[3];
    if (showCs) svgEl("rect", { x: cs[0], y: cs[1], width: cs[2] - cs[0], height: cs[3] - cs[1], fill: "none", stroke: css("--good"), "stroke-width": 2.2, "stroke-dasharray": "5 3" }, svg);
    const arr = (x2, y2, lab, lx, ly) => { svgEl("line", { x1: x, y1: y, x2, y2, stroke: css("--hot"), "stroke-width": 2 }, svg); txt(svg, { x: lx, y: ly, "text-anchor": "middle", class: "ks-t", style: `fill:${css("--hot")};font-size:13px` }, lab); };
    arr(b[0], y, `l ${l.toFixed(0)}`, (x + b[0]) / 2, y - 6);
    arr(b[2], y, `r ${r.toFixed(0)}`, (x + b[2]) / 2, y - 6);
    arr(x, b[1], `t ${t.toFixed(0)}`, x + 28, (y + b[1]) / 2 + 4);
    arr(x, b[3], `b ${bb.toFixed(0)}`, x + 28, (y + b[3]) / 2 + 4);
    svgEl("circle", { cx: x, cy: y, r: 7, fill: css("--hot"), stroke: css("--surface"), "stroke-width": 2, style: "cursor:grab" }, svg);
    const p = 0.8, sc = score === 0 ? p * c : Math.sqrt(p * c);
    $("#d68CtRes").innerHTML = resHTML([
      ["Targets (l, t, r, b)", `${l.toFixed(0)}, ${t.toFixed(0)}, ${r.toFixed(0)}, ${bb.toFixed(0)}`, "distances to the four sides, in pixels"],
      ["Centerness", c.toFixed(3), `√(${Math.min(l, r).toFixed(0)}/${Math.max(l, r).toFixed(0)} · ${Math.min(t, bb).toFixed(0)}/${Math.max(t, bb).toFixed(0)})`],
      ["Level", `P${lv[0]} (stride ${s})`, `max = ${m.toFixed(0)} px, range ${lv[1]}–${lv[2] === Infinity ? "∞" : lv[2]}`],
      ["Center sampling", inCs ? "positive" : "negative", `inside ±1.5 × ${s} = ±${rad} px of the center, clipped to the box`],
      ["Ranking score", sc.toFixed(3), score === 0 ? "class score 0.80 × centerness (ICCV paper)" : "√(0.80 × centerness) (journal version)"]
    ]);
  }
  function setFrom(e) {
    const p = svgPt($("#d68CtSvg"), e), b = box();
    fx = Math.min(0.98, Math.max(0.02, (p.x - b[0]) / (b[2] - b[0]))); fy = Math.min(0.98, Math.max(0.02, (p.y - b[1]) / (b[3] - b[1])));
    render();
  }
  function nudge(e) {
    const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!d) return; e.preventDefault();
    fx = Math.min(0.98, Math.max(0.02, fx + d[0])); fy = Math.min(0.98, Math.max(0.02, fy + d[1])); render();
  }
  function init() {
    if (!$("#d68Ct")) return;
    const svg = $("#d68CtSvg");
    svg.style.touchAction = "none";
    svg.addEventListener("pointerdown", e => { drag = true; svg.setPointerCapture(e.pointerId); setFrom(e); });
    svg.addEventListener("pointermove", e => { if (drag) setFrom(e); });
    svg.addEventListener("pointerup", () => { drag = false; });
    svg.addEventListener("pointercancel", () => { drag = false; });
    svg.addEventListener("keydown", nudge);
    ["#d68CtW", "#d68CtH"].forEach(s => $(s).addEventListener("input", render));
    $("#d68CtS").addEventListener("change", render);
    segInit("d68CtSc", score, v => { score = v; render(); });
    $("#d68CtCenter").addEventListener("click", () => { fx = 0.5; fy = 0.5; render(); });
    render();
  }
  return { init, render: () => { if ($("#d68Ct")) render(); } };
})();

/* ================= who is responsible: RetinaNet IoU, FCOS, ATSS, CenterNet ================= */
const As = (function () {
  const W = 640, H = 384, LEVELS = [3, 4, 5, 6, 7];
  const RANGE = { 3: [0, 64], 4: [64, 128], 5: [128, 256], 6: [256, 512], 7: [512, Infinity] };
  const GT = [
    { n: "car", b: [40, 150, 400, 350] },
    { n: "person", b: [300, 60, 380, 330] },
    { n: "sign", b: [520, 60, 620, 200] },
    { n: "dog", b: [460, 296, 512, 340] },
    { n: "bird", b: [200, 40, 216, 52] }
  ];
  let method = 0, level = 0, focus = 0;
  function locs(l) { const s = 1 << l, out = []; for (let i = 0; i < Math.ceil(H / s); i++) for (let j = 0; j < Math.ceil(W / s); j++) out.push([Math.floor(s / 2) + j * s, Math.floor(s / 2) + i * s]); return out; }
  function retina(bestMatch) {
    const A = [];
    LEVELS.forEach(l => {
      const s = 1 << l;
      locs(l).forEach(([x, y]) => [1, Math.pow(2, 1 / 3), Math.pow(2, 2 / 3)].forEach(sc => [0.5, 1, 2].forEach(r => {
        const size = 4 * s * sc, w = size / Math.sqrt(r), h = size * Math.sqrt(r), a = [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
        A.push({ x, y, l, v: GT.map(g => iou(a, g.b)) });
      })));
    });
    const best = GT.map((_, k) => A.reduce((m, a) => Math.max(m, a.v[k]), 0));
    const perObj = GT.map(() => 0), byLoc = new Map();
    A.forEach(a => {
      const mx = Math.max(...a.v), k = a.v.indexOf(mx);
      let pos = mx >= 0.5;
      if (!pos && bestMatch) pos = a.v.some((v, g) => v > 0 && Math.abs(v - best[g]) < 1e-9);
      if (!pos) return;
      perObj[k]++;
      const key = a.l + ":" + a.x + ":" + a.y, cur = byLoc.get(key);
      if (!cur) byLoc.set(key, { x: a.x, y: a.y, l: a.l, cnt: GT.map((_, g) => g === k ? 1 : 0) }); else cur.cnt[k]++;
    });
    const pos = [...byLoc.values()].map(p => { const m = Math.max(...p.cnt); return { x: p.x, y: p.y, l: p.l, k: p.cnt.indexOf(m) }; });
    return { pos, perObj, best, unit: "anchors" };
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
    const stats = GT.map(g => {
      const cx = (g.b[0] + g.b[2]) / 2, cy = (g.b[1] + g.b[3]) / 2, cand = [];
      all.forEach(({ l, s, L }) => {
        L.map((p, idx) => ({ p, idx, d: (p[0] - cx) ** 2 + (p[1] - cy) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 9).forEach(c => {
          const h = 4 * s, a = [c.p[0] - h, c.p[1] - h, c.p[0] + h, c.p[1] + h];
          const inside = c.p[0] - g.b[0] > 0.01 && c.p[1] - g.b[1] > 0.01 && g.b[2] - c.p[0] > 0.01 && g.b[3] - c.p[1] > 0.01;
          cand.push({ key: l + ":" + c.idx, x: c.p[0], y: c.p[1], l, v: iou(a, g.b), inside });
        });
      });
      const n = cand.length, m = cand.reduce((a, c) => a + c.v, 0) / n, sd = Math.sqrt(cand.reduce((a, c) => a + (c.v - m) ** 2, 0) / (n - 1));
      return { cand, m, sd, t: m + sd };
    });
    stats.forEach((st, k) => st.cand.forEach(c => {
      if (c.v >= st.t && c.inside) { const cur = best.get(c.key); if (!cur || cur.v < c.v) best.set(c.key, { x: c.x, y: c.y, l: c.l, k, v: c.v }); }
    }));
    const pos = [...best.values()]; pos.forEach(p => perObj[p.k]++);
    return { pos, perObj, stats, unit: "anchors" };
  }
  function centernet() {
    const pos = [], rad = [];
    GT.forEach((o, k) => {
      const b = o.b, w = (b[2] - b[0]) / 4, h = (b[3] - b[1]) / 4, r = Math.max(0, Math.floor(radiusCode(Math.ceil(h), Math.ceil(w), 0.7)));
      rad.push(r);
      pos.push({ x: Math.floor((b[0] + b[2]) / 8) * 4 + 2, y: Math.floor((b[1] + b[3]) / 8) * 4 + 2, l: 2, k, r });
    });
    return { pos, perObj: GT.map(() => 1), rad, unit: "points" };
  }
  function drawAtss(st, g) {
    const svg = $("#d68AsC"); svg.innerHTML = "";
    const x0 = 46, x1 = 628, y0 = 14, y1 = 150, n = st.cand.length, bw = (x1 - x0) / n;
    const top = Math.max(st.t, ...st.cand.map(c => c.v)), ymax = [0.1, 0.25, 0.5, 1].find(v => v >= top * 1.08) || 1;
    const Y = v => y1 - v / ymax * (y1 - y0);
    const sorted = st.cand.slice().sort((a, b) => a.l - b.l || b.v - a.v);
    [0, 0.25, 0.5, 0.75, 1].map(f => f * ymax).forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, ymax < 0.25 ? v.toFixed(3) : v.toFixed(2)); });
    sorted.forEach((c, i) => {
      const pos = c.v >= st.t && c.inside;
      svgEl("rect", { x: x0 + i * bw + 1, y: Y(c.v), width: Math.max(1, bw - 2), height: Math.max(0.5, y1 - Y(c.v)), fill: pos ? col(g) : css("--muted"), "fill-opacity": pos ? 1 : (c.inside ? 0.55 : 0.25) }, svg);
    });
    LEVELS.forEach((l, i) => txt(svg, { x: x0 + (i * 9 + 4.5) * bw, y: y1 + 16, "text-anchor": "middle", class: "rs-n" }, "P" + l));
    const line = (v, lab, c, dash, right) => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: c, "stroke-width": 1.6, "stroke-dasharray": dash }, svg); txt(svg, { x: right ? x1 : x0 + 4, y: right ? Y(v) - 5 : Y(v) + 13, "text-anchor": right ? "end" : "start", class: "rs-n", style: `fill:${c}` }, lab); };
    line(st.m, `mean ${st.m.toFixed(3)}`, css("--ink"), "2 3", false);
    line(st.t, `threshold mean + std = ${st.t.toFixed(3)}`, css("--hot"), "6 3", true);
  }
  function render() {
    const useRange = $("#d68AsR").checked, center = $("#d68AsCs").checked, bm = $("#d68AsB").checked;
    const svg = $("#d68AsSvg"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk") }, svg);
    const res = method === 0 ? retina(bm) : method === 1 ? fcos(useRange, center) : method === 2 ? atss() : centernet();
    if (method === 3) {
      res.pos.forEach(p => {
        const r = p.r, sg = (2 * r + 1) / 6, ci = (p.x - 2) / 4, cj = (p.y - 2) / 4;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          const v = Math.exp(-(dx * dx + dy * dy) / (2 * sg * sg)); if (v < 0.02) continue;
          svgEl("rect", { x: (ci + dx) * 4, y: (cj + dy) * 4, width: 4, height: 4, fill: col(p.k), "fill-opacity": (0.75 * v).toFixed(3) }, svg);
        }
      });
    }
    if (level && method !== 3) locs(level).forEach(([x, y]) => svgEl("circle", { cx: x, cy: y, r: level === 3 ? 0.9 : 1.4, fill: css("--muted"), "fill-opacity": 0.45 }, svg));
    GT.forEach((o, k) => {
      const b = o.b;
      svgEl("rect", { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: col(k), "stroke-width": k === focus ? 3.2 : 2 }, svg);
      txt(svg, { x: b[0] + 3, y: b[1] - 5, class: "ks-t", style: `fill:${col(k)};font-size:13px` }, o.n);
    });
    const R = { 2: 3, 3: 2.4, 4: 3.4, 5: 4.6, 6: 5.8, 7: 7 };
    const shownPos = res.pos.filter(p => method === 3 || !level || p.l === level);
    shownPos.forEach(p => {
      svgEl("circle", { cx: p.x, cy: p.y, r: R[p.l], fill: col(p.k), stroke: css("--surface"), "stroke-width": 0.6 }, svg);
      if (p.amb) svgEl("circle", { cx: p.x, cy: p.y, r: R[p.l] + 2.6, fill: "none", stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    });
    const none = res.perObj.filter(v => v === 0).length;
    const lvTxt = method === 3 ? "one stride-4 map" : level ? `P${level} only: ${shownPos.length} locations shown` : "all levels";
    const fo = GT[focus];
    let extra;
    if (method === 0) extra = [`${fo.n}: best anchor IoU`, res.best[focus].toFixed(2), res.best[focus] >= 0.5 ? "reaches 0.5: positive by the threshold" : (bm ? "below 0.5: positive only through the best-match rule" : "below 0.5: no positive at all")];
    else if (method === 1) extra = ["Ambiguous locations", String(res.amb), useRange ? "inside more than one box, after size ranges (ringed)" : "inside more than one box, no size ranges (ringed)"];
    else if (method === 2) { const st = res.stats[focus]; extra = [`${fo.n}: ATSS threshold`, st.t.toFixed(3), `mean ${st.m.toFixed(3)} + std ${st.sd.toFixed(3)} of its 45 candidate IoUs`]; }
    else extra = ["Gaussian radius", res.rad.join(" · ") + " cells", "per object, at stride 4, from the CenterNet code (min IoU 0.7)"];
    $("#d68AsRes").innerHTML = resHTML([
      ["Positives", `${res.perObj.reduce((a, b) => a + b, 0)} ${res.unit}`, lvTxt],
      ["Per object", res.perObj.join(" · "), GT.map(o => o.n).join(" · ")],
      ["Objects with none", String(none), none ? GT.filter((o, k) => res.perObj[k] === 0).map(o => o.n).join(", ") + " never trained as positive" : "every object has a positive"],
      extra
    ]);
    const st = atss().stats[focus];
    drawAtss(st, focus);
    const posN = st.cand.filter(c => c.v >= st.t && c.inside).length, above = st.cand.filter(c => c.v >= st.t).length;
    $("#d68AsCo").textContent = `${fo.n}: ${above} of 45 candidates reach the threshold ${st.t.toFixed(3)}; ${posN} of them have their center inside the box. Best candidate IoU ${Math.max(...st.cand.map(c => c.v)).toFixed(3)}.`;
  }
  function init() {
    if (!$("#d68As")) return;
    segInit("d68AsM", method, v => { method = v; render(); });
    segInit("d68AsL", level, v => { level = v; render(); });
    segInit("d68AsF", focus, v => { focus = v; render(); });
    ["d68AsR", "d68AsCs", "d68AsB"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render: () => { if ($("#d68As")) render(); }, _atss: atss };
})();

/* ================= dynamic assignment step by step: SimOTA and task-aligned ================= */
const Dyn = (function () {
  const W = 320, H = 192, S = 16, NX = W / S, NY = H / S, NC = 3, SC = 2;
  const GT = [
    { n: "car", c: 0, b: [24, 80, 184, 168] },
    { n: "person A", c: 1, b: [176, 32, 224, 168] },
    { n: "person B", c: 1, b: [200, 40, 248, 176] },
    { n: "dog", c: 2, b: [268, 140, 296, 164] }
  ];
  const CLS = ["car", "person", "dog"];
  /* fixed noise per location, so the progress slider moves predictions smoothly */
  const LOC = (function () { const R = mulberry32(7), G = gaussFrom(R), out = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) out.push({ i, j, x: (i + 0.5) * S, y: (j + 0.5) * S, n: [G(), G(), G(), G(), G(), G(), G()] }); return out; })();
  const ctrOf = (b, x, y) => { const l = x - b[0], t = y - b[1], r = b[2] - x, bb = b[3] - y; if (Math.min(l, t, r, bb) <= 0) return 0; return Math.sqrt(Math.min(l, r) / Math.max(l, r) * Math.min(t, bb) / Math.max(t, bb)); };
  /* simulated predictions at training progress q: each location drifts from a 32 × 32 default box toward the object it sits on */
  function predict(q) {
    return LOC.map(p => {
      let best = -1, bf = 0;
      GT.forEach((g, k) => {
        const b = g.b, e = [b[0] - S, b[1] - S, b[2] + S, b[3] + S], f = ctrOf(e, p.x, p.y) * 0.6 + ctrOf(b, p.x, p.y) * 0.4;
        if (f > bf + 1e-9 || (Math.abs(f - bf) < 1e-9 && best >= 0 && area(b) < area(GT[best].b))) { bf = f; best = k; }
      });
      const sc = new Array(NC).fill(0).map((_, c) => sig(-4.5 + 0.6 * p.n[4 + (c % 3)]));
      if (best < 0 || bf <= 0) { const s = 24 * Math.exp(0.3 * p.n[0]); return { box: [p.x - s, p.y - s, p.x + s, p.y + s], sc, own: -1 }; }
      const b = GT[best].b, w = b[2] - b[0], h = b[3] - b[1], a = q * (0.25 + 0.75 * bf), e = 0.25 * (1 - a);
      const pr = [p.x - 16, p.y - 16, p.x + 16, p.y + 16], tg = [b[0] + e * w * p.n[0], b[1] + e * h * p.n[1], b[2] + e * w * p.n[2], b[3] + e * h * p.n[3]];
      const box = pr.map((v, z) => v + (tg[z] - v) * a);
      if (box[2] < box[0] + 2) box[2] = box[0] + 2; if (box[3] < box[1] + 2) box[3] = box[1] + 2;
      sc[GT[best].c] = sig(-4 + 8 * q * bf + 0.7 * p.n[4]);
      return { box, sc, own: best };
    });
  }
  const inBox = (g, p) => p.x > g.b[0] && p.x < g.b[2] && p.y > g.b[1] && p.y < g.b[3];
  const inCtr = (g, p) => { const cx = (g.b[0] + g.b[2]) / 2, cy = (g.b[1] + g.b[3]) / 2; return Math.abs(p.x - cx) < 2.5 * S && Math.abs(p.y - cy) < 2.5 * S; };
  /* SimOTA as in the YOLOX 0.1.0 release: candidates in any box or any center region; cost = cls BCE + 3·(−log IoU) + 1e5 outside box-and-center */
  function simota(P) {
    const cand = []; LOC.forEach((p, i) => { if (GT.some(g => inBox(g, p) || inCtr(g, p))) cand.push(i); });
    const res = GT.map(g => {
      const rows = cand.map(i => {
        const p = LOC[i], u = iou(g.b, P[i].box); let cls = 0;
        for (let c = 0; c < NC; c++) { const s = Math.sqrt(P[i].sc[c]), y = c === g.c ? 1 : 0; cls += -(y * Math.log(Math.max(s, 1e-12)) + (1 - y) * Math.log(Math.max(1 - s, 1e-12))); }
        const geo = inBox(g, p) && inCtr(g, p);
        return { i, u, s: P[i].sc[g.c], cls, reg: -Math.log(u + 1e-8), cost: cls + 3 * (-Math.log(u + 1e-8)) + (geo ? 0 : 1e5), geo };
      });
      const top = rows.map(r => r.u).sort((a, b) => b - a).slice(0, 10), sum = top.reduce((a, b) => a + b, 0), k = Math.max(1, Math.floor(sum));
      const sorted = rows.slice().sort((a, b) => a.cost - b.cost);
      return { rows: sorted, top, sum, k, sel: sorted.slice(0, k) };
    });
    const owner = new Map();
    res.forEach((r, k) => r.sel.forEach(s => { const o = owner.get(s.i); const e = { k, key: s.cost }; if (!o) owner.set(s.i, [e]); else o.push(e); }));
    return finish(res, owner, cand.length, (a, b) => b.key < a.key ? b : a);
  }
  /* task-aligned assignment: t = s^α · u^β over locations inside the box, top m, conflicts to the highest IoU */
  function tal(P, alpha, beta, m) {
    const res = GT.map(g => {
      const rows = [];
      LOC.forEach((p, i) => { if (!inBox(g, p)) return; const u = iou(g.b, P[i].box), s = P[i].sc[g.c]; rows.push({ i, u, s, t: Math.pow(s, alpha) * Math.pow(u, beta), geo: true }); });
      const sorted = rows.slice().sort((a, b) => b.t - a.t);
      return { rows: sorted, k: Math.min(m, sorted.length), sel: sorted.slice(0, m) };
    });
    const owner = new Map();
    res.forEach((r, k) => r.sel.forEach(s => { const o = owner.get(s.i); const e = { k, key: s.u }; if (!o) owner.set(s.i, [e]); else o.push(e); }));
    const out = finish(res, owner, res.reduce((a, r) => a + r.rows.length, 0), (a, b) => b.key > a.key ? b : a);
    out.norm = res.map((r, k) => { const mine = r.sel.filter(s => out.final.get(s.i) === k); if (!mine.length) return []; const mt = Math.max(...mine.map(s => s.t)), mu = Math.max(...mine.map(s => s.u)); return mine.map(s => ({ i: s.i, v: mt > 0 ? s.t / mt * mu : 0 })); });
    return out;
  }
  function finish(res, owner, nCand, pick) {
    let conf = 0; const final = new Map(), confl = new Set();
    owner.forEach((v, i) => { if (v.length > 1) { conf++; confl.add(i); } final.set(i, v.reduce(pick).k); });
    const per = GT.map((_, k) => [...final.values()].filter(v => v === k).length);
    return { res, nCand, conf, confl, final, per };
  }
  let method = 0, step = 3, focus = 0, preset = 0;
  const PRESETS = [{ a: 1, b: 6, m: 13, n: "TOOD: α = 1, β = 6, m = 13" }, { a: 0.5, b: 6, m: 10, n: "YOLOv8: α = 0.5, β = 6, m = 10" }];
  function compute() {
    const q = +$("#d68DyQ").value, P = predict(q);
    const pr = PRESETS[preset];
    return { q, P, out: method === 0 ? simota(P) : tal(P, pr.a, pr.b, pr.m) };
  }
  function render() {
    const { q, P, out } = compute();
    $("#d68DyQo").textContent = q.toFixed(1);
    $("#d68DyPre").style.display = method === 1 ? "" : "none";
    const svg = $("#d68DySvg"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: W * SC, height: H * SC, fill: css("--sunk") }, svg);
    const g = GT[focus], r = out.res[focus], ink = css("--ink"), mut = css("--muted");
    if (step >= 1 && method === 0) {
      const cx = (g.b[0] + g.b[2]) / 2, cy = (g.b[1] + g.b[3]) / 2, rr = 2.5 * S;
      svgEl("rect", { x: (cx - rr) * SC, y: (cy - rr) * SC, width: 2 * rr * SC, height: 2 * rr * SC, fill: col(focus), "fill-opacity": 0.1, stroke: col(focus), "stroke-dasharray": "3 3" }, svg);
    }
    /* predicted boxes of the focused object's best candidates */
    if (step >= 2) r.rows.slice(0, 3).forEach(row => { const b = P[row.i].box; svgEl("rect", { x: b[0] * SC, y: b[1] * SC, width: (b[2] - b[0]) * SC, height: (b[3] - b[1]) * SC, fill: "none", stroke: mut, "stroke-width": 1.2 }, svg); });
    GT.forEach((o, k) => {
      const b = o.b;
      svgEl("rect", { x: b[0] * SC, y: b[1] * SC, width: (b[2] - b[0]) * SC, height: (b[3] - b[1]) * SC, fill: "none", stroke: col(k), "stroke-width": k === focus ? 3 : 1.8, "stroke-dasharray": "7 4" }, svg);
      txt(svg, { x: b[0] * SC + 3, y: k === 2 ? b[3] * SC + 15 : b[1] * SC - 5, class: "ks-t", style: `fill:${col(k)};font-size:14px` }, o.n);
    });
    const candSet = new Set(r.rows.map(x => x.i)), selSet = new Set(r.sel.map(x => x.i));
    const costRank = new Map(r.rows.map((x, n) => [x.i, n]));
    LOC.forEach((p, i) => {
      const X = p.x * SC, Y = p.y * SC;
      if (step >= 4) {
        const owners = out.res.map((rr, k) => rr.sel.some(s => s.i === i) ? k : -1).filter(k => k >= 0);
        if (owners.length) {
          const k = step >= 5 ? out.final.get(i) : owners[0];
          svgEl("circle", { cx: X, cy: Y, r: 6, fill: col(k), stroke: css("--surface"), "stroke-width": 1 }, svg);
          if (out.confl.has(i)) svgEl("circle", { cx: X, cy: Y, r: 10, fill: "none", stroke: css("--bad"), "stroke-width": 2.2 }, svg);
          return;
        }
      }
      if (step >= 1 && candSet.has(i)) {
        const rk = costRank.get(i), strong = step >= 2 ? Math.max(0.15, 1 - rk / 20) : 0.6;
        svgEl("circle", { cx: X, cy: Y, r: 4.5, fill: col(focus), "fill-opacity": strong.toFixed(2) }, svg);
        if (step >= 3 && selSet.has(i)) svgEl("circle", { cx: X, cy: Y, r: 7.5, fill: "none", stroke: ink, "stroke-width": 1.8 }, svg);
        return;
      }
      svgEl("circle", { cx: X, cy: Y, r: 1.6, fill: mut, "fill-opacity": 0.6 }, svg);
    });
    /* ranking table for the focused object */
    const rows = r.rows.slice(0, 12), m0 = method === 0;
    let h = `<table class="d68-tab"><thead><tr><th class="num">#</th><th>Location</th><th class="num">IoU</th><th class="num">Score</th>${m0 ? '<th class="num">Cls cost</th><th class="num">3·(−log IoU)</th><th class="num">Cost</th>' : '<th class="num">t = s<sup>α</sup>u<sup>β</sup></th>'}<th>Chosen</th></tr></thead><tbody>`;
    rows.forEach((x, n) => {
      const p = LOC[x.i], chosen = selSet.has(x.i), fin = out.final.get(x.i);
      const note = !chosen ? "" : (fin === focus ? "yes" : `yes → ${GT[fin].n}`);
      h += `<tr class="${chosen ? "d68-on" : ""}"><td class="num">${n + 1}</td><td>(${p.i}, ${p.j})${m0 && !x.geo ? " *" : ""}</td><td class="num">${x.u.toFixed(2)}</td><td class="num">${x.s.toFixed(2)}</td>`;
      h += m0 ? `<td class="num">${x.cls.toFixed(2)}</td><td class="num">${(3 * x.reg).toFixed(2)}</td><td class="num">${x.geo ? x.cost.toFixed(2) : "10⁵ + " + (x.cost - 1e5).toFixed(2)}</td>` : `<td class="num">${x.t < 1e-3 ? x.t.toExponential(1) : x.t.toFixed(3)}</td>`;
      h += `<td>${note}</td></tr>`;
    });
    h += "</tbody></table>";
    $("#d68DyTab").innerHTML = h;
    const kTxt = m0 ? out.res.map(rr => `${rr.k} (${rr.sum.toFixed(2)})`).join(" · ") : out.res.map(rr => String(rr.k)).join(" · ");
    const rowsOut = [
      ["Candidates", String(out.nCand), m0 ? "locations inside any box or any center region (2.5 strides)" : "location–object pairs with the location inside the box"],
      [m0 ? "Dynamic k (sum of top-10 IoUs)" : "m (fixed)", kTxt, GT.map(o => o.n).join(" · ")],
      ["Positives after conflicts", out.per.join(" · "), `${out.conf} location${out.conf === 1 ? "" : "s"} chosen by two objects, given to the ${m0 ? "lower-cost" : "higher-IoU"} one`]
    ];
    if (!m0) rowsOut.push(["Soft target, best positive", out.norm.map(a => a.length ? Math.max(...a.map(x => x.v)).toFixed(2) : "–").join(" · "), "t̂ = t / max t × max IoU: the classification target of the best positive"]);
    else rowsOut.push([`${g.n}: best IoU`, Math.max(...r.rows.map(x => x.u)).toFixed(2), `top-10 IoUs sum to ${r.sum.toFixed(2)}, so k = ${r.k}`]);
    $("#d68DyRes").innerHTML = resHTML(rowsOut);
  }
  function init() {
    if (!$("#d68Dy")) return;
    segInit("d68DyM", method, v => { method = v; render(); });
    segInit("d68DyS", step, v => { step = v; render(); });
    segInit("d68DyF", focus, v => { focus = v; render(); });
    segInit("d68DyP", preset, v => { preset = v; render(); });
    $("#d68DyQ").addEventListener("input", render);
    render();
  }
  return { init, render: () => { if ($("#d68Dy")) render(); }, _sim: { predict, simota, tal } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["What anchors cost", "Dataset-specific scales, ratios and IoU thresholds; coverage holes (about 20% of COCO objects have no anchor above 0.5 with 15 anchors at stride 16); about 200,000 outputs per 800 × 1,333 image; labels fixed before training."],
  ["Two anchor-free families", "Keypoints on heatmaps (CornerNet: two corners; CenterNet: one center) and dense per-location regression (FCOS: distances l, t, r, b from every location inside the box)."],
  ["CornerNet in one line", "Top-left and bottom-right corner heatmaps per class, 1-D embeddings to pair them (pull/push), offsets, corner pooling; Hourglass-104, stride 4; 40.6 / 42.2 AP test-dev."],
  ["CenterNet target and loss", "Center cell ⌊p/4⌋, Gaussian with σ = (2r + 1)/6, element-wise max; focal loss with (1 − Y)⁴ penalty reduction, α = 2, β = 4, divided by N objects; L1 size (× 0.1) and offset (× 1) at centers."],
  ["CenterNet decoding", "Keep cells ≥ all 8 neighbours (3 × 3 max-pool), top 100; read size and offset there. Acts like NMS with a 1-cell radius. Collisions: 614 pairs of 860,001 COCO objects."],
  ["Gaussian radius quirk", "Radius from a minimum IoU (0.3 CornerNet, 0.7 CenterNet). CenterNet's copy of the formula returns 4t × the correct third root: 8.24 instead of 2.44 for a 40 × 24-cell box."],
  ["FCOS targets and levels", "(x, y) = (⌊s/2⌋ + js, ⌊s/2⌋ + is); l = x − x₀ … ; level by max(l, t, r, b) in 0–64–128–256–512–∞; overlap → smallest box; predicted as exp(s_k · o)."],
  ["Centerness", "√(min(l, r)/max(l, r) · min(t, b)/max(t, b)); BCE-trained; multiplies the class score; 33.5 → 37.1 AP. Center sampling: positives within 1.5 strides of the center (38.9 AP at r = 1.5)."],
  ["ATSS's experiment", "RetinaNet (#A = 1) 32.5 → 37.0 with FCOS's tricks; FCOS 37.8. Box vs point: ±0.1; IoU vs spatial-scale assignment: 0.8. The difference is how positives are chosen."],
  ["ATSS rule", "9 nearest anchors per level → 45 candidates; t = mean + std of their IoUs; positive if IoU ≥ t and center inside the box; ≈ 0.2·kL positives per object. 39.3 AP; insensitive to k."],
  ["SimOTA", "Cost = cls BCE + 3·(−log IoU) + 10⁵ outside box-and-center (2.5 strides in v0.1.0); k = max(1, ⌊Σ top-10 IoUs⌋); k cheapest per object; conflicts to the cheaper object. +2.3 AP in YOLOX."],
  ["Task-aligned assignment", "t = s^α · u^β (TOOD α = 1, β = 6, m = 13; YOLOv8 α = 0.5, β = 6, m = 10) inside the box; conflicts to higher IoU; soft target t̂ = t · max u / max t. Used by YOLOv6, YOLOv8, PP-YOLOE."]
];

/* ================= questions ================= */
const QS = [
  { id: "what", type: "single", diff: 1,
    stem: "<p>What does an FCOS head predict at each feature location of each pyramid level?</p>",
    options: [
      ["Class scores and box offsets for each of 9 anchors", "That is RetinaNet. FCOS has one prediction per location, which is 9 times fewer outputs."],
      ["C class scores, four distances (l, t, r, b) from the location to the sides of its box, and one centerness score", "Correct. Distances are predicted as exp(s_k · o) with a learned scale per level."],
      ["A heatmap value per class, a 2-D offset and a 2-D size", "That is CenterNet, on a single stride-4 map."],
      ["Two corner heatmaps per class and an embedding per corner", "That is CornerNet."]
    ], correct: [1],
    explain: "<p>FCOS keeps RetinaNet's backbone, FPN and head towers, and replaces the 9 anchors per location by one point-based prediction.</p>" },
  { id: "ctr", type: "numeric", diff: 1,
    stem: "<p>A positive FCOS location has targets l = 20, r = 60, t = 30, b = 30. What is its centerness? Three decimals.</p>",
    answer: 0.577, tol: 0.003, unit: "",
    mistakes: { 0.333: "That is the product before the square root: take √(1/3).", 0.667: "Use min/max for each pair: 20/60 = 1/3 horizontally, 30/30 = 1 vertically.", 0.5: "That is 30/60; centerness uses min(l, r)/max(l, r) = 20/60." },
    explain: "<p>√(20/60 · 30/30) = √(1/3) ≈ 0.577: a location a quarter of the way across, centered vertically.</p>" },
  { id: "lvl", type: "numeric", diff: 1,
    stem: "<p>A location inside a box has FCOS targets (l, t, r, b) = (40, 100, 70, 20). On which level P<sub>k</sub> is it a positive? Give k.</p>",
    answer: 4, tol: 0.1, unit: "",
    mistakes: { 3: "P3 takes max(l, t, r, b) up to 64; the maximum here is 100.", 5: "P5 takes 128–256.", 6: "Not the box size: the rule uses the largest distance this location must regress, 100." },
    explain: "<p>max(40, 100, 70, 20) = 100, inside P4's range 64–128.</p>" },
  { id: "ch", type: "numeric", diff: 1,
    stem: "<p>How many output channels does CenterNet's head have per location for COCO's 80 classes (heatmap, offset and size)?</p>",
    answer: 84, tol: 0.1, unit: "",
    mistakes: { 82: "Offset and size have 2 channels each.", 80: "Add 2 offset and 2 size channels.", 160: "One heatmap per class, not two: two per class is CornerNet's top-left and bottom-right." },
    explain: "<p>80 heatmap channels + 2 offset + 2 size = 84, on a 128 × 128 map for a 512 × 512 input.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first arXiv version, earliest first.</p>",
    items: ["DenseBox: per-pixel distances to the box sides", "CornerNet: paired corner keypoints", "FCOS: per-location distances on FPN with centerness", "ATSS: adaptive IoU threshold per object", "OTA: assignment as optimal transport"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>2015 → 2018 → April 2019 → December 2019 → March 2021. YOLOX's SimOTA (July 2021) and TOOD (August 2021) came after OTA.</p>" },
  { id: "atss", type: "single", diff: 2,
    stem: "<p>ATSS crossed two choices in a 2 × 2 table on COCO minival: positives by IoU with the anchor or by FCOS's spatial and scale constraint, and regression from a box or from a point. What did it find?</p>",
    options: [
      ["Regressing from a point was 0.8 AP better in both rows.", "Reversed: box against point changed AP by at most 0.1 (37.0 vs 36.9; 37.8 vs 37.8)."],
      ["The assignment rule moved AP by 0.8 to 0.9 in both columns; box against point changed it by at most 0.1.", "Correct. Hence the conclusion that the essential difference is how positives and negatives are defined."],
      ["Both mattered about equally, 0.4 AP each.", "No: one factor was flat."],
      ["Neither mattered; GroupNorm explained the gap.", "GroupNorm was one of the general improvements added first (32.5 → 33.4); after all of them, a 0.8 gap remained, and it was the assignment."]
    ], correct: [1],
    explain: "<p>Table 2 of the paper: IoU rule 37.0 (box) / 36.9 (point); spatial and scale rule 37.8 / 37.8.</p>" },
  { id: "thr", type: "numeric", diff: 2,
    stem: "<p>ATSS candidates for one object have IoUs 0.6, 0.5, 0.4, 0.3 and 0.2. Using the population standard deviation, what is the threshold? Three decimals.</p>",
    answer: 0.541, tol: 0.003, unit: "",
    mistakes: { 0.4: "That is the mean only; add the standard deviation.", 0.558: "That uses the sample (n − 1) standard deviation, as the reference code does; the question asks for the population one.", 0.42: "That adds the variance (0.02); take its square root, 0.141." },
    explain: "<p>Mean 0.4; variance (0.04 + 0.01 + 0 + 0.01 + 0.04)/5 = 0.02; standard deviation 0.141; threshold 0.541. Only the 0.6 candidate passes.</p>" },
  { id: "nms", type: "single", diff: 2,
    stem: "<p>Why can CenterNet decode with a 3 × 3 max-pool instead of NMS?</p>",
    options: [
      ["Because it uses soft-NMS inside the max-pool.", "There is no NMS of any kind; CornerNet used soft-NMS, CenterNet does not."],
      ["Each object has exactly one positive (its center cell) and a smooth Gaussian target, so a trained heatmap has one local maximum per object; keeping cells that are at least as high as their 8 neighbours keeps one cell per object.", "Correct. Adding NMS anyway changed DLA-34 (flip) from 39.2 to 39.7 AP and Hourglass-104 not at all."],
      ["Because bipartite matching removes duplicates during training.", "That is DETR (lesson 6.10)."],
      ["Because the max-pool computes IoU between neighbouring boxes.", "It compares heatmap values, never boxes."]
    ], correct: [1],
    explain: "<p>The max-pool acts like NMS with a fixed 1-cell radius on the map; it can merge two objects whose peaks are adjacent, which NMS by IoU would keep apart.</p>" },
  { id: "corner", type: "multi", diff: 2,
    stem: "<p>Which are part of CornerNet? Select all that apply.</p>",
    options: [
      ["Heatmaps for top-left and bottom-right corners, per class", "Correct."],
      ["A 1-dimensional embedding per corner, with pull and push losses to group corners of one object", "Correct; pairs whose embeddings differ by more than 0.5 are rejected."],
      ["Corner pooling: maxima over the features to the right and below a location, added", "Correct: a corner usually lies outside the object, so its evidence is along the edges. It raised AP from 36.5 to 38.4."],
      ["Anchors at three aspect ratios", "CornerNet is anchor-free; its authors criticized the 100,000+ anchors of RetinaNet."],
      ["A centerness branch multiplied into the score", "That is FCOS."]
    ], correct: [0, 1, 2],
    explain: "<p>Offsets recover the rounding error of each corner at stride 4, and a Gaussian with radius set for IoU 0.3 reduces the penalty near true corners.</p>" },
  { id: "dynk", type: "numeric", diff: 2,
    stem: "<p>In SimOTA, an object's 10 highest IoUs with candidate predictions are 0.90, 0.85, 0.80, 0.70, 0.60, 0.50, 0.30, 0.20, 0.10 and 0.08. How many positives does it get?</p>",
    answer: 5, tol: 0.1, unit: "",
    mistakes: { 10: "k is not the number of IoUs considered; it is the floor of their sum.", 6: "Round down: the sum is 5.03.", 1: "The floor of 1 applies only when the sum is below 1." },
    explain: "<p>Sum 5.03, floor 5. The object takes its 5 lowest-cost candidates (unless some are taken by another object at lower cost).</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>An FCOS reimplementation trains, but its boxes are systematically shifted up and to the left by about half a stride. What is the likely bug?</p><pre><code>def locations(h, w, stride):\n    xs = torch.arange(w) * stride\n    ys = torch.arange(h) * stride\n    y, x = torch.meshgrid(ys, xs, indexing=\"ij\")\n    return torch.stack([x.flatten(), y.flatten()], 1)</code></pre>",
    options: [
      ["meshgrid must use indexing='xy'.", "With 'ij' and the arguments (ys, xs), the order is consistent."],
      ["Locations should be at ⌊s/2⌋ + j·s, near the centers of their receptive fields, not at j·s; targets computed from the cell corner are offset by half a stride from where the features look.", "Correct: add stride // 2."],
      ["stride must be a float.", "Integer multiplication is exact here; not the cause."],
      ["Locations should be normalized to [0, 1].", "FCOS works in pixels, with a learned scale per level."]
    ], correct: [1],
    explain: "<p>FCOS maps location (i, j) to (⌊s/2⌋ + js, ⌊s/2⌋ + is). YOLOX's code does the same with (x + 0.5) · stride.</p>" },
  { id: "tal", type: "single", diff: 3,
    stem: "<p>With TOOD's task-alignment metric t = s · u⁶, two candidates for one object: A has class score 0.8 and IoU 0.6; B has score 0.4 and IoU 0.75. Which ranks higher, and what is A's normalized soft target if B is the best-aligned positive and 0.75 the best IoU?</p>",
    options: [
      ["A ranks higher (twice the score); its target is 1.", "t_A = 0.8 · 0.6⁶ = 0.037, t_B = 0.4 · 0.75⁶ = 0.071: B wins. Targets are soft, not 1."],
      ["B ranks higher; A's target is about 0.39.", "Correct: t̂_A = 0.037 · 0.75 / 0.071 ≈ 0.39, and B's target is 0.75."],
      ["They tie, because 0.8 · 0.6 = 0.48 and 0.4 · 0.75 = 0.30 are close.", "β = 6 raises the IoU to the sixth power; the products are 0.037 and 0.071."],
      ["B ranks higher; A's target is 0.6, its own IoU.", "The target is t rescaled so the best positive's target equals the best IoU, not each candidate's IoU."]
    ], correct: [1],
    explain: "<p>With β = 6 the metric ranks mainly by IoU: a 1% higher IoU is worth a 6% higher score. The soft targets teach the classifier to score by localization quality.</p>" },
  { id: "rad", type: "single", diff: 3,
    stem: "<p>CenterNet's code computes the Gaussian radius with a function labelled min_overlap = 0.7. For a 40 × 24-cell box it returns 8.24 (radius 8). What is true?</p>",
    options: [
      ["A center displaced by 8 cells still gives a box with IoU ≥ 0.7.", "Displaced by 8 cells in x and y, the box has IoU (32 · 16)/(2 · 960 − 512) = 0.36."],
      ["The formula's three quadratics are solved with the wrong root or divisor; the result is 4t times the correct third root (2.94), and the smallest correct root is 2.44. The model was trained, and published, with the wider Gaussian.", "Correct. CornerNet's current code has the correct roots; CenterNet's copy does not."],
      ["The radius is in pixels, so 8 pixels is 2 cells.", "The function is called with the box size in output cells."],
      ["The bug makes CenterNet's published numbers invalid.", "The radius is a softness hyperparameter; the reported results were obtained with it. Changing it changes training, not validity."]
    ], correct: [1],
    explain: "<p>Treat \"min IoU 0.7\" in that code as a label. When porting or reimplementing, keep the original function to reproduce results, and know that a corrected one gives narrower Gaussians.</p>" },
  { id: "dyn", type: "multi", diff: 3,
    stem: "<p>Which statements about dynamic assignment (OTA, SimOTA, TAL) are true? Select all that apply.</p>",
    options: [
      ["Labels depend on the network's current predictions, so they change during training.", "Correct: that is what \"dynamic\" means."],
      ["SimOTA gives each object k = max(1, ⌊sum of its top-10 IoUs⌋) positives, so k is small early in training and grows as boxes improve.", "Correct."],
      ["TAL picks a fixed number of positives per object (13 in TOOD), but implementations only consider locations inside the box, so a tiny object may get just one.", "Correct; the current Ultralytics code enlarges tiny boxes for this test."],
      ["Dynamic assigners need no geometric prior, because predictions alone decide.", "All of them keep one: OTA's center prior, SimOTA's box-and-center region, TAL's inside-box test; reference configs also warm up with ATSS."],
      ["Dynamic assignment adds inference cost.", "It runs only in training. YOLOX's assignment steps added 4.4 AP at the same latency."]
    ], correct: [0, 1, 2],
    explain: "<p>OTA solves the joint transport problem with Sinkhorn iterations (under 20% extra training time); SimOTA replaces it with a greedy top-k; TAL ranks by s^α u^β.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cnet", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how CenterNet detects objects, from the training target to the final boxes. Why does it not need NMS, and where does that break?",
    model: `<ul>
<li><b>Output:</b> a stride-4 map (128 × 128 for 512 × 512 input) with one heatmap channel per class, 2 offset and 2 size channels (84 for COCO).</li>
<li><b>Target:</b> center cell ⌊p/4⌋ of each object; a Gaussian around it on its class channel, σ = (2r + 1)/6 with r from a minimum-IoU rule; overlapping Gaussians combined by max.</li>
<li><b>Loss:</b> penalty-reduced focal loss, (1 − Ŷ)² log Ŷ at centers, (1 − Y)⁴ Ŷ² log(1 − Ŷ) elsewhere, divided by the number of objects; L1 on size (× 0.1) and offset (× 1) at centers only.</li>
<li><b>Decoding:</b> keep cells at least as high as their 8 neighbours (3 × 3 max-pool), top 100, read size and offset there.</li>
<li><b>Why no NMS:</b> one positive per object and a smooth target give one local maximum per object; the max-pool keeps it. Adding NMS changed little (DLA-34 flip 39.2 → 39.7, Hourglass-104 unchanged).</li>
<li><b>Where it breaks:</b> same-class centers in one cell collide (614 pairs in 860,001 COCO objects); adjacent peaks are suppressed or swallowed by a wide Gaussian; crowds of small objects suffer; only one location regresses each box.</li>
</ul>`,
    must: ["Heatmap target with Gaussian and center cell", "Size and offset heads", "Max-pool decoding and why it replaces NMS"],
    nice: ["Penalty-reduced focal loss with α = 2, β = 4", "Collision statistics"],
    senior: ["The max-pool as a 1-cell-radius NMS in map space", "The radius-formula quirk and its effect"],
    flags: ["Says CenterNet uses anchors at the center", "Says it needs NMS to remove duplicates"],
    follow: ["How would you adapt it to tightly packed cells?", "Why is the size loss weighted 0.1?", "How does CenterPoint extend this to LiDAR?"] },
  { id: "atssm", code: "M", label: "Derivation", diff: 3,
    prompt: "Walk through ATSS's assignment rule and argue why mean plus standard deviation of the candidate IoUs is a sensible threshold. Give a numeric example where a fixed 0.5 threshold fails.",
    model: `<p><b>Rule:</b> for each object, on each of L levels take the k = 9 anchors nearest its center (45 candidates for P3–P7); compute their IoUs; t = mean + std; positives: IoU ≥ t and anchor center inside the box; an anchor claimed twice goes to the higher IoU.</p>
<ul>
<li><b>Mean:</b> how well anchors can fit this object at all. Small or thin objects have low IoUs everywhere → low threshold → they still get positives. Large square objects → high threshold → only good anchors.</li>
<li><b>Std:</b> how much one level stands out. If one level fits much better (e.g. 9 candidates at 0.6, 36 at 0.1: mean 0.2, std 0.2, t 0.4), only that level passes: automatic level selection.</li>
<li><b>Count:</b> under a normal approximation the top ~16% pass; the paper reports about 0.2·kL ≈ 9 positives per object regardless of size.</li>
</ul>
<p><b>Example:</b> a small object with IoUs 0.30, 0.25, 0.20, 0.10, 0.05: mean 0.18, population std 0.093, t = 0.273 → the 0.30 candidate is positive. A fixed 0.5 gives none (like the 16 × 12 bird, best anchor IoU 0.19).</p>
<p><b>Evidence:</b> 39.3 AP with RetinaNet (#A = 1) vs 37.0; insensitive to k (38.0 at 3, 39.3 at 9, 38.9 at 19); 1 or 9 anchors per location give the same AP.</p>`,
    must: ["The four steps", "Interpretation of mean and std", "A worked numeric example"],
    nice: ["Level selection through the std", "Insensitivity to k"],
    senior: ["Why the center-inside constraint is needed for low thresholds", "What ATSS still cannot see (prediction quality) and how dynamic assignment addresses it"],
    flags: ["Says ATSS learns the threshold", "Forgets the per-level candidate selection"],
    follow: ["Sample or population std, and does it matter?", "What happens for a 1:10 text line?", "Why does the number of anchors per location stop mattering?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare four ways to choose positives: RetinaNet's IoU thresholds, FCOS's spatial and scale rule, ATSS, and dynamic assignment (SimOTA or TAL). For each: what decides, how many positives an object gets, and when it fails.",
    model: `<ul>
<li><b>RetinaNet:</b> IoU with 9 anchors per location, ≥ 0.5 positive, &lt; 0.4 negative, fixed before training. Positives grow with object area and fit to anchor shapes; tiny or thin objects get none unless a best-match rule forces low-quality ones.</li>
<li><b>FCOS:</b> location inside the box, level by max(l, t, r, b) range, smallest box on overlap; center sampling (1.5 strides) in the journal version. Positives grow with area; ambiguity in overlaps of similar-sized objects (crowds).</li>
<li><b>ATSS:</b> per-object threshold mean + std of 45 nearest candidates' IoUs, center inside. About 9 positives per object regardless of size; still IoU with a fixed anchor, still fixed before training.</li>
<li><b>SimOTA:</b> cost = cls + 3·(−log IoU) from current predictions, inside a center region; k = ⌊Σ top-10 IoUs⌋ ≥ 1; grows with training and object quality; small objects may take penalized locations.</li>
<li><b>TAL:</b> t = s^α u^β inside the box, top 13 (TOOD) or 10 (YOLOv8); soft targets t̂; needs warm-up because early t is noise.</li>
</ul>
<p><b>Evidence:</b> ATSS: assignment explains the 0.8 AP RetinaNet–FCOS gap. TOOD: IoU 36.5, ATSS 39.2, TAL 40.3. PP-YOLOE: ATSS 43.1, SimOTA 44.3, TAL 45.2. YOLOv6-N: 32.5, 34.5, 35.0.</p>`,
    must: ["What decides positives in each", "Fixed vs dynamic", "A failure mode for each"],
    nice: ["Positives per object as a function of size", "Reported comparisons"],
    senior: ["Geometric priors remain in all dynamic assigners", "Choice depends on data (crowds, tiny, aspect ratio)"],
    flags: ["Treats anchor-free as the cause of the gains", "Thinks dynamic assignment changes inference"],
    follow: ["Which would you pick for a crowded retail dataset, and why?", "How do you know your assigner is starving small objects?", "Where does one-to-one matching fit?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You fine-tune a YOLOv8-style detector (task-aligned assignment) on aerial images where vehicles are 8 to 20 pixels long. Large vehicles are detected well, but recall on small ones is poor and training curves look normal. Diagnose and propose fixes.",
    model: `<ul>
<li><b>Count positives per object</b> by size. With TAL, candidates are locations inside the box; at stride 8 a 10 × 6-pixel car contains at most one location, often none. Objects with zero positives are pure background in the loss. (The current Ultralytics code enlarges tiny boxes to the middle stride for this test; check the version you use.)</li>
<li><b>Check the IoUs:</b> u is CIoU with β = 6; for tiny boxes small pixel errors give low IoU, so t is tiny and their soft targets low: the classifier learns low scores for them, and they fall below the confidence threshold.</li>
<li><b>Resolution first:</b> raise input size or tile the images (lesson 6.6), or add a P2 (stride 4) level, so small objects contain several locations.</li>
<li><b>Assignment:</b> enlarge tiny boxes for the inside test, use a center region of fixed radius instead, raise m or try ATSS-style adaptive thresholds for small objects.</li>
<li><b>Evaluate properly:</b> recall by size bin, the confidence threshold per size, and NMS thresholds for dense parking lots.</li>
</ul>`,
    must: ["Positives per object by size", "Inside-box candidate limit at stride 8", "Resolution or finer level as the main fix"],
    nice: ["Low IoU → low soft targets → low scores", "Tiny-box enlargement in the inside test"],
    senior: ["Measure before changing architecture", "Size-dependent thresholds and evaluation"],
    flags: ["Only proposes a bigger backbone", "Lowers the confidence threshold without diagnosis"],
    follow: ["How would SimOTA behave on the same data?", "What does tiling cost at inference?", "How would you verify the fix helped small objects only?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss the ATSS paper: what question it asked, how it controlled the comparison, what it found, what it proposed, and how later work built on it.",
    model: `<ul>
<li><b>Question:</b> FCOS (anchor-free) beat RetinaNet; is it because of anchors or something else?</li>
<li><b>Control:</b> RetinaNet with one square anchor per location (same number of predictions); add FCOS's general improvements one by one (GN, GIoU, center-inside positives, centerness, per-level scalar): 32.5 → 37.0 vs FCOS 37.8.</li>
<li><b>Finding:</b> 2 × 2 table, assignment (IoU vs spatial-scale) × regression origin (box vs point): assignment moves AP 0.8–0.9, origin ≤ 0.1. The essential difference is the definition of positives and negatives.</li>
<li><b>Proposal:</b> adaptive threshold mean + std over 9 nearest anchors per level, center inside; 39.3 AP, insensitive to k, number of anchors irrelevant; 43.6 test-dev with R101.</li>
<li><b>Limits:</b> still IoU with a fixed anchor, labels fixed before training; centerness kept as a quality branch.</li>
<li><b>Afterwards:</b> OTA, SimOTA and TAL use predictions to assign; PP-YOLOE and TOOD use ATSS as warm-up; YOLOv6 compared ATSS, SimOTA and TAL directly.</li>
</ul>`,
    must: ["The controlled comparison", "The 2 × 2 finding", "The ATSS rule"],
    nice: ["The cumulative table numbers", "Insensitivity to k and #anchors"],
    senior: ["Lesson for comparing detectors in general", "How dynamic assignment answers ATSS's remaining limitations"],
    flags: ["Says ATSS proved anchors are harmful", "Cannot say what was held fixed"],
    follow: ["Which improvement gave RetinaNet the most AP?", "Would the conclusion hold with 9 anchors per location?", "How would you run the same kind of ablation for a new head?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l08",
  setup() {
    Hm.init(); Ct.init(); As.init(); Dyn.init();
    Course.onTheme(() => { Hm.render(); Ct.render(); As.render(); Dyn.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
