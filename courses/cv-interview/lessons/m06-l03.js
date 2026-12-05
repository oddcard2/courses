/* Lesson 6.3 · Sharing computation: SPPnet, Fast R-CNN and RoIAlign */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const mega = (n) => (n / 1e6).toFixed(1) + " M";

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
/* colour for a value in [0, 1]: from the surface colour to the accent */
function heatFn() {
  const a = rgbOf("--surface"), b = rgbOf("--accent");
  return (v) => { v = Math.max(0, Math.min(1, v)); const c = a.map((x, k) => Math.round(x + (b[k] - x) * (0.12 + 0.88 * v))); return `rgb(${c[0]},${c[1]},${c[2]})`; };
}
/* seeded random numbers */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= SPP bin builder ================= */
const Spp = (function () {
  const M = 20;
  const F = []; let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < M; j++) { F.push([]); for (let i = 0; i < M; i++) { const v = Math.sin(0.9 * i + 0.3) + Math.cos(0.7 * j - 0.4 + 0.3 * i) + 0.5 * Math.sin(0.45 * (i - j)); F[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) F[j][i] = (F[j][i] - lo) / (hi - lo);
  let level = 6, mode = 0;
  /* bins along one axis: list of [first, last] cells, or null if the rule breaks */
  function edgeBins(a, n) { const r = []; for (let i = 0; i < n; i++) r.push([Math.floor(i * a / n), Math.ceil((i + 1) * a / n) - 1]); return r; }
  function windowBins(a, n) {
    const win = Math.ceil(a / n), str = Math.floor(a / n);
    if (str === 0) return { win, str, bins: null };
    const cnt = Math.floor((a - win) / str) + 1, r = [];
    for (let k = 0; k < cnt; k++) r.push([k * str, Math.min(a - 1, k * str + win - 1)]);
    return { win, str, bins: r };
  }
  const poolMax = (bx, by) => { let m = -1; for (let j = by[0]; j <= by[1]; j++) for (let i = bx[0]; i <= bx[1]; i++) m = Math.max(m, F[j][i]); return m; };
  function render() {
    const w = +$("#d63SpW").value, h = +$("#d63SpH").value;
    $("#d63SpWo").textContent = w; $("#d63SpHo").textContent = h;
    const heat = heatFn(), svg = $("#d63SpSvg"); svg.innerHTML = "";
    const n = level;
    let bx, by, info = "";
    if (mode === 0) { bx = edgeBins(w, n); by = edgeBins(h, n); }
    else {
      const wx = windowBins(w, n), wy = windowBins(h, n);
      bx = wx.bins; by = wy.bins;
      info = `window ${wx.win}×${wy.win}, stride ${wx.str}×${wy.str}`;
    }
    const cell = Math.min(26, 290 / Math.max(w, h)), X0 = 12, Y0 = 26;
    txt(svg, { x: X0, y: 14 }, `region: ${w} × ${h} cells`);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) svgEl("rect", { x: X0 + i * cell, y: Y0 + j * cell, width: cell, height: cell, fill: heat(F[j][i]), stroke: css("--line"), "stroke-width": 0.5 }, svg);
    const cols = [css("--hot"), css("--ink")];
    if (bx && by) {
      by.forEach((yy, a) => bx.forEach((xx, b) => {
        const ins = 1.2 + ((a + b) % 2) * 1.8;
        svgEl("rect", { x: X0 + xx[0] * cell + ins, y: Y0 + yy[0] * cell + ins, width: Math.max(1, (xx[1] - xx[0] + 1) * cell - 2 * ins), height: Math.max(1, (yy[1] - yy[0] + 1) * cell - 2 * ins), fill: "none", stroke: cols[(a + b) % 2], "stroke-width": n >= 6 ? 1.1 : 1.8, "stroke-dasharray": (a + b) % 2 ? "4 2" : "none" }, svg);
      }));
      /* cells shared by two bins */
      const cntX = new Array(w).fill(0), cntY = new Array(h).fill(0);
      bx.forEach(b => { for (let i = b[0]; i <= b[1]; i++) cntX[i]++; });
      by.forEach(b => { for (let j = b[0]; j <= b[1]; j++) cntY[j]++; });
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (cntX[i] > 1 || cntY[j] > 1) svgEl("circle", { cx: X0 + (i + 0.5) * cell, cy: Y0 + (j + 0.5) * cell, r: Math.max(1.4, cell * 0.09), fill: css("--ink") }, svg);
    }
    /* pooled grid of the chosen level */
    const PX = 330, PY = 26;
    if (bx && by) {
      const k = Math.max(bx.length, by.length), side = Math.min(150, 22 * k), c = side / k;
      txt(svg, { x: PX, y: 14 }, `${bx.length} × ${by.length} pooled (max)`);
      by.forEach((yy, a) => bx.forEach((xx, b) => {
        const v = poolMax(xx, yy);
        svgEl("rect", { x: PX + b * c, y: PY + a * c, width: c, height: c, fill: heat(v), stroke: css("--surface") }, svg);
        if (k <= 3) txt(svg, { x: PX + b * c + c / 2, y: PY + a * c + c / 2 + 4, "text-anchor": "middle", class: "ks-t" }, v.toFixed(2));
      }));
    } else {
      txt(svg, { x: PX, y: 40, class: "ks-t" }, "stride 0: the shortcut");
      txt(svg, { x: PX, y: 56, class: "ks-t" }, "cannot produce these bins");
    }
    /* the SPP vector of this channel: levels 1, 2, 3, 6 with the bin-edge rule */
    const VX = 500;
    txt(svg, { x: VX, y: 14 }, "SPP vector, this channel");
    const spots = [[1, VX, 26, 26], [2, VX + 40, 26, 15], [3, VX + 84, 26, 11], [6, VX, 92, 12]];
    let vec = [];
    spots.forEach(([lv, x, y, c]) => {
      const ex = edgeBins(w, lv), ey = edgeBins(h, lv);
      ey.forEach((yy, a) => ex.forEach((xx, b) => { const v = poolMax(xx, yy); vec.push(v); svgEl("rect", { x: x + b * c, y: y + a * c, width: c, height: c, fill: heat(v), stroke: css("--surface"), "stroke-width": 0.6 }, svg); }));
      txt(svg, { x, y: y + lv * c + 12 }, `${lv}×${lv}`);
    });
    txt(svg, { x: VX, y: 200 }, `1 + 4 + 9 + 36 = ${vec.length} numbers`);
    txt(svg, { x: VX, y: 216 }, `× 256 channels = ${comma(vec.length * 256)}`);
    txt(svg, { x: VX, y: 248 }, "same length for any");
    txt(svg, { x: VX, y: 264 }, "region size");
    /* readouts */
    const sizes = (bs) => bs ? [...new Set(bs.map(b => b[1] - b[0] + 1))].sort((a, b) => a - b).join(" or ") : "–";
    let ov = 0; if (bx) for (let i = 1; i < bx.length; i++) ov = Math.max(ov, bx[i - 1][1] - bx[i][0] + 1);
    const ok = bx && by && bx.length === n && by.length === n;
    const len = n === 7 ? "49 × 512 = 25,088 (VGG-16 fc6 input)" : `${n * n} per channel`;
    $("#d63SpRes").innerHTML = resHTML([
      ["Bins along the width", bx ? `${bx.length}, each ${sizes(bx)} cells` : "none", mode === 0 ? `first bin cells ${bx[0][0]}–${bx[0][1]}, second ${bx.length > 1 ? bx[1][0] + "–" + bx[1][1] : "–"}` : info],
      ["Bins along the height", by ? `${by.length}, each ${sizes(by)} cells` : "none", ov > 0 ? `neighbouring width bins share ${ov} cell${ov > 1 ? "s" : ""}` : "width bins do not overlap"],
      ["Level output", ok ? len : `${bx ? bx.length : 0} × ${by ? by.length : 0}: not ${n} × ${n}`, ok ? "independent of the region size" : "the window-and-stride shortcut fails for this size"]
    ]);
  }
  function init() {
    segInit("d63SpL", level, v => { level = v; render(); });
    segInit("d63SpM", mode, v => { mode = v; render(); });
    ["d63SpW", "d63SpH"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= smooth L1 ================= */
const Sl = (function () {
  const sl1 = (x, b) => Math.abs(x) < b ? 0.5 * x * x / b : Math.abs(x) - 0.5 * b;
  const gsl1 = (x, b) => Math.abs(x) < b ? x / b : Math.sign(x);
  function plot(svg, fns, yr, title, xe) {
    svg.innerHTML = "";
    const x0 = 34, x1 = 320, y0 = 12, y1 = 206, X = x => x0 + (x + 5) / 10 * (x1 - x0), Y = y => y1 - (y - yr[0]) / (yr[1] - yr[0]) * (y1 - y0);
    for (let v = yr[0]; v <= yr[1]; v++) {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1 : 0.5 }, svg);
      if ((yr[1] - yr[0] <= 6) || v % 2 === 0) txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end" }, String(v));
    }
    [-4, -2, 0, 2, 4].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, String(v)));
    svgEl("line", { x1: X(0), y1: y0, x2: X(0), y2: y1, stroke: css("--line") }, svg);
    const clip = "d63clip" + svg.id; const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: clip }, defs); svgEl("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, cp);
    fns.forEach(([f, c, w, dash]) => { let d = ""; for (let i = 0; i <= 500; i++) { const x = -5 + i * 0.02; const y = Math.max(yr[0] - 1, Math.min(yr[1] + 1, f(x))); d += (i ? "L" : "M") + X(x).toFixed(1) + " " + Y(y).toFixed(1); } svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": w, "stroke-dasharray": dash || "none", "clip-path": `url(#${clip})` }, svg); });
    svgEl("line", { x1: X(xe), y1: y0, x2: X(xe), y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: x0, y: 236 }, title);
    /* legend */
    [["L2", "--muted", 1.6, "5 3"], ["L1", "--accent", 1.6], ["smooth L1", "--hot", 2.6]].forEach(([lab, c, w, dash], k) => {
      const lx = x0 + k * 82; svgEl("line", { x1: lx, y1: 256, x2: lx + 18, y2: 256, stroke: css(c), "stroke-width": w, "stroke-dasharray": dash || "none" }, svg);
      txt(svg, { x: lx + 23, y: 260 }, lab);
    });
  }
  function render() {
    const b = +$("#d63SlB").value, xe = +$("#d63SlE").value;
    $("#d63SlBo").textContent = b.toFixed(2); $("#d63SlEo").textContent = xe.toFixed(2);
    plot($("#d63SlA"), [[x => 0.5 * x * x, "--muted", 1.6, "5 3"], [x => Math.abs(x), "--accent", 1.6], [x => sl1(x, b), "--hot", 2.6]], [0, 5], "loss", xe);
    plot($("#d63SlG"), [[x => x, "--muted", 1.6, "5 3"], [x => Math.sign(x), "--accent", 1.6], [x => gsl1(x, b), "--hot", 2.6]], [-5, 5], "gradient with respect to the error", xe);
    /* 15 RoIs with error 0.3, plus this one */
    const n = 15, e = 0.3, ax = Math.abs(xe);
    const share = (g1, gs) => g1 + gs > 0 ? (100 * g1 / (g1 + gs)).toFixed(0) + "%" : "–";
    const sL2 = share(ax, n * e), sS = share(Math.abs(gsl1(xe, b)), n * Math.abs(gsl1(e, b))), sL1 = share(ax > 0 ? 1 : 0, n);
    $("#d63SlRes").innerHTML = resHTML([
      ["Smooth L1 at x", sl1(xe, b).toFixed(3), `gradient ${gsl1(xe, b).toFixed(3)}`],
      ["L2 (0.5x²) at x", (0.5 * xe * xe).toFixed(3), `gradient ${xe.toFixed(3)}`],
      ["L1 at x", ax.toFixed(3), `gradient ${xe === 0 ? "0 (undefined)" : Math.sign(xe)}`],
      ["This RoI's share of the gradient", `L2 ${sL2} · smooth L1 ${sS}`, `L1 ${sL1} · with 15 other RoIs at error 0.3`]
    ]);
  }
  function init() { ["d63SlB", "d63SlE"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= RoI pooling vs RoIAlign ================= */
const Ra = (function () {
  const FW = 16, FH = 12, S = 16, IW = 256, IH = 192, CELL = 22, OX = 14, OY = 22;
  const F = []; let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < FH; j++) { F.push([]); for (let i = 0; i < FW; i++) { const v = Math.sin(i * 0.7) + Math.cos(j * 0.9) + 0.6 * Math.sin((i + j) * 0.45) + 0.4 * Math.cos(i * 1.7 - j * 1.1); F[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) F[j][i] = (F[j][i] - lo) / (hi - lo);
  /* bilinear read at index coordinates (cell j's sample sits at j), torchvision's boundary rules */
  function bilinear(v, u) {
    if (v < -1 || v > FH || u < -1 || u > FW) return 0;
    if (v <= 0) v = 0; if (u <= 0) u = 0;
    let v0 = Math.floor(v), u0 = Math.floor(u), v1, u1;
    if (v0 >= FH - 1) { v0 = v1 = FH - 1; v = v0; } else v1 = v0 + 1;
    if (u0 >= FW - 1) { u0 = u1 = FW - 1; u = u0; } else u1 = u0 + 1;
    const dv = v - v0, du = u - u0;
    return (1 - dv) * (1 - du) * F[v0][u0] + (1 - dv) * du * F[v0][u1] + dv * (1 - du) * F[v1][u0] + dv * du * F[v1][u1];
  }
  let n = 2, meth = 0, gpts = 2;
  /* Caffe RoI pooling */
  function roiPool(x1, y1, x2, y2) {
    const sw = Math.round(x1 / S), sh = Math.round(y1 / S), ew = Math.round(x2 / S), eh = Math.round(y2 / S);
    const rw = Math.max(ew - sw + 1, 1), rh = Math.max(eh - sh + 1, 1), bw = rw / n, bh = rh / n, out = [];
    for (let ph = 0; ph < n; ph++) { out.push([]); for (let pw = 0; pw < n; pw++) {
      const hs = Math.min(FH, Math.max(0, Math.floor(ph * bh) + sh)), he = Math.min(FH, Math.max(0, Math.ceil((ph + 1) * bh) + sh));
      const ws = Math.min(FW, Math.max(0, Math.floor(pw * bw) + sw)), we = Math.min(FW, Math.max(0, Math.ceil((pw + 1) * bw) + sw));
      let mv = 0, mi = -1, mj = -1;
      for (let j = hs; j < he; j++) for (let i = ws; i < we; i++) if (mi < 0 || F[j][i] > mv) { mv = F[j][i]; mi = i; mj = j; }
      out[ph].push({ v: mi < 0 ? 0 : mv, hs, he, ws, we, mi, mj });
    } }
    return { out, sw, sh, ew, eh, rw, rh };
  }
  /* torchvision-style RoIAlign, average of samples */
  function roiAlign(x1, y1, x2, y2, aligned) {
    const off = aligned ? 0.5 : 0;
    const ax = x1 / S - off, ay = y1 / S - off;
    let aw = (x2 - x1) / S, ah = (y2 - y1) / S;
    if (!aligned) { aw = Math.max(aw, 1); ah = Math.max(ah, 1); }
    const bw = aw / n, bh = ah / n;
    const gx = gpts > 0 ? gpts : Math.ceil(aw / n), gy = gpts > 0 ? gpts : Math.ceil(ah / n), out = [];
    for (let ph = 0; ph < n; ph++) { out.push([]); for (let pw = 0; pw < n; pw++) {
      let sum = 0; const pts = [];
      for (let iy = 0; iy < gy; iy++) for (let ix = 0; ix < gx; ix++) {
        const yy = ay + ph * bh + (iy + 0.5) * bh / gy, xx = ax + pw * bw + (ix + 0.5) * bw / gx;
        sum += bilinear(yy, xx); pts.push([xx + 0.5, yy + 0.5]);   /* drawn where the value is read, in the pixel model */
      }
      out[ph].push({ v: sum / Math.max(1, gx * gy), pts, bx: ax + off + pw * bw, by: ay + off + ph * bh, bw, bh });
    } }
    return { out, gx, gy };
  }
  const meanDiff = (A, B) => { let d = 0; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) d += Math.abs(A[a][b].v - B[a][b].v); return d / (n * n); };
  function box() {
    const x1 = +$("#d63RaX").value, y1 = +$("#d63RaY").value, w = +$("#d63RaW").value, h = +$("#d63RaH").value;
    return [x1, y1, Math.min(IW, x1 + w), Math.min(IH, y1 + h)];
  }
  function render() {
    const [x1, y1, x2, y2] = box(), aligned = $("#d63RaAl").checked;
    $("#d63RaXo").textContent = x1; $("#d63RaYo").textContent = y1; $("#d63RaWo").textContent = x2 - x1; $("#d63RaHo").textContent = y2 - y1;
    const heat = heatFn(), svg = $("#d63RaSvg"); svg.innerHTML = "";
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) svgEl("rect", { x: OX + i * CELL, y: OY + j * CELL, width: CELL, height: CELL, fill: heat(F[j][i]), stroke: css("--line"), "stroke-width": 0.5 }, svg);
    const P = roiPool(x1, y1, x2, y2), A = roiAlign(x1, y1, x2, y2, aligned);
    if (meth === 0) {
      svgEl("rect", { x: OX + P.sw * CELL, y: OY + P.sh * CELL, width: Math.max(0, Math.min(FW - P.sw, P.rw)) * CELL, height: Math.max(0, Math.min(FH - P.sh, P.rh)) * CELL, fill: "none", stroke: css("--accent"), "stroke-width": 2.5 }, svg);
      P.out.forEach(row => row.forEach(b => {
        svgEl("rect", { x: OX + b.ws * CELL + 1.5, y: OY + b.hs * CELL + 1.5, width: Math.max(0, (b.we - b.ws) * CELL - 3), height: Math.max(0, (b.he - b.hs) * CELL - 3), fill: "none", stroke: css("--ink"), "stroke-width": 1, "stroke-dasharray": "3 2" }, svg);
        if (b.mi >= 0) svgEl("rect", { x: OX + b.mi * CELL + 4, y: OY + b.mj * CELL + 4, width: CELL - 8, height: CELL - 8, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
      }));
    } else {
      const r = A.gx * A.gy > 16 ? 1.3 : 2.4;
      A.out.forEach(row => row.forEach(b => {
        svgEl("rect", { x: OX + b.bx * CELL, y: OY + b.by * CELL, width: b.bw * CELL, height: b.bh * CELL, fill: "none", stroke: css("--accent"), "stroke-width": 1.2 }, svg);
        b.pts.forEach(([xx, yy]) => svgEl("circle", { cx: OX + xx * CELL, cy: OY + yy * CELL, r, fill: css("--ink") }, svg));
      }));
    }
    svgEl("rect", { x: OX + x1 / S * CELL, y: OY + y1 / S * CELL, width: (x2 - x1) / S * CELL, height: (y2 - y1) / S * CELL, fill: "none", stroke: css("--hot"), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: OX, y: 14 }, "16 × 12 feature map, stride 16");
    /* outputs */
    const X0 = 392, Y0 = 22, side = 120;
    [["RoI pooling", P.out], ["RoIAlign", A.out]].forEach(([lab, out], k) => {
      const x = X0 + k * 146, c = side / n;
      txt(svg, { x, y: 14 }, lab);
      out.forEach((row, a) => row.forEach((b, bb) => {
        svgEl("rect", { x: x + bb * c, y: Y0 + a * c, width: c, height: c, fill: heat(b.v), stroke: css("--surface") }, svg);
        if (n <= 3) txt(svg, { x: x + bb * c + c / 2, y: Y0 + a * c + c / 2 + 4, "text-anchor": "middle", class: "ks-t" }, b.v.toFixed(2));
      }));
    });
    const qx1 = P.sw * S, qy1 = P.sh * S, qx2 = (P.ew + 1) * S, qy2 = (P.eh + 1) * S;
    const shift = Math.max(Math.abs(qx1 - x1), Math.abs(qy1 - y1), Math.abs(qx2 - x2), Math.abs(qy2 - y2));
    txt(svg, { x: X0, y: 172 }, `exact RoI   (${x1}, ${y1}, ${x2}, ${y2})`);
    txt(svg, { x: X0, y: 190 }, `RoI pooling (${qx1}, ${qy1}, ${qx2}, ${qy2})`);
    txt(svg, { x: X0, y: 214 }, `largest corner shift: ${shift} px`);
    txt(svg, { x: X0, y: 232 }, `= ${(shift / Math.min(x2 - x1, y2 - y1) * 100).toFixed(0)}% of the RoI's shorter side`);
    txt(svg, { x: X0, y: 256 }, meth === 0 ? "outlined: each bin's area and its max" : `dots: ${A.gx}×${A.gy} samples per bin${aligned ? "" : ", legacy (+½ cell)"}`);
    /* shift sweep */
    const sw = $("#d63RaSw"); sw.innerHTML = "";
    const sx0 = 54, sx1 = 520, sy0 = 14, sy1 = 150, D = 32;
    const ptsP = [], ptsA = [];
    for (let d = 0; d <= D; d++) {
      const bx1 = x1 + d, bx2 = Math.min(IW, x2 + d);
      ptsP.push(meanDiff(roiPool(bx1, y1, bx2, y2).out, P.out));
      ptsA.push(meanDiff(roiAlign(bx1, y1, bx2, y2, aligned).out, A.out));
    }
    const ymax = Math.max(0.05, ...ptsP, ...ptsA) * 1.1;
    const SX = d => sx0 + d / D * (sx1 - sx0), SY = v => sy1 - v / ymax * (sy1 - sy0);
    [0, 0.5, 1].forEach(f => { svgEl("line", { x1: sx0, y1: SY(f * ymax), x2: sx1, y2: SY(f * ymax), stroke: css("--line"), "stroke-width": f ? 0.5 : 1 }, sw); txt(sw, { x: sx0 - 6, y: SY(f * ymax) + 4, "text-anchor": "end" }, (f * ymax).toFixed(2)); });
    [0, 8, 16, 24, 32].forEach(d => txt(sw, { x: SX(d), y: sy1 + 15, "text-anchor": "middle" }, String(d)));
    txt(sw, { x: sx1, y: sy1 + 32, "text-anchor": "end" }, "shift of the RoI to the right (px)");
    txt(sw, { x: sx0, y: sy1 + 32 }, "mean |change| of pooled grid");
    svgEl("line", { x1: SX(8), y1: sy0, x2: SX(8), y2: sy1, stroke: css("--muted"), "stroke-dasharray": "3 3" }, sw);
    const line = (pts, c, w, dash) => { let d = ""; pts.forEach((v, i) => { d += (i ? "L" : "M") + SX(i).toFixed(1) + " " + SY(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": w, "stroke-dasharray": dash || "none" }, sw); };
    line(ptsP, "--hot", 2.2); line(ptsA, "--accent", 2.2, "6 3");
    [["RoI pooling", "--hot", 0, ptsP], ["RoIAlign", "--accent", 1, ptsA]].forEach(([lab, c, k, pts]) => {
      svgEl("line", { x1: 540, y1: 40 + k * 24, x2: 562, y2: 40 + k * 24, stroke: css(c), "stroke-width": 2.2, "stroke-dasharray": k ? "6 3" : "none" }, sw);
      txt(sw, { x: 568, y: 44 + k * 24 }, lab);
    });
    $("#d63RaRes").innerHTML = resHTML([
      ["Rounded corner shift", shift + " px", "RoI pooling rounds to cells and counts the end cell"],
      ["Mean |RoI pool − RoIAlign|", meanDiff(P.out, A.out).toFixed(3), `${n} × ${n} grid, values in [0, 1]`],
      ["Change after an 8 px shift", `pool ${ptsP[8].toFixed(3)} · align ${ptsA[8].toFixed(3)}`, `after 1 px: pool ${ptsP[1].toFixed(3)} · align ${ptsA[1].toFixed(3)}`],
      ["Feature length", `${n * n} × C`, n === 7 ? "7 × 7 × 512 = 25,088 for VGG-16" : "per RoI and channel"]
    ]);
  }
  function init() {
    segInit("d63RaG", n, v => { n = v; render(); });
    segInit("d63RaM", meth, v => { meth = v; render(); });
    segInit("d63RaS", gpts, v => { gpts = v; render(); });
    ["d63RaX", "d63RaY", "d63RaW", "d63RaH"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#d63RaAl").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= truncated SVD ================= */
const Sv = (function () {
  const LAYERS = [{ u: 4096, v: 25088, paper: 1024, name: "fc6", ms: "122 → 37 ms" }, { u: 4096, v: 4096, paper: 256, name: "fc7", ms: "20 → 4 ms" }];
  const RU = 256, RV = 128, NIN = 200;
  let layer = 0, spec = 0;
  const cache = {};
  /* one-sided Jacobi SVD of an m×k matrix stored by columns */
  function svd(cols, m, k) {
    const A = cols.map(c => Float64Array.from(c)), V = []; for (let j = 0; j < k; j++) { const r = new Float64Array(k); r[j] = 1; V.push(r); }
    for (let sweep = 0; sweep < 30; sweep++) {
      let off = 0;
      for (let p = 0; p < k - 1; p++) for (let q = p + 1; q < k; q++) {
        const ap = A[p], aq = A[q]; let al = 0, be = 0, ga = 0;
        for (let i = 0; i < m; i++) { al += ap[i] * ap[i]; be += aq[i] * aq[i]; ga += ap[i] * aq[i]; }
        if (Math.abs(ga) <= 1e-12 * Math.sqrt(al * be)) continue;
        off = Math.max(off, Math.abs(ga) / Math.sqrt(al * be));
        const z = (be - al) / (2 * ga), t = Math.sign(z || 1) / (Math.abs(z) + Math.sqrt(1 + z * z)), c = 1 / Math.sqrt(1 + t * t), s = c * t;
        for (let i = 0; i < m; i++) { const x = ap[i], y = aq[i]; ap[i] = c * x - s * y; aq[i] = s * x + c * y; }
        const vp = V[p], vq = V[q]; for (let i = 0; i < k; i++) { const x = vp[i], y = vq[i]; vp[i] = c * x - s * y; vq[i] = s * x + c * y; }
      }
      if (off < 1e-10) break;
    }
    const sig = A.map(c => Math.sqrt(c.reduce((s, x) => s + x * x, 0)));
    const order = sig.map((s, i) => i).sort((a, b) => sig[b] - sig[a]);
    return { s: order.map(i => sig[i]), U: order.map(i => A[i].map(x => x / (sig[i] || 1))), V: order.map(i => V[i]) };
  }
  function orth(g, m, k) { const Q = []; for (let j = 0; j < k; j++) { const v = new Float64Array(m); for (let i = 0; i < m; i++) v[i] = g(); for (const q of Q) { let d = 0; for (let i = 0; i < m; i++) d += v[i] * q[i]; for (let i = 0; i < m; i++) v[i] -= d * q[i]; } const nr = Math.sqrt(v.reduce((s, x) => s + x * x, 0)); for (let i = 0; i < m; i++) v[i] /= nr; Q.push(v); } return Q; }
  function build(kind) {
    if (cache[kind]) return cache[kind];
    const g = gauss(rngU(11 + kind));
    const cols = []; for (let j = 0; j < RV; j++) cols.push(new Float64Array(RU));
    if (kind === 2) { for (let j = 0; j < RV; j++) for (let i = 0; i < RU; i++) cols[j][i] = g(); }
    else {
      const Uq = orth(g, RU, RV), Vq = orth(g, RV, RV);
      for (let r = 0; r < RV; r++) { const s = kind === 0 ? 1 / (r + 1) : 1 / Math.sqrt(r + 1); for (let j = 0; j < RV; j++) { const f = s * Vq[r][j]; if (f) for (let i = 0; i < RU; i++) cols[j][i] += f * Uq[r][i]; } }
    }
    const t0 = performance.now(), d = svd(cols, RU, RV);
    const gi = gauss(rngU(99)), X = []; for (let n = 0; n < NIN; n++) { const x = new Float64Array(RV); for (let j = 0; j < RV; j++) x[j] = gi(); X.push(x); }
    cache[kind] = { cols, d, X, ms: performance.now() - t0 };
    return cache[kind];
  }
  /* error of the rank-k truncation, measured on the matrix and on random inputs */
  function errors(B, k) {
    const { cols, d, X } = B;
    let num = 0, den = 0;
    const Wt = []; for (let j = 0; j < RV; j++) { const c = new Float64Array(RU); for (let r = 0; r < k; r++) { const f = d.s[r] * d.V[r][j]; for (let i = 0; i < RU; i++) c[i] += f * d.U[r][i]; } Wt.push(c); }
    for (let j = 0; j < RV; j++) for (let i = 0; i < RU; i++) { const e = cols[j][i] - Wt[j][i]; num += e * e; den += cols[j][i] * cols[j][i]; }
    let on = 0, od = 0; const y = new Float64Array(RU), yt = new Float64Array(RU);
    for (const x of X) { y.fill(0); yt.fill(0); for (let j = 0; j < RV; j++) { const xj = x[j], c = cols[j], ct = Wt[j]; for (let i = 0; i < RU; i++) { y[i] += c[i] * xj; yt[i] += ct[i] * xj; } } for (let i = 0; i < RU; i++) { on += (y[i] - yt[i]) ** 2; od += y[i] * y[i]; } }
    return { fro: Math.sqrt(num / den), out: Math.sqrt(on / od) };
  }
  const tOf = (s) => Math.max(1, Math.round(Math.pow(2, s / 10)));
  function render() {
    const L = LAYERS[layer], t = tOf(+$("#d63SvT").value);
    $("#d63SvTo").textContent = comma(t);
    const B = build(spec), k = Math.max(1, Math.min(RV, Math.round(t / 4096 * RV)));
    const E = errors(B, k);
    const full = L.u * L.v, cut = t * (L.u + L.v), be = L.u * L.v / (L.u + L.v);
    const svg = $("#d63SvSvg"); svg.innerHTML = "";
    /* singular values, log scale */
    const x0 = 46, x1 = 392, y0 = 18, y1 = 214, s = B.d.s, smax = s[0], smin = Math.max(s[RV - 1], smax * 1e-3);
    const lmax = Math.log10(smax), lmin = Math.log10(smin) - 0.1;
    const SY = v => y1 - (Math.log10(Math.max(v, smin)) - lmin) / (lmax - lmin) * (y1 - y0);
    const bw = (x1 - x0) / RV;
    for (let p = Math.ceil(lmin); p <= Math.floor(lmax); p++) { svgEl("line", { x1: x0, y1: SY(10 ** p), x2: x1, y2: SY(10 ** p), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: SY(10 ** p) + 4, "text-anchor": "end" }, p === 0 ? "1" : "1e" + p); }
    s.forEach((v, i) => svgEl("rect", { x: x0 + i * bw, y: SY(v), width: Math.max(0.6, bw - 0.8), height: y1 - SY(v), fill: i < k ? css("--accent") : css("--line") }, svg));
    svgEl("line", { x1: x0 + k * bw, y1: y0 - 6, x2: x0 + k * bw, y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: x0, y: 12 }, "singular values, synthetic layer (log)");
    txt(svg, { x: x0, y: y1 + 16 }, "1");
    txt(svg, { x: x1, y: y1 + 16, "text-anchor": "end" }, String(RV));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 16, "text-anchor": "middle" }, `index i · kept ${k} of ${RV}`);
    /* weight bars */
    const bx0 = 430, bx1 = 664, top = Math.max(full, cut);
    const BX = v => bx0 + v / top * (bx1 - bx0);
    txt(svg, { x: bx0, y: 12 }, `${L.name} weights`);
    [["original uv", full, "--muted"], ["t(u + v)", cut, cut < full ? "--accent" : "--hot"]].forEach(([lab, v, c], i) => {
      const y = 40 + i * 60;
      svgEl("rect", { x: bx0, y, width: Math.max(2, BX(v) - bx0), height: 18, rx: 3, fill: css(c) }, svg);
      txt(svg, { x: bx0, y: y - 5 }, lab);
      txt(svg, { x: bx0, y: y + 34, class: "ks-t" }, mega(v));
    });
    txt(svg, { x: bx0, y: 160 }, `break-even rank: ${comma(be)}`);
    txt(svg, { x: bx0, y: 178 }, cut < full ? `${(full / cut).toFixed(1)}× fewer weights` : `${(cut / full).toFixed(2)}× MORE weights`);
    txt(svg, { x: bx0, y: 196 }, `2,000 RoIs: ${(2000 * full / 1e9).toFixed(0)} G → ${(2000 * cut / 1e9).toFixed(0)} G MACs`);
    const atPaper = t === L.paper;
    $("#d63SvRes").innerHTML = resHTML([
      [`${L.name} weights (exact)`, `${mega(full)} → ${mega(cut)}`, cut < full ? `${(full / cut).toFixed(2)}× fewer; break-even at t = ${comma(be)}` : `above break-even (t = ${comma(be)}): no saving`],
      ["Synthetic layer, rank kept", `${k} of ${RV}`, `same fraction as ${comma(t)} of 4,096`],
      ["Relative error ‖W − Wₜ‖/‖W‖", E.fro.toFixed(3), `on 200 random inputs: ${E.out.toFixed(3)}`],
      ["Paper, measured (VGG-16)", atPaper ? L.ms : "only at t = " + comma(L.paper), atPaper ? "whole pass 320 → 223 ms, mAP 66.9 → 66.6" : "set t to the paper's rank to see it"]
    ]);
  }
  function init() {
    segInit("d63SvL", layer, v => { layer = v; $("#d63SvT").value = layer === 0 ? 100 : 80; render(); });
    segInit("d63SvP", spec, v => { spec = v; render(); });
    $("#d63SvT").min = 0; $("#d63SvT").max = 120; $("#d63SvT").value = 100;
    $("#d63SvT").addEventListener("input", render);
    render();
  }
  return { init, render, build, errors };
})();

/* ================= timings ================= */
const Tm = (function () {
  const ROWS = [["R-CNN", 47.0], ["SPPnet", 2.3], ["Fast R-CNN", 0.32], ["Fast R-CNN + SVD", 0.22]], SS = 1.51;
  let zoom = 0;
  function render() {
    const prop = $("#d63TmP").checked, svg = $("#d63TmSvg"); svg.innerHTML = "";
    const x0 = 150, x1 = 640, y0 = 26, rowH = 46, maxT = zoom ? 3 : 50;
    const X = v => x0 + Math.min(v, maxT) / maxT * (x1 - x0);
    const ticks = zoom ? [0, 0.5, 1, 1.5, 2, 2.5, 3] : [0, 10, 20, 30, 40, 50];
    ticks.forEach(v => { svgEl("line", { x1: X(v), y1: y0 - 6, x2: X(v), y2: y0 + ROWS.length * rowH, stroke: css("--line"), "stroke-width": v ? 0.5 : 1 }, svg); txt(svg, { x: X(v), y: y0 + ROWS.length * rowH + 16, "text-anchor": "middle" }, v + " s"); });
    ROWS.forEach(([lab, t], i) => {
      const y = y0 + i * rowH + 8;
      txt(svg, { x: x0 - 10, y: y + 14, "text-anchor": "end", class: "ks-t" }, lab);
      const r1 = svgEl("rect", { x: x0, y, width: Math.max(2, X(t) - x0), height: 20, rx: 4, fill: css("--accent") }, svg);
      svgEl("title", {}, r1).textContent = `${lab}: network ${t} s per image`;
      let end = X(t), total = t;
      if (prop) {
        const st = X(t) + 2, en = X(t + SS);
        if (en > st) { const r2 = svgEl("rect", { x: st, y, width: en - st, height: 20, rx: 4, fill: css("--muted") }, svg); svgEl("title", {}, r2).textContent = `selective search: ${SS} s per image`; }
        end = en; total = t + SS;
      }
      const clipped = total > maxT;
      txt(svg, { x: Math.min(end + 6, x1 - 4), y: y + 14, "text-anchor": clipped ? "end" : "start", class: "ks-t" }, (clipped ? "→ " : "") + (total < 1 ? total.toFixed(2) : total.toFixed(total < 10 ? 2 : 1)) + " s" + (prop ? ` (proposals ${(100 * SS / total).toFixed(0)}%)` : ""));
    });
    /* legend */
    svgEl("rect", { x: x0, y: 4, width: 14, height: 10, rx: 2, fill: css("--accent") }, svg); txt(svg, { x: x0 + 20, y: 13 }, "network (GPU)");
    if (prop) { svgEl("rect", { x: x0 + 140, y: 4, width: 14, height: 10, rx: 2, fill: css("--muted") }, svg); txt(svg, { x: x0 + 160, y: 13 }, "selective search (CPU)"); }
    const fr = 0.32 + (prop ? SS : 0), frs = 0.22 + (prop ? SS : 0);
    $("#d63TmRes").innerHTML = resHTML([
      ["R-CNN → Fast R-CNN, per image", `${(47 + (prop ? SS : 0)).toFixed(2)} → ${fr.toFixed(2)} s`, `${((47 + (prop ? SS : 0)) / fr).toFixed(0)}× faster ${prop ? "with" : "without"} proposals`],
      ["Proposals' share, Fast R-CNN", prop ? (100 * SS / fr).toFixed(0) + "%" : "not counted", prop ? `with SVD: ${(100 * SS / frs).toFixed(0)}%` : "tick the box to add them"]
    ]);
  }
  function init() { segInit("d63TmS", zoom, v => { zoom = v; render(); }); $("#d63TmP").addEventListener("change", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Key idea of SPPnet and Fast R-CNN", "Run the convolutions once per image; pool a fixed-size feature for each proposal from the shared map. Only the small head runs per region."],
  ["Projecting a box", "Divide by the total stride (16): x/16. RoI pooling rounds (up to 8 px per corner); SPPnet moves edges inward (⌊x/S⌋+1, ⌈x/S⌉−1); RoIAlign keeps the fraction."],
  ["SPP layer", "Max-pool the region into n×n bins for n ∈ {1, 2, 3, 6}: 50 bins × 256 channels = 12,800, for any region size. Bins: ⌊iw/n⌋ to ⌈(i+1)w/n⌉ − 1."],
  ["SPPnet results and limit", "VOC07 59.2% vs R-CNN 58.5%; network 24–102× faster per image. Fine-tuned only fc layers: windows from many images made conv backprop too expensive."],
  ["RoI pooling", "One-level SPP, 7×7 for VGG-16 → 7×7×512 = 25,088 = fc6's pretrained input. Backward: scatter-add each output's gradient to its argmax, summed over RoIs."],
  ["Hierarchical sampling", "N = 2 images × 64 RoIs = 128 per batch: two backbone passes, not 128 (~64× cheaper). 25% foreground (IoU ≥ 0.5), background IoU in [0.1, 0.5)."],
  ["Multi-task loss", "−log p_u + λ[u ≥ 1] Σ smoothL1(t^u_i − v_i). Box loss only for foreground, only the true class's 4 offsets; targets normalized, λ = 1."],
  ["Smooth L1", "0.5x² for |x| < 1, |x| − 0.5 otherwise (Huber, δ = 1). Gradient x inside, ±1 outside: bounded, so outlier RoIs cannot dominate."],
  ["RoIAlign", "No rounding: exact bins, 4 bilinear samples per bin, averaged. Mask R-CNN: +3.4 mask AP, +5.1 AP75 at stride 16; +7.3 AP at stride 32."],
  ["aligned=True", "Pixel i's center is at i + 0.5: shift the scaled box by −0.5 before sampling. Legacy code was off by half a cell (8 px at stride 16)."],
  ["Truncated SVD", "W ≈ U_t Σ_t V_tᵀ as two layers: uv → t(u+v). fc6 t = 1,024: 102.8 M → 29.9 M; fc7 t = 256: 8× fewer. 320 → 223 ms, mAP 66.9 → 66.6."],
  ["Fast R-CNN in numbers", "VGG-16: train 84 → 9.5 h (8.8×), test 47 → 0.32 s (146×; 213× with SVD), mAP 66.0 → 66.9. Selective search 1.5 s then dominates."]
];

/* ================= questions ================= */
const QS = [
  { id: "spp", type: "single", diff: 1,
    stem: "<p>What problem does spatial pyramid pooling solve in SPPnet?</p>",
    options: [
      ["It makes the convolutional layers cheaper.", "Wrong: it sits after the convolutions and does not change their cost. The saving comes from running them once per image, which SPP makes possible."],
      ["It turns a feature-map region of any size into a fixed-length vector, so fully connected layers can follow without warping the input.", "Correct. Fixed length is what lets one convolutional pass serve every proposal: each window becomes 50 bins × 256 channels."],
      ["It generates the region proposals.", "Wrong: proposals still came from selective search."],
      ["It replaces the per-class SVMs.", "Wrong: SPPnet still trained SVMs on its pooled features. Fast R-CNN removed them."]
    ], correct: [1],
    explain: "<p>Fully connected layers need a fixed input size. R-CNN fixed the size by warping pixels; SPPnet fixes it after the convolutions by adapting the bins to the window.</p>" },
  { id: "bins", type: "numeric", diff: 1,
    stem: "<p>An SPP layer uses pyramid levels of 1×1, 2×2, 3×3 and 6×6 bins on a 256-channel feature map. How many numbers does it output per region?</p>",
    answer: 12800, tol: 0.5, unit: "",
    mistakes: { 3072: "That is 256 × (1 + 2 + 3 + 6): each level has n² bins, not n.", 50: "That is the number of bins per channel; multiply by the 256 channels.", 9216: "That is 256 × 36, the 6×6 level alone. Add the other levels." },
    explain: "<p>1 + 4 + 9 + 36 = 50 bins × 256 channels = 12,800, whatever the region's size.</p>" },
  { id: "shift", type: "numeric", diff: 1,
    stem: "<p>A RoI's left edge is at x = 37 pixels and the feature stride is 16. Fast R-CNN's RoI pooling rounds the edge to the nearest feature cell. By how many pixels does the edge move?</p>",
    answer: 5, tol: 0.5, unit: "px",
    mistakes: { 2.3125: "That is 37/16 in cell units. The rounded cell is 2, which starts at pixel 32.", 11: "That would be cell 3 (pixel 48), SPPnet's inward rule ⌊x/S⌋ + 1. Rounding gives cell 2.", 8: "8 pixels is the largest possible move at stride 16, not this one." },
    explain: "<p>37/16 = 2.31 → round to 2 → pixel 32: a 5-pixel move. At stride 16 a rounded edge can move by at most 8 pixels.</p>" },
  { id: "sl1", type: "numeric", diff: 1,
    stem: "<p>What is the smooth L1 loss (β = 1) for an error of x = 2.0? And for x = 0.5? Enter the sum of the two.</p>",
    answer: 1.625, tol: 0.005, unit: "",
    mistakes: { 2.5: "That is L1 for both: 2 + 0.5. Smooth L1 is 0.5x² inside [−1, 1] and |x| − 0.5 outside.", 2.125: "You used L1 for x = 2. Outside [−1, 1] smooth L1 is |x| − 0.5 = 1.5.", 2.0: "That uses 0.5x² for both: 2 + 0.125. For |x| ≥ 1 the loss is linear: |x| − 0.5." },
    explain: "<p>x = 2: |x| ≥ 1, so 2 − 0.5 = 1.5. x = 0.5: 0.5 × 0.25 = 0.125. Sum 1.625.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first arXiv version, earliest first.</p>",
    items: ["R-CNN", "SPPnet", "Fast R-CNN", "Faster R-CNN", "Mask R-CNN (RoIAlign)"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>November 2013 → June 2014 → April 2015 → June 2015 → March 2017. Each step removed the next bottleneck: repeated convolutions, multi-stage training, hand-made proposals, then quantization.</p>" },
  { id: "spplim", type: "single", diff: 2,
    stem: "<p>Why did SPPnet fine-tune only the layers above its pyramid pooling for detection?</p>",
    options: [
      ["Pyramid max pooling is not differentiable.", "Wrong: max pooling has a subgradient and Fast R-CNN backpropagates through RoI pooling the same way."],
      ["Its training windows came from many images, and each window's receptive field spans most of the image, so updating the convolutions would need about one full-image backward pass per window.", "Correct. This is Fast R-CNN's explanation; SPPnet itself only says it did so for simplicity. Sampling 64 RoIs per image fixed it."],
      ["The convolutional layers were frozen on purpose to keep ImageNet features general.", "Wrong: Fast R-CNN showed that fine-tuning the convolutions adds 5.5 mAP; there was no reason to keep them frozen except cost."],
      ["The SVMs required fixed features.", "Wrong: the SVMs were trained after fine-tuning on cached features; they did not prevent fine-tuning the convolutions."]
    ], correct: [1],
    explain: "<p>Fast R-CNN samples 2 images × 64 RoIs so that the 64 RoIs of an image share one forward and backward pass.</p>" },
  { id: "svd", type: "numeric", diff: 2,
    stem: "<p>Fast R-CNN compresses fc6 (4,096 × 25,088 weights) with truncated SVD keeping t = 1,024 singular values. How many million weights remain? One decimal.</p>",
    answer: 29.9, tol: 0.1, unit: "M",
    mistakes: { 102.8: "That is the original size.", 25.7: "That counts only the 25,088 × 1,024 layer; add the 1,024 × 4,096 layer.", 4.2: "That counts only the 4,096 × 1,024 layer; add 25,088 × 1,024." },
    explain: "<p>t(u + v) = 1,024 × (25,088 + 4,096) = 29.9 M, 3.4× fewer than 102.8 M. The break-even rank is uv/(u + v) ≈ 3,521.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>Boxes are in image pixels and the feature map has stride 16. The pooled features look as if they come from the wrong places. Why?</p><pre><code>feats = backbone(images)          # [N, 256, H/16, W/16]\nrois = torchvision.ops.roi_align(\n    feats, boxes, output_size=7, sampling_ratio=2)</code></pre>",
    options: [
      ["output_size must be 14 for RoIAlign.", "Wrong: 7 is standard for box heads; 14 is common for mask heads. Neither affects where features are read."],
      ["spatial_scale is missing. It defaults to 1.0, so pixel coordinates are read as feature cells, 16× too far out. Pass spatial_scale=1/16 (and aligned=True for the half-pixel correction).", "Correct. No error is raised: most RoIs sample far outside the map (zeros) or the wrong area."],
      ["sampling_ratio must be 0.", "Wrong: 2 is valid (2 × 2 points per bin); 0 or −1 selects the adaptive count."],
      ["roi_align expects boxes as (x, y, w, h).", "Wrong: it expects (x₁, y₁, x₂, y₂), with a batch index per box or a list of tensors per image."]
    ], correct: [1],
    explain: "<p>A classic silent bug. A unit test that pools a known feature map at a known box catches it in seconds.</p>" },
  { id: "warp", type: "single", diff: 2,
    stem: "<p>In Mask R-CNN's ablation, RoIWarp used bilinear resampling yet scored about the same as RoIPool (27.2 against 26.9 mask AP), while RoIAlign scored 30.3. What explains it?</p>",
    options: [
      ["RoIWarp used max aggregation, RoIAlign average.", "Wrong: RoIAlign with max scored 30.2, almost the same as with average. Aggregation is not the cause."],
      ["RoIWarp still rounded the RoI to the feature grid before resampling; the gain comes from removing the rounding, not from bilinear interpolation itself.", "Correct. The paper notes that RoIWarp overlooked the alignment issue and quantized the RoI like RoIPool."],
      ["RoIAlign uses more sampling points per bin.", "Wrong: the paper reports results are not sensitive to the number of points, as long as nothing is quantized."],
      ["RoIAlign pools from several pyramid levels.", "Wrong: table 2c uses one stride-16 C4 feature map for all methods."]
    ], correct: [1],
    explain: "<p>Bilinear sampling at rounded positions keeps the misalignment. Only exact coordinates remove it.</p>" },
  { id: "results", type: "multi", diff: 2,
    stem: "<p>Which of these Fast R-CNN results (VGG-16, VOC 2007) are reported in the paper? Select all that apply.</p>",
    options: [
      ["Training 8.8× faster than R-CNN (84 h → 9.5 h).", "Correct, table 4."],
      ["Test 146× faster than R-CNN without truncated SVD, 213× with it.", "Correct: 47 s → 0.32 s and 0.22 s per image, proposals excluded."],
      ["66.9% mAP, against 66.0% for R-CNN.", "Correct."],
      ["Under 0.4 s per image including selective search.", "Wrong: selective search adds about 1.5 s on a CPU, so the full pipeline took about 1.8 s per image."]
    ], correct: [0, 1, 2],
    explain: "<p>With the network this fast, proposals became most of the time, which led to Faster R-CNN.</p>" },
  { id: "multitask", type: "single", diff: 3,
    stem: "<p>Fast R-CNN's table 6 (VGG-16): classification loss only 62.6 mAP; multi-task training with the box outputs ignored at test 63.4; stage-wise box training 64.0; joint training with box regression 66.9. What does the 62.6 → 63.4 step show?</p>",
    options: [
      ["Box regression at test time adds 0.8 mAP.", "Wrong: in the 63.4 setting the box outputs are not used at test time."],
      ["Training with the box loss improves the shared features, so pure classification gets better even without using the boxes.", "Correct. The box task acts as extra supervision for the shared layers; joint training also beat stage-wise by 2.9 points."],
      ["The difference is noise: multi-task training cannot affect classification.", "Wrong: the gain appears for all three models (S +1.1, M +0.8, L +0.8)."],
      ["The softmax replaced the SVMs in that step.", "Wrong: all four rows use the softmax classifier."]
    ], correct: [1],
    explain: "<p>Both heads read fc7 and the layers below; the box loss pushes those features to encode the object's extent, which also separates well-placed RoIs from poorly placed ones.</p>" },
  { id: "aligned", type: "numeric", diff: 3,
    stem: "<p>A feature row has values 2.0, 6.0 and 4.0 at cells 0, 1 and 2 (cell centers at 0.5, 1.5 and 2.5 in continuous coordinates). What value does RoIAlign with <code>aligned=True</code> read at the continuous coordinate c = 1.3?</p>",
    answer: 5.2, tol: 0.01, unit: "",
    mistakes: { 5.4: "That is the legacy (aligned=False) value: interpolating at 1.3 directly between cells 1 and 2, half a cell too far right.", 3.2: "You used cells 0 and 1 but with weight 0.3 on cell 1. Subtract 0.5 first: 1.3 − 0.5 = 0.8 is the weight on cell 1.", 6: "That is the nearest cell's value, without interpolation." },
    explain: "<p>c − 0.5 = 0.8: neighbours cells 0 and 1, weights 0.2 and 0.8: 0.2 × 2.0 + 0.8 × 6.0 = 5.2.</p>" },
  { id: "iou", type: "numeric", diff: 3,
    stem: "<p>Rounding shifts the pooled region of a 64×64-pixel RoI by 8 pixels both horizontally and vertically. What is the IoU between the RoI and the region its features describe? Two decimals.</p>",
    answer: 0.62, tol: 0.006, unit: "",
    mistakes: { 0.78: "That is the IoU for a shift in one direction only. Both directions: intersection 56 × 56.", 0.77: "That is the intersection over one box's area, 56²/64². IoU divides by the union, 2 × 64² − 56².", 0.875: "That is 56/64, the overlap along one axis." },
    explain: "<p>Intersection 56² = 3,136; union 2 × 4,096 − 3,136 = 5,056; IoU = 0.62, below COCO's 0.75 threshold. For a 256-pixel box the same shift gives 0.88.</p>" },
  { id: "proposals", type: "multi", diff: 3,
    stem: "<p>Which conclusions follow from Fast R-CNN's proposal experiments (section 5.5)? Select all that apply.</p>",
    options: [
      ["Raising selective search from 1,000 to 10,000 proposals raised mAP steadily.", "Wrong: mAP rose and then fell slightly."],
      ["Proposal recall rose with more proposals, but it did not predict mAP.", "Correct. The paper warns that higher recall from more proposals does not imply higher mAP."],
      ["Dense sliding-window boxes alone (45,000 per image) were clearly worse than selective search, at 52.9% mAP.", "Correct. Adding dense boxes to selective search also lowered mAP, to 53.0%."],
      ["A detector should therefore be fed as many proposals as memory allows.", "Wrong: the experiments show the opposite: few, object-like proposals serve the head best."]
    ], correct: [1, 2],
    explain: "<p>More proposals add false positives faster than they add recall. That is the argument for learned, high-quality proposals in lesson 6.4.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "evol", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare R-CNN, SPPnet and Fast R-CNN: what each computes per image and per region, how each is trained, and what limits each.",
    model: `<ul>
<li><b>R-CNN:</b> per region, warp the crop to 227×227 and run the whole CNN (about 2,000 passes per image, 47 s with VGG-16). Training in three stages: fine-tune the CNN, cache features and train per-class SVMs with hard negatives, train box regressors. Limits: test time, 2.5 GPU-days and hundreds of GB of cached features for VOC07 with VGG-16.</li>
<li><b>SPPnet:</b> convolutions once per image (optionally at five scales); per window, a 1/2/3/6 spatial pyramid max pool (12,800-d) and the fully connected layers; SVMs and regressors as in R-CNN. Network 24–102× faster per image at similar accuracy (59.2% against 58.5%). Limits: still multi-stage; only the fc layers are fine-tuned, because windows sampled from many images would each need a full-image backward pass.</li>
<li><b>Fast R-CNN:</b> convolutions once at one scale; per RoI, 7×7 RoI pooling, fc6/fc7, a softmax over K + 1 classes and class-specific box offsets. One-stage training with the multi-task loss (cross-entropy + smooth L1), 2 images × 64 RoIs per batch so the convolutions are fine-tuned. VGG-16: 66.9% mAP, 8.8× faster training and 146× faster testing than R-CNN. Limits: selective search (~1.5 s on CPU) dominates; RoI pooling still rounds coordinates.</li>
</ul>`,
    must: ["Per-image against per-region computation for each", "Training stages for each", "The remaining bottleneck for each"],
    nice: ["Reported speed and accuracy numbers", "Why SPPnet could not fine-tune its convolutions"],
    senior: ["Hierarchical sampling and its correlation trade-off", "RoI quantization as the next problem (RoIAlign)"],
    flags: ["Says Fast R-CNN learns its proposals", "Confuses SPP with FPN", "Thinks the speedup came from a faster backbone"],
    follow: ["Why 7×7 for VGG-16?", "Why does training speed up only 9× while testing speeds up 146×?", "What would you change first if proposals take 80% of the time?"] },
  { id: "roialign", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain why RoI pooling's quantization hurts, how RoIAlign fixes it, what the aligned flag does, and where the difference matters most.",
    model: `<p><b>Quantization in RoI pooling:</b> (1) the projected corners x/16 are rounded to whole cells, moving each by up to 8 pixels at stride 16; (2) bins are cut with floor and ceil, so they have unequal sizes and overlap by a cell. The pooled features describe a slightly different region, by an amount that depends on the box's position modulo the stride. The head cannot learn a correction for it, and features change in jumps as the box moves.</p>
<p><b>RoIAlign:</b> keeps x/16 exactly, splits the RoI into equal fractional bins, samples each bin at a few regular points (4 in Mask R-CNN; adaptive ⌈size/bins⌉ in torchvision and Detectron2), reads each by bilinear interpolation of the 4 nearest cells and averages. Outputs and gradients are continuous in the box.</p>
<p><b>aligned=True:</b> pixel i's center is at i + 0.5. Legacy code interpolated at x/16 as if cell centers were at integers, half a cell off; aligned subtracts 0.5 after scaling (Detectron2's default ROIAlignV2). Accuracy barely changes with conv layers after it, but training and deployment must agree.</p>
<p><b>Where it matters:</b> masks (+3.4 mask AP at stride 16, +7.3 at stride 32), high IoU (+5.1 AP75 against +2.4 AP50), small objects and coarse strides. With FPN the gain is smaller (+1.5 mask AP, +0.5 box AP) because fine levels already reduce the error in pixels.</p>`,
    must: ["The two rounding steps and their effect", "Bilinear sampling without rounding", "Where it matters (masks, AP75, small objects, large stride)"],
    nice: ["The half-pixel aligned correction", "Mask R-CNN's measured gains"],
    senior: ["Why RoIWarp (bilinear but rounded) did not help", "Gain scales with stride in pixels; smaller with FPN"],
    flags: ["Says RoIAlign changes the number of bins", "Thinks the difference is max against average", "Says bilinear interpolation alone fixes it"],
    follow: ["How many sampling points per bin would you use for a 40-cell RoI, and why?", "What breaks if training used aligned=False and the exported model aligned=True?", "Is RoIAlign differentiable with respect to the box?"] },
  { id: "loss", code: "M", label: "Derivation", diff: 3,
    prompt: "Write Fast R-CNN's multi-task loss, derive the gradient of smooth L1 and its relation to Huber, and explain how you would balance the two terms.",
    model: `<p>\\[ L = -\\log p_u + \\lambda [u \\ge 1] \\sum_{i \\in \\{x,y,w,h\\}} \\text{smooth}_{L1}(t^u_i - v_i). \\]</p>
<p>\\(\\text{smooth}_{L1}(z) = 0.5 z^2/\\beta\\) for \\(|z| \\lt \\beta\\), \\(|z| - 0.5\\beta\\) otherwise (Fast R-CNN: β = 1). Gradient: \\(z/\\beta\\) inside, \\(\\operatorname{sign}(z)\\) outside; continuous, bounded by 1. It equals Huber with δ = β divided by β; β → 0 gives L1.</p>
<p><b>Why:</b> L2's gradient grows with the error, so badly matched RoIs dominate and can explode; L1's gradient does not shrink near the optimum and jumps at 0; smooth L1 has neither problem.</p>
<p><b>Other details:</b> the indicator skips background RoIs (no box to regress); only the true class's 4 outputs get gradient; cross-entropy gives \\(p_k - [k = u]\\) on the logits.</p>
<p><b>Balancing:</b> normalize the targets to unit variance (Fast R-CNN measured it; Detectron2 multiplies by fixed weights 10, 10, 5, 5), then λ = 1. Remember only ~25% of RoIs carry box loss, and how it is normalized (per foreground RoI or per sampled RoI, as torchvision does) changes its weight. Monitor per-term losses and gradient norms; if AP75 lags, increase the box weight or use an IoU-based loss (6.9).</p>`,
    must: ["The loss with the indicator and true-class offsets", "Smooth L1's gradient, bounded by 1", "Target normalization together with λ"],
    nice: ["β and the Huber relation", "Comparison with L1 and L2 gradients"],
    senior: ["Normalization of the box loss by the number of RoIs", "When to move to IoU losses"],
    flags: ["Applies box regression to background RoIs", "Regresses every class's offsets for each RoI", "Says smooth L1 is not differentiable at 0"],
    follow: ["Why class-specific box regression?", "How does the foreground fraction change the effective weight of the box term?", "Why does Detectron2 use β = 0?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You port a Mask R-CNN-style detector from one framework to another and reload the trained weights. Box AP50 is unchanged, but AP75 dropped by 3 points and masks look shifted by a few pixels towards the bottom right. What do you check?",
    model: `<ul>
<li><b>RoIAlign convention:</b> aligned=True in one framework and False in the other shifts every sample by half a cell (8 px at stride 16, 2 px at stride 4). That matches the symptoms: AP50 survives, AP75 and masks suffer, consistently in one direction. Make it the same as in training.</li>
<li><b>spatial_scale per level:</b> 1/4, 1/8, 1/16, 1/32 matched to the right FPN level; the level-assignment formula (canonical 224, k₀ = 4) identical.</li>
<li><b>sampling_ratio:</b> 0/−1 (adaptive) against a fixed 2 changes features of large RoIs.</li>
<li><b>Box conventions:</b> +1 in widths (legacy "inclusive" boxes) against continuous boxes; xyxy against xywh; box decoding weights (10, 10, 5, 5) and the clamp on dw, dh.</li>
<li><b>Preprocessing:</b> resize rule (shorter side, max size), rounding of the resized size, padding to a multiple of 32 (top-left), mean/std, RGB against BGR.</li>
<li><b>Mask pasting:</b> how the 28×28 mask is resized into the box (half-pixel conventions again, lesson 7.5).</li>
</ul>
<p><b>Diagnose:</b> feed the same image through both and compare tensors stage by stage (backbone features, proposals, pooled RoI features for fixed boxes, head outputs). The first stage that differs points to the bug. A pooled-feature test on a known feature map catches a half-cell shift immediately.</p>`,
    must: ["The aligned / half-pixel convention", "spatial_scale and level assignment", "Stage-by-stage tensor comparison"],
    nice: ["Box +1 conventions and decoding weights", "Preprocessing differences"],
    senior: ["Explains why AP50 survives but AP75 and masks drop", "Adds a pooling unit test to the port"],
    flags: ["Retrains the model before checking conventions", "Blames numerical precision first", "Changes thresholds to recover AP"],
    follow: ["How large is the shift at each FPN level?", "Why would a model trained with aligned=False still be accurate in its own framework?", "How would you test RoIAlign in isolation?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Walk through the design evaluation in the Fast R-CNN paper. Which findings still guide detector design today, and which no longer apply?",
    model: `<p><b>Findings (VOC07, VGG-16 unless noted):</b></p>
<ul>
<li><b>Fine-tune the convolutions:</b> fc6 and up 61.4%, conv3_1 and up 66.9%, conv2_1 and up 67.2% at 1.3× training time; conv1 generic. Still applies: detection fine-tunes the backbone but freezes the stem and often the first stage.</li>
<li><b>Multi-task training helps:</b> classification-only mAP improves with the box loss (62.6 → 63.4) and joint beats stage-wise (66.9 against 64.0). Still applies: shared features benefit from related tasks (Mask R-CNN's mask head, multi-task heads).</li>
<li><b>Single scale is nearly enough:</b> five scales gave +1.3 to +1.5 mAP at about 4× the time. Partly superseded: feature pyramids (FPN) give multi-scale features cheaply; image pyramids survive as test-time augmentation.</li>
<li><b>Softmax matches SVMs</b> (66.9 against 66.8): one-stage training is enough. Fully applies.</li>
<li><b>More proposals do not help:</b> mAP rose then fell from 1k to 10k proposals; recall did not predict mAP; dense boxes were worse (52.9%). Applies in a new form: dense one-stage detectors work only with focal loss or better assignment (6.7, 6.8), and DETR-style models use few queries.</li>
<li><b>Truncated SVD:</b> 30% faster with −0.3 mAP. Mostly obsolete for detectors (light heads, quantization), but the low-rank idea lives on (LoRA).</li>
</ul>
<p><b>What changed:</b> proposals are learned (RPN), RoIAlign replaced RoI pooling, BN or GN replaced the BN-free VGG, and batch sizes per GPU are still small (2 images), which is why detectors freeze BN or use GroupNorm/SyncBN.</p>`,
    must: ["At least three ablations with their numbers", "Which still apply today", "Which are superseded and by what"],
    nice: ["Recall does not predict mAP", "Links multi-task gains to later multi-task heads"],
    senior: ["Connects the dense-box result to the class-imbalance problem that focal loss solved", "Notes the small-batch consequence for normalization"],
    flags: ["Quotes numbers without the setup (model, dataset)", "Says multi-scale testing is useless", "Claims SVMs were dropped because they were slower only"],
    follow: ["Why was SPPnet with frozen convolutions better than Fast R-CNN with frozen convolutions?", "How would you re-run the proposal experiment today?", "Which ablation would you add?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l03",
  setup() {
    Spp.init(); Sl.init(); Ra.init(); Sv.init(); Tm.init();
    Course.onTheme(() => { Spp.render(); Sl.render(); Ra.render(); Sv.render(); Tm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
