/* Lesson 6.5 · One-stage detectors: YOLO and SSD */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = css(color); return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/* IoU of two boxes given as [cx, cy, w, h] */
function iouC(a, b) {
  const iw = Math.max(0, Math.min(a[0] + a[2] / 2, b[0] + b[2] / 2) - Math.max(a[0] - a[2] / 2, b[0] - b[2] / 2));
  const ih = Math.max(0, Math.min(a[1] + a[3] / 2, b[1] + b[3] / 2) - Math.max(a[1] - a[3] / 2, b[1] - b[3] / 2));
  const I = iw * ih; return I / (a[2] * a[3] + b[2] * b[3] - I);
}

/* ================= Decode one YOLO cell ================= */
const Dec = (function () {
  const IMG = 448, S = 7, CS = IMG / S, SC = 300 / IMG;
  const PRE = [
    { r: 4, c: 3, boxes: [[0.42, 0.55, 0.55, 0.50, 0.81], [0.48, 0.40, 0.30, 0.62, 0.12]], probs: [["dog", 0.86], ["cat", 0.10], ["sheep", 0.04]] },
    { r: 3, c: 3, boxes: [[0.50, 0.35, 0.33, 0.72, 0.74], [0.45, 0.70, 0.52, 0.42, 0.68]], probs: [["person", 0.58], ["bicycle", 0.37], ["motorbike", 0.05]] },
    { r: 1, c: 5, boxes: [[0.50, 0.50, 0.40, 0.40, 0.06], [0.30, 0.60, 0.20, 0.50, 0.03]], probs: [["dog", 0.40], ["cat", 0.35], ["sheep", 0.25]] }
  ];
  let p = 0;
  function render() {
    const P = PRE[p], thr = +$("#d65DecT").value, c1 = +$("#d65DecC").value;
    $("#d65DecTo").textContent = thr.toFixed(2); $("#d65DecCo").textContent = c1.toFixed(2);
    const raw = P.boxes.map((b, i) => i === 0 ? [b[0], b[1], b[2], b[3], c1] : b.slice());
    const dec = raw.map(([x, y, sw, sh, C]) => [CS * (P.c + x), CS * (P.r + y), IMG * sw * sw, IMG * sh * sh, C]);
    const scores = dec.map(d => P.probs.map(([n, pr]) => [n, pr * d[4]]));
    /* threshold, then per-class NMS at 0.5 */
    const cand = [];
    scores.forEach((sc, i) => sc.forEach(([n, s]) => { if (s >= thr) cand.push({ box: i, cls: n, s }); }));
    cand.sort((a, b) => b.s - a.s);
    const keep = [];
    cand.forEach(d => { if (!keep.some(k => k.cls === d.cls && iouC(dec[k.box], dec[d.box]) > 0.5)) keep.push(d); });
    const iou12 = iouC(dec[0], dec[1]);
    /* drawing */
    const svg = $("#d65DecSvg"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: 300, height: 300, fill: css("--sunk"), stroke: css("--line") }, svg);
    for (let k = 1; k < S; k++) {
      svgEl("line", { x1: k * CS * SC, y1: 0, x2: k * CS * SC, y2: 300, stroke: css("--line") }, svg);
      svgEl("line", { x1: 0, y1: k * CS * SC, x2: 300, y2: k * CS * SC, stroke: css("--line") }, svg);
    }
    svgEl("rect", { x: P.c * CS * SC, y: P.r * CS * SC, width: CS * SC, height: CS * SC, fill: css("--accent"), "fill-opacity": 0.25, stroke: css("--accent"), "stroke-width": 1.5 }, svg);
    const COL = ["--hot", "--good"];
    dec.forEach((d, i) => {
      const kept = keep.some(k => k.box === i);
      const x = (d[0] - d[2] / 2) * SC, y = (d[1] - d[3] / 2) * SC;
      svgEl("rect", { x, y, width: d[2] * SC, height: d[3] * SC, fill: "none", stroke: css(kept ? COL[i] : "--muted"), "stroke-width": kept ? 2.2 : 1.2, "stroke-dasharray": kept ? "" : "4 3" }, svg);
      svgEl("circle", { cx: d[0] * SC, cy: d[1] * SC, r: 3, fill: css(kept ? COL[i] : "--muted") }, svg);
      txt(svg, { x: Math.max(3, x + 3), y: Math.max(12, y + 12) }, "box " + (i + 1), kept ? COL[i] : "--muted");
    });
    /* table */
    const f2 = v => v.toFixed(2), f3 = v => v.toFixed(3);
    let h = `<thead><tr><th>Box</th><th class="num">x</th><th class="num">y</th><th class="num">√w</th><th class="num">√h</th><th class="num">C</th><th class="num">c<sub>x</sub>, c<sub>y</sub> (px)</th><th class="num">w × h (px)</th>${P.probs.map(([n, pr]) => `<th class="num">${n}<br><span class="muted">p = ${f2(pr)}</span></th>`).join("")}</tr></thead><tbody>`;
    raw.forEach((r, i) => {
      const d = dec[i];
      h += `<tr><td>${i + 1}</td>${r.map(f2).map(v => `<td class="num">${v}</td>`).join("")}<td class="num">${d[0].toFixed(0)}, ${d[1].toFixed(0)}</td><td class="num">${d[2].toFixed(0)} × ${d[3].toFixed(0)}</td>`;
      scores[i].forEach(([n, s]) => {
        const k = keep.some(q => q.box === i && q.cls === n), passed = s >= thr;
        h += `<td class="num ${k ? "d65-on" : passed ? "" : "d65-off"}">${f3(s)}</td>`;
      });
      h += "</tr>";
    });
    $("#d65DecTab").innerHTML = h + "</tbody>";
    $("#d65DecOut").innerHTML = `Cell row ${P.r}, column ${P.c} · IoU(box 1, box 2) = ${f2(iou12)} · ${cand.length} score${cand.length === 1 ? "" : "s"} ≥ ${f2(thr)} · after per-class NMS: ` +
      (keep.length ? keep.map(k => `box ${k.box + 1} ${k.cls} ${f3(k.s)}`).join("; ") : "no detections");
  }
  function init() {
    segInit("d65DecP", p, v => { p = v; $("#d65DecC").value = PRE[p].boxes[0][4]; render(); });
    ["d65DecT", "d65DecC"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= YOLO grid ================= */
const Yg = (function () {
  const IMG = 448, OX = 10, OY = 6, CLS = ["car", "person", "bicycle", "dog", "bird"], COL = ["--accent", "--hot", "--good", "--bad", "--muted"];
  const SCENES = [
    [[90, 300, 120, 70, 0], [230, 310, 140, 80, 0], [380, 290, 90, 60, 0], [160, 220, 26, 70, 1], [178, 226, 24, 66, 1], [330, 200, 28, 74, 1], [60, 180, 22, 60, 1], [270, 250, 60, 50, 2], [400, 380, 50, 40, 3], [120, 120, 18, 50, 1], [240, 150, 20, 56, 1], [215, 290, 22, 60, 1], [170, 238, 22, 62, 1]],
    (function () {
      const R = mulberry32(8), out = [];
      for (let i = 0; i < 30; i++) out.push([130 + R() * 190, 90 + R() * 140, 14 + R() * 8, 10 + R() * 6, 4]);
      out.push([90, 360, 150, 80, 0], [330, 350, 30, 80, 1]);
      return out;
    })(),
    (function () {
      const out = [];
      for (let r = 0; r < 5; r++) for (let c = 0; c < 11; c++) out.push([40 + c * 36, 100 + r * 48, 26, 38, 0]);
      return out;
    })()
  ];
  let sc = 0;
  function render() {
    const S = +$("#ygS").value, B = +$("#ygB").value, one = $("#ygK").checked;
    $("#ygSOut").textContent = S; $("#ygBOut").textContent = B;
    const O = SCENES[sc], cells = new Map(), cs = IMG / S;
    O.forEach((o, k) => { const key = Math.min(S - 1, Math.floor(o[0] / cs)) + "," + Math.min(S - 1, Math.floor(o[1] / cs)); if (!cells.has(key)) cells.set(key, []); cells.get(key).push(k); });
    const lost = new Set();
    cells.forEach(list => {
      let keep = list.slice().sort((a, b) => O[b][2] * O[b][3] - O[a][2] * O[a][3]);
      if (one) { const c = O[keep[0]][4]; keep.filter(k => O[k][4] !== c).forEach(k => lost.add(k)); keep = keep.filter(k => O[k][4] === c); }
      keep.slice(B).forEach(k => lost.add(k));
    });
    const svg = $("#svgYg"); svg.innerHTML = "";
    svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG, fill: css("--sunk"), stroke: css("--line") }, svg);
    cells.forEach((list, key) => { const [i, j] = key.split(",").map(Number); svgEl("rect", { x: OX + i * cs, y: OY + j * cs, width: cs, height: cs, fill: css("--accent"), "fill-opacity": 0.1 }, svg); });
    for (let k = 1; k < S; k++) { svgEl("line", { x1: OX + k * cs, y1: OY, x2: OX + k * cs, y2: OY + IMG, stroke: css("--line") }, svg); svgEl("line", { x1: OX, y1: OY + k * cs, x2: OX + IMG, y2: OY + k * cs, stroke: css("--line") }, svg); }
    O.forEach((o, k) => {
      svgEl("rect", { x: OX + o[0] - o[2] / 2, y: OY + o[1] - o[3] / 2, width: o[2], height: o[3], fill: "none", stroke: css(COL[o[4]]), "stroke-opacity": 0.6 }, svg);
      svgEl("circle", { cx: OX + o[0], cy: OY + o[1], r: 3.5, fill: css(COL[o[4]]) }, svg);
      if (lost.has(k)) svgEl("circle", { cx: OX + o[0], cy: OY + o[1], r: 7, fill: "none", stroke: css("--bad"), "stroke-width": 2 }, svg);
    });
    const X0 = 478;
    txt(svg, { x: X0, y: 24, class: "ks-t" }, "Classes");
    const present = [...new Set(O.map(o => o[4]))];
    present.forEach((c, i) => { svgEl("circle", { cx: X0 + 6, cy: 44 + i * 20, r: 4, fill: css(COL[c]) }, svg); txt(svg, { x: X0 + 16, y: 48 + i * 20 }, CLS[c]); });
    svgEl("circle", { cx: X0 + 6, cy: 48 + present.length * 20, r: 6, fill: "none", stroke: css("--bad"), "stroke-width": 2 }, svg);
    txt(svg, { x: X0 + 16, y: 52 + present.length * 20 }, "cannot be detected");
    const T = S * S * (5 * B + 20);
    txt(svg, { x: X0, y: 200, class: "ks-t" }, "Output tensor");
    txt(svg, { x: X0, y: 220 }, `${S} × ${S} × (5·${B} + 20)`);
    txt(svg, { x: X0, y: 238 }, `= ${comma(T)} numbers`);
    txt(svg, { x: X0, y: 256 }, `${S * S * B} boxes per image`);
    txt(svg, { x: X0, y: 290, class: "ks-t" }, "Cell size");
    txt(svg, { x: X0, y: 310 }, `${cs.toFixed(0)} × ${cs.toFixed(0)} px`);
    const shared = [...cells.values()].filter(l => l.length > 1).length;
    $("#ygRes").innerHTML = resCells([
      ["Objects", String(O.length), `${cells.size} responsible cells · ${shared} shared by 2+ objects`],
      ["Detectable at best", String(O.length - lost.size), `${lost.size} lost to grid collisions`],
      ["Output size", comma(T), `S × S × (5B + C), C = 20`]
    ]);
  }
  function init() {
    segInit("ygC", sc, v => { sc = v; render(); });
    ["ygS", "ygB"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#ygK").addEventListener("change", render);
    render();
  }
  return { init, render, _scenes: SCENES };
})();

/* ================= SSD default boxes and matching ================= */
const Sd = (function () {
  const F = [38, 19, 10, 5, 3, 1], NB = [4, 6, 6, 6, 4, 4], IMG = 300;
  /* the authors' ssd_pascal.py: min and max sizes in px, steps, aspect ratios (with flips) */
  const REL = { mins: [30, 60, 111, 162, 213, 264], maxs: [60, 111, 162, 213, 264, 315], steps: [8, 16, 32, 64, 100, 300] };
  let L = 2, scheme = 0, cache = null;
  function params() {
    const smin = +$("#sdA").value, smax = Math.max(smin + 0.05, +$("#sdZ").value), m = 6, step = (smax - smin) / (m - 1);
    return { smin, smax, step, S: F.map((_, k) => smin + step * k) };
  }
  /* boxes [w, h, label] in px at one position of map k */
  function shapes(k, pr) {
    const ratios = NB[k] === 4 ? [1, 2, 0.5] : [1, 2, 3, 0.5, 1 / 3];
    if (scheme === 1) {
      const m = REL.mins[k], e = Math.sqrt(REL.mins[k] * REL.maxs[k]);
      return ratios.map(a => [m * Math.sqrt(a), m / Math.sqrt(a), a]).concat([[e, e, "1′"]]);
    }
    const s = pr.S[k], sNext = k + 1 < 6 ? pr.S[k + 1] : pr.smax + pr.step;
    const out = ratios.map(a => [s * Math.sqrt(a) * IMG, s / Math.sqrt(a) * IMG, a]);
    const e = Math.sqrt(s * sNext) * IMG; out.push([e, e, "1′"]);
    return out;
  }
  const center = (k, i) => scheme === 1 ? (i + 0.5) * REL.steps[k] : (i + 0.5) / F[k] * IMG;
  function allBoxes(pr) {
    const out = [];
    F.forEach((f, k) => { const sh = shapes(k, pr); for (let i = 0; i < f; i++) for (let j = 0; j < f; j++) { const cx = center(k, j), cy = center(k, i); sh.forEach(([w, h]) => out.push([cx, cy, w, h, k])); } });
    return out;
  }
  function render() {
    const pr = params();
    $("#sdAOut").textContent = pr.smin.toFixed(2); $("#sdZOut").textContent = pr.smax.toFixed(2);
    ["sdA", "sdZ"].forEach(id => { $("#" + id).disabled = scheme === 1; });
    const svg = $("#svgSd"); svg.innerHTML = "";
    const OX = 14, OY = 14, f = F[L], cs = IMG / f;
    svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG, fill: css("--sunk"), stroke: css("--line") }, svg);
    if (f > 1) for (let k = 1; k < f; k++) { svgEl("line", { x1: OX + k * cs, y1: OY, x2: OX + k * cs, y2: OY + IMG, stroke: css("--line"), "stroke-width": 0.5 }, svg); svgEl("line", { x1: OX, y1: OY + k * cs, x2: OX + IMG, y2: OY + k * cs, stroke: css("--line"), "stroke-width": 0.5 }, svg); }
    const ci = Math.floor(f / 2), cx = OX + center(L, ci), cy = OY + center(L, ci);
    const clip = svgEl("clipPath", { id: "d65SdClip" }, svg); svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG }, clip);
    const g = svgEl("g", { "clip-path": "url(#d65SdClip)" }, svg);
    const bx = shapes(L, pr);
    bx.forEach(([w, h], i) => svgEl("rect", { x: cx - w / 2, y: cy - h / 2, width: w, height: h, fill: "none", stroke: css(i === bx.length - 1 ? "--good" : "--hot"), "stroke-width": 1.6 }, g));
    svgEl("circle", { cx, cy, r: 3, fill: css("--accent") }, svg);
    /* scale chart */
    const X0 = 380, X1 = 664, Y0 = 26, Y1 = 280, maxPx = 330, Y = px => Y1 - Math.min(maxPx, px) / maxPx * (Y1 - Y0), bw = (X1 - X0) / 6;
    svgEl("rect", { x: X0, y: Y(32), width: X1 - X0, height: Y1 - Y(32), fill: css("--bad"), "fill-opacity": 0.08 }, svg);
    svgEl("rect", { x: X0, y: Y(maxPx), width: X1 - X0, height: Y(96) - Y(maxPx), fill: css("--good"), "fill-opacity": 0.08 }, svg);
    [0, 100, 200, 300].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 5, y: Y(v) + 4, "text-anchor": "end" }, v + ""); });
    txt(svg, { x: X1, y: Y(32) - 4, "text-anchor": "end" }, "COCO small < 32 px", "--bad");
    txt(svg, { x: X1, y: Y(96) - 4, "text-anchor": "end" }, "large > 96 px", "--good");
    F.forEach((ff, k) => {
      const b = shapes(k, pr), sides = b.flatMap(([w, h]) => [w, h]), lo = Math.min(...sides), hi = Math.max(...sides), x = X0 + k * bw + bw / 2, base = b[0][0];
      svgEl("line", { x1: x, y1: Y(lo), x2: x, y2: Y(hi), stroke: css("--muted"), "stroke-width": 1.5 }, svg);
      svgEl("rect", { x: x - 10, y: Y(base) - 3, width: 20, height: 6, rx: 2, fill: css(k === L ? "--hot" : "--accent") }, svg);
      txt(svg, { x, y: Y1 + 15, "text-anchor": "middle" }, `${ff}²`);
    });
    txt(svg, { x: X0, y: 14 }, "box side in px; bar = range over shapes");
    let total = 0; F.forEach((ff, k) => { total += ff * ff * NB[k]; });
    const base = bx[0][0];
    $("#sdRes").innerHTML = resCells([
      ["Default boxes", comma(total), "Σ f² × boxes per position"],
      [`Map ${f} × ${f}`, `${Math.round(base)} px`, `square side (s = ${(base / IMG).toFixed(2)}) · ${NB[L]} boxes per position · ${comma(f * f * NB[L])} in total`],
      ["Box sizes here (w × h px)", "", bx.map(([w, h]) => `${Math.round(w)}×${Math.round(h)}`).join(", ")]
    ]).replace('<span class="v"></span>', "");
    cache = allBoxes(pr);
    renderMatch();
  }
  function renderMatch() {
    const w = +$("#d65SdW").value, h = +$("#d65SdH").value;
    $("#d65SdWo").textContent = w; $("#d65SdHo").textContent = h;
    const gt = [150, 150, w, h], P = cache;
    let best = -1, bi = -1; const pos = [];
    P.forEach((p, i) => { const v = iouC(p, gt); if (v > best) { best = v; bi = i; } if (v > 0.5) pos.push(i); });
    const forced = !pos.includes(bi); if (forced) pos.push(bi);
    const per = [0, 0, 0, 0, 0, 0]; pos.forEach(i => per[P[i][4]]++);
    const svg = $("#d65SdSvg"); svg.innerHTML = "";
    const OX = 14, OY = 14;
    svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG, fill: css("--sunk"), stroke: css("--line") }, svg);
    const clip = svgEl("clipPath", { id: "d65SdClip2" }, svg); svgEl("rect", { x: OX, y: OY, width: IMG, height: IMG }, clip);
    const g = svgEl("g", { "clip-path": "url(#d65SdClip2)" }, svg);
    pos.slice(0, 200).forEach(i => { const p = P[i]; svgEl("rect", { x: OX + p[0] - p[2] / 2, y: OY + p[1] - p[3] / 2, width: p[2], height: p[3], fill: "none", stroke: css("--hot"), "stroke-width": 1, "stroke-opacity": 0.55 }, g); });
    svgEl("rect", { x: OX + 150 - w / 2, y: OY + 150 - h / 2, width: w, height: h, fill: css("--good"), "fill-opacity": 0.18, stroke: css("--good"), "stroke-width": 2.2 }, g);
    /* per-map bars */
    const X0 = 380, X1 = 664, Y0 = 40, Y1 = 280, bw = (X1 - X0) / 6, mx = Math.max(10, ...per);
    txt(svg, { x: X0, y: 20 }, "positives per feature map");
    svgEl("line", { x1: X0, y1: Y1, x2: X1, y2: Y1, stroke: css("--line") }, svg);
    F.forEach((ff, k) => {
      const x = X0 + k * bw + 8, hgt = per[k] / mx * (Y1 - Y0);
      svgEl("rect", { x, y: Y1 - hgt, width: bw - 16, height: hgt, fill: css(k === P[bi][4] ? "--hot" : "--accent"), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: x + (bw - 16) / 2, y: Y1 - hgt - 5, "text-anchor": "middle" }, String(per[k]), "--ink");
      txt(svg, { x: x + (bw - 16) / 2, y: Y1 + 15, "text-anchor": "middle" }, `${ff}²`);
    });
    const n = pos.length;
    $("#d65SdRes").innerHTML = resCells([
      ["Positives", String(n), forced ? `no box above IoU 0.5: only the forced best match` : `IoU > 0.5, plus the best box (already included here)`],
      ["Best default box", `IoU ${best.toFixed(2)}`, `on the ${F[P[bi][4]]} × ${F[P[bi][4]]} map, ${Math.round(P[bi][2])} × ${Math.round(P[bi][3])} px`],
      ["Negatives", comma(P.length - n), `hard negative mining keeps ${comma(3 * n)} (3:1); ${comma(P.length - 4 * n)} are ignored`]
    ]);
  }
  function init() {
    segInit("d65SdL", L, v => { L = v; render(); });
    segInit("d65SdM", scheme, v => { scheme = v; render(); });
    ["sdA", "sdZ"].forEach(id => $("#" + id).addEventListener("input", render));
    ["d65SdW", "d65SdH"].forEach(id => $("#" + id).addEventListener("input", renderMatch));
    render();
  }
  return { init, render };
})();

/* ================= Speed/accuracy frontier ================= */
const Fr = (function () {
  /* family: 0 one-stage, 1 two-stage, 2 DPM, 3 one-stage with FPN + focal loss */
  const VOC = [ /* [name, short, mAP, fps, family]: YOLO table 1, SSD table 7 (batch 1) */
    ["100Hz DPM", "100Hz DPM", 16.0, 100, 2], ["30Hz DPM", "30Hz DPM", 26.1, 30, 2], ["Fastest DPM", "Fastest DPM", 30.4, 15, 2],
    ["R-CNN Minus R", "R-CNN − R", 53.5, 6, 1], ["Fast R-CNN", "Fast R-CNN", 70.0, 0.5, 1], ["Faster R-CNN, VGG-16", "Faster R-CNN VGG", 73.2, 7, 1], ["Faster R-CNN, ZF", "Faster R-CNN ZF", 62.1, 18, 1],
    ["Fast YOLO", "Fast YOLO", 52.7, 155, 0], ["YOLO", "YOLO", 63.4, 45, 0], ["YOLO, VGG-16", "YOLO VGG", 66.4, 21, 0],
    ["SSD300", "SSD300", 74.3, 46, 0], ["SSD512", "SSD512", 76.8, 19, 0]
  ].map(r => ({ name: r[0], short: r[1], map: r[2], ms: 1000 / r[3], fam: r[4], note: `${r[3]} fps` }));
  const COCO = [ /* [name, short, ms, mAP, family]: TF1 detection model zoo */
    ["SSD MobileNet v1", "SSD MNv1", 30, 21, 0], ["SSD MobileNet v2", "SSD MNv2", 31, 22, 0], ["SSDLite MobileNet v2", "SSDLite MNv2", 27, 22, 0], ["SSD Inception v2", "SSD Incv2", 42, 24, 0],
    ["Faster R-CNN Inception v2", "FRCNN Incv2", 58, 28, 1], ["Faster R-CNN ResNet-50", "FRCNN R50", 89, 30, 1], ["R-FCN ResNet-101", "R-FCN R101", 92, 30, 1], ["Faster R-CNN ResNet-101", "FRCNN R101", 106, 32, 1],
    ["Faster R-CNN Inception-ResNet v2 (atrous)", "FRCNN IRv2", 620, 37, 1], ["Faster R-CNN NAS", "FRCNN NAS", 1833, 43, 1],
    ["SSD MobileNet v1 FPN, focal loss (640 px)", "MNv1 FPN", 56, 32, 3], ["SSD ResNet-50 FPN, focal loss = RetinaNet (640 px)", "RetinaNet R50", 76, 35, 3]
  ].map(r => ({ name: r[0], short: r[1], ms: r[2], map: r[3], fam: r[4], note: `${r[2]} ms` }));
  const FAM = [["one-stage", "--hot"], ["two-stage", "--accent"], ["DPM", "--muted"], ["one-stage + FPN + focal", "--good"]];
  let D = 0, sel = -1;
  const pts = () => D === 0 ? VOC : COCO.filter(p => p.fam !== 3 || $("#d65FrX").checked);
  function frontier(P) {
    const s = P.slice().sort((a, b) => a.ms - b.ms || b.map - a.map), out = []; let best = -1;
    s.forEach(p => { if (p.map > best) { out.push(p); best = p.map; } });
    return out;
  }
  function fillSelect() {
    const P = pts(), s = $("#d65FrSel");
    s.innerHTML = `<option value="-1">none</option>` + P.map((p, i) => `<option value="${i}">${p.name}</option>`).join("");
    if (sel >= P.length) sel = -1; s.value = String(sel);
  }
  function render() {
    const P = pts(), fr = frontier(P), svg = $("#d65FrSvg"); svg.innerHTML = "";
    const X0 = 56, X1 = 650, Y0 = 22, Y1 = 290;
    const [t0, t1, m0, m1] = D === 0 ? [4, 4000, 10, 80] : [20, 3000, 15, 45];
    const X = t => X0 + (Math.log10(t) - Math.log10(t0)) / (Math.log10(t1) - Math.log10(t0)) * (X1 - X0);
    const Y = m => Y1 - (m - m0) / (m1 - m0) * (Y1 - Y0);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: css("--sunk") }, svg);
    const ticks = [5, 10, 20, 50, 100, 200, 500, 1000, 2000].filter(t => t >= t0 && t <= t1);
    ticks.forEach(t => { svgEl("line", { x1: X(t), y1: Y0, x2: X(t), y2: Y1, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X(t), y: Y1 + 15, "text-anchor": "middle" }, String(t)); });
    for (let m = m0; m <= m1; m += D === 0 ? 10 : 5) { svgEl("line", { x1: X0, y1: Y(m), x2: X1, y2: Y(m), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 6, y: Y(m) + 4, "text-anchor": "end" }, String(m)); }
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle" }, D === 0 ? "ms per image (1000 / fps), log scale" : "ms per 600 × 600 image on a Titan X, log scale");
    const yl = txt(svg, { x: 14, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(Y0 + Y1) / 2})` }, D === 0 ? "VOC 2007 mAP" : "COCO mAP");
    yl.setAttribute("dominant-baseline", "middle");
    /* frontier as a staircase */
    let d = "";
    fr.forEach((p, i) => { d += (i === 0 ? `M${X(p.ms)},${Y(p.map)}` : ` H${X(p.ms)} V${Y(p.map)}`); });
    d += ` H${X1}`;
    svgEl("path", { d, fill: "none", stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "5 3" }, svg);
    P.forEach((p, i) => {
      const x = X(p.ms), y = Y(p.map), c = css(FAM[p.fam][1]);
      if (p.fam === 1) svgEl("rect", { x: x - 5, y: y - 5, width: 10, height: 10, fill: c }, svg);
      else if (p.fam === 2) svgEl("path", { d: `M${x},${y - 6} L${x + 6},${y} L${x},${y + 6} L${x - 6},${y} Z`, fill: c }, svg);
      else if (p.fam === 3) svgEl("path", { d: `M${x},${y - 6} L${x + 6},${y + 5} L${x - 6},${y + 5} Z`, fill: c }, svg);
      else svgEl("circle", { cx: x, cy: y, r: 5.5, fill: c }, svg);
      if (i === sel) svgEl("circle", { cx: x, cy: y, r: 11, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
      if (fr.includes(p) || i === sel) {
        const right = x < X1 - 120;
        txt(svg, { x: right ? x + 9 : x - 9, y: y - 8, "text-anchor": right ? "start" : "end" }, p.short, "--ink");
      }
    });
    /* legend */
    let lx = X0;
    FAM.forEach(([n, c], k) => {
      if (!P.some(p => p.fam === k)) return;
      const ly = Y1 + 52;
      if (k === 1) svgEl("rect", { x: lx, y: ly - 9, width: 9, height: 9, fill: css(c) }, svg);
      else if (k === 2) svgEl("path", { d: `M${lx + 4.5},${ly - 10} L${lx + 9.5},${ly - 4.5} L${lx + 4.5},${ly + 1} L${lx - 0.5},${ly - 4.5} Z`, fill: css(c) }, svg);
      else if (k === 3) svgEl("path", { d: `M${lx + 4.5},${ly - 10} L${lx + 9.5},${ly} L${lx - 0.5},${ly} Z`, fill: css(c) }, svg);
      else svgEl("circle", { cx: lx + 4.5, cy: ly - 4.5, r: 4.5, fill: css(c) }, svg);
      txt(svg, { x: lx + 14, y: ly }, n); lx += 14 + n.length * 7 + 18;
    });
    const f1 = v => D === 0 ? v.toFixed(1) : String(v);
    let out = `Frontier (${fr.length} of ${P.length}): ` + fr.map(p => `${p.short} ${f1(p.map)} @ ${p.ms.toFixed(0)} ms`).join(" → ");
    if (sel >= 0) { const p = P[sel]; out += `<br>Selected: ${p.name}: ${f1(p.map)} mAP, ${p.note}${D === 0 ? ` (${p.ms.toFixed(1)} ms)` : ""}, ${fr.includes(p) ? "on the frontier" : "dominated by " + (P.filter(q => q.ms <= p.ms && q.map >= p.map && q !== p).map(q => q.short).join(", "))}.`; }
    $("#d65FrOut").innerHTML = out;
  }
  function init() {
    segInit("d65FrD", D, v => { D = v; sel = -1; $("#d65FrX").disabled = D === 0; fillSelect(); render(); });
    $("#d65FrX").disabled = true;
    $("#d65FrX").addEventListener("change", () => { sel = -1; fillSelect(); render(); });
    $("#d65FrSel").addEventListener("change", e => { sel = +e.target.value; render(); });
    fillSelect(); render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why one stage?", "No per-region head: one convolutional pass outputs final class scores and boxes at every position. Gives up re-pooled aligned features, a second refinement and balanced sampling."],
  ["YOLOv1 output", "S × S × (5B + C) = 7 × 7 × 30 = 1,470 numbers for S = 7, B = 2, C = 20: 98 boxes per image, one class distribution per cell."],
  ["YOLO confidence and score", "Confidence target = Pr(object) × IoU(pred, truth). Test score = Pr(class | object) × confidence = Pr(class) × IoU."],
  ["Responsible predictor", "Cell holding the object's center; of its B boxes, the one with the highest current IoU. Only it gets coordinate loss; boxes specialize."],
  ["YOLO loss", "Sum-squared error. λ_coord = 5 on x, y, √w, √h of responsible boxes; λ_noobj = 0.5 on confidences of all other boxes; class error only in object cells."],
  ["Why √w?", "Δ√w ≈ Δw / 2√w, so loss ≈ Δw² / 4w: small boxes pay more for the same pixel error. Halfway to log-space (relative) error."],
  ["YOLO vs Fast R-CNN errors", "Localization 19.0% vs 8.6%; background 4.75% vs 13.6% of top detections. Combined: Fast R-CNN 71.8 → 75.0 mAP (+3.2)."],
  ["YOLO numbers", "VOC 2007: 63.4 mAP at 45 fps; Fast YOLO 52.7 at 155 fps; Faster R-CNN VGG-16 73.2 at 7 fps (Titan X)."],
  ["SSD300 default boxes", "Maps 38², 19², 10², 5², 3², 1² with 4, 6, 6, 6, 4, 4 boxes: 8,732. s_k = 0.2 + 0.14(k − 1); ratios 1, 2, 3, ½, ⅓ plus √(s_k s_k+1). Released code: smallest 30 px."],
  ["SSD training", "Match best box + all IoU > 0.5; loss (L_conf + L_loc)/N; hard negatives by confidence loss, at most 3:1; crops worth +8.8 mAP; zoom-out +2–3 mAP."],
  ["SSD results", "VOC 2007: SSD300 74.3 at 46 fps (59 at batch 8), SSD512 76.8 at 19. COCO: SSD300 23.2 AP, AP_S 5.3 vs Faster R-CNN 24.2, AP_S 7.7."],
  ["Huang et al. 2017", "One codebase, one GPU: SSD fastest, Faster R-CNN most accurate; 50 proposals keep 96% of accuracy at 1/3 the time; SSD weak on small objects, less backbone-sensitive."]
];

/* ================= questions ================= */
const QS = [
  { id: "tensor", type: "numeric", diff: 1,
    stem: "<p>YOLOv1 uses S = 7, B = 2 boxes per cell and C = 20 classes. How many numbers does the network output per image?</p>",
    answer: 1470, tol: 0, unit: "numbers",
    mistakes: { 2450: "That is B(5 + C) per cell = 50: class probabilities are shared by the cell's boxes.", 1225: "Each box has 5 values (x, y, w, h, confidence), not 4: 5 · 2 + 20 = 30.", 98: "That is the number of boxes, 7 · 7 · 2, not the number of outputs." },
    explain: "<p>7 × 7 × (5 · 2 + 20) = 49 × 30 = 1,470. The last fully connected layer outputs exactly these numbers, reshaped into the 7 × 7 × 30 tensor.</p>" },
  { id: "resp", type: "single", diff: 1,
    stem: "<p>In YOLOv1, which predictor is trained to detect a given object?</p>",
    options: [
      ["Every box in every cell the object overlaps", "Only one cell is responsible: the one with the object's center. Training all overlapping cells would teach many of them to fire, which needs NMS and wastes capacity."],
      ["Of the two boxes in the cell holding the object's center, the one whose current prediction has the higher IoU with the object", "Correct. A geometric rule picks the cell; the current IoU picks the box, which makes the two boxes specialize."],
      ["The box with the highest predicted confidence anywhere in the image", "Responsibility comes from the ground truth's center and the current IoU, not from the predicted confidence."],
      ["Both boxes of the center cell, equally", "Then both would learn the same thing. Only one gets the coordinate loss; the other is pushed toward confidence 0."]
    ], correct: [1],
    explain: "<p>One positive per object: the center cell, then the best-overlapping of its B boxes. SSD instead gives an object every default box above IoU 0.5.</p>" },
  { id: "conf", type: "single", diff: 1,
    stem: "<p>What is YOLOv1's box confidence trained to equal?</p>",
    options: [
      ["The probability of the most likely class", "Class probabilities are a separate output, shared by the cell's boxes."],
      ["Pr(object) × IoU between the predicted box and the ground truth: 0 in cells without an object center, the box's IoU for responsible boxes", "Correct. The confidence measures both objectness and fit, so Pr(class) × confidence ranks well-placed boxes first."],
      ["1 for responsible boxes and 0 for others", "That would give a box with IoU 0.4 the same confidence as one with IoU 0.9; AP needs them ranked."],
      ["The probability that the cell is background", "It is close to the opposite, and it also encodes localization quality."]
    ], correct: [1],
    explain: "<p>At test time, Pr(class | object) × Pr(object) × IoU = Pr(class) × IoU.</p>" },
  { id: "noobj", type: "single", diff: 2,
    stem: "<p>Why does YOLOv1 multiply the confidence loss of boxes without an object by λ<sub>noobj</sub> = 0.5?</p>",
    options: [
      ["Empty cells do not affect the metric.", "They do: a confident box in an empty cell is a background false positive."],
      ["Most of the 98 boxes are not responsible for any object; their many 'push to 0' terms would overpower the gradient from the few object boxes and can make training diverge early.", "Correct. With 3 objects, 95 boxes are pushed to 0 against 3 toward their IoU; the weight halves that group."],
      ["To make the loss invariant to box size.", "That is the purpose of predicting √w and √h."],
      ["Because empty cells have no class probabilities.", "True but irrelevant: the weight is on the confidence term, not the class term."]
    ], correct: [1],
    explain: "<p>λ<sub>coord</sub> = 5 complements it by raising the weight of localization. Both are constant per-group weights, an early answer to the imbalance that hard negative mining and the focal loss treat per example.</p>" },
  { id: "sqrt", type: "numeric", diff: 3,
    stem: "<p>YOLO predicts √w. Two boxes have widths w = 0.1 and w = 0.6 (fractions of the image), and both predictions are 0.05 too wide. How many times larger is the squared error on √w for the small box than for the large one? One decimal.</p>",
    answer: 5.05, tol: 0.06, unit: "×",
    mistakes: { 1: "That would be the case for a loss on w itself: (0.05)² for both. The square root changes this.", 6: "That is the first-order estimate w₂/w₁ = 6. The exact values are 0.00505 and 0.00100.", 25.6: "That is the ratio for a log-space target, which measures relative error." },
    explain: "<p>(√0.10 − √0.15)² = 0.00505 and (√0.60 − √0.65)² = 0.00100: a ratio of about 5.05. The first-order formula Δw²/4w gives 6. A log target would give 25.6, closer to how IoU reacts (width IoU 0.67 against 0.92).</p>" },
  { id: "errors", type: "single", diff: 2,
    stem: "<p>The YOLO paper's error analysis on VOC 2007 compared YOLO with Fast R-CNN. What did it find?</p>",
    options: [
      ["YOLO made more background errors and fewer localization errors.", "The opposite."],
      ["YOLO had about twice the share of localization errors (19.0% against 8.6%) and about a third of the background errors (4.75% against 13.6%).", "Correct. The coarse grid hurts localization; global context from the fully connected layers cuts background errors."],
      ["Both had the same error profile; YOLO was just less accurate overall.", "Their profiles were very different, which is why combining them helped."],
      ["YOLO had no classification errors.", "It had 6.75% 'similar' and 4.0% 'other' class errors, more than Fast R-CNN."]
    ], correct: [1],
    explain: "<p>In TIDE's terms (6.1): more Loc, much less Bkg. Re-scoring Fast R-CNN's boxes with YOLO raised its mAP from 71.8 to 75.0.</p>" },
  { id: "ensemble", type: "single", diff: 3,
    stem: "<p>Combining the best Fast R-CNN with YOLO gave +3.2 mAP on VOC 2007, while combining it with other Fast R-CNN models (each also weaker than it) gave only +0.3 to +0.6. What is the best explanation?</p>",
    options: [
      ["YOLO is more accurate than the other Fast R-CNN models.", "Not the reason: YOLO (63.4) is below the 2007-data Fast R-CNN (66.9), which helped only +0.6."],
      ["YOLO's errors are complementary: it rarely fires on background, so boxes it does not confirm are likely Fast R-CNN's background false positives, its largest error type.", "Correct. Ensembles gain from disagreement; two Fast R-CNN variants share their failure modes."],
      ["YOLO runs faster, so the combination is faster.", "The combination runs both detectors, so it is as slow as Fast R-CNN."],
      ["YOLO was trained on more data.", "Both were trained on VOC 2007 + 2012; data is not the explanation."]
    ], correct: [1],
    explain: "<p>Choose ensemble or cascade partners by their error types, not by their mAP alone.</p>" },
  { id: "limits", type: "multi", diff: 3,
    stem: "<p>Which are hard limits of YOLOv1's design, true however well the network is trained? Select all that apply.</p>",
    options: [
      ["A cell can output at most B = 2 objects.", "Correct. A third object center in the same 64 × 64 cell cannot be represented."],
      ["Two objects in one cell share one class distribution, so they cannot be given different classes by their scores.", "Correct. Score = Pr(class) × confidence is an outer product: both boxes rank classes the same way."],
      ["The input must be 448 × 448, because the fully connected layers fix the size of the last feature map.", "Correct. You cannot run the same weights at a higher resolution."],
      ["It cannot detect objects larger than one cell.", "Wrong. w and h are fractions of the whole image; only the center must fall in the cell."]
    ], correct: [0, 1, 2],
    explain: "<p>YOLOv2 removed the fully connected layers and gave each anchor its own class probabilities (6.9).</p>" },
  { id: "count", type: "numeric", diff: 1,
    stem: "<p>SSD300 predicts from maps of size 38, 19, 10, 5, 3 and 1 with 4, 6, 6, 6, 4 and 4 default boxes per position. How many default boxes in total?</p>",
    answer: 8732, tol: 0, unit: "boxes",
    mistakes: { 1940: "That is the number of positions (Σ f²); multiply each map's positions by its boxes per position.", 11620: "Not every map has 6 boxes per position: three have 4.", 9636: "The 38 × 38 map has 4 boxes per position, not 6." },
    explain: "<p>5,776 + 2,166 + 600 + 150 + 36 + 4 = 8,732. Two thirds sit on the 38 × 38 map.</p>" },
  { id: "scale", type: "numeric", diff: 2,
    stem: "<p>With s<sub>min</sub> = 0.2, s<sub>max</sub> = 0.9 and m = 6 maps, what is the side in pixels of the extra square default box on map 3 of a 300 × 300 input? (It has scale √(s₃ s₄).) Whole pixels.</p>",
    answer: 164, tol: 1, unit: "px",
    mistakes: { 144: "That is s₃ × 300 = 0.48 × 300, the regular square box. The extra box sits between s₃ and s₄.", 186: "That is s₄ × 300 = 0.62 × 300.", 165: "Close: √(0.48 · 0.62) = 0.5455, × 300 = 163.7." },
    explain: "<p>Step (0.9 − 0.2)/5 = 0.14, so s₃ = 0.48 and s₄ = 0.62. √(0.48 · 0.62) = 0.546, × 300 ≈ 164 px.</p>" },
  { id: "hnm", type: "single", diff: 2,
    stem: "<p>How does SSD choose which negative default boxes enter the loss?</p>",
    options: [
      ["All negatives are used, weighted by 0.5.", "That is closer to YOLO's λ_noobj. SSD drops most negatives."],
      ["A random sample of 256 boxes, half positive.", "That is the RPN's sampling (6.4)."],
      ["The negatives with the highest confidence loss, at most 3 per positive.", "Correct. The hardest background boxes carry the useful negative gradient; the paper reports faster, more stable training."],
      ["Every box with IoU between 0.4 and 0.5.", "That is an ignore band, as in RetinaNet; SSD selects by loss, not by IoU."]
    ], correct: [2],
    explain: "<p>The focal loss (6.7) replaces this hard cut with a smooth per-box weight.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This YOLO target encoder assigns nearly every object to the bottom-right cell. Why?</p><pre><code># boxes in pixels, image 448 x 448\nS = 7\nfor cx, cy, w, h, c in boxes:\n    i = int(cx * S)\n    j = int(cy * S)\n    i, j = min(i, S-1), min(j, S-1)\n    target[j, i] = encode(cx, cy, w, h, c)</code></pre>",
    options: [
      ["min() should be max().", "That would not clamp anything and would index outside the grid."],
      ["Coordinates are in pixels, but the formula assumes [0, 1] coordinates: cx * S is far larger than S and gets clamped to S − 1. Use int(cx / 448 * S).", "Correct. Mixing pixel and normalized coordinates is one of the most common detection bugs."],
      ["i and j are swapped in target[j, i].", "Row = y, column = x is the usual convention; that line is right."],
      ["S must be even.", "Nothing requires an even grid; YOLOv1 uses 7."]
    ], correct: [1],
    explain: "<p>Assert value ranges in data pipelines (0 ≤ x ≤ 1 for normalized boxes) and visualize encoded targets on a few images before training.</p>" },
  { id: "huang", type: "multi", diff: 3,
    stem: "<p>Which findings come from Huang et al.'s speed/accuracy study (one codebase, one GPU, COCO)? Select all that apply.</p>",
    options: [
      ["With 50 instead of 300 proposals, Faster R-CNN (Inception-ResNet v2) kept 96% of its accuracy at about a third of the running time.", "Correct: proposals are a speed knob inside the family."],
      ["SSD's accuracy depended less on the backbone's ImageNet accuracy than Faster R-CNN's and R-FCN's.", "Correct, reported as an observed correlation."],
      ["SSD was poor on small objects but competitive on large ones.", "Correct, and with the lightest backbones even better on large objects."],
      ["SSD was the most accurate meta-architecture at every running time.", "Wrong: the most accurate points were Faster R-CNN; SSD held the fast end."]
    ], correct: [0, 1, 2],
    explain: "<p>The critical points: SSD with MobileNet or Inception v2 at the fast end (19.3 and 22 minival mAP), R-FCN or Faster R-CNN with ResNet-101 as the sweet spot, Faster R-CNN with Inception-ResNet v2 as the most accurate (35.7).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first arXiv version, earliest first.</p>",
    items: ["OverFeat", "Faster R-CNN", "YOLO", "SSD", "Huang et al., speed/accuracy trade-offs", "RetinaNet"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>December 2013 → early June 2015 → June 2015 → December 2015 → November 2016 → August 2017. Faster R-CNN (1506.01497) appeared a few days before YOLO (1506.02640).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare YOLOv1, SSD and Faster R-CNN: how each assigns training targets, where it predicts from, how it handles background, and what errors it tends to make.",
    model: `<ul>
<li><b>Faster R-CNN:</b> RPN anchors labelled by IoU (above 0.7 positive, below 0.3 negative, plus the best match), 256 sampled per image at up to 1:1; about 300 proposals go to a per-region head with RoI pooling, trained on 64 RoIs per image with up to 25% foreground (IoU ≥ 0.5). Predicts from one stride-16 map (before FPN). Accurate boxes thanks to aligned re-pooling and two refinements; slower (7 fps with VGG-16); weak on small objects without a pyramid.</li>
<li><b>YOLOv1:</b> one responsible cell per object (its center), one responsible box (highest current IoU), one class distribution per cell; predicts from a 7 × 7 map through fully connected layers, so every cell sees the whole image. Background handled by λ<sub>noobj</sub> = 0.5. Few background errors (4.75% of top detections against 13.6% for Fast R-CNN) but many localization errors (19.0% against 8.6%); fails on grouped small objects; 45 fps.</li>
<li><b>SSD:</b> default boxes on six maps; each object matched to its best box and every box with IoU above 0.5, so several positives; hard negatives by confidence loss at 3:1. Convolutional heads, fine maps for small and coarse maps for large objects. Faster and more accurate than Faster R-CNN on VOC (74.3 at 46 fps), weaker on COCO small objects (AP<sub>S</sub> 5.3 against 7.7) because the fine map is shallow.</li>
</ul>
<p><b>Common thread:</b> dense prediction creates imbalance, and each detector answers it differently (sampling, constant weights, hard negatives); assignment rules decide which objects can be learned at all.</p>`,
    must: ["Assignment rule of each detector", "Where each predicts from (maps, heads)", "Typical error profile of each"],
    nice: ["How each handles background imbalance", "Reported speed and accuracy with the setup"],
    senior: ["Why SSD's fine-map predictions are weak (shallow semantics)", "Assignment as the unifying theme, leading to ATSS and Hungarian matching"],
    flags: ["Says SSD uses a region proposal network", "Says YOLO gives an object many positives", "Quotes fps without batch size or hardware"],
    follow: ["How would a feature pyramid help SSD?", "What changed about assignment in YOLOv2?", "When does IoU-based matching fail for thin objects?"] },
  { id: "yololoss", code: "M", label: "Derivation", diff: 2,
    prompt: "Write YOLOv1's loss and justify every weight and design choice in it: λ_coord, λ_noobj, the square roots, and when each term is applied.",
    model: `<p>\\[ \\lambda_{\\text{coord}}\\sum_{ij} \\mathbb{1}^{\\text{obj}}_{ij}\\big[(x-\\hat x)^2 + (y-\\hat y)^2\\big] \\]</p>
<p>\\[ + \\lambda_{\\text{coord}}\\sum_{ij} \\mathbb{1}^{\\text{obj}}_{ij}\\big[(\\sqrt w - \\sqrt{\\hat w})^2 + (\\sqrt h - \\sqrt{\\hat h})^2\\big] \\]</p>
<p>\\[ + \\sum_{ij} \\mathbb{1}^{\\text{obj}}_{ij}(C - \\hat C)^2 + \\lambda_{\\text{noobj}}\\sum_{ij} \\mathbb{1}^{\\text{noobj}}_{ij}(C - \\hat C)^2 \\]</p>
<p>\\[ + \\sum_i \\mathbb{1}^{\\text{obj}}_i\\sum_c \\big(p_i(c) - \\hat p_i(c)\\big)^2. \\]</p>
<ul>
<li><b>Sum-squared error</b> everywhere: simple and easy to optimize, but not aligned with AP (classification as regression, coordinates not IoU).</li>
<li><b>λ<sub>noobj</sub> = 0.5:</b> with 3 objects, 95 of 98 boxes are pushed to confidence 0; unweighted they overpower the object boxes and can make training diverge early. Halved: 47.5 against 3.</li>
<li><b>λ<sub>coord</sub> = 5:</b> raises localization relative to confidence and classification, which is where YOLO is weakest.</li>
<li><b>√w, √h:</b> Δ√w ≈ Δw/(2√w), so the loss ≈ Δw²/4w: a box 6 times smaller pays about 6 times more for the same pixel error. Partial: a log target would make it relative.</li>
<li><b>Confidence target = IoU:</b> makes Pr(class) × confidence rank well-fitting boxes first, which AP needs.</li>
<li><b>Coordinate loss only on the responsible box:</b> the two boxes specialize; <b>class loss only in object cells:</b> Pr(class | object) is undefined without an object.</li>
</ul>`,
    must: ["All terms with their indicators", "Reason for λ_noobj and λ_coord", "The square-root argument with Δw²/4w"],
    nice: ["Confidence target is the IoU and why", "Responsible-box specialization"],
    senior: ["Constant weights vs per-example weighting (hard negatives, focal loss)", "Misalignment of squared error with AP, and what replaced it (BCE, IoU losses)"],
    flags: ["Puts the class loss on every box", "Claims √w makes the loss scale-invariant", "Cannot say what λ_noobj multiplies"],
    follow: ["Why did later YOLOs use binary cross-entropy for classes?", "What does an IoU loss fix that √w does not?", "How does YOLOv2 parametrize box centers?"] },
  { id: "small", code: "D", label: "Debug scenario", diff: 2,
    prompt: "An SSD300 model trained on your traffic-sign dataset detects large signs well but misses most signs smaller than 20 pixels in the 300 × 300 input. Walk through how you would diagnose and fix it.",
    model: `<ul>
<li><b>Measure first:</b> recall by size bin; for missed small signs, check whether any default box had IoU above 0.5 at training time. With the released SSD300 scales, a 20 × 20 object's best default box has IoU 0.44, so it gets only the single forced match; with the paper's formula (smallest box 60 px) the best is 0.11.</li>
<li><b>Default boxes:</b> add smaller scales (for example 15 to 20 px) or a finer map, with aspect ratios that fit signs (near 1:1). Re-check matching counts per size.</li>
<li><b>Resolution:</b> signs that are 60 px in a 1920-pixel frame become 9 px at 300. Use a larger input (SSD512 or more), or crop or tile the region of interest instead of shrinking the whole frame.</li>
<li><b>Features:</b> conv4_3 is shallow and semantically weak; add a top-down pathway (FPN-style) so the fine map has strong features.</li>
<li><b>Assignment:</b> lower the IoU threshold for small objects or use an adaptive rule (ATSS, 6.8) so each small sign gets several positives.</li>
<li><b>Augmentation:</b> keep or strengthen zoom-out expansion; copy-paste small signs; make sure random crops do not cut small signs away.</li>
</ul>`,
    must: ["Default box sizes vs object sizes, checked through matching", "Input resolution or tiling", "Weak semantics of the high-resolution map (FPN)"],
    nice: ["Assignment changes for small objects", "Zoom-out and copy-paste augmentation"],
    senior: ["Size-binned evaluation before changing anything", "Domain-specific crops of the road region to save compute"],
    flags: ["Only lowers the score threshold", "Increases s_max", "Retrains longer without changing anything"],
    follow: ["What exactly does SSD's expansion augmentation do?", "How would you choose aspect ratios from data?", "What does adding a 75 × 75 map cost in boxes and time?"] },
  { id: "why", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why were early one-stage detectors faster but less accurate on COCO than two-stage detectors?",
    model: `<p><b>Faster:</b> one convolutional pass; no proposal stage; no per-region head (Faster R-CNN runs its head on about 300 regions); fixed output size and simple post-processing. About 80% of SSD's time is the backbone itself.</p>
<p><b>Less accurate on COCO:</b></p>
<ul>
<li><b>Imbalance:</b> thousands of dense predictions per image, almost all easy background, dominate the loss; two-stage detectors filter to a few hundred proposals and sample a quarter positives. RetinaNet later showed this was the main cause.</li>
<li><b>No aligned refinement:</b> two-stage heads re-pool features aligned to each proposal and refine the box twice; one-stage boxes come from fixed grid positions in one step.</li>
<li><b>Small objects:</b> fine maps are shallow (SSD's conv4_3), inputs were small for speed (300 px); SSD300's AP<sub>S</sub> was 5.3 against Faster R-CNN's 7.7.</li>
<li><b>Assignment limits:</b> YOLO's one cell and one class; SSD's IoU threshold leaving small objects with one forced match.</li>
</ul>
<p>With FPN and the focal loss, RetinaNet (one stage) overtook the two-stage detectors of its time.</p>`,
    must: ["Where the speed comes from", "Imbalance as the key accuracy reason", "Lack of an aligned second stage"],
    nice: ["Small objects and shallow fine maps", "Assignment constraints"],
    senior: ["RetinaNet's finding and later one-stage parity", "On VOC, SSD was already as accurate: the gap depends on the dataset"],
    flags: ["Says one-stage detectors have fewer parameters and are therefore less accurate", "Ignores imbalance"],
    follow: ["How does the focal loss address imbalance?", "What would a second stage add to a one-stage detector?", "Is a one-stage detector with a large backbone always faster than a two-stage one?"] },
  { id: "choose", code: "S", label: "System design", diff: 3,
    prompt: "A retailer wants on-device detection of products on shelves from a phone camera, at 15 frames per second, plus a nightly server job that re-processes all images at the best accuracy. It is 2017. Which detectors would you choose for each, and how would you justify the choice with numbers?",
    model: `<ul>
<li><b>Frame the budget:</b> 15 fps on device is about 66 ms per frame for everything, including pre- and post-processing. Desktop-GPU timings do not transfer to phones, so shortlist with published frontiers, then measure on the target phone at batch 1.</li>
<li><b>On device:</b> an SSD-style detector with a MobileNet backbone, the fast end of Huang et al.'s frontier (19.3 COCO minival mAP for SSD MobileNet at low resolution). Fully convolutional, no per-region work, exports to TFLite; SSD's accuracy depends little on the backbone, so a small backbone costs little. Check post-processing: in Huang et al. it took about 40 ms for the fastest models.</li>
<li><b>Risk: small, dense products.</b> Shelves have many small, adjacent items: SSD's weak spot. Raise input resolution if the budget allows, check default-box sizes against product sizes with a matching analysis, consider tiling.</li>
<li><b>Nightly server job:</b> latency does not matter, throughput and accuracy do: a Faster R-CNN with a strong backbone at high resolution and 300 proposals (35.7 minival mAP with Inception-ResNet v2), batched. Or, if cost matters, Faster R-CNN ResNet-101 with 100 proposals or R-FCN at the sweet spot (about 30 to 32 mAP at around a tenth of the time).</li>
<li><b>Evaluate by product needs:</b> per-class recall at a fixed precision, small-object AP, and error types (6.1): background false positives may matter more than loose boxes.</li>
</ul>`,
    must: ["Turns 15 fps into a per-frame budget including post-processing", "One-stage on device, two-stage offline, with reasons", "Measure on the target hardware"],
    nice: ["Uses Huang et al.'s frontier points", "Small dense objects as the main risk with mitigation"],
    senior: ["Speed knobs inside a family (proposals, resolution)", "Chooses metrics by product cost (error types, recall at precision)"],
    flags: ["Picks by VOC mAP from the original papers alone", "Ignores post-processing and batch size", "Assumes desktop fps carries over to phones"],
    follow: ["How would your answer change in 2024 with modern YOLOs and RT-DETR?", "How would you distill the server model into the device model?", "What would you log on device to find failures?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l05",
  setup() {
    Dec.init(); Yg.init(); Sd.init(); Fr.init();
    Course.onTheme(() => { Dec.render(); Yg.render(); Sd.render(); Fr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
