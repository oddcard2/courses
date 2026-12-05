/* Lesson 6.4 · Learning the proposals: Faster R-CNN, R-FCN, Cascade R-CNN */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }
const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
function iou(a, b) { const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); const u = area(a) + area(b) - i; return u > 0 ? i / u : 0; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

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

/* ================= anchor coverage map ================= */
const Cov = (function () {
  const SETS = [{ s: [128, 256, 512], r: [0.5, 1, 2] }, { s: [32, 64, 128, 256, 512], r: [0.5, 1, 2] }, { s: [128, 256, 512], r: [1] }];
  const NS = 21, NR = 17, OFF = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5];
  const sizeOf = (i) => Math.pow(2, 4 + i / 4), ratioOf = (j) => Math.pow(2, (j - 8) / 4);
  let set = 0, off = 1, grid = null, gridSet = -1;
  /* IoU of two boxes with centers dx, dy apart */
  function iouC(w1, h1, w2, h2, dx, dy) {
    const ox = Math.max(0, Math.min(w1 / 2, dx + w2 / 2) - Math.max(-w1 / 2, dx - w2 / 2));
    const oy = Math.max(0, Math.min(h1 / 2, dy + h2 / 2) - Math.max(-h1 / 2, dy - h2 / 2));
    const i = ox * oy; return i / (w1 * h1 + w2 * h2 - i);
  }
  function anchors() { const A = []; SETS[set].s.forEach(S => SETS[set].r.forEach(r => A.push([S / Math.sqrt(r), S * Math.sqrt(r), S, r]))); return A; }
  function compute() {
    const A = anchors(); grid = [];
    for (let j = 0; j < NR; j++) for (let i = 0; i < NS; i++) {
      const s = sizeOf(i), r = ratioOf(j), w = s / Math.sqrt(r), h = s * Math.sqrt(r);
      let b0 = 0, ba = null, mean = 0, worst = 0;
      A.forEach(a => { const v = iouC(w, h, a[0], a[1], 0, 0); if (v > b0) { b0 = v; ba = a; } worst = Math.max(worst, iouC(w, h, a[0], a[1], 8, 8)); });
      for (const dx of OFF) for (const dy of OFF) { let m = 0; for (const a of A) m = Math.max(m, iouC(w, h, a[0], a[1], dx, dy)); mean += m; }
      grid.push({ w, h, v: [b0, mean / 64, worst], a: ba });
    }
    gridSet = set;
  }
  const ratioLabel = (r) => r >= 1 ? (Math.abs(r - Math.round(r)) < 1e-9 ? Math.round(r) + ":1" : r.toFixed(2)) + " (tall)" : (Math.abs(1 / r - Math.round(1 / r)) < 1e-9 ? "1:" + Math.round(1 / r) : r.toFixed(2)) + " (wide)";
  function render() {
    if (gridSet !== set) compute();
    const T = +$("#d64CovT").value, si = +$("#d64CovS").value, rj = +$("#d64CovR").value;
    $("#d64CovTo").textContent = T.toFixed(2);
    $("#d64CovSo").textContent = Math.round(sizeOf(si)) + " px";
    $("#d64CovRo").textContent = Math.abs(ratioOf(rj) - 1) < 1e-9 ? "1:1" : ratioLabel(ratioOf(rj)).replace(" (tall)", " tall").replace(" (wide)", " wide");
    const svg = $("#d64CovSvg"); svg.innerHTML = "";
    const x0 = 78, y0 = 34, cw = 26, ch = 15, lo = rgbOf("--sunk"), hi = rgbOf("--accent");
    const val = (i, j) => grid[j * NS + i].v[off] - 1e-9; /* ties at the threshold count as not above, in every browser */
    const yOf = (j) => y0 + (NR - 1 - j) * ch;
    let n = 0;
    for (let j = 0; j < NR; j++) for (let i = 0; i < NS; i++) {
      const v = val(i, j); if (v > T) n++;
      const r = svgEl("rect", { x: x0 + i * cw, y: yOf(j), width: cw, height: ch, fill: mix(lo, hi, Math.min(1, v)), style: "cursor:pointer" }, svg);
      r.addEventListener("click", () => { $("#d64CovS").value = i; $("#d64CovR").value = j; render(); });
    }
    /* outline the region above the threshold */
    const ink = css("--ink"), edges = [];
    for (let j = 0; j < NR; j++) for (let i = 0; i < NS; i++) {
      if (!(val(i, j) > T)) continue;
      const X = x0 + i * cw, Y = yOf(j);
      if (i === 0 || !(val(i - 1, j) > T)) edges.push(`M${X} ${Y}v${ch}`);
      if (i === NS - 1 || !(val(i + 1, j) > T)) edges.push(`M${X + cw} ${Y}v${ch}`);
      if (j === NR - 1 || !(val(i, j + 1) > T)) edges.push(`M${X} ${Y}h${cw}`);
      if (j === 0 || !(val(i, j - 1) > T)) edges.push(`M${X} ${Y + ch}h${cw}`);
    }
    if (edges.length) svgEl("path", { d: edges.join(""), fill: "none", stroke: ink, "stroke-width": 2, "pointer-events": "none" }, svg);
    svgEl("rect", { x: x0 + si * cw + 1, y: yOf(rj) + 1, width: cw - 2, height: ch - 2, fill: "none", stroke: css("--hot"), "stroke-width": 2.5, "pointer-events": "none" }, svg);
    /* axes */
    [0, 4, 8, 12, 16, 20].forEach(i => txt(svg, { x: x0 + i * cw + cw / 2, y: y0 + NR * ch + 14, "text-anchor": "middle", class: "rs-n" }, String(Math.round(sizeOf(i)))));
    txt(svg, { x: x0 + NS * cw / 2, y: y0 + NR * ch + 30, "text-anchor": "middle", class: "rs-n" }, "object size √(w·h), pixels (log scale)");
    [[16, "4 tall"], [12, "2"], [8, "1"], [4, "1/2"], [0, "1/4 wide"]].forEach(([j, l]) => txt(svg, { x: x0 - 6, y: yOf(j) + ch / 2 + 4, "text-anchor": "end", class: "rs-n" }, l));
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "best IoU with any anchor · h/w on the left");
    /* colour legend */
    const lx = 430, lw = 160;
    for (let k = 0; k < 20; k++) svgEl("rect", { x: lx + k * lw / 20, y: 6, width: lw / 20 + 0.5, height: 10, fill: mix(lo, hi, k / 19) }, svg);
    txt(svg, { x: lx - 4, y: 15, "text-anchor": "end", class: "rs-n" }, "0");
    txt(svg, { x: lx + lw + 4, y: 15, class: "rs-n" }, "1");
    svgEl("path", { d: `M${lx + lw + 22} 5h14v12h-14z`, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    txt(svg, { x: lx + lw + 40, y: 15, class: "rs-n" }, "> " + T.toFixed(2));
    const c = grid[rj * NS + si];
    const aw = Math.round(c.a[0]), ah = Math.round(c.a[1]);
    $("#d64CovRes").innerHTML = resHTML([
      ["Shapes above the threshold", `${n} of ${NS * NR}`, `${(100 * n / (NS * NR)).toFixed(1)}% · ${["object on an anchor center", "center averaged over the cell", "object 8 px off in x and y"][off]}`],
      ["Selected object", `${Math.round(c.w)} × ${Math.round(c.h)} px`, `size ${Math.round(sizeOf(si))}, h/w ${ratioOf(rj).toFixed(2)}`],
      ["Best anchor (centered)", `${aw} × ${ah}`, `scale ${c.a[2]}, h/w ${c.a[3]}`],
      ["Best IoU: on center / average / worst", `${c.v[0].toFixed(2)} / ${c.v[1].toFixed(2)} / ${c.v[2].toFixed(2)}`, c.v[off] - 1e-9 > T ? "can get a positive anchor above the threshold" : "only the best-match rule gives it a positive"]
    ]);
  }
  function init() {
    if (!$("#d64Cov")) return;
    segInit("d64CovSet", set, v => { set = v; render(); });
    segInit("d64CovOff", off, v => { off = v; render(); });
    ["d64CovT", "d64CovS", "d64CovR"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render: () => { if ($("#d64Cov")) render(); } };
})();

/* ================= anchors and their labels ================= */
const Anc = (function () {
  const IW = 640, IH = 384, S = 16, OX = 20, OY = 8, FW = IW / S, FH = IH / S, RATIOS = [0.5, 1, 2];
  const SCALES = [[128, 256, 512], [32, 64, 128, 256, 512]];
  const GT = [[60, 250, 96, 300], [180, 60, 300, 150], [400, 80, 465, 290], [90, 170, 430, 370]];
  const NAMES = ["small, 36 × 50", "medium, 120 × 90", "tall, 65 × 210", "large, 340 × 200"];
  let sc = 0;
  function anchorsAt(i, j, scales) {
    const cx = (i + 0.5) * S, cy = (j + 0.5) * S, out = [];
    scales.forEach(s => RATIOS.forEach(r => { const w = s / Math.sqrt(r), h = s * Math.sqrt(r); out.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]); }));
    return out;
  }
  function render() {
    const pT = +$("#d64AnP").value, nT = +$("#d64AnN").value, best = $("#d64AnB").checked, ignX = $("#d64AnX").checked;
    const ci = +$("#d64AnC").value, rj = +$("#d64AnR").value;
    $("#d64AnPo").textContent = pT.toFixed(2); $("#d64AnNo").textContent = nT.toFixed(2);
    $("#d64AnCo").textContent = ci; $("#d64AnRo").textContent = rj;
    const scales = SCALES[sc], A = [];
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) anchorsAt(i, j, scales).forEach(b => A.push(b));
    const inside = A.map(b => b[0] >= 0 && b[1] >= 0 && b[2] <= IW && b[3] <= IH);
    const used = A.map((b, k) => !ignX || inside[k]);
    const ious = A.map((b, k) => used[k] ? GT.map(g => iou(b, g)) : null);
    const gtBest = GT.map((_, g) => { let m = 0; ious.forEach(v => { if (v && v[g] > m) m = v[g]; }); return m; });
    let pos = 0, neg = 0, ign = 0; const posIdx = [], perObj = GT.map(() => 0);
    ious.forEach((v, k) => {
      if (!v) return;
      const mx = Math.max(...v);
      let owner = -1;
      if (mx > pT) owner = v.indexOf(mx);
      else if (best) owner = v.findIndex((x, g) => x > 0 && Math.abs(x - gtBest[g]) < 1e-9);
      if (owner >= 0) { pos++; posIdx.push(k); perObj[owner]++; } else if (mx < nT) neg++; else ign++;
    });
    const svg = $("#d64AncSvg"); svg.innerHTML = "";
    const bg = svgEl("rect", { x: OX, y: OY, width: IW, height: IH, fill: css("--sunk"), stroke: css("--line"), style: "cursor:crosshair" }, svg);
    bg.addEventListener("pointerdown", e => { const p = svgPt(svg, e); $("#d64AnC").value = Math.max(0, Math.min(FW - 1, Math.floor((p.x - OX) / S))); $("#d64AnR").value = Math.max(0, Math.min(FH - 1, Math.floor((p.y - OY) / S))); render(); });
    const clip = svgEl("clipPath", { id: "d64AncClip" }, svg); svgEl("rect", { x: 0, y: 0, width: 680, height: 400 }, clip);
    const g = svgEl("g", { "clip-path": "url(#d64AncClip)", "pointer-events": "none" }, svg);
    anchorsAt(ci, rj, scales).forEach(b => svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--muted"), "stroke-width": 1 }, g));
    posIdx.forEach(k => { const b = A[k]; svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--good"), "stroke-width": 1.4, "stroke-opacity": 0.7 }, g); });
    GT.forEach((b, i) => {
      svgEl("rect", { x: OX + b[0], y: OY + b[1], width: b[2] - b[0], height: b[3] - b[1], fill: "none", stroke: css("--accent"), "stroke-width": 2.5, "stroke-dasharray": "7 4", "pointer-events": "none" }, svg);
      txt(svg, { x: OX + b[0] + 4, y: OY + b[1] + 15, class: "rs-t", style: `fill:${css("--accent")};font-size:14px`, "pointer-events": "none" }, String(i + 1));
    });
    svgEl("circle", { cx: OX + (ci + 0.5) * S, cy: OY + (rj + 0.5) * S, r: 4.5, fill: css("--hot"), "pointer-events": "none" }, svg);
    const npos = Math.min(pos, 128), nUsed = used.filter(x => x).length;
    $("#d64AncRes").innerHTML = resHTML([
      ["Anchors in the loss", comma(nUsed), `of ${comma(A.length)} (${FW} × ${FH} positions × ${scales.length * 3}) · ${comma(inside.filter(x => x).length)} inside the image`],
      ["Positive / negative / ignored", `${pos} / ${comma(neg)} / ${ign}`, "among the anchors in the loss"],
      ["Sampled for one step", `${npos} + ${Math.min(256 - npos, neg)}`, "positives + negatives: 256 in total, at most 128 positive"]
    ].concat(GT.map((_, i) => [`Object ${i + 1}: ${NAMES[i]}`, `IoU ${gtBest[i].toFixed(2)} · ${perObj[i]} pos.`, gtBest[i] > pT ? "best anchor above the positive threshold" : (best ? "below the threshold: positives only from the best-match rule" : "below the threshold: no positive anchor at all")])));
  }
  function init() {
    if (!$("#d64Anc")) return;
    segInit("d64AnS", sc, v => { sc = v; render(); });
    ["d64AnP", "d64AnN", "d64AnC", "d64AnR"].forEach(id => $("#" + id).addEventListener("input", render));
    ["d64AnB", "d64AnX"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render: () => { if ($("#d64Anc")) render(); } };
})();

/* ================= R-FCN position-sensitive pooling ================= */
const Ps = (function () {
  const GW = 24, GH = 16, OBJ = [9, 3, 15, 13], K = 3;
  let k = 3, M = null, SH = null;
  function maps() {
    const ow = OBJ[2] - OBJ[0], oh = OBJ[3] - OBJ[1]; M = [];
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      const px = OBJ[0] + (j + 0.5) * ow / K, py = OBJ[1] + (i + 0.5) * oh / K, sx = ow / K * 0.55, sy = oh / K * 0.55, m = new Float64Array(GW * GH);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const dx = (x + 0.5 - px) / sx, dy = (y + 0.5 - py) / sy; m[y * GW + x] = Math.exp(-0.5 * (dx * dx + dy * dy)); }
      M.push(m);
    }
    SH = new Float64Array(GW * GH); M.forEach(m => m.forEach((v, q) => { SH[q] = Math.max(SH[q], v); }));
  }
  function poolRect(m, x0, y0, x1, y1) {
    let s = 0;
    for (let y = Math.floor(y0); y < Math.ceil(y1); y++) for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      if (x < 0 || y < 0 || x >= GW || y >= GH) continue;
      s += Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0)) * Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0)) * m[y * GW + x];
    }
    return s / ((x1 - x0) * (y1 - y0));
  }
  function score(roi, shared) {
    const bw = (roi[2] - roi[0]) / K, bh = (roi[3] - roi[1]) / K, r = [];
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) r.push(poolRect(shared ? SH : M[i * K + j], roi[0] + j * bw, roi[1] + i * bh, roi[0] + (j + 1) * bw, roi[1] + (i + 1) * bh));
    return { r, s: r.reduce((a, b) => a + b, 0) / r.length };
  }
  const roiOf = (dx, dy, sc) => { const cx = (OBJ[0] + OBJ[2]) / 2 + dx, cy = (OBJ[1] + OBJ[3]) / 2 + dy, w = (OBJ[2] - OBJ[0]) * sc, h = (OBJ[3] - OBJ[1]) * sc; return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; };
  function render() {
    if (!M) maps();
    const dx = +$("#d64PsX").value, dy = +$("#d64PsY").value, sc = +$("#d64PsS").value;
    $("#d64PsXo").textContent = dx; $("#d64PsYo").textContent = dy; $("#d64PsSo").textContent = sc.toFixed(2);
    const roi = roiOf(dx, dy, sc), ps = score(roi, false), one = score(roi, true), cur = k === 3 ? ps : one;
    const svg = $("#d64PsSvg"); svg.innerHTML = "";
    const lo = rgbOf("--sunk"), hi = rgbOf("--accent"), hot = css("--hot"), ink = css("--ink"), line = css("--line");
    /* big grid */
    const C = 13, gx = 10, gy = 28;
    txt(svg, { x: gx, y: 16, class: "rs-t" }, k === 3 ? "RoI bins, coloured by what each pools" : "RoI, one map for the whole box");
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) svgEl("rect", { x: gx + x * C, y: gy + y * C, width: C, height: C, fill: mix(lo, hi, 0.35 * SH[y * GW + x]) }, svg);
    svgEl("rect", { x: gx, y: gy, width: GW * C, height: GH * C, fill: "none", stroke: line }, svg);
    const bw = (roi[2] - roi[0]) / K, bh = (roi[3] - roi[1]) / K;
    if (k === 3) for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      const v = ps.r[i * K + j];
      svgEl("rect", { x: gx + (roi[0] + j * bw) * C, y: gy + (roi[1] + i * bh) * C, width: bw * C, height: bh * C, fill: hot, "fill-opacity": 0.08 + 0.62 * v, stroke: ink, "stroke-width": 0.6 }, svg);
      txt(svg, { x: gx + (roi[0] + (j + 0.5) * bw) * C, y: gy + (roi[1] + (i + 0.5) * bh) * C + 4, "text-anchor": "middle", class: "rs-n", style: `fill:${ink}` }, v.toFixed(2).replace(/^0/, ""));
    } else svgEl("rect", { x: gx + roi[0] * C, y: gy + roi[1] * C, width: (roi[2] - roi[0]) * C, height: (roi[3] - roi[1]) * C, fill: hot, "fill-opacity": 0.08 + 0.62 * one.s }, svg);
    svgEl("rect", { x: gx + roi[0] * C, y: gy + roi[1] * C, width: (roi[2] - roi[0]) * C, height: (roi[3] - roi[1]) * C, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    svgEl("rect", { x: gx + OBJ[0] * C, y: gy + OBJ[1] * C, width: (OBJ[2] - OBJ[0]) * C, height: (OBJ[3] - OBJ[1]) * C, fill: "none", stroke: css("--accent"), "stroke-width": 2, "stroke-dasharray": "6 3" }, svg);
    /* nine part maps */
    const c = 4, tw = GW * c, th = GH * c, tx0 = 346, ty0 = 28, gap = 11;
    txt(svg, { x: tx0, y: 16, class: "rs-t" }, k === 3 ? "part maps · outlined: the bin reading each" : "part maps · k = 1 reads their maximum");
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      const ox = tx0 + j * (tw + gap), oy = ty0 + i * (th + gap), m = M[i * K + j];
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) svgEl("rect", { x: ox + x * c, y: oy + y * c, width: c, height: c, fill: mix(lo, hi, m[y * GW + x]) }, svg);
      svgEl("rect", { x: ox, y: oy, width: tw, height: th, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: ox + roi[0] * c, y: oy + roi[1] * c, width: (roi[2] - roi[0]) * c, height: (roi[3] - roi[1]) * c, fill: "none", stroke: ink, "stroke-width": 0.8, "stroke-dasharray": "2 2" }, svg);
      if (k === 3) svgEl("rect", { x: ox + (roi[0] + j * bw) * c, y: oy + (roi[1] + i * bh) * c, width: bw * c, height: bh * c, fill: "none", stroke: hot, "stroke-width": 2 }, svg);
    }
    /* score against horizontal shift */
    const px0 = 54, px1 = 650, py0 = 290, py1 = 392, X = v => px0 + (v + 6) / 12 * (px1 - px0), Y = v => py1 - v * (py1 - py0);
    txt(svg, { x: 4, y: 272, class: "rs-t" }, "score against horizontal shift (cells)");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: px0, y1: Y(v), x2: px1, y2: Y(v), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: px0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    [-6, -4, -2, 0, 2, 4, 6].forEach(v => txt(svg, { x: X(v), y: py1 + 15, "text-anchor": "middle", class: "rs-n" }, String(v)));
    const curve = (shared) => { let d = ""; for (let v = -6; v <= 6.001; v += 0.25) d += (d ? "L" : "M") + X(v).toFixed(1) + " " + Y(score(roiOf(v, dy, sc), shared).s).toFixed(1); return d; };
    svgEl("path", { d: curve(false), fill: "none", stroke: css("--accent"), "stroke-width": k === 3 ? 2.6 : 1.4 }, svg);
    svgEl("path", { d: curve(true), fill: "none", stroke: hot, "stroke-width": k === 1 ? 2.6 : 1.4, "stroke-dasharray": "6 3" }, svg);
    svgEl("line", { x1: X(dx), y1: py0 - 4, x2: X(dx), y2: py1, stroke: ink, "stroke-width": 0.8 }, svg);
    svgEl("circle", { cx: X(dx), cy: Y(ps.s), r: 4, fill: css("--accent") }, svg);
    svgEl("circle", { cx: X(dx), cy: Y(one.s), r: 4, fill: hot }, svg);
    svgEl("line", { x1: 380, y1: 267, x2: 404, y2: 267, stroke: css("--accent"), "stroke-width": 2.6 }, svg);
    txt(svg, { x: 408, y: 271, class: "rs-n" }, "k = 3");
    svgEl("line", { x1: 470, y1: 267, x2: 494, y2: 267, stroke: hot, "stroke-width": 2.6, "stroke-dasharray": "6 3" }, svg);
    txt(svg, { x: 498, y: 271, class: "rs-n" }, "k = 1 (one map)");
    const iu = iou(roi, OBJ), agree = ps.r.filter(v => v > 0.5).length;
    $("#d64PsRes").innerHTML = resHTML([
      ["IoU of the RoI with the object", iu.toFixed(2), `shift (${dx}, ${dy}) cells, scale ${sc.toFixed(2)}`],
      ["Score, k = 3 (position-sensitive)", ps.s.toFixed(2), `${agree} of 9 bins above 0.5`],
      ["Score, k = 1 (one map)", one.s.toFixed(2), "average of the strongest part response over the RoI"],
      ["Shown", k === 3 ? "k = 3" : "k = 1", cur.s > 0.5 && iu < 0.5 ? "high score for a box below IoU 0.5: a false positive" : "the score tracks the box quality"]
    ]);
  }
  function init() {
    if (!$("#d64Ps")) return;
    segInit("d64PsK", k, v => { k = v; render(); });
    ["d64PsX", "d64PsY", "d64PsS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render: () => { if ($("#d64Ps")) render(); } };
})();

/* ================= cascade: proposal quality through stages (toy) ================= */
const Cas = (function () {
  const N = 2000, P = { w: 0.71, l: 0.086, m: 0.53, s: 0.134, c: 0.43, wd: 0.03, f: 0.45, n: 0.082 };
  const PAPER = [[16.7, 8.0, 2.9], [25.6, 21.7, 17.3], [28.0, 25.1, 21.7], null];
  const STAGES = (function () {
    const R = mulberry32(21), g = gaussFrom(R); let V = [];
    for (let i = 0; i < N; i++) { const x = R() < P.w ? -P.l * Math.log(1 - R() * (1 - Math.exp(-1 / P.l))) : P.m + P.s * g(); V.push(Math.max(0.01, Math.min(0.97, x))); }
    const out = [V];
    for (let k = 1; k <= 3; k++) {
      const R2 = mulberry32(100 + k), g2 = gaussFrom(R2);
      V = V.map(x => { const gate = 1 / (1 + Math.exp(-(x - P.c) / P.wd)); return Math.max(0.01, Math.min(0.99, x + gate * ((1 - x) * P.f + P.n * g2()))); });
      out.push(V);
    }
    return out;
  })();
  let s = 0;
  function render() {
    const V = STAGES[s], svg = $("#d64CasSvg"); svg.innerHTML = "";
    const x0 = 50, x1 = 660, y0 = 14, y1 = 190, bins = 20, h = new Array(bins).fill(0);
    V.forEach(v => { h[Math.min(bins - 1, Math.floor(v * bins))]++; });
    const mx = 600, X = v => x0 + v * (x1 - x0), Y = c => y1 - c / mx * (y1 - y0);
    [0, 200, 400, 600].forEach(c => { svgEl("line", { x1: x0, y1: Y(c), x2: x1, y2: Y(c), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(c) + 4, "text-anchor": "end", class: "rs-n" }, String(c)); });
    h.forEach((c, k) => {
      const cc = Math.min(mx, c);
      svgEl("rect", { x: X(k / bins) + 1, y: Y(cc), width: (x1 - x0) / bins - 2, height: y1 - Y(cc), fill: css(k / bins >= 0.5 ? "--accent" : "--muted"), "fill-opacity": 0.75 }, svg);
      if (c > mx) txt(svg, { x: X((k + 0.5) / bins), y: y0 + 10, "text-anchor": "middle", class: "rs-n" }, String(c));
    });
    [0.5, 0.6, 0.7].forEach(t => { svgEl("line", { x1: X(t), y1: y0 + 14, x2: X(t), y2: y1, stroke: css("--hot"), "stroke-dasharray": "4 3" }, svg); txt(svg, { x: X(t) + 3, y: y0 + 24, class: "rs-n", style: `fill:${css("--hot")}` }, t.toFixed(1)); });
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, v.toFixed(1)));
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end", class: "rs-n" }, "IoU with the nearest ground-truth box");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", class: "rs-n", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "boxes");
    const share = t => 100 * V.filter(v => v >= t).length / N;
    $("#d64CasRes").innerHTML = resHTML([0.5, 0.6, 0.7].map((t, q) => [`IoU ≥ ${t}`, share(t).toFixed(1) + "%", (PAPER[s] ? `paper, input to stage ${s + 1}: ${PAPER[s][q].toFixed(1)}%` : "not in the paper's figure") + ` · ${Math.round(share(t) * N / 100)} boxes`]));
  }
  function init() { if (!$("#d64Cas")) return; segInit("d64CasS", s, v => { s = v; render(); }); render(); }
  return { init, render: () => { if ($("#d64Cas")) render(); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why learn proposals?", "Selective search: about 2 s per image on a CPU (1,510 ms of the 1,830 ms pipeline), not trainable, shares nothing. RPN: about 10 ms on shared features, trained on the data."],
  ["MultiBox", "K class-agnostic boxes + sigmoid confidences from one network; each GT matched to one output (bipartite); loss α·L2 + log loss, α = 0.3; k-means priors, about 150 → 800. Not translation-invariant: 6.1 M output weights."],
  ["RPN head", "3×3 conv (512 for VGG-16, 256 for ZF) + ReLU, then 1×1 convs: 2k scores (2-class softmax) and 4k offsets. Window sees 228 px (VGG), 171 px (ZF). k regressors do not share weights."],
  ["Anchors", "k = 9 per position: areas 128², 256², 512² × ratios 1:1, 1:2, 2:1; stride 16. w = S/√r, h = S√r. 1,000 × 600: 63 × 38 × 9 = 21,546 (about 20,000); about 6,000 inside for training."],
  ["Labels", "Positive: IoU > 0.7 with any GT, or best anchor for a GT (ties included). Negative: IoU < 0.3 with all GT. Rest ignored. Cross-boundary anchors ignored in training (otherwise no convergence)."],
  ["Sampling and loss", "256 anchors per image, ≤ 128 positive. L = (1/256) Σ L_cls + λ (1/2,400) Σ p* smoothL1; λ = 10 ≈ equal weight. λ from 1 to 100: 68.9–69.9 mAP."],
  ["Test-time path", "Decode, clip, drop < 16 px, top 6,000, NMS 0.7 (about 2,000 left), top 300 to the head. Training: 12,000 → 2,000. Detectron2: 12k/2k train, 6k/1k test."],
  ["Results", "VGG-16: 73.2% VOC07 (07+12), 198 ms (5 fps), RPN 10 ms. Shared 69.9 vs unshared 68.5. One-stage version 53.8–53.9 vs two-stage 58.7 (ZF). COCO test-dev 21.9 AP."],
  ["Training schemes", "4-step alternating (RPN; detector; RPN on frozen shared layers; detector head). Approximate joint: proposals treated as constants, ∂L_det/∂B dropped; 25–50% faster, close accuracy; Detectron2 default."],
  ["R-FCN", "k²(C+1) position-sensitive maps; bin (i, j) average-pools only map (i, j); vote = mean; no per-RoI layers. ResNet-101: 76.6 mAP at 0.17 s vs Faster R-CNN 76.4 at 0.42 s. k = 1 fails to converge."],
  ["Cascade R-CNN", "One head trained at u = 0.7: 31.9 AP vs 34.9 at 0.5 (too few positives, input mismatch). Cascade 0.5 → 0.6 → 0.7, each on the previous stage's boxes: 34.9 → 38.9; AP90 7.1 → 15.8; AP50 barely moves."],
  ["Two-stage today", "Detectron2 R50-FPN 1×: Mask R-CNN 38.6 → Cascade 42.1 box AP (0.043 → 0.052 s). ViTDet ViT-B/L/H: 51.6/55.5/56.7 → 54.0/57.6/58.7. Pick it for per-object heads and high-IoU AP."]
];

/* ================= questions ================= */
const QS = [
  { id: "count", type: "numeric", diff: 1,
    stem: "<p>An 800 × 608 image goes through a backbone with total stride 16, and the RPN uses 9 anchors per position. How many anchors are there in total?</p>",
    answer: 17100, tol: 0, unit: "anchors",
    mistakes: { 1900: "That is the number of positions (50 × 38). Each position has 9 anchors.", 4275: "800/16 = 50 and 608/16 = 38; check the stride." },
    explain: "<p>(800/16) · (608/16) · 9 = 50 · 38 · 9 = 17,100.</p>" },
  { id: "labels", type: "multi", diff: 1,
    stem: "<p>Which of these follow the RPN's labelling rules during training? Select all that apply.</p>",
    options: [
      ["An anchor inside the image with IoU 0.75 to some ground-truth box is positive.", "True: above 0.7."],
      ["An anchor inside the image with IoU at most 0.2 to every ground-truth box is negative.", "True: below 0.3 with all of them."],
      ["An anchor whose best IoU is 0.5 is ignored, unless it is the best anchor for some object.", "True: the 0.3 to 0.7 band is ignored; the best-match rule overrides it."],
      ["An anchor that crosses the image border is labelled negative.", "False: it is ignored during training. Including such anchors made training fail to converge."]
    ], correct: [0, 1, 2],
    explain: "<p>Ignored anchors contribute nothing to the loss. Of the remaining anchors, 256 are sampled per image.</p>" },
  { id: "samp", type: "numeric", diff: 1,
    stem: "<p>An image has 40 positive anchors and 1,500 negative ones. How many negatives does the RPN use in one training step?</p>",
    answer: 216, tol: 0, unit: "negatives",
    mistakes: { 128: "128 is the cap on positives. When there are fewer, negatives fill the batch: 256 − 40.", 88: "That is 128 − 40. The batch is 256 anchors.", 1500: "Only 256 anchors are sampled per image." },
    explain: "<p>All 40 positives plus 256 − 40 = 216 randomly chosen negatives.</p>" },
  { id: "best", type: "single", diff: 2,
    stem: "<p>A 36 × 50 object has no anchor above IoU 0.11 with Faster R-CNN's anchors, and dozens of 128-pixel anchors that contain it all tie at 0.11. What does the best-match rule do, and what is the downside?</p>",
    options: [
      ["Nothing: the rule only applies when some anchor is above 0.7.", "The opposite: it exists for objects with no anchor above 0.7."],
      ["It marks every tied best anchor as positive, so the object is learned, but from low-quality positives that are mostly background and need large regressions.", "Correct. Implementations include ties (py-faster-rcnn, Detectron2's low-quality matches)."],
      ["It marks one random anchor as positive and ignores the rest.", "Implementations mark all ties, not one."],
      ["It lowers the positive threshold to 0.11 for every object.", "Only the best anchors of that object become positive; the threshold for other objects is unchanged."]
    ], correct: [1],
    explain: "<p>Without the rule, the object would have no positive anchor and the RPN would learn to call it background. With it, the object gets positives whose IoU is 0.11. Smaller anchors (FPN) or adaptive assignment (ATSS) are the real fixes.</p>" },
  { id: "params", type: "numeric", diff: 2,
    stem: "<p>The RPN on VGG-16 has 512-channel features and 9 anchors, with a 2-class softmax score and 4 offsets per anchor, all as 1×1 convolutions. How many weights do these two output layers have together, ignoring biases?</p>",
    answer: 27648, tol: 0, unit: "weights",
    mistakes: { 18432: "Each anchor has 2 scores and 4 offsets: 512 · 6 · 9.", 2359296: "That is the 3×3 × 512 × 512 intermediate convolution.", 23040: "With a softmax there are 2 scores per anchor, not 1: 512 · (2 + 4) · 9.", 6144000: "That is MultiBox's output layer (1,536 · 5 · 800)." },
    explain: "<p>512 · (2 + 4) · 9 = 27,648 ≈ 2.8 × 10⁴, against 6.1 × 10⁶ for MultiBox's output layer.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This anchor generator should keep each anchor's area equal to <code>scale²</code> and its aspect ratio h/w equal to <code>r</code>. What is wrong?</p><pre><code>def make_anchor(cx, cy, scale, r):\n    w = scale / r\n    h = scale * r\n    return (cx - w/2, cy - h/2, cx + w/2, cy + h/2)</code></pre>",
    options: [
      ["It should return (cx, cy, w, h).", "Corner format is fine; the shape is the problem."],
      ["The area is right (w · h = scale²), but h/w = r², not r. Use w = scale/√r and h = scale·√r.", "Correct. For r = 2 this gives a 1:4 box instead of 1:2."],
      ["The area should change with r.", "Anchors keep the area of their scale for every ratio."],
      ["w and h are swapped.", "Swapping gives h/w = 1/r², still wrong."]
    ], correct: [1],
    explain: "<p>With w = S/√r and h = S√r: w·h = S² and h/w = r.</p>" },
  { id: "lam", type: "single", diff: 2,
    stem: "<p>The RPN loss divides the classification term by 256 and the box term by about 2,400, then multiplies the box term by λ = 10. What is the effect?</p>",
    options: [
      ["Box regression is weighted ten times more than classification.", "The 10 compensates the different divisors; it does not emphasize regression."],
      ["Per sampled anchor, the two terms get about equal weight (10/2,400 ≈ 1/240 against 1/256), and the paper found mAP changes by about a point for λ from 1 to 100.", "Correct. Detectron2 writes the same choice as both terms over 256 × images with λ = 1."],
      ["The 2,400 is the number of positive anchors, so the box loss is an average over positives.", "2,400 is the number of anchor positions, a fixed number. Averaging over positives would overweight images with few positives."],
      ["λ = 10 is required for convergence.", "λ = 1 gave 68.9 against 69.9; it converges fine."]
    ], correct: [1],
    explain: "<p>Table 9: λ = 0.1, 1, 10, 100 gave 67.2, 68.9, 69.9, 69.1 mAP.</p>" },
  { id: "nms", type: "single", diff: 2,
    stem: "<p>Why does the RPN apply NMS at IoU 0.7, while the final detections use about 0.3 to 0.5?</p>",
    options: [
      ["0.7 is faster to compute.", "The cost of NMS does not depend on the threshold in any useful way."],
      ["The RPN's NMS only removes near-duplicates to save work; a high threshold avoids suppressing the only proposal on an object next to another, which the second stage could never recover. The final NMS removes duplicates that would be false positives.", "Correct. Recall matters at the proposal stage; precision at the end."],
      ["Proposals are class-agnostic, so they never overlap.", "They overlap heavily: neighbouring anchors fire on the same object."],
      ["The RPN does not use NMS; 0.7 is the positive threshold.", "0.7 is also the positive threshold, but the RPN does run NMS at 0.7 at test time."]
    ], correct: [1],
    explain: "<p>In the paper's ablation, 6,000 proposals without NMS gave 55.2 mAP and 300 with NMS 56.8: NMS lets 300 boxes do the work.</p>" },
  { id: "joint", type: "single", diff: 3,
    stem: "<p>What does approximate joint training of Faster R-CNN ignore, and why is that acceptable?</p>",
    options: [
      ["The RPN's classification loss; the detector's loss trains objectness indirectly.", "Both RPN losses are used."],
      ["The gradient of the detector's loss with respect to the proposal coordinates. The RPN's own regression loss already pulls proposals toward the objects, the detector's targets themselves depend on the proposals, and with RoI pooling that gradient is zero almost everywhere anyway.", "Correct. Detectron2 computes proposals under no_grad for this reason."],
      ["The gradient from the detector's loss into the shared backbone.", "That gradient is kept: both losses update the shared layers."],
      ["The negative anchors.", "They are sampled and used."]
    ], correct: [1],
    explain: "<p>It trains 25 to 50% faster than the 4-step scheme with close accuracy.</p>" },
  { id: "cov", type: "numeric", diff: 3,
    stem: "<p>A square object of side 181 pixels is centered exactly on an anchor center. The anchors include 128 × 128 and 256 × 256 squares. What is the best IoU it can reach with either square anchor? Two decimals.</p>",
    answer: 0.5, tol: 0.01, unit: "",
    mistakes: { 0.71: "That is the ratio of the sides, 128/181. IoU of nested squares is the ratio of the areas: (128/181)².", 0.7: "It is half an octave from both anchors and cannot reach 0.7.", 0.35: "The smaller box lies inside the larger one, so the intersection is the smaller box's area." },
    explain: "<p>Nested squares: IoU = (128/181)² = 0.50, and (181/256)² = 0.50. A 181-pixel square sits halfway between two anchor scales (in log size) and gets no anchor above 0.7, even when perfectly centered.</p>" },
  { id: "rfcn", type: "single", diff: 3,
    stem: "<p>R-FCN with k = 1 (one score map per class, averaged over the RoI) failed to converge, while k = 7 matched Faster R-CNN. What explains it?</p>",
    options: [
      ["k = 1 has too few parameters to classify 20 classes.", "The number of learned parameters is not the issue; the 1×1 output layer changes size, but the problem is what the pooling can express."],
      ["With one map averaged over the box, a shifted or badly sized box scores almost as high as a well-placed one, so the classifier cannot learn to separate foreground RoIs from overlapping background RoIs; k × k maps, each read by its own bin, only agree when the box is aligned.", "Correct. This is the translation-variance half of the paper's dilemma."],
      ["k = 1 needs a larger learning rate.", "Not the reason the paper gives."],
      ["Average pooling is not differentiable.", "It is."]
    ], correct: [1],
    explain: "<p>The paper: with k = 1 no spatial information is captured within an RoI. In the widget, a 3-cell shift (IoU 0.33) scores 0.47 with one map and 0.04 with k = 3.</p>" },
  { id: "casc", type: "single", diff: 3,
    stem: "<p>Why did a single Faster R-CNN head trained with IoU ≥ 0.7 as foreground get 31.9 AP on COCO, below 34.9 for IoU ≥ 0.5?</p>",
    options: [
      ["A 0.7 threshold makes the loss non-differentiable.", "The threshold only changes labels."],
      ["Only about 3% of the RPN's training proposals reach 0.7, so positives are scarce and the head overfits; and at test time it sees mostly lower-quality proposals than it was trained for.", "Correct. With ground-truth boxes added to the proposals, the 0.7 head became the best (49.5 against 39.4)."],
      ["0.7 is above COCO's evaluation thresholds.", "COCO evaluates from 0.5 to 0.95."],
      ["Higher thresholds slow down NMS.", "Unrelated."]
    ], correct: [1],
    explain: "<p>Cascade R-CNN trains each stage on the previous stage's boxes, so stage 3 trains at 0.7 with 21.7% positives.</p>" },
  { id: "cascm", type: "multi", diff: 3,
    stem: "<p>Which statements match Cascade R-CNN's ablations? Select all that apply.</p>",
    options: [
      ["AP90 more than doubled (7.1 to 15.8) while AP50 barely moved (57.0 to 57.8).", "True: the cascade places boxes better; it does not find more objects."],
      ["Applying the same head three times (iterative bounding box regression) gave almost the same gain as the cascade.", "False: 35.4 against 38.9. The heads must be trained on the distributions they see."],
      ["A fourth stage did not help.", "True: 38.9 with stages 1–3 for scoring, 38.6 with all four."],
      ["At test time the class score is averaged over the stages' heads.", "True: the ensemble of stages 1–3 gave 38.9, against 38.3 for stage 3 alone."]
    ], correct: [0, 2, 3],
    explain: "<p>Training several heads at different thresholds in parallel (integral loss) also gave only 35.4.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (first publication).</p>",
    items: ["MultiBox", "Faster R-CNN", "R-FCN", "Cascade R-CNN", "ViTDet"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>December 2013 → June 2015 → May 2016 → December 2017 → March 2022.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "rpn", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how Faster R-CNN's region proposal network works: its head, anchors, labels, loss, and how its output reaches the second stage. Why was it better than selective search?",
    model: `<ul>
<li><b>Input:</b> the shared backbone's feature map (VGG-16 conv5_3, stride 16).</li>
<li><b>Head:</b> 3×3 conv (512) + ReLU, then two 1×1 convs: 2k objectness scores and 4k box offsets for k = 9 anchors per position.</li>
<li><b>Anchors:</b> 3 areas (128², 256², 512²) × 3 ratios, centered at each position; offsets in R-CNN's parametrization relative to the anchor; one regressor per anchor shape. Translation-equivariant, about 2.8 × 10⁴ output weights.</li>
<li><b>Labels:</b> positive if IoU &gt; 0.7 with some GT or the best anchor for a GT; negative if &lt; 0.3 with all; others and cross-boundary anchors ignored.</li>
<li><b>Loss:</b> 256 anchors per image, ≤ 50% positive; log loss on all sampled, smooth L1 on positives; normalized by 256 and about 2,400 with λ = 10, about equal weights.</li>
<li><b>Test:</b> decode, clip, top 6,000, NMS at 0.7, top 300 → RoI pooling → Fast R-CNN head (K + 1 classes, second regression) → per-class NMS.</li>
<li><b>Why better:</b> learned on the data and ranked well (300 RPN proposals beat 2,000 selective-search ones: 59.9 against 58.7 with ZF), about 10 ms on shared features instead of about 2 s on a CPU.</li>
</ul>`,
    must: ["Head structure and both outputs", "Anchors and the labelling rules", "Test-time NMS and top-N proposals into the second stage"],
    nice: ["Sampling and loss normalization", "Translation invariance and parameter count against MultiBox"],
    senior: ["Best-match rule and its low-quality positives", "Why ranking quality lets 300 proposals beat 2,000"],
    flags: ["Says the RPN predicts final classes", "Confuses anchors with proposals", "Thinks anchors are learned parameters"],
    follow: ["What happens to a 30-pixel object with these anchors?", "Why NMS at 0.7 in the RPN but lower at the end?", "How would you choose anchors for a new dataset?"] },
  { id: "calc", code: "M", label: "Derivation", diff: 2,
    prompt: "A 1,333 × 800 image, one feature map at stride 16, anchors with scales {128, 256, 512} and ratios {0.5, 1, 2}. How many anchors are there, what are their sizes, and what is the best IoU a 50 × 50 object and a 181 × 181 object can reach?",
    model: `<p><b>Count:</b> ⌈1,333/16⌉ × ⌈800/16⌉ = 84 × 50 = 4,200 positions × 9 = 37,800 anchors.</p>
<p><b>Sizes</b> (r = h/w, w = S/√r, h = S√r): S = 128: 181 × 91, 128 × 128, 91 × 181; S = 256: 362 × 181, 256 × 256, 181 × 362; S = 512: 724 × 362, 512 × 512, 362 × 724 (w × h).</p>
<p><b>50 × 50:</b> the best is a 128 × 128 anchor containing it: IoU = 2,500/16,384 = 0.15, and the same for every 128 anchor that contains it, so dozens tie. No anchor reaches 0.7; it gets positives only from the best-match rule, all of them mostly background.</p>
<p><b>181 × 181, centered:</b> (128/181)² = 0.50 and (181/256)² = 0.50. Half an octave from both scales, it never passes 0.7. Off-center it is worse. In general a centered square passes 0.7 only within a factor 1/√0.7 ≈ 1.2 of an anchor side, 0.51 octaves out of every octave.</p>
<p><b>Fixes:</b> more scales (32, 64), finer strides (FPN P2 at stride 4), anchors fitted to the data's box statistics, or per-object adaptive thresholds (ATSS).</p>`,
    must: ["Correct position and anchor count", "Area-preserving size formula", "IoU of nested boxes as an area ratio, with both numbers"],
    nice: ["All nine sizes", "Ties under the best-match rule"],
    senior: ["The 0.51-octave coverage band and the center-offset effect", "FPN or ATSS as the fix, with the reason"],
    flags: ["Forgets the stride when counting", "Uses the side ratio as the IoU", "Assumes the aspect ratio changes the area"],
    follow: ["How many anchors with FPN levels P2–P6 and 3 ratios?", "What IoU does a 32 × 32 object get with a 32 × 32 anchor 8 px off-center?", "How does this change the positive-to-negative ratio?"] },
  { id: "small", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A Faster R-CNN (single stride-16 map, default anchors) trained on drone images detects cars well but misses most pedestrians, which are 10 to 30 pixels tall. How do you diagnose and fix this?",
    model: `<p><b>Diagnose, stage by stage:</b></p>
<ul>
<li>Best-anchor IoU for every ground-truth pedestrian: with 128-pixel minimum anchors it is below 0.1, so they are trained only through best-match positives that are mostly background.</li>
<li>RPN recall for pedestrians at the proposal budget: if they never become proposals, the head is irrelevant. Then check the head's accuracy on the proposals that do cover them.</li>
<li>Stride and resolution: at stride 16 a 15-pixel person covers about one cell, and RoI pooling has almost nothing to pool. Check the input resize: shrinking a 4K drone frame to 800 pixels shrinks the pedestrians further.</li>
</ul>
<p><b>Fixes:</b></p>
<ul>
<li>Feature pyramid with a fine level (P2, stride 4) and small anchors (16 to 32 pixels), with tall ratios (pedestrian detectors used width:height 0.41).</li>
<li>Higher input resolution or tiling with overlap, merging detections across tiles.</li>
<li>Adaptive assignment (ATSS) instead of fixed 0.7/0.3; a larger proposal budget.</li>
<li>Data: oversample images with pedestrians, check label quality at that size.</li>
<li>Evaluate by size bins (AP small, recall by size), not only overall mAP.</li>
</ul>`,
    must: ["Best-anchor IoU analysis", "Stride and resolution as a cause", "Small anchors on a fine level, or tiling"],
    nice: ["RPN recall before the head", "Assignment change"],
    senior: ["Size-binned evaluation", "Tile-border handling and label quality at small sizes"],
    flags: ["Only trains longer", "Lowers the score threshold as the main fix"],
    follow: ["How do you merge detections across overlapping tiles?", "Which anchor ratios would you pick for pedestrians, and how?", "How would you show the fix worked?"] },
  { id: "cascade", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Cascade R-CNN reports that training a single head at IoU 0.7 lowers COCO AP, yet a cascade ending in a 0.7 head raises it by about 4 points. Explain both results and what the paper's controls rule out.",
    model: `<p><b>Single head at 0.7:</b> 31.9 AP against 34.9 at 0.5. Two reasons: (1) only 2.9% of the RPN's training proposals have IoU ≥ 0.7, so positives are few and the head overfits; (2) at test time it sees mostly lower-quality proposals than it was trained on. The ground-truth experiment separates them: with GT boxes added to the proposals, the 0.7 head becomes the best (49.5 against 39.4).</p>
<p><b>The cascade:</b> heads at 0.5, 0.6, 0.7, each trained and tested on the previous head's regressed boxes. Positives above the threshold stay plentiful (16.7% at 0.5 for stage 1, 21.7% at 0.7 for stage 3), and each head's test inputs match its training inputs. Each stage normalizes its own, narrower target distribution (σx 0.12 → 0.06 → 0.04).</p>
<p><b>What it buys:</b> 34.9 → 38.9 AP; AP50 57.0 → 57.8, AP90 7.1 → 15.8. Better placement and ranking of precise boxes, not more objects.</p>
<p><b>Controls:</b> the same head applied three times (35.4) and several heads at different thresholds trained in parallel (35.4) rule out "more refinement" and "more heads" as explanations. The gain comes from matching each head's training distribution to its inference distribution. A fourth stage added nothing.</p>
<p><b>Generalization:</b> gains across Faster R-CNN, R-FCN and FPN baselines, at about 20% more test time for FPN ResNet-101 (0.115 → 0.14 s).</p>`,
    must: ["Both causes of the 0.7 failure", "Resampling: each stage trained on the previous stage's outputs", "Gains are at high IoU"],
    nice: ["The ground-truth experiment", "The iterative and integral-loss controls"],
    senior: ["Distribution matching as the general principle", "Per-stage target normalization"],
    flags: ["Says the cascade just adds capacity", "Claims a single high-threshold head is better"],
    follow: ["Why average the class scores over the stages?", "Would a cascade help a one-stage detector?", "How does DETR's decoder relate to a cascade?"] },
  { id: "choose", code: "S", label: "System design", diff: 2,
    prompt: "You must pick a detector for (a) offline analysis of pathology slides, where every cell must be outlined precisely, and (b) a 30 fps people counter on an edge camera. Would you use a two-stage detector for either? Justify.",
    model: `<p><b>(a) Pathology, offline:</b> latency hardly matters, objects are small and numerous, and masks are needed. A two-stage Mask R-CNN or Cascade Mask R-CNN with an FPN backbone fits: per-object heads give masks, the cascade improves high-IoU localization, and the RPN can be tuned for recall (small anchors, a large proposal budget, sometimes thousands per tile). Tile the slide with overlap; check best-anchor IoU and RPN recall by size before training; consider a false-positive reduction stage. Validate against a strong one-stage or DETR-style model on the same data; choose on AP at the clinically relevant IoU and recall.</p>
<p><b>(b) Edge people counting:</b> one-stage (YOLO-style) or a real-time DETR: fixed shapes, one network, easy to export and quantize; RoI operations and two NMS passes are awkward for edge compilers and add latency. Tune input resolution to person size, handle crowds (NMS settings or an NMS-free head), add tracking for stable counts.</p>
<p><b>Common:</b> decide on measured latency on the target hardware including pre- and post-processing, and on the metric that matches the product, not on COCO AP alone.</p>`,
    must: ["Two-stage for the offline, mask-heavy case, with reasons", "One-stage or real-time DETR for the edge case, with reasons", "Measured latency and task metric as the criteria"],
    nice: ["Cascade for high-IoU localization", "Recall-oriented RPN tuning and tiling"],
    senior: ["Export and compiler issues of RoI operations and dynamic shapes", "Acknowledges that modern one-stage and DETR models are competitive and tests both"],
    flags: ["Claims two-stage is always more accurate", "Ignores hardware constraints"],
    follow: ["How would you count reliably in dense crowds?", "What would make you switch (a) to a one-stage detector?", "How do you measure end-to-end latency?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l04",
  setup() {
    Cov.init(); Anc.init(); Ps.init(); Cas.init();
    Course.onTheme(() => { Cov.render(); Anc.render(); Ps.render(); Cas.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
