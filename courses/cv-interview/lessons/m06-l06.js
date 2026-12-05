/* Lesson 6.6 · Multi-scale features */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = css(color); return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const ce = (a, b) => Math.ceil(a / b);
const G = (x) => (x / 1e9).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " G";
const en = (n) => Math.round(n).toLocaleString("en-US");

/* ResNet-50 v1.5 multiply-adds for an H x W input, layer by layer ("same" padding, stride on the 3x3),
   convolutions only (no classifier). Returns the total and the C2..C5 map sizes. 4.087 G at 224 x 224. */
function r50(H, W) {
  let h = ce(H, 2), w = ce(W, 2), m = h * w * 49 * 3 * 64, C = 64;
  h = ce(h, 2); w = ce(w, 2);
  const out = {};
  [[3, 64, 256, 1], [4, 128, 512, 2], [6, 256, 1024, 2], [3, 512, 2048, 2]].forEach(([n, mid, o, s], si) => {
    for (let b = 0; b < n; b++) {
      const st = b === 0 ? s : 1;
      m += h * w * C * mid;
      const h2 = ce(h, st), w2 = ce(w, st);
      m += h2 * w2 * (9 * mid * mid + mid * o);
      if (b === 0) m += h2 * w2 * C * o;
      h = h2; w = w2; C = o;
    }
    out["C" + (si + 2)] = { h, w, C };
  });
  return { macs: m, out };
}

/* best IoU between a centred square object of size s and centred square anchors of the given sizes */
const sqIoU = (s, a) => Math.pow(Math.min(s, a) / Math.max(s, a), 2);

/* ================= figure: four designs ================= */
const Four = (function () {
  function arrowDefs(svg) {
    const defs = svgEl("defs", {}, svg);
    const mk = svgEl("marker", { id: "d66Arr", viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 6, markerHeight: 6, orient: "auto-start-reverse" }, defs);
    svgEl("path", { d: "M0,0 L8,4 L0,8 z", fill: css("--hot") }, mk);
    const mk2 = svgEl("marker", { id: "d66ArrM", viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 5, markerHeight: 5, orient: "auto-start-reverse" }, defs);
    svgEl("path", { d: "M0,0 L8,4 L0,8 z", fill: css("--muted") }, mk2);
  }
  const bar = (svg, cx, y, w, depth, strong) => svgEl("rect", { x: cx - w / 2, y: y - 6, width: w, height: 12, rx: 2, fill: css("--accent"), "fill-opacity": strong ? 0.9 : [0.12, 0.3, 0.55, 0.85][depth], stroke: css("--accent"), "stroke-width": 1 }, svg);
  const pred = (svg, x, y) => svgEl("line", { x1: x, y1: y, x2: x + 20, y2: y, stroke: css("--hot"), "stroke-width": 1.6, "marker-end": "url(#d66Arr)" }, svg);
  const flow = (svg, x1, y1, x2, y2, dash) => svgEl("line", Object.assign({ x1, y1, x2, y2, stroke: css("--muted"), "stroke-width": 1, "marker-end": "url(#d66ArrM)" }, dash ? { "stroke-dasharray": "3 2" } : {}), svg);
  function render() {
    const svg = $("#d66Four"); if (!svg) return; svg.innerHTML = ""; arrowDefs(svg);
    const Y = [140, 112, 84, 56], Wd = [64, 50, 36, 22];
    [["(a) Image pyramid", 0, 0], ["(b) Single map", 180, 0], ["(c) Hierarchy (SSD)", 0, 165], ["(d) FPN", 180, 165]].forEach(([t, ox, oy], k) => {
      const g = svgEl("g", { transform: `translate(${ox},${oy})` }, svg);
      svgEl("rect", { x: 3, y: 3, width: 174, height: 158, rx: 8, fill: "none", stroke: css("--line") }, g);
      txt(g, { x: 90, y: 20, "text-anchor": "middle" }, t, "--ink");
      if (k === 0) {
        [[56, 36, 126], [42, 28, 84], [28, 18, 46]].forEach(([w, h, y]) => {
          svgEl("rect", { x: 14, y: y - h / 2, width: w, height: h, fill: css("--sunk"), stroke: css("--muted") }, g);
          flow(g, 14 + w + 3, y, 86, y);
          svgEl("rect", { x: 90, y: y - 6, width: w * 0.7, height: 12, rx: 2, fill: css("--accent"), "fill-opacity": 0.9, stroke: css("--accent") }, g);
          pred(g, 90 + w * 0.7 + 4, y);
        });
        txt(g, { x: 14, y: 156 }, "image at 3 scales", "--muted");
        return;
      }
      const cx = k === 3 ? 48 : 70;
      Y.forEach((y, i) => { bar(g, cx, y, Wd[i], i, false); if (i < 3) flow(g, cx, y - 7, cx, Y[i + 1] + 7); });
      txt(g, { x: cx, y: 156, "text-anchor": "middle" }, "bottom-up", "--muted");
      if (k === 1) pred(g, cx + Wd[3] / 2 + 4, Y[3]);
      if (k === 2) [1, 2, 3].forEach(i => pred(g, cx + Wd[i] / 2 + 4, Y[i]));
      if (k === 3) {
        const rx = 122;
        Y.forEach((y, i) => {
          bar(g, rx, y, Wd[i], 3, true);
          flow(g, cx + Wd[i] / 2 + 2, y, rx - Wd[i] / 2 - 3, y, true);
          if (i < 3) flow(g, rx, Y[i + 1] + 7, rx, y - 7);
          pred(g, rx + Wd[i] / 2 + 3, y);
        });
        txt(g, { x: rx, y: 156, "text-anchor": "middle" }, "top-down", "--muted");
      }
    });
  }
  return { render };
})();

/* ================= which level sees the object ================= */
const Lv = (function () {
  const SIZES = [8, 12, 16, 20, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 448, 512, 640, 768, 896, 1024];
  let mode = 0;
  const levels = () => mode === 0 ? [2, 3, 4, 5, 6] : [3, 4, 5, 6, 7];
  const anchorsOf = (l) => mode === 0 ? [32 * Math.pow(2, l - 2)] : [0, 1, 2].map(j => 32 * Math.pow(2, l - 3) * Math.pow(2, j / 3));
  function render() {
    const s = SIZES[+$("#d66LvS").value]; $("#d66LvSOut").textContent = s;
    const raw = 4 + Math.log2(s / 224), k = Math.max(2, Math.min(5, Math.floor(raw)));
    /* best anchor over all levels */
    let best = { iou: -1 };
    levels().forEach(l => anchorsOf(l).forEach(a => { const v = sqIoU(s, a); if (v > best.iou + 1e-12) best = { iou: v, l, a }; }));
    const hi = mode === 0 ? k : best.l;
    /* architecture */
    const A = $("#d66LvArch"); A.innerHTML = "";
    const yOf = l => 292 - (l - 2) * 50, bw = l => l <= 5 ? 104 - (l - 2) * 20 : (l === 6 ? 34 : 24);
    const CX = 66, PX = 222;
    [2, 3, 4, 5].forEach(l => {
      const y = yOf(l), w = bw(l);
      svgEl("rect", { x: CX - w / 2, y: y - 13, width: w, height: 26, rx: 4, fill: css("--sunk"), stroke: css("--muted") }, A);
      txt(A, { x: CX, y: y + 4, "text-anchor": "middle" }, `C${l}`, "--ink");
      if (l < 5) svgEl("line", { x1: CX, y1: y - 13, x2: CX, y2: yOf(l + 1) + 13, stroke: css("--muted"), "stroke-width": 1.2 }, A);
      const used = !(mode === 1 && l === 2);
      svgEl("line", Object.assign({ x1: CX + w / 2, y1: y, x2: PX - w / 2, y2: y, stroke: css(used ? "--accent" : "--line"), "stroke-width": 1.2, "stroke-dasharray": "4 3" }), A);
    });
    txt(A, { x: (CX + PX) / 2, y: yOf(2) - 18, "text-anchor": "middle" }, "1×1 lateral", "--muted");
    const plv = mode === 0 ? [2, 3, 4, 5, 6] : [2, 3, 4, 5, 6, 7];
    plv.forEach(l => {
      const y = l === 7 ? yOf(6) - 46 : yOf(l), w = bw(l), on = l === hi, used = !(mode === 1 && l === 2);
      svgEl("rect", { x: PX - w / 2, y: y - 13, width: w, height: 26, rx: 4, fill: css(on ? "--hot" : "--accent-soft"), "fill-opacity": on ? 0.4 : (used ? 1 : 0.35), stroke: css(on ? "--hot" : (used ? "--accent" : "--line")), "stroke-width": on ? 2.5 : 1 }, A);
      txt(A, { x: PX, y: y + 4, "text-anchor": "middle" }, `P${l}`, used ? "--ink" : "--muted");
      if (l < 5) svgEl("line", { x1: PX, y1: yOf(l + 1) + 13, x2: PX, y2: y - 13, stroke: css("--accent"), "stroke-width": 1.2 }, A);
    });
    if (mode === 0) svgEl("line", { x1: PX, y1: yOf(5) - 13, x2: PX, y2: yOf(6) + 13, stroke: css("--accent"), "stroke-width": 1.2, "stroke-dasharray": "2 2" }, A);
    else {
      svgEl("path", { d: `M ${CX + bw(5) / 2} ${yOf(5) - 6} C 140 ${yOf(5) - 30}, 170 ${yOf(6)}, ${PX - bw(6) / 2} ${yOf(6)}`, fill: "none", stroke: css("--accent"), "stroke-width": 1.2 }, A);
      svgEl("line", { x1: PX, y1: yOf(6) - 13, x2: PX, y2: yOf(6) - 46 + 13, stroke: css("--accent"), "stroke-width": 1.2 }, A);
    }
    txt(A, { x: CX, y: 324, "text-anchor": "middle" }, "bottom-up", "--muted");
    txt(A, { x: PX, y: 324, "text-anchor": "middle" }, mode === 0 ? "top-down, 2× up" : "P6, P7 from C5", "--muted");
    /* cells per level */
    const S = $("#d66LvCells"); S.innerHTML = "";
    const CELL = 14, MAXC = 20;
    levels().forEach((l, i) => {
      const st = Math.pow(2, l), cells = s / st, y = 22 + i * 62;
      const an = anchorsOf(l), bi = Math.max(...an.map(a => sqIoU(s, a)));
      const tag = (mode === 0 && l === k ? " · RoI" : "") + (l === best.l ? " · best anchor" : "");
      txt(S, { x: 6, y }, `P${l} · stride ${st} · ${cells >= 10 ? cells.toFixed(1) : cells.toFixed(2)} cells${tag}`, tag ? "--hot" : "--ink");
      txt(S, { x: 6, y: y + 15 }, `anchor${an.length > 1 ? "s" : ""} ${an.map(a => Math.round(a)).join(", ")} · best IoU ${bi.toFixed(2)}`, "--muted");
      const n = Math.min(MAXC, Math.max(1, Math.ceil(cells)));
      for (let c = 0; c < n; c++) svgEl("rect", { x: 6 + c * CELL, y: y + 22, width: CELL - 1, height: CELL - 1, fill: css("--sunk"), stroke: css("--line"), "stroke-width": 0.5 }, S);
      svgEl("rect", { x: 6, y: y + 25, width: Math.max(1.5, Math.min(MAXC, cells) * CELL), height: CELL - 7, rx: 2, fill: css(tag ? "--hot" : "--accent"), "fill-opacity": 0.75 }, S);
      if (cells > MAXC) txt(S, { x: 6 + MAXC * CELL + 3, y: y + 33 }, "…", "--muted");
    });
    const kk = Math.pow(2, hi);
    $("#d66LvRes").innerHTML = resHTML([
      mode === 0 ? ["RoI level", `P${k}`, `⌊4 + log₂(${s}/224)⌋ = ⌊${raw.toFixed(2)}⌋${Math.floor(raw) !== k ? `, clamped to ${k}` : ""}`] : ["RoI level", "none", "one-stage: every level predicts directly"],
      ["Best anchor", `${Math.round(best.a)} px on P${best.l}`, `IoU ${best.iou.toFixed(3)} for a centred square object`],
      [mode === 0 ? "Object at the RoI level" : "Object at the best level", `${(s / kk).toFixed(1)} cells`, mode === 0 ? `${(s / kk / 7).toFixed(2)} cells per 7 × 7 bin` : `stride ${kk}`]
    ]);
  }
  function init() {
    segInit("d66LvM", mode, v => { mode = v; render(); });
    $("#d66LvS").addEventListener("input", render); render();
  }
  return { init, render };
})();

/* ================= pyramid cost calculator ================= */
const Pc = (function () {
  let py = 0, d = 256;
  const SCALES = [[1], [0.75, 1, 1.25], [0.5, 0.75, 1, 1.25, 1.5]];
  function cost(H, W, useP2) {
    const R = r50(H, W); let neck = 0, head = 0, anchors = 0; const per = [];
    [2, 3, 4, 5, 6].forEach(l => {
      if (l === 2 && !useP2) return;
      const dims = l <= 5 ? R.out["C" + l] : { h: ce(R.out.C5.h, 2), w: ce(R.out.C5.w, 2) };
      const n = dims.h * dims.w;
      const nk = l <= 5 ? n * (R.out["C" + l].C * d + 9 * d * d) : 0;
      neck += nk; head += n * (9 * d * d + d * 15); anchors += 3 * n;
      per.push({ l, nk, n });
    });
    return { back: R.macs, neck, head, total: R.macs + neck + head, anchors, per };
  }
  function render() {
    const H = +$("#d66PcH").value, W = Math.round(H * 5 / 3), useP2 = $("#d66PcP2").checked;
    $("#d66PcHOut").textContent = H;
    const c = cost(H, W, useP2);
    const pyr = SCALES[py].reduce((a, s) => a + cost(Math.round(H * s), Math.round(W * s), useP2).total, 0);
    const sumS2 = SCALES[py].reduce((a, s) => a + s * s, 0);
    const svg = $("#d66PcSvg"); svg.innerHTML = "";
    const x0 = 6, x1 = 270, mx = Math.max(pyr, c.total), sc = v => v / mx * (x1 - x0);
    const rows = [["Backbone only", [[c.back, "--muted"]]], ["Backbone + FPN neck + RPN head", [[c.back, "--muted"], [c.neck, "--accent"], [c.head, "--good"]]], [`Image pyramid, ${SCALES[py].length} scale${py ? "s" : ""} (each with neck and head)`, [[pyr, "--hot"]]]];
    rows.forEach(([lab, segs], i) => {
      const y = 20 + i * 52;
      txt(svg, { x: x0, y }, lab, "--ink");
      let x = x0; segs.forEach(([v, col]) => { svgEl("rect", { x, y: y + 6, width: Math.max(1.5, sc(v)), height: 22, fill: css(col), "fill-opacity": 0.8 }, svg); x += sc(v); });
      const tot = segs.reduce((a, s) => a + s[0], 0);
      txt(svg, { x: x + 6, y: y + 22 }, G(tot), "--ink");
    });
    const ly = 182;
    [["backbone", "--muted"], ["FPN neck", "--accent"], ["RPN head", "--good"], ["pyramid", "--hot"]].forEach(([l, col], i) => {
      svgEl("rect", { x: 6 + i * 88, y: ly - 9, width: 10, height: 10, fill: css(col), "fill-opacity": 0.8 }, svg);
      txt(svg, { x: 20 + i * 88, y: ly }, l, "--muted");
    });
    txt(svg, { x: 6, y: 210 }, `input ${H} × ${W}, multiply–adds per image`, "--muted");
    const p2 = c.per.find(p => p.l === 2);
    $("#d66PcRes").innerHTML = resHTML([
      ["Backbone", G(c.back), `ResNet-50 at ${H} × ${W}`],
      ["FPN neck", G(c.neck), `${(100 * c.neck / c.back).toFixed(0)}% of the backbone · ${c.per.filter(p => p.l <= 5).map(p => `P${p.l} ${(p.nk / 1e9).toFixed(1)}`).join(", ")}`],
      ["RPN head", G(c.head), `3×3 (${d} ch) + 1×1 outputs on ${useP2 ? "P2" : "P3"}–P6`],
      ["Anchors", en(c.anchors), p2 ? `${(100 * 3 * p2.n / c.anchors).toFixed(1)}% of them on P2` : "P3–P6 only"],
      ["Image pyramid", `${(pyr / c.total).toFixed(2)}×`, `the single-scale total · Σ s² = ${sumS2.toFixed(3)}`]
    ]);
  }
  function init() {
    segInit("d66PcP", py, v => { py = v; render(); });
    segInit("d66PcD", d, v => { d = v; render(); });
    $("#d66PcH").addEventListener("input", render); $("#d66PcP2").addEventListener("change", render); render();
  }
  return { init, render, cost };
})();

/* ================= fusion weights ================= */
const Fu = (function () {
  const I = [1.0, 0.2, -0.6], EPS = 1e-4;
  const PRE = [[1, 1, 1], [2, 1, -1], [-0.5, -0.5, -0.5], [3, 0.1, 0.1]];
  let n = 3;
  function fuse(wh, method) {
    const m = wh.length; let w, g;
    if (method === 0) { w = wh.map(() => 1); g = null; }
    if (method === 1) { w = wh.slice(); g = I.slice(0, m); }
    if (method === 2) { const mx = Math.max(...wh), e = wh.map(v => Math.exp(v - mx)), z = e.reduce((a, b) => a + b, 0); w = e.map(v => v / z); }
    if (method === 3) { const r = wh.map(v => Math.max(0, v)), z = r.reduce((a, b) => a + b, 0) + EPS; w = r.map(v => v / z); }
    const O = w.reduce((a, v, i) => a + v * I[i], 0);
    if (method === 2) g = w.map((p, i) => p * (I[i] - O));
    if (method === 3) { const z = wh.map(v => Math.max(0, v)).reduce((a, b) => a + b, 0) + EPS; g = wh.map((v, i) => v > 0 ? (I[i] - O) / z : 0); }
    return { w, O, g };
  }
  const NAMES = ["Plain sum (FPN)", "Unbounded", "Softmax", "Fast normalized"];
  const COLS = ["--accent", "--good", "--hot"];
  const f3 = v => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3).replace("-", "−");
  function render() {
    const wh = [1, 2, 3].slice(0, n).map(i => +$("#d66FuW" + i).value);
    [1, 2, 3].forEach(i => { $("#d66FuW" + i + "o").textContent = (+$("#d66FuW" + i).value).toFixed(2); });
    $("#d66FuC3").style.display = n === 3 ? "" : "none";
    const R = [0, 1, 2, 3].map(m => fuse(wh, m));
    const svg = $("#d66FuSvg"); svg.innerHTML = "";
    const Z = 70, SC = 70, top = 26;
    txt(svg, { x: Z, y: 12, "text-anchor": "middle" }, "0", "--muted");
    txt(svg, { x: Z + SC, y: 12, "text-anchor": "middle" }, "1", "--muted");
    txt(svg, { x: Z + 2 * SC, y: 12, "text-anchor": "middle" }, "2", "--muted");
    txt(svg, { x: Z + 3 * SC, y: 12, "text-anchor": "middle" }, "3", "--muted");
    [0, 1, 2, 3].forEach(t => svgEl("line", { x1: Z + t * SC, y1: 16, x2: Z + t * SC, y2: top + 4 * (16 + n * 14 + 12) - 8, stroke: css("--line"), "stroke-width": t ? 0.6 : 1.2 }, svg));
    const rowH = 16 + n * 14 + 12;
    R.forEach((r, m) => {
      const y = top + m * rowH;
      txt(svg, { x: 4, y: y + 10 }, NAMES[m], "--ink");
      txt(svg, { x: 352, y: y + 10, "text-anchor": "end" }, `O = ${f3(r.O)}`, "--ink");
      r.w.forEach((v, i) => {
        const by = y + 16 + i * 14, x = v >= 0 ? Z : Z + v * SC, wd = Math.max(v === 0 ? 0 : 1, Math.abs(v) * SC);
        txt(svg, { x: 4, y: by + 9 }, `w${"₁₂₃"[i]}`, "--muted");
        svgEl("rect", { x, y: by, width: Math.min(wd, 3 * SC + Z - x), height: 10, rx: 2, fill: css(v < 0 ? "--bad" : COLS[i]), "fill-opacity": 0.8 }, svg);
        txt(svg, { x: Math.max(Z, x + wd) + 4, y: by + 9 }, f3(v), "--muted");
      });
    });
    const head = `<thead><tr><th>Rule</th>${wh.map((_, i) => `<th class="num">w${"₁₂₃"[i]}</th>`).join("")}<th class="num">Σ w</th><th class="num">O</th><th class="num">∂O/∂ŵ</th></tr></thead>`;
    const body = R.map((r, m) => `<tr><td>${NAMES[m]}</td>${r.w.map(v => `<td class="num">${f3(v)}</td>`).join("")}<td class="num">${f3(r.w.reduce((a, b) => a + b, 0))}</td><td class="num">${f3(r.O)}</td><td class="num">${r.g ? r.g.map(f3).join(", ") : "none (fixed)"}</td></tr>`).join("");
    $("#d66FuTab").innerHTML = head + `<tbody>${body}</tbody>`;
  }
  function init() {
    segInit("d66FuN", n, v => { n = v; render(); });
    const setP = segInit("d66FuP", 0, v => { PRE[v].forEach((x, i) => { $("#d66FuW" + (i + 1)).value = x; }); render(); });
    [1, 2, 3].forEach(i => $("#d66FuW" + i).addEventListener("input", () => { setP(-1); render(); }));
    render();
  }
  return { init, render, fuse };
})();

/* ================= small-object planner ================= */
const Sp = (function () {
  const IMGS = [[1920, 1080], [3840, 2160], [8192, 8192]];
  const OBJ = [4, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 96, 128, 192, 256];
  let img = 1, mode = 0, fin = 3, tile = 640;
  const HEAD_PER_POS = 8 * 9 * 256 * 256 + 9 * 256 * (9 * 80) + 9 * 256 * (9 * 4);
  function det(H, W, f) {
    const R = r50(H, W); let neck = 0, head = 0;
    const dims = {};
    for (let l = f; l <= 5; l++) { const c = R.out["C" + l]; dims[l] = [c.h, c.w]; neck += c.h * c.w * (c.C * 256 + 9 * 256 * 256); }
    dims[6] = [ce(R.out.C5.h, 2), ce(R.out.C5.w, 2)]; dims[7] = [ce(dims[6][0], 2), ce(dims[6][1], 2)];
    neck += dims[6][0] * dims[6][1] * 9 * 2048 * 256 + dims[7][0] * dims[7][1] * 9 * 256 * 256;
    for (let l = f; l <= 7; l++) head += dims[l][0] * dims[l][1] * HEAD_PER_POS;
    return { back: R.macs, neck, head, total: R.macs + neck + head };
  }
  const nTiles = (L, t, o) => L <= t ? 1 : Math.ceil((L - t) / (t - o)) + 1;
  function plan() {
    const [W, H] = IMGS[img], obj = OBJ[+$("#d66SpObj").value];
    const ov = Math.round(tile * +$("#d66SpOv").value / 100);
    let k, passes, cost, inW, inH, nx = 1, ny = 1;
    if (mode === 0) {
      const L = +$("#d66SpIn").value; k = L / Math.max(W, H);
      inW = Math.round(W * k); inH = Math.round(H * k); passes = 1; cost = det(inH, inW, fin);
    } else {
      k = 1; inW = Math.min(tile, W); inH = Math.min(tile, H);
      nx = nTiles(W, tile, ov); ny = nTiles(H, tile, ov); passes = nx * ny;
      const c1 = det(inH, inW, fin); cost = { back: c1.back * passes, neck: c1.neck * passes, head: c1.head * passes, total: c1.total * passes };
    }
    const kb = 640 / Math.max(W, H), base = det(Math.round(H * kb), Math.round(W * kb), 3).total;
    const s = obj * k, stride = Math.pow(2, fin), cells = s / stride;
    let best = { iou: -1 };
    for (let l = fin; l <= 7; l++) for (let j = 0; j < 3; j++) { const a = 4 * Math.pow(2, l) * Math.pow(2, j / 3), v = sqIoU(s, a); if (v > best.iou) best = { iou: v, a, l }; }
    return { W, H, obj, ov, k, passes, cost, inW, inH, nx, ny, base, s, stride, cells, best };
  }
  function render() {
    $("#d66SpObjO").textContent = OBJ[+$("#d66SpObj").value];
    $("#d66SpInO").textContent = $("#d66SpIn").value;
    $("#d66SpOvO").textContent = $("#d66SpOv").value;
    $("#d66SpInC").style.display = mode === 0 ? "" : "none";
    $("#d66SpTC").style.display = mode === 1 ? "" : "none";
    $("#d66SpOvC").style.display = mode === 1 ? "" : "none";
    const p = plan();
    /* image with input or tiles */
    const A = $("#d66SpImgSvg"); A.innerHTML = "";
    const sc = Math.min(300 / p.W, 160 / p.H), iw = p.W * sc, ih = p.H * sc, ox = (320 - iw) / 2, oy = 8;
    svgEl("rect", { x: ox, y: oy, width: iw, height: ih, fill: css("--sunk"), stroke: css("--muted") }, A);
    if (mode === 1) {
      const step = tile - p.ov;
      for (let r = 0; r < p.ny; r++) for (let c = 0; c < p.nx; c++) {
        const tx = Math.min(c * step, p.W - Math.min(tile, p.W)), ty = Math.min(r * step, p.H - Math.min(tile, p.H));
        svgEl("rect", { x: ox + tx * sc, y: oy + ty * sc, width: Math.min(tile, p.W) * sc, height: Math.min(tile, p.H) * sc, fill: css((r + c) % 2 ? "--accent" : "--good"), "fill-opacity": 0.12, stroke: css("--accent"), "stroke-width": 0.6 }, A);
      }
    }
    const os = Math.max(2.5, p.obj * sc);
    svgEl("rect", { x: ox + 0.62 * iw, y: oy + 0.55 * ih, width: os, height: os, fill: css("--hot"), stroke: css("--hot") }, A);
    txt(A, { x: 160, y: oy + ih + 18, "text-anchor": "middle" }, mode === 0 ? `${p.W} × ${p.H} → network input ${p.inW} × ${p.inH}` : `${p.passes} tiles (${p.nx} × ${p.ny}) of ${p.inW} × ${p.inH}, step ${tile - p.ov}`, "--ink");
    txt(A, { x: 160, y: oy + ih + 34, "text-anchor": "middle" }, `object (orange) ${p.obj} px in the image`, "--muted");
    /* object on the finest grid */
    const B = $("#d66SpObjSvg"); B.innerHTML = "";
    const anchorCells = 4; /* the smallest anchor is 4 × stride: 4 cells of the finest level */
    const span = Math.max(p.cells, anchorCells), R = Math.min(48, Math.ceil(span) + 3), cp = 168 / R, gx = 12, gy = 10;
    for (let i = 0; i <= R; i++) {
      svgEl("line", { x1: gx + i * cp, y1: gy, x2: gx + i * cp, y2: gy + R * cp, stroke: css("--line"), "stroke-width": 0.6 }, B);
      svgEl("line", { x1: gx, y1: gy + i * cp, x2: gx + R * cp, y2: gy + i * cp, stroke: css("--line"), "stroke-width": 0.6 }, B);
    }
    const ctr = gx + (Math.floor(R / 2) + 0.35) * cp, cy = gy + (Math.floor(R / 2) + 0.35) * cp;
    const os2 = Math.max(1.5, p.cells * cp), as2 = anchorCells * cp;
    svgEl("rect", { x: ctr - as2 / 2, y: cy - as2 / 2, width: as2, height: as2, fill: "none", stroke: css("--accent"), "stroke-width": 1.5, "stroke-dasharray": "4 3" }, B);
    svgEl("rect", { x: ctr - os2 / 2, y: cy - os2 / 2, width: os2, height: os2, fill: css("--hot"), "fill-opacity": 0.75, stroke: css("--hot") }, B);
    const tx = gx + R * cp + 10;
    txt(B, { x: tx, y: 24 }, `P${fin} grid`, "--ink");
    txt(B, { x: tx, y: 40 }, `cell = ${p.stride} px`, "--muted");
    txt(B, { x: tx, y: 62 }, "orange:", "--hot");
    txt(B, { x: tx, y: 76 }, `object, ${p.s < 10 ? p.s.toFixed(1) : Math.round(p.s)} px`, "--muted");
    txt(B, { x: tx, y: 98 }, "dashed:", "--accent");
    txt(B, { x: tx, y: 112 }, `smallest anchor,`, "--muted");
    txt(B, { x: tx, y: 126 }, `${4 * p.stride} px`, "--muted");
    const c = p.cost;
    $("#d66SpRes").innerHTML = resHTML([
      ["Object at the input", `${p.s < 10 ? p.s.toFixed(1) : p.s.toFixed(0)} px`, mode === 0 ? `scaled by ${p.k.toFixed(3)}` : "native resolution"],
      [`Width in P${fin} cells`, p.cells < 10 ? p.cells.toFixed(2) : p.cells.toFixed(1), `stride ${p.stride}${fin === 2 ? ` · ${(p.s / 8).toFixed(2)} cells of P3` : ""}`],
      ["Best anchor IoU", p.best.iou.toFixed(3), `${Math.round(p.best.a)}-px anchor on P${p.best.l} · ${p.best.iou >= 0.5 ? "positive (≥ 0.5)" : "below RetinaNet's 0.5"}`],
      ["Forward passes", String(p.passes), `${(p.passes * p.inW * p.inH / 1e6).toFixed(1)} M pixels, ${(p.passes * p.inW * p.inH / (p.W * p.H)).toFixed(2)}× the image`],
      ["Compute", G(c.total), `${(c.total / p.base).toFixed(1)}× the 640-px baseline · head ${(100 * c.head / c.total).toFixed(0)}%`],
      ["Never cut by a tile", mode === 1 ? `≤ ${p.ov} px` : "n/a", mode === 1 ? "objects up to the overlap are whole in some tile" : "one pass sees the whole image"]
    ]);
  }
  function init() {
    segInit("d66SpImg", img, v => { img = v; render(); });
    segInit("d66SpMode", mode, v => { mode = v; render(); });
    segInit("d66SpLv", fin, v => { fin = v; render(); });
    segInit("d66SpT", tile, v => { tile = v; render(); });
    ["d66SpObj", "d66SpIn", "d66SpOv"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render, plan, det };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["The scale problem", "Deep maps: strong semantics, coarse grid. Shallow maps: fine grid, weak semantics. A detector needs both, for objects whose sizes differ by about 20× (SNIP's 10%/90% COCO sizes)."],
  ["COCO size classes", "Mask area: small &lt; 32² px (about 41% of objects), medium 32²–96² (34%), large &gt; 96² (24%). AP<sub>S</sub> is always the lowest."],
  ["FPN in four steps", "C2–C5 (strides 4–32) → 1×1 laterals to 256 → top-down: 2× nearest upsample + add → 3×3 on each sum = P2–P5. P6 = P5 subsampled (stride 2). No nonlinearities. 3.34 M weights."],
  ["Why the 3×3 after merging?", "Nearest upsampling copies values into blocks; the 3×3 smooths the block edges (aliasing)."],
  ["Anchors in FPN's RPN", "One size per level: 32², 64², 128², 256², 512² on P2–P6; ratios 1:2, 1:1, 2:1 (15 shapes, 3 per position); one shared head; labels at IoU 0.7 / 0.3."],
  ["RoI level rule", "k = ⌊4 + log₂(√(wh)/224)⌋, clamped to 2–5. 112 → P3, 224 → P4, 448 → P5; every unclamped RoI spans 14–28 cells of its level."],
  ["What FPN bought (ResNet-50, COCO minival)", "RPN AR@1k 48.3 → 56.3, AR<sub>S</sub> 32.0 → 44.9. Faster R-CNN AP 31.6 → 33.9, AP<sub>S</sub> 13.2 → 17.8. 0.148 s per image against 0.32 s. Test-dev (R-101): 36.2 AP."],
  ["P2's share", "About 75% of positions, anchors and per-position cost. At 800 × 1333: neck 60.6 G with P2, 16.8 G without; 267,069 anchors against 66,669."],
  ["PANet", "Bottom-up path N2–N5 after FPN (fewer than 10 layers from P2 to the top) + adaptive feature pooling: each RoI pooled from all levels, fused by max. Each part adds just under a point of box AP."],
  ["BiFPN's fast normalized fusion", "O = Σ wᵢ Iᵢ / (ε + Σ wⱼ), wᵢ = ReLU(ŵᵢ), ε = 10⁻⁴. Same AP as softmax (within 0.11), 1.26–1.31× faster on GPU. Weights start at 1."],
  ["SNIP and SNIPER", "SNIP: image pyramid, but each object back-propagates only at scales where its size is in a valid range; out-of-range anchors are ignored, not negatives. SNIPER: same on 512 × 512 chips, about 5 per image, about 30% more pixels than single-scale."],
  ["ViTDet's simple pyramid", "From the ViT's stride-16 map: max-pool → 1/32, map → 1/16, one or two 2× deconvolutions → 1/8, 1/4. No top-down path; matches or beats FPN (51.2 against 50.3/50.9 box AP, ViT-B)."],
  ["Tiling arithmetic", "n = ⌈(W − t)/(t − o)⌉ + 1 per axis; overlap o ≥ the largest object you need whole; compute linear in tiles, memory of one tile; merge with NMS; add a full-image pass for large objects."]
];

/* ================= questions ================= */
const QS = [
  { id: "topdown", type: "single", diff: 1,
    stem: "<p>SSD already predicts from several feature maps of different strides. What does FPN's top-down pathway add?</p>",
    options: [
      ["Fewer parameters than SSD's extra layers.", "FPN adds parameters (about 3.3 M for laterals and output convolutions); saving weights is not its purpose."],
      ["Deep, semantically strong features at every fine resolution: the coarse top map is upsampled and added to each finer backbone map, so fine levels no longer rely on shallow features alone.", "Correct. SSD's fine prediction maps come from early layers (conv4_3 is VGG's tenth convolution). FPN carries C5's semantics down to stride 4 while the laterals keep each level's precise positions."],
      ["It removes the need for anchors.", "FPN's RPN and RetinaNet both use anchors; anchor-free detectors are a separate idea (lesson 6.8)."],
      ["It makes the backbone itself run faster.", "The backbone is unchanged. FPN-based Faster R-CNN is faster than the C4 baseline because the per-RoI head became lighter, not because of the top-down path."]
    ], correct: [1],
    explain: "<p>FPN's ablation shows why: a pyramid of raw backbone maps (no top-down path) gave small-object recall 30.5, worse than one C4 map (32.0); with the top-down path, 44.9.</p>" },
  { id: "parts", type: "multi", diff: 2,
    stem: "<p>Which of these are part of the original FPN (Lin et al., 2017)? Select all that apply.</p>",
    options: [
      ["1×1 lateral convolutions mapping C2–C5 to 256 channels", "Correct. They make all levels the same width so they can be added and share one head."],
      ["2× nearest-neighbour upsampling in the top-down path", "Correct. The paper chose it for simplicity."],
      ["A 3×3 convolution after each merge", "Correct. It reduces the aliasing that upsampling causes."],
      ["Concatenating the upsampled and lateral maps", "No: FPN adds them element-wise. Concatenation appears in U-Net and in YOLOv4's modified PAN."],
      ["A ReLU after every neck convolution", "No: the paper found nonlinearities in these extra layers had little effect and left them out. PANet's extra path does use ReLUs."]
    ], correct: [0, 1, 2],
    explain: "<p>P6, used by the RPN, is P5 subsampled with stride 2. C1 is not used because of its memory footprint.</p>" },
  { id: "roi112", type: "numeric", diff: 1,
    stem: "<p>Using FPN's rule \\(k = \\lfloor 4 + \\log_2(\\sqrt{wh}/224) \\rfloor\\), which level \\(k\\) pools a 112 × 112 RoI?</p>",
    answer: 3, tol: 0.1, unit: "",
    mistakes: { 4: "4 is for a 224-pixel RoI. Halving the size subtracts one level: log₂(112/224) = −1.", 5: "Smaller objects go to finer levels, which have lower numbers." },
    explain: "<p>\\(\\log_2(112/224) = -1\\), so \\(k = 3\\): P3 at stride 8, where the RoI spans 14 cells, 2 per 7 × 7 bin.</p>" },
  { id: "roi50", type: "numeric", diff: 2,
    stem: "<p>A proposal is 50 × 150 pixels. Which level \\(k\\) does FPN's rule assign (after clamping to 2–5)?</p>",
    answer: 2, tol: 0.1, unit: "",
    mistakes: { 3: "√(50 · 150) = 86.6 and 4 + log₂(86.6/224) = 2.63; FPN floors, so k = 2. You may have rounded, or used the longer side (150 px gives 3.42).", 4: "224 pixels maps to P4; this box is much smaller than that." },
    explain: "<p>\\(\\sqrt{7500} = 86.6\\); \\(4 + \\log_2(0.387) = 4 - 1.37 = 2.63\\); \\(\\lfloor 2.63 \\rfloor = 2\\). On P2 it spans 21.7 cells. Every box under 112 pixels goes to P2.</p>" },
  { id: "p2anch", type: "numeric", diff: 2,
    stem: "<p>FPN's RPN uses 3 anchors per position. How many anchors does level P2 (stride 4) have on an 800 × 1333 input? Map sizes round up.</p>",
    answer: 200400, tol: 0.5, unit: "",
    mistakes: { 66800: "That is the number of positions, 200 × 334. Multiply by 3 anchors.", 50100: "That is P3 (stride 8): 100 × 167 × 3.", 267069: "That is all levels P2–P6 together; P2 alone is three quarters of it.", 199800: "⌈1333/4⌉ = 334, not 333: 200 × 333 × 3 misses the last column of positions." },
    explain: "<p>\\(\\lceil 800/4 \\rceil \\cdot \\lceil 1333/4 \\rceil \\cdot 3 = 200 \\cdot 334 \\cdot 3 = 200{,}400\\), 75.0% of the 267,069 anchors on P2–P6.</p>" },
  { id: "pyr", type: "numeric", diff: 1,
    stem: "<p>An image pyramid runs the backbone at scales 0.5, 0.75, 1, 1.25 and 1.5 of the image. How many single-scale passes does that cost? Three decimals.</p>",
    answer: 5.625, tol: 0.005, unit: "×",
    mistakes: { 5: "Five scales are not five passes: cost scales with pixels, so square each scale.", 3.125: "That is the three-scale set {0.75, 1, 1.25}.", 2.25: "That is only the largest scale, 1.5²." },
    explain: "<p>\\(\\sum s^2 = 0.25 + 0.5625 + 1 + 1.5625 + 2.25 = 5.625\\). Counted layer by layer with rounded map sizes, ResNet-50 at 800 × 1333 gives 5.64.</p>" },
  { id: "odd", type: "code", diff: 2,
    stem: "<p>This top-down step works for 800 × 1333 inputs but crashes with a shape mismatch for 801 × 1333. Why, and what is the fix?</p><pre><code>m5 = self.lat5(c5)\nm4 = self.lat4(c4) + F.interpolate(m5, scale_factor=2, mode=\"nearest\")\nm3 = self.lat3(c3) + F.interpolate(m4, scale_factor=2, mode=\"nearest\")</code></pre>",
    options: [
      ["Nearest-neighbour upsampling must be replaced by bilinear.", "The interpolation mode does not change the output shape."],
      ["Strided convolutions round up (801 → … → 51 rows at C4, 26 at C5), so doubling C5 gives 52 rows against C4's 51. Upsample to the lateral's exact size, F.interpolate(m5, size=lat4.shape[-2:]), or pad inputs to a multiple of 32.", "Correct. Detectron2's FPN declares a size divisibility equal to its largest stride, and the model pads each batch to a multiple of it."],
      ["The lateral convolutions must be 3×3 to keep the size.", "1×1 convolutions never change the spatial size; the mismatch comes from the rounding of the stride-2 stages."],
      ["scale_factor must be 0.5.", "That would downsample; the top-down path goes from coarse to fine."]
    ], correct: [1],
    explain: "<p>Shapes: 801 → 401 → 201 (C2) → 101 (C3) → 51 (C4) → 26 (C5). Padding to a multiple of the coarsest stride also lets images of different sizes share a batch.</p>" },
  { id: "ablf", type: "single", diff: 3,
    stem: "<p>In FPN's table 1, an RPN on P2 only, with all 15 anchor shapes (750k anchors), reached 51.3 AR@1k, while FPN with one size per level (200k anchors) reached 56.3. Both use the same top-down and lateral features. What best explains the gap?</p>",
    options: [
      ["P2 alone has too few anchors.", "It has almost four times as many as FPN; the paper notes that more anchors alone do not explain the gain."],
      ["Spreading object sizes over levels lets one shared head see every object at a similar size in cells, which makes it robust to scale; on one map the same 3×3 head must handle objects from 32 to 512 pixels.", "Correct. This is the paper's reading: scanning a shared head over pyramid levels gives robustness to scale variation."],
      ["P2's features are semantically weak.", "In this row P2 has the full top-down and lateral features, the same as FPN's P2."],
      ["The 750k anchors overwhelm NMS.", "Recall is measured at a fixed number of proposals; NMS is not the explanation the experiment points to."]
    ], correct: [1],
    explain: "<p>Small-object AR shows it best: 35.1 for P2 only against 44.9 for FPN. The same idea is why a single shared head works on all levels: the level choice normalizes object size.</p>" },
  { id: "pan", type: "multi", diff: 2,
    stem: "<p>Which of these did PANet add to FPN? Select all that apply.</p>",
    options: [
      ["A bottom-up path N2–N5 after FPN, built with stride-2 3×3 convolutions and additions", "Correct. It gives the top levels a short path (fewer than 10 layers) from the fine levels."],
      ["Adaptive feature pooling: every RoI pooled from all levels and fused by an element-wise max", "Correct. For RoIs that FPN would send to the finest level, nearly 70% of the kept features came from other levels."],
      ["Learned, normalized weights for each fusion input", "No: that is BiFPN (EfficientDet)."],
      ["A neural architecture search over connections", "No: that is NAS-FPN."]
    ], correct: [0, 1],
    explain: "<p>Each part added a bit under a point of box AP; PANet won COCO 2017 instance segmentation. YOLOv4 adopted a PAN neck with concatenation instead of addition.</p>" },
  { id: "fuse", type: "numeric", diff: 3,
    stem: "<p>A BiFPN node fuses three inputs with values \\(I = (1.0,\\ 0.2,\\ -0.6)\\) at one position. The raw weights are \\(\\hat w = (2,\\ 1,\\ -1)\\). What is the fused value with fast normalized fusion (\\(\\epsilon = 10^{-4}\\))? Three decimals.</p>",
    answer: 0.733, tol: 0.002, unit: "",
    mistakes: { 0.6: "That is FPN's plain sum, 1.0 + 0.2 − 0.6, with every weight 1.", 2.8: "That is unbounded fusion, Σ ŵᵢ Iᵢ, with no normalization.", 1.4: "You normalized without the ReLU: the third weight must become 0, not −1.", 0.736: "That is softmax fusion: weights 0.705, 0.259, 0.035." },
    explain: "<p>ReLU gives \\(w = (2, 1, 0)\\), sum 3. Weights \\((0.667, 0.333, 0)\\): \\(O = 0.667 \\cdot 1.0 + 0.333 \\cdot 0.2 = 0.733\\). The third input is switched off exactly, and its gradient is 0.</p>" },
  { id: "snip", type: "single", diff: 3,
    stem: "<p>During SNIP training at the 1400 × 2000 resolution, a large person falls outside that resolution's valid range. What happens to the anchors that overlap this person?</p>",
    options: [
      ["They are labelled background, since the box is invalid here.", "That would teach the detector that people are background. SNIP avoids exactly this."],
      ["They are excluded from the loss (no gradient); the person is trained at a lower resolution where its size is in range.", "Correct. Anchors overlapping an invalid ground-truth box by more than 0.3 IoU are ignored, and the same person is a valid object in the 480 × 800 image."],
      ["The box is shrunk to fit the valid range.", "Boxes are never changed; the image scale is what normalizes object size."],
      ["They are kept as positives with a lower loss weight.", "SNIP does not reweight; it removes out-of-range objects from the loss at that scale."]
    ], correct: [1],
    explain: "<p>Valid ranges (original-image pixels): [0, 80] at 1400 × 2000, [40, 160] at 800 × 1200, [120, ∞) at 480 × 800. At test time each scale keeps only detections in its range, merged by Soft-NMS.</p>" },
  { id: "tiles", type: "numeric", diff: 3,
    stem: "<p>A 3840 × 2160 frame is cut into 640 × 640 tiles with 160 pixels of overlap; the last tile in each row and column is moved back to end at the image edge. How many tiles are there?</p>",
    answer: 40, tol: 0.1, unit: "tiles",
    mistakes: { 24: "That is without overlap: 6 × 4. With overlap the step is 640 − 160 = 480.", 28: "You rounded down: ⌊3200/480⌋ + 1 = 7 columns leaves a strip uncovered. Use the ceiling: 8 columns.", 32: "Rows: ⌈(2160 − 640)/480⌉ + 1 = ⌈3.17⌉ + 1 = 5, not 4." },
    explain: "<p>Columns \\(\\lceil 3200/480 \\rceil + 1 = 8\\), rows \\(\\lceil 1520/480 \\rceil + 1 = 5\\): 40 tiles, 1.98 times the frame's pixels. Every object up to 160 pixels lies whole in some tile.</p>" },
  { id: "small", type: "single", diff: 1,
    stem: "<p>In a Faster R-CNN with FPN, which level pools the features of a 30 × 30 pixel object?</p>",
    options: [
      ["P5, because small objects need a large receptive field.", "Small objects go to fine levels; P5 (stride 32) would make a 30-pixel object less than one cell."],
      ["P2, the finest level: the formula gives 1.10, which is clamped to 2.", "Correct. 4 + log₂(30/224) = 1.10, floor 1, clamped to 2. On P2 it spans 7.5 cells."],
      ["P4, the level of a single-scale detector.", "P4 is for objects of 224 to 447 pixels."],
      ["All levels, averaged.", "FPN pools from one level. Pooling from all levels is PANet's adaptive feature pooling."]
    ], correct: [1],
    explain: "<p>Every object under 112 pixels goes to P2, which is why P2 matters for small and medium COCO objects.</p>" },
  { id: "chron", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first publication, earliest first.</p>",
    items: ["Deformable part models on featurized image pyramids", "SSD", "FPN", "PANet", "EfficientDet (BiFPN)", "ViTDet's simple feature pyramid"],
    start: [2, 5, 0, 4, 1, 3],
    explain: "<p>2008 → December 2015 → December 2016 → March 2018 → November 2019 → March 2022 (arXiv dates for the last five).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how FPN works and why it improves small-object detection, compared with a single-map Faster R-CNN and with SSD.",
    model: `<ul>
<li><b>Bottom-up:</b> the backbone's stages C2–C5 at strides 4–32; semantics grow and resolution falls with depth (C2 is 10 convolutions deep with a 35-pixel receptive field, C5 49 deep).</li>
<li><b>Top-down and lateral:</b> 1×1 laterals map every stage to 256 channels; starting from C5, upsample 2× by nearest neighbour and add the next finer lateral; a 3×3 on each sum gives P2–P5 (P6 by subsampling). No nonlinearities.</li>
<li><b>Use:</b> one shared RPN head on P2–P6 with one anchor size per level (32 to 512); RoIs pooled from level ⌊4 + log₂(√wh/224)⌋, so each spans 14–28 cells.</li>
</ul>
<p><b>Against a single stride-16 map:</b> a 24-pixel object is 1.5 cells on C4 but 6 cells on P2, and P2 has deep features. <b>Against SSD:</b> SSD's fine prediction maps are shallow backbone layers and it skips the finest maps; FPN's fine levels receive C5's semantics. <b>Evidence:</b> RPN AR@1k 48.3 → 56.3 and AR<sub>S</sub> 32.0 → 44.9; Faster R-CNN AP<sub>S</sub> 13.2 → 17.8; a pyramid without the top-down path gave AR<sub>S</sub> 30.5, worse than one map.</p>
<p><b>Cost:</b> about 3.3 M weights and, at 800 × 1333, 60.6 G multiply-adds in the neck (69% of ResNet-50), mostly on P2; still far below a 5-scale image pyramid (5.6×). The detector was even faster than the C4 baseline (0.148 against 0.32 s) because the heavy per-RoI res5 head was replaced by two fc layers.</p>`,
    must: ["Bottom-up, top-down and lateral paths with their roles", "Level assignment for anchors and RoIs", "Why small objects gain against both baselines"],
    nice: ["Ablation evidence (no top-down, no laterals, only P2)", "Cost compared with an image pyramid"],
    senior: ["Why one shared head works across levels", "P2's cost and when to drop it"],
    flags: ["Says FPN concatenates all levels into one tensor", "Says FPN removes the need for anchors", "Puts small objects on coarse levels"],
    follow: ["Why add instead of concatenate?", "What happens without the lateral connections?", "Why is the RoI level different from the anchor level for the same object?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive FPN's RoI level-assignment rule from the image-pyramid analogy. Show how many cells an RoI spans at its level, and compute the levels for RoIs of 30, 224 and 600 pixels.",
    model: `<p><b>Analogy:</b> a single-scale Faster R-CNN pooled every RoI from stride 16, where a 224-pixel (ImageNet-sized) object spans 14 cells. In an image pyramid, a smaller object would be read from an upscaled copy; in a feature pyramid, from a finer level. Ask for \\(s/2^k = 14\\): \\(k = \\log_2(s/14) = 4 + \\log_2(s/224)\\).</p>
<p><b>Integer level:</b> \\(k = \\lfloor 4 + \\log_2(s/224) \\rfloor\\), so \\(224 \\cdot 2^{k-4} \\le s \\lt 224 \\cdot 2^{k-3}\\) and \\(14 \\le s/2^k \\lt 28\\) cells: 2 to 4 cells per bin of a 7 × 7 RoIAlign. Clamp to the available levels 2–5.</p>
<ul>
<li>30 px: \\(4 + \\log_2(30/224) = 1.10\\) → 1 → clamped to <b>P2</b>, 7.5 cells (about one per bin).</li>
<li>224 px: <b>P4</b>, 14 cells.</li>
<li>600 px: 5.42 → <b>P5</b>, 18.75 cells.</li>
</ul>
<p><b>Consequences:</b> hard boundaries (223 px → P3, 224 px → P4); everything under 112 px shares P2; PANet's adaptive pooling removes the hard choice.</p>`,
    must: ["The 14-cell target and k₀ = 4, 224", "Floor and clamp", "Correct three examples"],
    nice: ["The 14–28 cell range and cells per bin", "Boundary discontinuity"],
    senior: ["When to change k₀ or the canonical size (datasets of small objects, other pretraining sizes)", "PANet's adaptive pooling as the alternative"],
    flags: ["Assigns large objects to fine levels", "Forgets clamping", "Confuses the RoI level with the anchor level"],
    follow: ["Which level does a 2,000-pixel box use?", "How does a one-stage detector assign objects to levels?", "What changes in ViTDet, whose pyramid is built from one stride-16 map?"] },
  { id: "necks", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare image pyramids, SSD-style hierarchies, FPN, PANet, BiFPN and ViTDet's simple feature pyramid as ways to handle scale. When would you use each?",
    model: `<ul>
<li><b>Image pyramid:</b> the whole network at several scales. Strong at every scale; costs Σ s² (5.6× for 0.5–1.5); training on it does not fit in memory, so it is used at test time or in SNIP/SNIPER-style training.</li>
<li><b>SSD hierarchy:</b> predict from several backbone maps. Free, but the fine maps are shallow, and SSD skips the finest ones.</li>
<li><b>FPN:</b> top-down + laterals + shared head at every level. Deep features at every resolution for a fraction of a backbone pass (most of it on P2). The default neck.</li>
<li><b>PANet:</b> FPN plus a bottom-up path (short route from fine to coarse levels) and adaptive pooling over all levels. About a point of AP, mostly large objects; PAN-style necks with concatenation are standard in YOLO models.</li>
<li><b>BiFPN:</b> pruned, repeated bidirectional layers with fast normalized weights; best AP per FLOP in EfficientDet's comparison (44.39 AP at 0.68× FPN's FLOPs), but depthwise convolutions and many small nodes can make it slower than FLOPs suggest.</li>
<li><b>Simple feature pyramid:</b> for a plain ViT, pooling and deconvolutions from the last stride-16 map; matches FPN because the ViT map is already semantically strong.</li>
</ul>
<p><b>Choice:</b> FPN as the baseline; a PAN-style neck for real-time GPU detectors; BiFPN where FLOPs are the binding constraint and its latency is measured; the simple pyramid for plain ViT backbones; image pyramids or tiles for extreme scale ranges and tiny objects.</p>`,
    must: ["The mechanism of each", "Cost and benefit of each", "When to use which"],
    nice: ["Numbers: Σ s², EfficientDet's table 5", "Why ViTDet doesn't need top-down"],
    senior: ["FLOPs against latency on real hardware", "Tiling and resolution as alternatives to a fancier neck"],
    flags: ["Thinks SSD has a top-down path", "Says BiFPN is always fastest", "Says image pyramids are obsolete"],
    follow: ["Why might BiFPN be slow on a GPU despite few FLOPs?", "What does a NAS-found neck look like, and why isn't it used more?", "How does SNIP train with an image pyramid?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A ResNet-50-FPN detector trained on COCO-style images (shorter side 800) is deployed on 4K traffic-camera frames resized to 1333 pixels wide. Distant pedestrians (10–20 pixels tall in the 4K frame) are almost never detected, while near ones are fine. A colleague proposes replacing FPN with BiFPN. What do you do?",
    model: `<ol>
<li><b>Measure sizes at the network input:</b> 1333/3840 = 0.35, so a 15-pixel pedestrian becomes about 5 pixels: 1.3 cells of P2 and far below the smallest 32-pixel anchor (centred IoU about 0.03). No neck can fix that; the information was removed by the resize.</li>
<li><b>Check the evaluation:</b> AP<sub>S</sub> and recall by size bin on a labelled sample of real frames, to confirm that size, not domain, is the cause.</li>
<li><b>Options, priced:</b> (a) run at higher resolution (cost grows with the square of the scale); (b) tile the frame at native resolution, for example 640-pixel tiles with overlap at least the largest pedestrian size, merged with NMS, plus a downscaled full-frame pass for near objects (cost linear in tiles; 40 tiles of 640 with 160 overlap); (c) a crop around the horizon where far pedestrians appear; (d) smaller anchors or an anchor-free assignment so tiny objects get positives.</li>
<li><b>Train at the inference scale:</b> fine-tune on native-resolution crops so object sizes in training match the tiles (SNIP's train/test mismatch); include hard negatives from the same cameras.</li>
<li><b>Then</b> compare latency on the target hardware; only consider a different neck if the remaining errors are in feature quality, not pixels.</li>
</ol>`,
    must: ["Compute object size at the network input and in cells", "Recognize that the resize, not the neck, is the cause", "Resolution or tiling with its cost"],
    nice: ["Anchors or assignment for tiny objects", "Train/test scale matching"],
    senior: ["Horizon crop or other targeted high-resolution pass", "Latency budget and evaluation by size bin on real frames"],
    flags: ["Swaps the neck without measuring", "Upscales the downscaled image (no new information)", "Ignores the cost of tiling"],
    follow: ["How much overlap do you need, and why?", "How do you merge detections from neighbouring tiles?", "How would you keep 10 fps with tiles on an edge GPU?"] },
  { id: "drone", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that detects people and vehicles (5 to 300 pixels) in 3840 × 2160 drone video at 5 frames per second on an onboard GPU. Cover the model, input handling, training and evaluation.",
    model: `<ul>
<li><b>Size analysis first:</b> 5–20 px people need native resolution; 300 px vehicles need a coarse level or a downscaled view.</li>
<li><b>Input handling:</b> tiles at native resolution (for example 640 with 25% overlap: 40 tiles per frame) for small objects, plus one downscaled full frame for large ones; batch the tiles for throughput; merge with NMS across tiles and views. If 40 tiles per frame is too slow, tile only regions of interest (from the previous frame's detections or a cheap low-resolution pass) and track between frames.</li>
<li><b>Model:</b> a detector with a fine level (P2, or a stride-4 head) and small anchors or anchor-free assignment so 5–10 px objects get positives; a PAN-style or FPN neck with dense convolutions for GPU efficiency; drop coarse levels the tiles do not need.</li>
<li><b>Training:</b> crops at native resolution with the same tile size; sample crops so that small objects and hard background appear often; keep the train and inference scales matched.</li>
<li><b>Evaluation:</b> AP and recall by size bin, objects cut at tile borders, duplicate rate after merging, and end-to-end latency per frame on the device.</li>
</ul>`,
    must: ["Size-driven choice of resolution or tiling", "Merging across tiles", "Latency budget on the device"],
    nice: ["Small anchors or anchor-free assignment", "Train at the inference scale"],
    senior: ["Region-of-interest tiling and tracking to cut cost", "Evaluation by size bin and at tile borders"],
    flags: ["Downscales the whole frame to 640 pixels", "No plan for duplicates across tiles", "Ignores the per-frame time budget"],
    follow: ["How does the cost change with tile size and overlap?", "What if the drone's altitude changes during flight?", "How would you use the time dimension?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l06",
  setup() {
    Four.render(); Lv.init(); Pc.init(); Fu.init(); Sp.init();
    Course.onTheme(() => { Four.render(); Lv.render(); Pc.render(); Fu.render(); Sp.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
