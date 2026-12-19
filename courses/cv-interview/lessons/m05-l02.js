/* Lesson 5.2 · Inverted residuals and channel shuffle */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = color; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const num = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const bytes = (b) => b >= 1e6 ? (b / 1e6).toFixed(2) + " MB" : (b / 1e3).toFixed(0) + " KB";
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }

/* ================= manifold + ReLU ================= */
const Mf = (function () {
  const NP = 320, PTS = [];
  for (let i = 0; i < NP; i++) { const t = i / (NP - 1), th = 3.2 * Math.PI * t, r = 0.15 + 0.85 * t; PTS.push([r * Math.cos(th), r * Math.sin(th), t]); }
  let act = 0, proj = 0;
  function solve3(M, y) {
    const A = M.map((r, i) => [...r, y[i]]);
    for (let i = 0; i < 3; i++) {
      let p = i; for (let r = i + 1; r < 3; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < 3; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c < 4; c++) A[r][c] -= f * A[i][c]; }
    }
    return A.map((r, i) => r[3] / r[i]);
  }
  function recon(n, seed, relu) {
    const g = gaussFrom(mulberry32(seed * 7919 + n));
    const T = Array.from({ length: n }, () => [g(), g()]);
    let a = 0, b = 0, d = 0; T.forEach(([p, q]) => { a += p * p; b += p * q; d += q * q; });
    const det = a * d - b * b, ia = d / det, ib = -b / det, id = a / det;   /* (TᵀT)⁻¹ */
    let ok = 0;
    const H = PTS.map(([x, y, t]) => {
      let sx = 0, sy = 0, pos = 0;
      for (let i = 0; i < n; i++) { let v = T[i][0] * x + T[i][1] * y; if (v > 0) pos++; if (relu && v < 0) v = 0; sx += T[i][0] * v; sy += T[i][1] * v; }
      const rec = !relu || pos >= 2; if (rec) ok++;
      return [ia * sx + ib * sy, ib * sx + id * sy, t, rec];
    });
    /* best affine map from the reconstruction back to the input (scale and shift do not count as lost information) */
    const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], Bx = [0, 0, 0], By = [0, 0, 0];
    H.forEach((h, i) => { const v = [h[0], h[1], 1]; for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) S[r][c] += v[r] * v[c]; Bx[r] += v[r] * PTS[i][0]; By[r] += v[r] * PTS[i][1]; } });
    const cx = solve3(S, Bx), cy = solve3(S, By);
    let err = 0;
    const out = H.map(([hx, hy, t, rec], i) => { const X = cx[0] * hx + cx[1] * hy + cx[2], Y = cy[0] * hx + cy[1] * hy + cy[2]; err += Math.hypot(X - PTS[i][0], Y - PTS[i][1]); return [X, Y, t, rec]; });
    return { out, err: err / NP, frac: ok / NP };
  }
  /* a nonlinear bottleneck: rotate and shift the 2-D output at random (a projection layer with bias), then ReLU */
  function bottleneckRelu(pts, seed) {
    const R = mulberry32(seed * 104729 + 17), th = 2 * Math.PI * R(), c = Math.cos(th), s = Math.sin(th), bx = 0.3 * (R() - 0.5), by = 0.3 * (R() - 0.5);
    let cut = 0;
    const out = pts.map(([x, y, t, rec]) => {
      const u = c * x - s * y + bx, v = s * x + c * y + by, lost = u <= 0 || v <= 0;
      if (lost) cut++;
      return [Math.max(0, u), Math.max(0, v), t, rec && !lost];
    });
    return { out, cut: cut / pts.length };
  }
  function panel(svg, x0, y0, S, pts, title, centre) {
    svgEl("rect", { x: x0, y: y0, width: S, height: S, fill: "none", stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: y0 - 8, class: "ks-t" }, title);
    const sc = S / 2.4, cx = x0 + (centre ? S / 2 : S * 0.2), cy = y0 + (centre ? S / 2 : S * 0.8);
    if (!centre) {
      svgEl("line", { x1: cx, y1: y0, x2: cx, y2: y0 + S, stroke: css("--line") }, svg);
      svgEl("line", { x1: x0, y1: cy, x2: x0 + S, y2: cy, stroke: css("--line") }, svg);
    }
    pts.forEach(([x, y, t, rec]) => {
      const px = cx + x * sc, py = cy - y * sc;
      if (px < x0 || px > x0 + S || py < y0 || py > y0 + S) return;
      svgEl("circle", { cx: px, cy: py, r: 2, fill: rec === false ? css("--muted") : `hsl(${Math.round(260 * t)} 70% 50%)`, "fill-opacity": rec === false ? 0.45 : 1 }, svg);
    });
  }
  function render() {
    const n = +$("#mfN").value, seed = +$("#mfS").value, relu = act === 0;
    $("#mfNOut").textContent = n; $("#mfSOut").textContent = seed;
    const svg = $("#svgMf"); svg.innerHTML = "";
    const R = recon(n, seed, relu);
    panel(svg, 14, 30, 200, PTS, "Input spiral (2-D)", true);
    let mid = R.out, cut = null;
    if (proj === 1) { const B = bottleneckRelu(R.out, seed); mid = B.out; cut = B.cut; }
    panel(svg, 236, 30, 200, mid, proj === 1 ? "then ReLU on the 2-D output" : `T⁺ ${relu ? "ReLU" : ""}(T x), n = ${n}`, proj !== 1);
    const X0 = 488, X1 = 668, Y0 = 30, Y1 = 230, lo = 2, hi = 40;
    const fr = []; for (let k = lo; k <= hi; k++) fr.push(recon(k, seed, relu).frac);
    const X = k => X0 + (k - lo) / (hi - lo) * (X1 - X0), Y = e => Y1 - e * (Y1 - Y0);
    txt(svg, { x: X0 - 30, y: Y0 - 8, class: "ks-t" }, "Recoverable points");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 4, y: Y(v) + 4, "text-anchor": "end" }, (100 * v) + "%"); });
    [2, 10, 20, 30, 40].forEach(k => txt(svg, { x: X(k), y: Y1 + 15, "text-anchor": "middle" }, String(k)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle" }, "expanded width n");
    let d = ""; fr.forEach((e, i) => { d += (i ? "L" : "M") + X(lo + i).toFixed(1) + " " + Y(e).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 1.8 }, svg);
    svgEl("circle", { cx: X(n), cy: Y(R.frac), r: 5, fill: css("--hot") }, svg);
    txt(svg, { x: 14, y: 284 }, proj === 1 ? "grey points: a coordinate was cut to zero by the bottleneck ReLU (or the expansion lost them)" : "grey points: fewer than 2 coordinates of Tx are positive, so ReLU(Tx) no longer determines x");
    const cells = [
      ["Recoverable after the expansion", (100 * R.frac).toFixed(0) + "%", relu ? "at least 2 positive coordinates: x is determined by ReLU(Tx)" : "no ReLU: every point is recoverable"],
      ["Distortion of T⁺ReLU(Tx)", R.err.toFixed(3), relu ? "mean error after the best affine fit, relative to the radius; shrinks slowly as n grows" : "exact: a linear map with a left inverse loses nothing"]
    ];
    if (proj === 1) cells.push(["Collapsed by the bottleneck ReLU", (100 * cut).toFixed(0) + "%", "points with a coordinate ≤ 0 after the projection: they land on an axis and can no longer be told apart"]);
    $("#mfRes").innerHTML = resCells(cells);
  }
  function init() {
    segInit("mfA", act, v => { act = v; render(); });
    segInit("mfP", proj, v => { proj = v; render(); });
    ["mfN", "mfS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render, recon, bottleneckRelu };
})();

/* ================= block explorer ================= */
const Blk = (function () {
  const CS = [32, 64, 96, 128, 256], HS = [14, 28, 56, 112], PIECES = 6;
  let sel = 2, gSel = 3;
  const NAMES = ["ResNet bottleneck", "MobileNetV1", "MobileNetV2", "MBConv + SE (V3)", "UIB ExtraDW (V4)", "ShuffleNet v1", "ShuffleNet V2"];
  /* tensors: [channels, spatial (1 = h×w, 0 = 1×1)]; ops read `ins`, write `out`, keep `hold` alive */
  function build(b, C, t, g) {
    const q = C / 4, h2 = C / 2, E = t * C, T = [], ops = [];
    const ten = (c, sp = 1) => { T.push([c, sp]); return T.length - 1; };
    const conv = (lab, i, co, k, gr, hold) => { const o = ten(co); ops.push({ lab, kind: "conv", ins: [i], out: o, ci: T[i][0], co, k, g: gr, hold: hold || [] }); return o; };
    const dw = (lab, i, k, hold) => { const o = ten(T[i][0]); ops.push({ lab, kind: "dw", ins: [i], out: o, ci: T[i][0], co: T[i][0], k, hold: hold || [] }); return o; };
    const ew = (lab, ins, co, hold, sp = 1) => { const o = ten(co, sp); ops.push({ lab, kind: "ew", ins, out: o, hold: hold || [] }); return o; };
    const x = ten(C);
    let widths, res = 0, half = 0, se = false, expand = false;
    if (b === 0) { const a = conv("1×1", x, q, 1, 1, [x]), m = conv("3×3", a, q, 3, 1, [x]), c = conv("1×1", m, C, 1, 1, [x]); ew("add", [c, x], C); widths = [C, q, q, C]; res = 1; }
    else if (b === 1) { const d = dw("dw 3×3", x, 3); conv("1×1", d, C, 1, 1); widths = [C, C, C]; }
    else if (b === 2) { const e = conv("1×1 expand", x, E, 1, 1, [x]), d = dw("dw 3×3", e, 3, [x]), p = conv("1×1 linear", d, C, 1, 1, [x]); ew("add", [p, x], C); widths = [C, E, E, C]; res = 1; expand = true; }
    else if (b === 3) {
      const e = conv("1×1 expand", x, E, 1, 1, [x]), d = dw("dw 3×3", e, 3, [x]);
      const s = ew("pool", [d], E, [x], 0); ops[ops.length - 1].kind = "pool";
      const r = ten(Math.max(1, Math.round(E / 4)), 0); ops.push({ lab: "SE fc", kind: "fc", ins: [s], out: r, ci: E, co: T[r][0], hold: [x, d] });
      const z = ten(E, 0); ops.push({ lab: "SE fc", kind: "fc", ins: [r], out: z, ci: T[r][0], co: E, hold: [x, d] });
      const m = ew("× gate", [d, z], E, [x]); const p = conv("1×1 linear", m, C, 1, 1, [x]); ew("add", [p, x], C);
      widths = [C, E, E, C]; res = 1; se = true; expand = true;
    }
    else if (b === 4) { const a = dw("dw 3×3", x, 3, [x]), e = conv("1×1 expand", a, E, 1, 1, [x]), d = dw("dw 3×3", e, 3, [x]), p = conv("1×1 linear", d, C, 1, 1, [x]); ew("add", [p, x], C); widths = [C, C, E, E, C]; res = 1; expand = true; }
    else if (b === 5) { const a = conv(`1×1 g${g}`, x, q, 1, g, [x]), s = ew("shuffle", [a], q, [x]), d = dw("dw 3×3", s, 3, [x]), c = conv(`1×1 g${g}`, d, C, 1, g, [x]); ew("add", [c, x], C); widths = [C, q, q, q, C]; res = 1; }
    else {
      const x1 = ten(h2), x2 = ten(h2);   /* split is a view of x: no copy, no operator of its own */
      const a = conv("1×1", x2, h2, 1, 1, [x1]), d = dw("dw 3×3", a, 3, [x1]), c = conv("1×1", d, h2, 1, 1, [x1]); ew("concat + shuffle", [x1, c], C);
      widths = [h2, h2, h2, h2, C]; half = h2;
    }
    return { T, ops, widths, res, half, se, expand, E };
  }
  function stats(b, C, H, t, g, tile) {
    const B = build(b, C, t, g), hw = H * H, sz = (i) => B.T[i][0] * (B.T[i][1] ? hw : 1);
    let W = 0, M = 0, MEM = 0, peak = 0;
    B.ops.forEach(o => {
      let w = 0, m = 0, mem = 0;
      if (o.kind === "conv") { w = o.k * o.k * o.ci * o.co / o.g; m = hw * w; mem = hw * (o.ci + o.co) + w; }
      else if (o.kind === "dw") { w = o.k * o.k * o.ci; m = hw * w; mem = hw * 2 * o.ci + w; }
      else if (o.kind === "fc") { w = o.ci * o.co + o.co; m = o.ci * o.co; mem = o.ci + o.co + w; }
      else { mem = o.ins.reduce((a, i) => a + sz(i), 0) + sz(o.out); }
      const live = new Set([...o.ins, o.out, ...o.hold]); let v = 0; live.forEach(i => v += sz(i));
      W += w; M += m; MEM += mem; peak = Math.max(peak, v);
    });
    let tiled = false;
    if (tile && B.expand && !B.se) {
      /* fused block: block input (kept for the shortcut), the start depthwise output (UIB), the output accumulator, and one slice before and after the depthwise step */
      const sl = Math.ceil(B.E / PIECES);
      peak = hw * (C + C + 2 * sl) + (b === 4 ? hw * C : 0);
      tiled = true;
    }
    return { B, W, M, MEM, peak, nOps: B.ops.length, tiled };
  }
  function render() {
    const C = CS[+$("#bkC").value], H = HS[+$("#bkH").value], t = +$("#bkT").value, tile = $("#bkTile").checked;
    $("#bkCOut").textContent = C; $("#bkHOut").textContent = H; $("#bkTOut").textContent = t;
    let g = gSel; if ((C / 4) % g) { g = 1; }
    const all = NAMES.map((_, b) => stats(b, C, H, t, g, tile));
    const S = all[sel], B = S.B;
    const svg = $("#svgBlk"); svg.innerHTML = "";
    const maxW = Math.max(...all.map(s => Math.max(...s.B.widths))), x0 = 40, x1 = 640, yMid = 116, hMax = 150;
    const n = B.widths.length, gap = (x1 - x0) / (n - 1);
    const Hh = c => Math.max(3, c / maxW * hMax);
    const xs = B.widths.map((_, i) => x0 + i * gap);
    if (B.half) {
      svgEl("path", { d: `M${xs[0]} ${yMid - Hh(B.half) / 2 - 14} C ${xs[0]} ${20}, ${xs[n - 1]} ${20}, ${xs[n - 1]} ${yMid - Hh(C) / 2 - 6}`, fill: "none", stroke: css("--good"), "stroke-width": 1.8, "stroke-dasharray": "6 4" }, svg);
      txt(svg, { x: (xs[0] + xs[n - 1]) / 2, y: 22, "text-anchor": "middle" }, `other half (${B.half} channels) passes through unchanged`, css("--good"));
    }
    if (B.res) {
      svgEl("path", { d: `M${xs[0]} ${yMid - Hh(B.widths[0]) / 2 - 6} C ${xs[0]} ${12}, ${xs[n - 1]} ${12}, ${xs[n - 1]} ${yMid - Hh(B.widths[n - 1]) / 2 - 6}`, fill: "none", stroke: css("--hot"), "stroke-width": 1.8, "stroke-dasharray": "6 4" }, svg);
      txt(svg, { x: (xs[0] + xs[n - 1]) / 2, y: 22, "text-anchor": "middle" }, "shortcut", css("--hot"));
    }
    B.widths.forEach((c, i) => {
      const h = Hh(c), x = xs[i];
      svgEl("rect", { x: x - 16, y: yMid - h / 2, width: 32, height: h, rx: 3, fill: css(i === 0 || i === n - 1 ? "--accent" : "--muted"), "fill-opacity": 0.8 }, svg);
      txt(svg, { x, y: yMid + hMax / 2 + 18, "text-anchor": "middle", class: "ks-t" }, String(c));
    });
    /* arrows between bars: the convolution-like steps (SE ops and the final elementwise op are listed under the bars) */
    const steps = B.ops.filter(o => o.kind === "conv" || o.kind === "dw" || o.lab === "shuffle");
    steps.slice(0, n - 1).forEach((o, i) => {
      const a = xs[i], bb = xs[i + 1];
      svgEl("line", { x1: a + 18, y1: yMid, x2: bb - 22, y2: yMid, stroke: css("--ink"), "stroke-width": 1.2 }, svg);
      svgEl("path", { d: `M${bb - 18} ${yMid}l-7 -4v8z`, fill: css("--ink") }, svg);
      txt(svg, { x: (a + bb) / 2, y: yMid - 8, "text-anchor": "middle" }, o.lab);
    });
    const last = B.ops[B.ops.length - 1];
    const extra = B.se ? "SE (pool → fc → fc → × gate) after the depthwise step; then add" : (last.kind === "ew" ? "then " + last.lab : "");
    if (extra) txt(svg, { x: xs[n - 1] + 16, y: yMid + hMax / 2 + 36, "text-anchor": "end" }, extra);
    txt(svg, { x: x0 - 30, y: yMid + hMax / 2 + 18 }, "ch");
    const best = (k) => Math.min(...all.map(s => s[k]));
    const cell = (s, k, f) => `<td class="num"${s[k] === best(k) ? ' style="font-weight:600"' : ""}>${f(s[k])}</td>`;
    const label = (b) => NAMES[b] + (b >= 2 && b <= 4 ? ` (t = ${t})` : b === 5 ? ` (g = ${g})` : "");
    $("#bkTable").innerHTML = `<table class="wrap"><thead><tr><th>Block</th><th class="num">Weights</th><th class="num">Multiply-adds</th><th class="num">Memory access</th><th class="num">Peak activations</th><th class="num">Operators</th></tr></thead><tbody>` +
      all.map((s, b) => `<tr${b === sel ? ' style="background:var(--accent-soft)"' : ""}><td>${label(b)}${s.tiled ? " · sliced" : ""}</td>${cell(s, "W", num)}${cell(s, "M", num)}${cell(s, "MEM", num)}${cell(s, "peak", num)}${cell(s, "nOps", String)}</tr>`).join("") +
      `</tbody></table>` + (g !== gSel ? `<p class="small muted">C/4 = ${C / 4} is not divisible by ${gSel} groups; ShuffleNet v1 is shown with g = 1.</p>` : "") +
      (tile ? `<p class="small muted">MBConv + SE is not sliced: its gates need the pooled value of every expanded channel before any slice can be scaled, so the whole depthwise output must be kept (or computed twice).</p>` : "");
  }
  function init() {
    segInit("bkB", sel, v => { sel = v; render(); });
    segInit("bkG", gSel, v => { gSel = v; render(); });
    ["bkC", "bkH", "bkT"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#bkTile").addEventListener("change", render);
    render();
  }
  return { init, render, stats };
})();

/* ================= channel shuffle ================= */
const COLS = ["--accent", "--hot", "--good", "--bad"];
const Shf = (function () {
  let g = 3, sh = 1;
  function render() {
    const n = g, C = g * n, svg = $("#svgShf"); svg.innerHTML = "";
    const grp = c => Math.floor(c / n);
    const dep0 = Array.from({ length: C }, (_, c) => new Set([grp(c)]));
    const dep1 = Array.from({ length: C }, (_, c) => { const s = new Set(); for (let k = grp(c) * n; k < grp(c) * n + n; k++) dep0[k].forEach(v => s.add(v)); return s; });
    const perm = Array.from({ length: C }, (_, c) => sh ? (c % n) * g + Math.floor(c / n) : c);   /* source c → position perm[c] */
    const dep2 = new Array(C); for (let c = 0; c < C; c++) dep2[perm[c]] = dep1[c];
    const dep3 = Array.from({ length: C }, (_, c) => { const s = new Set(); for (let k = grp(c) * n; k < grp(c) * n + n; k++) dep2[k].forEach(v => s.add(v)); return s; });
    const XS = [70, 250, 430, 610], top = 40, rowH = Math.min(26, 270 / C), Y = c => top + 14 + c * rowH + Math.floor(c / n) * 6;
    const labels = ["input", "grouped conv 1", sh ? "channel shuffle" : "(no shuffle)", "grouped conv 2"];
    XS.forEach((x, i) => txt(svg, { x, y: 20, "text-anchor": "middle", class: "ks-t" }, labels[i]));
    const sq = 8, W = g * sq;
    function links(xa, xb, pairs, c) { pairs.forEach(([a, b]) => svgEl("line", { x1: xa + W / 2 + 2, y1: Y(a), x2: xb - W / 2 - 2, y2: Y(b), stroke: c, "stroke-width": 0.8, "stroke-opacity": 0.55 }, svg)); }
    const within = []; for (let a = 0; a < C; a++) for (let b = 0; b < C; b++) if (grp(a) === grp(b)) within.push([a, b]);
    links(XS[0], XS[1], within, css("--muted"));
    links(XS[1], XS[2], Array.from({ length: C }, (_, c) => [c, perm[c]]), css("--ink"));
    links(XS[2], XS[3], within, css("--muted"));
    [dep0, dep1, dep2, dep3].forEach((D, col) => {
      D.forEach((s, c) => {
        for (let k = 0; k < g; k++) svgEl("rect", { x: XS[col] - W / 2 + k * sq, y: Y(c) - sq / 2, width: sq - 1, height: sq - 1, fill: s.has(k) ? css(COLS[k]) : css("--sunk"), stroke: css("--line"), "stroke-width": 0.5 }, svg);
      });
    });
    for (let k = 0; k < g; k++) { svgEl("rect", { x: 70 + k * 140, y: 312, width: 10, height: 10, fill: css(COLS[k]) }, svg); txt(svg, { x: 86 + k * 140, y: 321 }, `input group ${k + 1}`); }
    const full = dep3.filter(s => s.size === g).length;
    $("#shInfo").innerHTML = sh
      ? `After shuffle, <b>every</b> output channel of the second grouped convolution depends on all ${g} input groups (${full} of ${C} channels). Order after the shuffle: ${perm.map((_, i) => perm.indexOf(i)).join(", ")}.`
      : `Without shuffle, each output channel still depends on only <b>1</b> of ${g} input groups: the network behaves like ${g} separate, narrower networks.`;
  }
  function init() {
    segInit("shG", g, v => { g = v; render(); });
    segInit("shS", sh, v => { sh = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= ShuffleNet V2: channel split across units ================= */
const Spl = (function () {
  const C = 16; let K = 3;
  function simulate(k) {
    let cnt = Array(C).fill(0); const hist = [cnt.slice()], perms = [];
    for (let u = 0; u < k; u++) {
      const h = C / 2, cat = cnt.slice(0, h).concat(cnt.slice(h).map(v => v + 1)), out = Array(C), pm = Array(C);
      for (let i = 0; i < C; i++) { const a = Math.floor(i / h), b = i % h; out[b * 2 + a] = cat[i]; pm[i] = b * 2 + a; }
      cnt = out; hist.push(cnt.slice()); perms.push(pm);
    }
    return { hist, perms };
  }
  function render() {
    const svg = $("#svgSpl"); svg.innerHTML = "";
    const { hist, perms } = simulate(K);
    const x0 = 60, x1 = 620, top = 44, rowH = 13, gap = (x1 - x0) / K, Y = c => top + c * rowH;
    const shade = (v) => v === 0 ? css("--sunk") : css(COLS[Math.min(3, v - 1)]);
    for (let u = 0; u < K; u++) {
      const xa = x0 + u * gap, xb = xa + gap;
      svgEl("rect", { x: xa + 14, y: Y(C / 2) - rowH / 2 - 2, width: gap - 28, height: (C / 2) * rowH + 2, fill: css("--accent-soft"), "fill-opacity": 0.6, rx: 4 }, svg);
      txt(svg, { x: (xa + xb) / 2, y: Y(C) + 6, "text-anchor": "middle" }, "branch: 1×1 → dw → 1×1");
      perms[u].forEach((p, i) => svgEl("line", { x1: xa + 10, y1: Y(i), x2: xb - 10, y2: Y(p), stroke: i < C / 2 ? css("--good") : css("--ink"), "stroke-width": 0.9, "stroke-opacity": 0.7 }, svg));
      txt(svg, { x: (xa + xb) / 2, y: 24, "text-anchor": "middle", class: "ks-t" }, `unit ${u + 1}`);
    }
    hist.forEach((col, u) => col.forEach((v, c) => {
      svgEl("rect", { x: x0 + u * gap - 8, y: Y(c) - 5, width: 16, height: 10, rx: 2, fill: shade(v), stroke: css("--line"), "stroke-width": 0.5 }, svg);
      txt(svg, { x: x0 + u * gap, y: Y(c) + 3.5, "text-anchor": "middle", "font-size": 9 }, String(v));
    }));
    txt(svg, { x: x0 - 40, y: Y(0) + 4, "text-anchor": "start", "font-size": 10 }, "ch 0");
    txt(svg, { x: x0 - 40, y: Y(C - 1) + 4, "text-anchor": "start", "font-size": 10 }, `ch ${C - 1}`);
    txt(svg, { x: 20, y: Y(C) + 26 }, "numbers: how many units' branches have processed that channel; green lines: the identity half");
    const last = hist[K], raw = last.filter(v => v === 0).length, all = last.filter(v => v === K).length;
    const dist = []; for (let v = 0; v <= K; v++) dist.push(last.filter(x => x === v).length);
    $("#splInfo").innerHTML = `After ${K} unit${K > 1 ? "s" : ""}: <b>${raw} of ${C}</b> channels (${(100 * raw / C).toFixed(1)}%) are still the untouched input, ${all} went through every branch. Counts 0…${K}: ${dist.join(", ")} (a binomial pattern: the share never processed halves with each unit).`;
  }
  function init() { segInit("splK", K, v => { K = v; render(); }); render(); }
  return { init, render, simulate };
})();

/* ================= ShuffleNet V2 guideline lab ================= */
const Gl = (function () {
  let mode = 0, hw = 56, c = 128;
  const RATIOS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16], GROUPS = [1, 2, 4, 8, 16, 32];
  /* ShuffleNet V2 tables 1 and 2, ×1 columns: measured speed relative to the balanced / ungrouped case (GPU: GTX 1080Ti, batch 8, c = 128; ARM: Snapdragon 810, batch 1, c = 32 or 64) */
  const G1M = [[1, 1480, 76.2], [2, 1296, 72.9], [6, 876, 69.1], [12, 748, 57.6]];
  const G2M = [[1, 2451, 40.0], [2, 1725, 35.0], [4, 1026, 32.9], [8, 634, 27.8]];
  const macOf = (c1, c2, g) => hw * (c1 + c2) + c1 * c2 / g;
  function point(v) {
    if (mode === 0) { const c1 = c / Math.sqrt(v), c2 = c * Math.sqrt(v); return { c1, c2, g: 1, F: hw * c1 * c2, M: macOf(c1, c2, 1) }; }
    const w = c * Math.sqrt(v); return { c1: w, c2: w, g: v, F: hw * w * w / v, M: macOf(w, w, v) };
  }
  function render() {
    const svg = $("#svgGl"); svg.innerHTML = "";
    const v = mode === 0 ? RATIOS[+$("#glV").value] : GROUPS[+$("#glV").value];
    $("#glVOut").textContent = mode === 0 ? `1 : ${v}` : String(v);
    $("#glVLab").firstChild.textContent = mode === 0 ? "Ratio c₁ : c₂ " : "Groups g ";
    const xs = mode === 0 ? RATIOS : GROUPS, base = point(1).M;
    const P = point(v), X0 = 70, X1 = 650, Y0 = 26, Y1 = 220;
    const lx = (u) => Math.log(u) / Math.log(xs[xs.length - 1]);
    const X = (u) => X0 + lx(u) * (X1 - X0);
    const curve = []; for (let i = 0; i <= 120; i++) { const u = Math.exp(i / 120 * Math.log(xs[xs.length - 1])); curve.push([u, point(u).M / base]); }
    const meas = mode === 0 ? G1M : G2M;
    const ymax = Math.max(4, Math.ceil(Math.max(...curve.map(p => p[1]), ...meas.map(m => m[1] ? meas[0][1] / m[1] : 1)) + 0.2));
    const Y = (r) => Y1 - (r - 1) / (ymax - 1) * (Y1 - Y0);
    for (let r = 1; r <= ymax; r++) { svgEl("line", { x1: X0, y1: Y(r), x2: X1, y2: Y(r), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 6, y: Y(r) + 4, "text-anchor": "end" }, r + "×"); }
    xs.forEach(u => txt(svg, { x: X(u), y: Y1 + 16, "text-anchor": "middle" }, mode === 0 ? "1:" + u : String(u)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle" }, mode === 0 ? "c₁ : c₂ at fixed FLOPs (log scale)" : "groups g at fixed FLOPs, both widths × √g (log scale)");
    txt(svg, { x: X0 - 60, y: 14 }, "relative to the balanced, ungrouped layer");
    let d = ""; curve.forEach(([u, r], i) => { d += (i ? "L" : "M") + X(u).toFixed(1) + " " + Y(r).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    meas.forEach(([u, gpu, arm]) => {
      const rg = meas[0][1] / gpu, ra = meas[0][2] / arm;
      svgEl("rect", { x: X(u) - 4, y: Y(rg) - 4, width: 8, height: 8, fill: css("--hot") }, svg);
      svgEl("circle", { cx: X(u), cy: Y(ra), r: 4.5, fill: "none", stroke: css("--good"), "stroke-width": 2 }, svg);
    });
    svgEl("circle", { cx: X(v), cy: Y(P.M / base), r: 6, fill: css("--accent") }, svg);
    const ly = Y0 + 6;
    svgEl("line", { x1: X0 + 10, y1: ly, x2: X0 + 30, y2: ly, stroke: css("--accent"), "stroke-width": 2 }, svg); txt(svg, { x: X0 + 36, y: ly + 4 }, "memory access, this model");
    svgEl("rect", { x: X0 + 226, y: ly - 4, width: 8, height: 8, fill: css("--hot") }, svg); txt(svg, { x: X0 + 240, y: ly + 4 }, "measured slowdown, GPU");
    svgEl("circle", { cx: X0 + 420, cy: ly, r: 4.5, fill: "none", stroke: css("--good"), "stroke-width": 2 }, svg); txt(svg, { x: X0 + 430, y: ly + 4 }, "measured slowdown, ARM");
    const lb = 2 * Math.sqrt(hw * P.F) + P.F / hw;
    $("#glRes").innerHTML = resCells([
      ["Channels", `${P.c1.toFixed(0)} → ${P.c2.toFixed(0)}${P.g > 1 ? `, g = ${P.g}` : ""}`, `fixed FLOPs: B = ${num(P.F)} multiply-adds on ${Math.sqrt(hw)}×${Math.sqrt(hw)}`],
      ["Memory access", num(P.M) + " values", `${(P.M / base).toFixed(2)}× the balanced layer; reads hw·c₁, writes hw·c₂, reads c₁c₂/g weights`],
      [mode === 0 ? "G1 lower bound" : "Weights read", mode === 0 ? num(lb) : num(P.c1 * P.c2 / P.g), mode === 0 ? "2√(hw·B) + B/hw, reached only at c₁ = c₂" : "falls with g, but the activations grow with √g"],
      ["Arithmetic intensity", (P.F / P.M).toFixed(1) + " MACs/value", `${(P.F / P.M / 4).toFixed(1)} MACs per byte in FP32; lower = more likely memory-bound`]
    ]);
  }
  function setMode(m) {
    mode = m; const el = $("#glV"); el.max = String((m === 0 ? RATIOS : GROUPS).length - 1); el.value = m === 0 ? "8" : "3"; render();
  }
  function init() {
    segInit("glMode", mode, setMode);
    segInit("glHw", hw, v => { hw = v; render(); });
    segInit("glC", c, v => { c = v; render(); });
    $("#glV").addEventListener("input", render);
    setMode(0);
  }
  return { init, render };
})();

/* ================= peak-activation planner ================= */
const Pk = (function () {
  const SIZES = [96, 128, 160, 192, 224, 320, 512];
  let net = 1, bpv = 2, pieces = 0, budget = 1000;
  function mbv1(S) {
    const ops = []; let id = 0; const T = (h, c) => ({ id: id++, h, c });
    let x = T(S, 3), y = T(S / 2, 32); ops.push({ name: "conv 3×3 s2", ins: [x], out: y, macs: (S / 2) ** 2 * 27 * 32, w: 27 * 32 }); x = y;
    [[64, 1], [128, 2], [128, 1], [256, 2], [256, 1], [512, 2], [512, 1], [512, 1], [512, 1], [512, 1], [512, 1], [1024, 2], [1024, 1]].forEach(([co, s]) => {
      const h2 = Math.ceil(x.h / s), d = T(h2, x.c); ops.push({ name: `dw 3×3${s > 1 ? " s2" : ""} (${x.c} ch)`, ins: [x], out: d, macs: h2 * h2 * 9 * x.c, w: 9 * x.c });
      const p = T(h2, co); ops.push({ name: `pw ${x.c}→${co}`, ins: [d], out: p, macs: h2 * h2 * x.c * co, w: x.c * co }); x = p;
    });
    const g = T(1, x.c); ops.push({ name: "avg pool", ins: [x], out: g, macs: 0, w: 0 });
    const f = T(1, 1000); ops.push({ name: "fc", ins: [g], out: f, macs: x.c * 1000, w: x.c * 1000 + 1000 });
    return ops;
  }
  function mbv2(S, pcs) {
    const ops = []; let id = 0; const T = (h, c) => ({ id: id++, h, c });
    let x = T(S, 3), y = T(S / 2, 32); ops.push({ name: "conv 3×3 s2", ins: [x], out: y, macs: (S / 2) ** 2 * 27 * 32, w: 27 * 32 }); x = y;
    let b = 0;
    [[1, 16, 1, 1], [6, 24, 2, 2], [6, 32, 3, 2], [6, 64, 4, 2], [6, 96, 3, 1], [6, 160, 3, 2], [6, 320, 1, 1]].forEach(([t, c, n, s]) => {
      for (let i = 0; i < n; i++) {
        const st = i === 0 ? s : 1, E = x.c * t, h2 = Math.ceil(x.h / st), inp = x, res = st === 1 && x.c === c; b++;
        const mE = t > 1 ? x.h * x.h * x.c * E : 0, mD = h2 * h2 * 9 * E, mP = h2 * h2 * E * c, wE = t > 1 ? x.c * E : 0;
        if (pcs) {
          const out = T(h2, c), sl = Math.ceil(E / pcs);
          ops.push({ name: `block ${b} (fused, ${x.c}→${E}→${c})`, ins: [inp], out, macs: mE + mD + mP, w: wE + 9 * E + E * c, extra: (t > 1 ? x.h * x.h * sl : 0) + h2 * h2 * sl, res });
          x = out; continue;
        }
        let e = x;
        if (t > 1) { e = T(x.h, E); ops.push({ name: `block ${b} expand ${x.c}→${E}`, ins: [x], out: e, macs: mE, w: wE, hold: res ? [inp] : [] }); }
        const d = T(h2, E); ops.push({ name: `block ${b} dw 3×3${st > 1 ? " s2" : ""} (${E} ch)`, ins: [e], out: d, macs: mD, w: 9 * E, hold: res ? [inp] : [] });
        const p = T(h2, c); ops.push({ name: `block ${b} project ${E}→${c}`, ins: [d], out: p, macs: mP, w: E * c, hold: res ? [inp] : [] });
        if (res) { const a = T(h2, c); ops.push({ name: `block ${b} add`, ins: [p, inp], out: a, macs: 0, w: 0 }); x = a; } else x = p;
      }
    });
    const l = T(x.h, 1280); ops.push({ name: "conv 1×1 320→1280", ins: [x], out: l, macs: x.h * x.h * 320 * 1280, w: 320 * 1280 });
    const g = T(1, 1280); ops.push({ name: "avg pool", ins: [l], out: g, macs: 0, w: 0 });
    const f = T(1, 1000); ops.push({ name: "fc", ins: [g], out: f, macs: 1280000, w: 1281000 });
    return ops;
  }
  function r18(S) {
    const ops = []; let id = 0; const T = (h, c) => ({ id: id++, h, c });
    let x = T(S, 3), y = T(S / 2, 64); ops.push({ name: "conv 7×7 s2", ins: [x], out: y, macs: (S / 2) ** 2 * 147 * 64, w: 147 * 64 }); x = y;
    y = T(S / 4, 64); ops.push({ name: "max pool s2", ins: [x], out: y, macs: 0, w: 0 }); x = y;
    [[64, 1], [64, 1], [128, 2], [128, 1], [256, 2], [256, 1], [512, 2], [512, 1]].forEach(([c, s], i) => {
      const inp = x, h2 = Math.ceil(x.h / s), down = s > 1 || x.c !== c;
      const a = T(h2, c); ops.push({ name: `block ${i + 1} conv 3×3${s > 1 ? " s2" : ""}`, ins: [x], out: a, macs: h2 * h2 * 9 * x.c * c, w: 9 * x.c * c, hold: [inp] });
      let sc = inp;
      if (down) { sc = T(h2, c); ops.push({ name: `block ${i + 1} shortcut 1×1 s2`, ins: [inp], out: sc, macs: h2 * h2 * x.c * c, w: x.c * c, hold: [a] }); }
      const b2 = T(h2, c); ops.push({ name: `block ${i + 1} conv 3×3`, ins: [a], out: b2, macs: h2 * h2 * 9 * c * c, w: 9 * c * c, hold: [sc] });
      const s2 = T(h2, c); ops.push({ name: `block ${i + 1} add`, ins: [b2, sc], out: s2, macs: 0, w: 0 }); x = s2;
    });
    const g = T(1, 512); ops.push({ name: "avg pool", ins: [x], out: g, macs: 0, w: 0 });
    const f = T(1, 1000); ops.push({ name: "fc", ins: [g], out: f, macs: 512000, w: 513000 });
    return ops;
  }
  const size = t => t.h * t.h * t.c;
  function live(ops) {
    return ops.map(o => { const m = new Map(); o.ins.forEach(t => m.set(t.id, t)); m.set(o.out.id, o.out); (o.hold || []).forEach(t => m.set(t.id, t)); let v = 0; m.forEach(t => v += size(t)); return v + (o.extra || 0); });
  }
  function plan(n, S, pcs) { const ops = n === 0 ? mbv1(S) : n === 1 ? mbv2(S, pcs) : r18(S); return { ops, L: live(ops) }; }
  function render() {
    const S = SIZES[+$("#irPkS").value]; $("#irPkSOut").textContent = S;
    const { ops, L } = plan(net, S, net === 1 ? pieces : 0), B = L.map(v => v * bpv);
    const pk = Math.max(...B), at = B.indexOf(pk), over = B.filter(v => v > budget * 1e3).length;
    const macs = ops.reduce((a, o) => a + o.macs, 0), w = ops.reduce((a, o) => a + o.w, 0);
    const svg = $("#svgIrPk"); svg.innerHTML = "";
    const X0 = 64, X1 = 664, Y0 = 20, Y1 = 220, ymax = Math.max(pk, budget * 1e3) * 1.08, bw = (X1 - X0) / B.length;
    const Y = v => Y1 - v / ymax * (Y1 - Y0);
    const step = ymax > 8e6 ? 2e6 : ymax > 4e6 ? 1e6 : ymax > 2e6 ? 5e5 : ymax > 8e5 ? 2e5 : 1e5;
    for (let v = 0; v <= ymax; v += step) { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 6, y: Y(v) + 4, "text-anchor": "end" }, v >= 1e6 ? (v / 1e6) + " MB" : (v / 1e3) + " KB"); }
    B.forEach((v, i) => svgEl("rect", { x: X0 + i * bw + 0.5, y: Y(v), width: Math.max(1, bw - 1), height: Y1 - Y(v), fill: css(i === at ? "--hot" : v > budget * 1e3 ? "--bad" : "--accent"), "fill-opacity": i === at ? 1 : 0.75 }, svg));
    svgEl("line", { x1: X0, y1: Y(budget * 1e3), x2: X1, y2: Y(budget * 1e3), stroke: css("--good"), "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X1, y: Y(budget * 1e3) - 6, "text-anchor": "end" }, "fast-memory budget", css("--good"));
    txt(svg, { x: X0, y: Y1 + 18 }, "input");
    txt(svg, { x: X1, y: Y1 + 18, "text-anchor": "end" }, "classifier");
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 36, "text-anchor": "middle" }, `${ops.length} operators in execution order`);
    const name = ["MobileNetV1", "MobileNetV2", "ResNet-18"][net];
    $("#irPkRes").innerHTML = resCells([
      ["Peak activations", bytes(pk), `at "${ops[at].name}"`],
      ["Operators over budget", `${over} of ${ops.length}`, `with a ${budget >= 1000 ? budget / 1000 + " MB" : budget + " KB"} fast memory`],
      ["Compute and weights", `${num(macs)} MACs`, `${num(w)} weights (${name}, ${S}×${S})`]
    ]);
  }
  function init() {
    segInit("irPkNet", net, v => { net = v; render(); });
    segInit("irPkB", bpv, v => { bpv = v; render(); });
    segInit("irPkF", pieces, v => { pieces = v; render(); });
    segInit("irPkM", budget, v => { budget = v; render(); });
    $("#irPkS").addEventListener("input", render);
    render();
  }
  return { init, render, plan };
})();

/* @@CARDS@@ */

/* ================= boot ================= */
Course.lesson({
  id: "m05-l02",
  setup() {
    const W = [Mf, Blk, Shf, Pk, Gl, Spl];
    W.forEach(w => w.init());
    Course.onTheme(() => W.forEach(w => w.render()));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
