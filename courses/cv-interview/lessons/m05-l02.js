/* Lesson 5.2 · Inverted residuals and channel shuffle */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const num = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(R) { return () => { let u = 0; while (!u) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }; }

/* ================= manifold + ReLU ================= */
const Mf = (function () {
  const NP = 320, PTS = [];
  for (let i = 0; i < NP; i++) { const t = i / (NP - 1), th = 3.2 * Math.PI * t, r = 0.15 + 0.85 * t; PTS.push([r * Math.cos(th), r * Math.sin(th), t]); }
  let act = 0;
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
  function panel(svg, x0, y0, S, pts, title) {
    svgEl("rect", { x: x0, y: y0, width: S, height: S, fill: "none", stroke: css("--line") }, svg);
    txt(svg, { x: x0, y: y0 - 8, class: "ks-t" }, title);
    const sc = S / 2.4, cx = x0 + S / 2, cy = y0 + S / 2;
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
    panel(svg, 14, 30, 200, PTS, "Input spiral (2D)");
    panel(svg, 236, 30, 200, R.out, `T⁺ ${relu ? "ReLU" : ""}(T x), n = ${n}`);
    /* recoverable fraction vs n */
    const X0 = 488, X1 = 668, Y0 = 30, Y1 = 230, lo = 2, hi = 40;
    const fr = []; for (let k = lo; k <= hi; k++) fr.push(recon(k, seed, relu).frac);
    const X = k => X0 + (k - lo) / (hi - lo) * (X1 - X0), Y = e => Y1 - e * (Y1 - Y0);
    txt(svg, { x: X0 - 30, y: Y0 - 8, class: "ks-t" }, "Recoverable points");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: X0, y1: Y(v), x2: X1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X0 - 4, y: Y(v) + 4, "text-anchor": "end" }, (100 * v) + "%"); });
    [2, 10, 20, 30, 40].forEach(k => txt(svg, { x: X(k), y: Y1 + 15, "text-anchor": "middle" }, String(k)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle" }, "embedding dimension n");
    let d = ""; fr.forEach((e, i) => { d += (i ? "L" : "M") + X(lo + i).toFixed(1) + " " + Y(e).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 1.8 }, svg);
    svgEl("circle", { cx: X(n), cy: Y(R.frac), r: 5, fill: css("--hot") }, svg);
    txt(svg, { x: 14, y: 284 }, "gray points: fewer than 2 coordinates of Tx are positive, so ReLU(Tx) no longer determines x");
    $("#mfRes").innerHTML = resCells([
      ["Recoverable points", (100 * R.frac).toFixed(0) + "%", relu ? "at least 2 positive coordinates: x is determined by ReLU(Tx)" : "no ReLU: every point is recoverable"],
      ["Distortion of T⁺ReLU(Tx)", R.err.toFixed(3), relu ? "mean error after the best affine fit, relative to the radius; shrinks slowly as n grows" : "exact: a linear map with a left inverse loses nothing"]
    ]);
  }
  function init() {
    segInit("mfA", act, v => { act = v; render(); });
    ["mfN", "mfS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= block explorer ================= */
const Blk = (function () {
  const CS = [32, 64, 96, 128, 256], HS = [14, 28, 56, 112];
  let sel = 2, gSel = 3;
  const NAMES = ["ResNet bottleneck", "MobileNetV1", "MobileNetV2 (t)", "ShuffleNet v1 (g)", "ShuffleNet v2"];
  function build(b, C, t, g) {
    /* returns { ops: [{lab, w, m, mem, live}], widths: [[label, ch]], res, splitHalf } with hw factored later */
    const q = C / 4, h2 = C / 2, E = t * C;
    const conv = (lab, ci, co, k, gr) => ({ lab, kind: "conv", ci, co, k, g: gr });
    const dw = (lab, c, k) => ({ lab, kind: "dw", ci: c, co: c, k });
    const ew = (lab, rd, wr) => ({ lab, kind: "ew", rd, wr });
    if (b === 0) return { ops: [conv("1×1", C, q, 1, 1), conv("3×3", q, q, 3, 1), conv("1×1", q, C, 1, 1), ew("add", 2 * C, C)], widths: [C, q, q, C], res: C };
    if (b === 1) return { ops: [dw("dw 3×3", C, 3), conv("1×1", C, C, 1, 1)], widths: [C, C, C], res: 0 };
    if (b === 2) return { ops: [conv("1×1 expand", C, E, 1, 1), dw("dw 3×3", E, 3), conv("1×1 linear", E, C, 1, 1), ew("add", 2 * C, C)], widths: [C, E, E, C], res: C };
    if (b === 3) return { ops: [conv(`1×1 g${g}`, C, q, 1, g), ew("shuffle", q, q), dw("dw 3×3", q, 3), conv(`1×1 g${g}`, q, C, 1, g), ew("add", 2 * C, C)], widths: [C, q, q, q, C], res: C };
    return { ops: [conv("1×1", h2, h2, 1, 1), dw("dw 3×3", h2, 3), conv("1×1", h2, h2, 1, 1), ew("concat+shuffle", C, C)], widths: [h2, h2, h2, h2, C], res: 0, half: h2 };
  }
  function stats(b, C, H, t, g) {
    const B = build(b, C, t, g), hw = H * H;
    let W = 0, M = 0, MEM = 0, peak = 0, nOps = 0;
    B.ops.forEach((o, i) => {
      nOps++;
      let w = 0, m = 0, mem = 0, live = 0;
      if (o.kind === "conv") { w = o.k * o.k * o.ci * o.co / o.g; m = hw * w; mem = hw * (o.ci + o.co) + w; live = hw * (o.ci + o.co); }
      else if (o.kind === "dw") { w = o.k * o.k * o.ci; m = hw * w; mem = hw * 2 * o.ci + w; live = hw * 2 * o.ci; }
      else { mem = hw * (o.rd + o.wr); live = hw * Math.max(o.rd, o.wr); if (o.lab === "add") live = hw * 2 * C; if (o.lab === "concat+shuffle") live = hw * 2 * C; }
      if (B.res && i > 0 && o.kind !== "ew") live += hw * B.res;          /* block input held for the shortcut */
      if (B.half) live += hw * B.half;                                      /* ShuffleNet v2: identity half stays alive */
      W += w; M += m; MEM += mem; peak = Math.max(peak, live);
    });
    return { B, W, M, MEM, peak, nOps };
  }
  function render() {
    const C = CS[+$("#bkC").value], H = HS[+$("#bkH").value], t = +$("#bkT").value;
    $("#bkCOut").textContent = C; $("#bkHOut").textContent = H; $("#bkTOut").textContent = t;
    let g = gSel; if ((C / 4) % g) { g = 1; }
    const all = NAMES.map((_, b) => stats(b, C, H, t, g));
    const S = all[sel], B = S.B;
    /* width diagram */
    const svg = $("#svgBlk"); svg.innerHTML = "";
    const maxW = Math.max(...all.map(s => Math.max(...s.B.widths))), x0 = 40, x1 = 640, yMid = 110, hMax = 150;
    const n = B.widths.length, gap = (x1 - x0) / (n - 1);
    const Hh = c => Math.max(3, c / maxW * hMax);
    const xs = B.widths.map((_, i) => x0 + i * gap);
    if (B.half) {
      svgEl("path", { d: `M${xs[0]} ${yMid - Hh(B.half) / 2 - 14} C ${xs[0]} ${18}, ${xs[n - 1]} ${18}, ${xs[n - 1]} ${yMid - Hh(C) / 2 - 6}`, fill: "none", stroke: css("--good"), "stroke-width": 1.8, "stroke-dasharray": "6 4" }, svg);
      txt(svg, { x: (xs[0] + xs[n - 1]) / 2, y: 22, "text-anchor": "middle" }, `other half (${B.half} channels) passes through unchanged`).setAttribute("fill", css("--good"));
    }
    if (B.res) {
      svgEl("path", { d: `M${xs[0]} ${yMid - Hh(B.widths[0]) / 2 - 6} C ${xs[0]} ${10}, ${xs[n - 1]} ${10}, ${xs[n - 1]} ${yMid - Hh(B.widths[n - 1]) / 2 - 6}`, fill: "none", stroke: css("--hot"), "stroke-width": 1.8, "stroke-dasharray": "6 4" }, svg);
      txt(svg, { x: (xs[0] + xs[n - 1]) / 2, y: 22, "text-anchor": "middle" }, "shortcut").setAttribute("fill", css("--hot"));
    }
    B.widths.forEach((c, i) => {
      const h = Hh(c), x = xs[i];
      svgEl("rect", { x: x - 16, y: yMid - h / 2, width: 32, height: h, rx: 3, fill: css(i === 0 || i === n - 1 ? "--accent" : "--muted"), "fill-opacity": 0.8 }, svg);
      txt(svg, { x, y: yMid + hMax / 2 + 18, "text-anchor": "middle", class: "ks-t" }, String(c));
    });
    const convOps = B.ops.filter((o, i) => !(o.kind === "ew" && i === B.ops.length - 1));
    let oi = 0;
    B.ops.forEach((o, i) => {
      if (o.kind === "ew" && i === B.ops.length - 1) return;
      const a = xs[oi], bb = xs[oi + 1];
      svgEl("line", { x1: a + 18, y1: yMid, x2: bb - 22, y2: yMid, stroke: css("--ink"), "stroke-width": 1.2 }, svg);
      svgEl("path", { d: `M${bb - 18} ${yMid}l-7 -4v8z`, fill: css("--ink") }, svg);
      txt(svg, { x: (a + bb) / 2, y: yMid - 8, "text-anchor": "middle" }, o.lab);
      oi++;
    });
    void convOps;
    const last = B.ops[B.ops.length - 1];
    if (last.kind === "ew") txt(svg, { x: xs[n - 1], y: yMid + hMax / 2 + 34, "text-anchor": "middle" }, `then ${last.lab}`);
    txt(svg, { x: x0 - 30, y: yMid + hMax / 2 + 18 }, "ch");
    /* table */
    const best = (k) => Math.min(...all.map(s => s[k]));
    const cell = (s, k, f) => `<td${s[k] === best(k) ? ' style="font-weight:600"' : ""}>${f(s[k])}</td>`;
    $("#bkTable").innerHTML = `<table class="wrap"><thead><tr><th>Block</th><th>Weights</th><th>Multiply–adds</th><th>Memory access</th><th>Peak activations</th><th>Operators</th></tr></thead><tbody>` +
      all.map((s, b) => `<tr${b === sel ? ' style="background:var(--accent-soft)"' : ""}><td>${NAMES[b].replace("(t)", `(t = ${t})`).replace("(g)", `(g = ${g})`)}</td>${cell(s, "W", num)}${cell(s, "M", num)}${cell(s, "MEM", num)}${cell(s, "peak", num)}${cell(s, "nOps", String)}</tr>`).join("") +
      `</tbody></table>` + (g !== gSel ? `<p class="small muted">C/4 = ${C / 4} is not divisible by ${gSel} groups; ShuffleNet v1 is shown with g = 1.</p>` : "");
  }
  function init() {
    segInit("bkB", sel, v => { sel = v; render(); });
    segInit("bkG", gSel, v => { gSel = v; render(); });
    ["bkC", "bkH", "bkT"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= channel shuffle ================= */
const Shf = (function () {
  let g = 3, sh = 1;
  const COLS = ["--accent", "--hot", "--good", "--bad"];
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
    for (let k = 0; k < g; k++) { svgEl("rect", { x: 70 + k * 110, y: 312, width: 10, height: 10, fill: css(COLS[k]) }, svg); txt(svg, { x: 86 + k * 110, y: 321 }, `input group ${k + 1}`); }
    const full = dep3.filter(s => s.size === g).length;
    $("#shInfo").innerHTML = sh
      ? `After shuffle, <b>every</b> output channel of the second grouped convolution depends on all ${g} input groups (${full} of ${C} channels).`
      : `Without shuffle, each output channel still depends on only <b>1</b> of ${g} input groups: the network behaves like ${g} separate, narrower networks.`;
  }
  function init() {
    segInit("shG", g, v => { g = v; render(); });
    segInit("shS", sh, v => { sh = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Inverted residual", "1×1 expand (×t, ReLU6) → 3×3 depthwise (ReLU6) → 1×1 project (linear); shortcut between thin ends when stride 1 and d = d′."],
  ["Why 'inverted'", "ResNet: wide → narrow → wide, shortcut on wide tensors. V2: narrow → wide → narrow, shortcut on bottlenecks."],
  ["Linear bottleneck", "No activation after the projection: ReLU on a thin tensor zeroes information irreversibly."],
  ["Manifold argument", "ReLU is invertible on the manifold only if enough coordinates stay positive: true in wide spaces, false in thin ones."],
  ["MobileNetV2 numbers", "72.0% top-1, 300 M MACs, 3.4 M params (V1: 70.6%, 575 M, 4.2 M). t = 6."],
  ["Inverted residual cost", "h·w·d·t·(d + k² + d′) multiply–adds."],
  ["Channel shuffle", "Reshape channels (g, n) → transpose → (n, g) → flatten. Lets stacked group convs exchange information."],
  ["ShuffleNet v1", "Grouped 1×1 + shuffle + depthwise. Without shuffle (g = 8): 37.6% vs 32.4% error."],
  ["ShuffleNet V2 guidelines", "G1 equal widths; G2 avoid excessive groups; G3 avoid fragmentation; G4 elementwise ops matter."],
  ["G1 bound", "MAC = hw(c₁ + c₂) + c₁c₂ ≥ 2√(hwB) + B/hw, equality at c₁ = c₂."],
  ["ShuffleNet V2 unit", "Channel split → one half identity, other half 1×1 → dw 3×3 → 1×1 (equal widths, no groups) → concat → shuffle."],
  ["MobileNetV3", "NAS + NetAdapt, SE (1/4 of expansion), h-swish = x·ReLU6(x+3)/6, cheaper first and last layers. Large: 75.2%, 219 M."]
];

/* ================= questions ================= */
const QS = [
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the operations of a MobileNetV2 inverted residual block (stride 1) in order.</p>",
    items: ["1×1 expansion convolution + BN + ReLU6", "3×3 depthwise convolution + BN + ReLU6", "1×1 projection convolution + BN (no activation)", "Add the block input (shortcut)"],
    start: [2, 0, 3, 1],
    explain: "Expand, filter in the wide space, project linearly, add the thin input." },
  { id: "linear", type: "single", diff: 2,
    stem: "<p>Why does MobileNetV2 have no activation after the 1×1 projection layer?</p>",
    options: [
      ["To save computation.", "A ReLU is almost free in FLOPs; that is not the reason."],
      ["The projected tensor is thin; a ReLU there would zero out parts of a low-dimensional representation and destroy information irreversibly. Experiments showed the linear version is several percent more accurate.", "Correct."],
      ["Because BatchNorm already acts as a nonlinearity.", "BN is affine at inference."],
      ["To make the block compatible with quantization.", "ReLU6 was chosen for quantization; the missing activation has another reason."]
    ], correct: [1],
    explain: "Nonlinearities stay in the expanded space, where ReLU keeps enough coordinates to be invertible on the data manifold." },
  { id: "inv", type: "single", diff: 1,
    stem: "<p>What is 'inverted' about MobileNetV2's residual block compared with ResNet's bottleneck?</p>",
    options: [
      ["The shortcut subtracts instead of adds.", "It adds."],
      ["The channel profile is narrow → wide → narrow, and the shortcut connects the thin bottleneck tensors instead of the wide ones.", "Correct."],
      ["The block runs from output to input.", "No."],
      ["It uses transposed convolutions.", "No."]
    ], correct: [1],
    explain: "The depthwise convolution is cheap enough to run on the expanded tensor, so the wide part moves to the middle." },
  { id: "macs", type: "numeric", diff: 2,
    stem: "<p>An inverted residual block has d = d′ = 64 channels, expansion t = 6 and a 3×3 depthwise kernel, on a 14×14 map with stride 1. How many million multiply–adds does it need? One decimal.</p>",
    answer: 10.3, tol: 0.05, unit: "M",
    mistakes: { 9.6: "That leaves out the depthwise term: h·w·d·t·(d + d′). Add k² = 9.", 1.7: "Expansion and projection each multiply by t·d = 384 channels, not by d." },
    explain: "196 × 384 × (64 + 9 + 64) = 196 × 384 × 137 ≈ 10.3 M." },
  { id: "shuf", type: "single", diff: 1,
    stem: "<p>Why does ShuffleNet insert a channel shuffle between grouped convolutions?</p>",
    options: [
      ["To add randomness as a regularizer.", "The shuffle is a fixed permutation, not random."],
      ["With stacked group convolutions each output channel depends only on its own group's inputs; the shuffle sends channels from every group into every group of the next layer, so information flows across groups.", "Correct."],
      ["To reduce the number of parameters.", "It has no parameters and does not change counts."],
      ["To make the layer depthwise.", "No."]
    ], correct: [1],
    explain: "It costs no FLOPs, though it is a memory movement that is not free in practice (G4)." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>What is wrong with this MobileNetV2-style block?</p><pre>class Block(nn.Module):\n    def __init__(self, c, t=6):\n        super().__init__()\n        h = c * t\n        self.f = nn.Sequential(\n            nn.Conv2d(c, h, 1, bias=False), nn.BatchNorm2d(h), nn.ReLU6(),\n            nn.Conv2d(h, h, 3, padding=1, groups=h, bias=False),\n            nn.BatchNorm2d(h), nn.ReLU6(),\n            nn.Conv2d(h, c, 1, bias=False), nn.BatchNorm2d(c), nn.ReLU6())\n    def forward(self, x):\n        return x + self.f(x)</pre>",
    options: [
      ["The depthwise convolution needs groups=c, not groups=h.", "It operates on the h expanded channels, so groups=h is right."],
      ["The final ReLU6 makes the bottleneck nonlinear: it destroys information in the thin output and restricts the residual branch to values in [0, 6]. The projection should end with BatchNorm only.", "Correct."],
      ["The shortcut should be concatenated, not added.", "Concatenation is ShuffleNet's stride-2 choice."],
      ["Bias must be True before BatchNorm.", "BN has its own shift; bias=False is standard."]
    ], correct: [1],
    explain: "Also add the shortcut only when stride is 1 and input and output channels match." },
  { id: "g1", type: "single", diff: 2,
    stem: "<p>At a fixed FLOP budget, which ratio of input to output channels minimizes the memory access cost of a 1×1 convolution, according to ShuffleNet V2?</p>",
    options: [
      ["1:4, as in a bottleneck", "Unequal widths raise memory access at fixed FLOPs."],
      ["1:1", "Correct: by AM–GM, hw(c₁ + c₂) is minimal for c₁ = c₂ at fixed c₁c₂."],
      ["As wide an output as possible", "No."],
      ["The ratio does not matter; only FLOPs do.", "Measured speed fell by about half on GPU at 1:12."]
    ], correct: [1],
    explain: "MAC ≥ 2√(hwB) + B/hw with equality at c₁ = c₂ (G1)." },
  { id: "guides", type: "multi", diff: 2,
    stem: "<p>Which are among ShuffleNet V2's four guidelines? Select all that apply.</p>",
    options: [
      ["Equal channel widths minimize memory access cost.", "G1."],
      ["Excessive group convolution increases memory access cost.", "G2."],
      ["Network fragmentation reduces the degree of parallelism.", "G3."],
      ["Element-wise operations are non-negligible.", "G4."],
      ["Minimizing FLOPs is the best predictor of speed.", "The paper's point is the opposite."]
    ], correct: [0, 1, 2, 3],
    explain: "Each was supported by a small controlled experiment on GPU and ARM." },
  { id: "relu6", type: "single", diff: 1,
    stem: "<p>Why did MobileNetV2 use ReLU6 rather than ReLU?</p>",
    options: [
      ["It is smoother, which helps gradients.", "ReLU6 is just as piecewise-linear."],
      ["Its bounded range makes it robust in low-precision (fixed-point) computation.", "Correct."],
      ["It removes the need for BatchNorm.", "No."],
      ["It has a learnable parameter.", "No; that would be PReLU."]
    ], correct: [1],
    explain: "MobileNetV3's h-swish is built from ReLU6 for the same reason." },
  { id: "hswish", type: "single", diff: 2,
    stem: "<p>What is h-swish in MobileNetV3, and why was it introduced?</p>",
    options: [
      ["x·σ(x), the original swish", "That is swish; h-swish approximates it."],
      ["x·ReLU6(x + 3)/6: a piecewise-linear approximation of swish that avoids the sigmoid, is cheaper on mobile hardware and quantizes well", "Correct."],
      ["max(0, x) + 0.01·x", "That is leaky ReLU."],
      ["A learned activation found by NAS", "Swish itself was found by a search; h-swish is a hand-made approximation."]
    ], correct: [1],
    explain: "It was used mainly in the later layers, where tensors are smaller and the extra cost is lowest." },
  { id: "peak", type: "single", diff: 3,
    stem: "<p>MobileNetV2's peak activation memory (400 K) is far below MobileNetV1's (1,600 K). Why?</p>",
    options: [
      ["V2 has fewer layers.", "It has more layers."],
      ["Only the thin bottleneck tensors must persist between blocks; the wide expanded tensor exists only inside a block and can be computed and consumed in tiles, so it never needs to be materialized in full.", "Correct."],
      ["V2 uses 8-bit activations.", "The comparison assumes the same precision."],
      ["V2 uses smaller input images.", "Both use 224 px."]
    ], correct: [1],
    explain: "This matters for devices with small fast memory: tensors that fit stay out of slow DRAM." },
  { id: "noshuf", type: "numeric", diff: 1,
    stem: "<p>ShuffleNet 1× with g = 8 had 37.6% top-1 error without channel shuffle and 32.4% with it. How many percentage points did shuffle improve it?</p>",
    answer: 5.2, tol: 0.05, unit: "points",
    mistakes: { 1.9: "That is the improvement for g = 3 (34.5 → 32.6). With 8 groups the effect is larger." },
    explain: "37.6 − 32.4 = 5.2 points: with more groups, cross-group communication matters more." },
  { id: "v3", type: "single", diff: 2,
    stem: "<p>Which statement about MobileNetV3-Large compared with MobileNetV2 is correct?</p>",
    options: [
      ["It is more accurate but uses more multiply–adds.", "It uses fewer: 219 M vs 300 M."],
      ["It is more accurate (75.2% vs 72.0%) with fewer multiply–adds (219 M vs 300 M) and lower measured phone latency.", "Correct."],
      ["It drops depthwise convolutions in favor of regular ones.", "It keeps inverted residual blocks."],
      ["It was designed entirely by hand.", "Its block structure came from platform-aware NAS and NetAdapt."]
    ], correct: [1],
    explain: "Search, SE, h-swish and cheaper first and last layers together gave the improvement." },
  { id: "v2unit", type: "single", diff: 2,
    stem: "<p>How does the ShuffleNet V2 unit (stride 1) differ from the ShuffleNet v1 unit?</p>",
    options: [
      ["It adds more groups to the 1×1 convolutions.", "It removes groups from them (G2)."],
      ["It splits the channels in half, keeps one half as identity, processes the other with ungrouped 1×1 → depthwise → 1×1 layers of equal width, and concatenates instead of adding, followed by a shuffle.", "Correct."],
      ["It removes the depthwise convolution.", "The depthwise 3×3 remains."],
      ["It uses an expansion factor of 6.", "That is MobileNetV2."]
    ], correct: [1],
    explain: "Concat instead of add removes an elementwise operation (G4); equal widths and no groups follow G1 and G2." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the two ideas in MobileNetV2's block, inverted residuals and linear bottlenecks, and why each helps.",
    model: `<p><b>Linear bottlenecks:</b> the block's input and output tensors are thin (e.g. 24–320 channels) and carry the compressed representation. A ReLU on such a tensor maps all negative coordinates to zero: on regions where fewer coordinates than the intrinsic dimension stay positive, the map is not invertible and information is destroyed for all later layers. In a wide space (t = 6× more channels) about half of the coordinates stay positive, enough for ReLU to act like a linear (invertible) map on the data manifold. So nonlinearities go in the expanded space and the projection back to the bottleneck is linear. The paper's spiral experiment shows the collapse in low dimensions, and ablations showed several percent better accuracy with linear bottlenecks.</p>
<p><b>Inverted residuals:</b> ResNet bottlenecks are wide → narrow → wide because the 3×3 conv is expensive. With a depthwise 3×3, filtering is nearly free, so it can run on a wide expanded tensor for expressiveness, while the tensors that are stored and passed between blocks stay thin. The shortcut connects the thin bottlenecks: it carries the information-bearing representation, helps gradient flow, and the paper found it better than shortcuts between expansions.</p>
<p><b>Practical benefits:</b> fewer MACs and parameters than V1 at higher accuracy (72.0% at 300 M vs 70.6% at 575 M) and lower peak memory, since the wide tensor can be computed in tiles inside the block.</p>`,
    must: ["ReLU loses information in low dimensions", "Expansion → depthwise → linear projection", "Shortcut between thin tensors and why"],
    nice: ["Manifold / spiral experiment", "Peak-memory advantage"],
    senior: ["Connection to transformer MLP expansions", "Quantization motivation for ReLU6"],
    flags: ["Says linear bottleneck is to save compute", "Confuses inverted residual with ResNet bottleneck"],
    follow: ["How does the choice of t affect cost and accuracy?", "Why not put the shortcut between the expanded tensors?", "How does EfficientNet's MBConv extend this block?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive ShuffleNet V2's first two guidelines from the memory access cost of a 1×1 convolution.",
    model: `<p><b>Setup:</b> 1×1 convolution on \\(h \\times w\\), \\(c_1\\) inputs, \\(c_2\\) outputs. FLOPs \\(B = hwc_1c_2\\). Memory access (values read/written, assuming everything fits in cache once): input \\(hwc_1\\), output \\(hwc_2\\), weights \\(c_1c_2\\):</p>
<p>\\[ \\text{MAC} = hw(c_1 + c_2) + c_1c_2. \\]</p>
<p><b>G1:</b> AM–GM gives \\(c_1 + c_2 \\ge 2\\sqrt{c_1c_2} = 2\\sqrt{B/hw}\\). So \\(\\text{MAC} \\ge 2\\sqrt{hwB} + B/hw\\), with equality iff \\(c_1 = c_2\\). At fixed FLOPs, equal widths minimize memory access.</p>
<p><b>G2:</b> with \\(g\\) groups, \\(B = hwc_1c_2/g\\) and \\(\\text{MAC} = hw(c_1+c_2) + c_1c_2/g\\). Fix \\(B\\) and \\(c_1\\): then \\(c_2 = Bg/(hwc_1)\\), so</p>
<p>\\[ \\text{MAC} = hwc_1 + \\frac{Bg}{c_1} + \\frac{B}{hw}, \\]</p>
<p>increasing linearly in \\(g\\). Using groups to widen layers at constant FLOPs increases data movement.</p>
<p><b>Why it matters:</b> when layers are memory-bound (thin, small batch, high-bandwidth-hungry hardware), runtime tracks MAC more than FLOPs; measured: 1:12 width ratio ran at about half the speed of 1:1 on GPU; 8 groups more than 2× slower than 1.</p>
<p><b>Caveat:</b> real kernels have caching and tiling, so the formula is a model, not an exact count.</p>`,
    must: ["MAC formula for 1×1 conv", "AM–GM bound and equality at c₁ = c₂", "Group case: MAC grows with g at fixed FLOPs"],
    nice: ["Measured evidence from the paper", "Memory-bound vs compute-bound framing"],
    senior: ["Limits of the model (caches, tiling)", "Ties to roofline analysis"],
    flags: ["Only states the guidelines without derivation", "Claims groups always speed up"],
    follow: ["What are G3 and G4?", "When would grouped convolutions still be a good choice?", "How would you verify these effects on your hardware?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the ResNet bottleneck, MobileNetV1 block, MobileNetV2 inverted residual, ShuffleNet v1 unit and ShuffleNet v2 unit.",
    model: `<ul>
<li><b>ResNet bottleneck:</b> 1×1 reduce (4×) → dense 3×3 → 1×1 expand, shortcut on wide tensors. Dense, GPU-friendly, accurate; expensive 3×3 at high resolution.</li>
<li><b>MobileNetV1:</b> depthwise 3×3 → 1×1, no shortcut, ReLU after both. Simple, ~8–9× cheaper than a dense 3×3; 1×1 dominates cost; ReLUs on thin tensors lose information; wide channel counts (up to 1024).</li>
<li><b>MobileNetV2:</b> 1×1 expand (t = 6) → depthwise → linear 1×1 project, shortcut on thin tensors. Fewer channels between blocks, lower peak memory, better accuracy per MAC; more layers and elementwise ops; wide inner tensor (memory traffic).</li>
<li><b>ShuffleNet v1:</b> grouped 1×1 → shuffle → depthwise → grouped 1×1, shortcut (concat when downsampling). Very low FLOPs allows wider layers; group convolutions raise memory access (G2); shuffle is data movement.</li>
<li><b>ShuffleNet v2:</b> channel split, identity half + (1×1 → dw → 1×1, equal widths, no groups), concat, shuffle. Designed from measured speed (G1–G4): fastest at its FLOPs on GPU and ARM; feature reuse via the identity half.</li>
</ul>
<p><b>Choosing:</b> GPUs and server inference: dense blocks often win; phones and CPUs: V2/V3 or ShuffleNet v2; check accelerator support for depthwise, shuffle, split.</p>`,
    must: ["Structure of each block", "Where the shortcut is (or isn't)", "Main cost/efficiency trade-off of each"],
    nice: ["Memory access / G1–G4 framing", "Peak-memory comparison"],
    senior: ["Hardware-dependent choice", "Operator support on accelerators"],
    flags: ["Says FLOPs alone ranks them", "Puts ReLU after V2's projection"],
    follow: ["Why did ShuffleNet v2 drop groups?", "Which block would you pick for an NPU without shuffle support?", "How does SE fit into these blocks?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team picked a ShuffleNet v1 backbone because it has the lowest FLOPs among candidates, but on the target edge GPU it is slower than a MobileNetV2 with twice the FLOPs. Explain what is likely happening and what you would do.",
    model: `<ul>
<li><b>Memory access dominates:</b> grouped 1×1 convolutions at fixed FLOPs move more data (G2); thin layers are memory-bound; FLOPs understate cost.</li>
<li><b>Data movement ops:</b> channel shuffle and concat are pure memory operations (G4), possibly implemented as extra copies; some runtimes or accelerators don't fuse them or lack native support and fall back to slower paths.</li>
<li><b>Kernel support:</b> grouped convolutions with unusual group counts may use generic slow kernels; MobileNetV2's dense 1×1 and depthwise convolutions are better optimized.</li>
<li><b>Fragmentation and launches (G3):</b> more small kernels, more overhead at batch 1.</li>
</ul>
<p><b>What to do:</b> profile per layer with the deployment runtime (TensorRT/TFLite), check fusion and fallbacks; benchmark ShuffleNet v2 (fewer groups, merged ops); pick the backbone by measured latency on the device and accuracy on the task, ideally plotting the accuracy–latency frontier; consider channel-width tweaks that follow G1.</p>`,
    must: ["FLOPs ≠ latency; memory access", "Shuffle/concat data movement and kernel support", "Profile on device and choose by measured latency"],
    nice: ["G1–G4 references", "Fallback to unsupported ops"],
    senior: ["Accuracy–latency frontier", "Runtime fusion considerations"],
    flags: ["Blames measurement noise", "Recommends reducing FLOPs further"],
    follow: ["How would you profile on an edge GPU?", "Can channel shuffle be fused into a convolution?", "What metric would you report to the product team?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l02",
  setup() {
    Mf.init(); Blk.init(); Shf.init();
    Course.onTheme(() => { Mf.render(); Blk.render(); Shf.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
