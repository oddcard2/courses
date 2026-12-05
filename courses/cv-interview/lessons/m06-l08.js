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
  let method = 0, level = 0, focus = 4;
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
    const Y = v => y1 - v * (y1 - y0);
    const sorted = st.cand.slice().sort((a, b) => a.l - b.l || b.v - a.v);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(2)); });
    sorted.forEach((c, i) => {
      const pos = c.v >= st.t && c.inside;
      svgEl("rect", { x: x0 + i * bw + 1, y: Y(c.v), width: Math.max(1, bw - 2), height: Math.max(0.5, y1 - Y(c.v)), fill: pos ? col(g) : css("--muted"), "fill-opacity": pos ? 1 : (c.inside ? 0.55 : 0.25) }, svg);
    });
    LEVELS.forEach((l, i) => txt(svg, { x: x0 + (i * 9 + 4.5) * bw, y: y1 + 16, "text-anchor": "middle", class: "rs-n" }, "P" + l));
    const line = (v, lab, c, dash) => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: c, "stroke-width": 1.6, "stroke-dasharray": dash }, svg); txt(svg, { x: x1, y: Y(v) - 4, "text-anchor": "end", class: "rs-n", style: `fill:${c}` }, lab); };
    line(st.m, `mean ${st.m.toFixed(3)}`, css("--ink"), "2 3");
    line(st.t, `threshold mean + std = ${st.t.toFixed(3)}`, css("--hot"), "6 3");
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

const CARDS = [], QS = [], OES = []; /*@@DATA@@*/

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
