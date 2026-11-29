/* Lesson 3.4 · Batch Normalization */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
// course.css sets `svg.diag text { fill; font-size }`; this helper moves fill and font-size into inline style.
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];
const r2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const fmtSigned = (v, d) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d);

/* ================= which values share statistics (conv BN) ================= */
const Cax = (function () {
  // A tiny feature map: N = 2 images, C = 2 channels, H = W = 3. X[n][c][i][j].
  const X = [
    [[[0, 2, 4], [2, 4, 6], [4, 6, 8]], [[10, 10, 10], [10, 40, 10], [10, 10, 10]]],
    [[[1, 1, 1], [3, 3, 3], [5, 5, 5]], [[12, 14, 12], [14, 20, 14], [12, 14, 12]]]
  ];
  const MODES = ["BatchNorm: per channel, over N·H·W", "Per position: over N only", "Per image and channel: over H·W"];
  let mode = 0, sel = { n: 0, c: 0, i: 1, j: 1 };
  const inSet = (m, a, b) => a.c === b.c && (m === 0 || (m === 1 && a.i === b.i && a.j === b.j) || (m === 2 && a.n === b.n));
  function stats(m, s) {
    const vals = [];
    for (let n = 0; n < 2; n++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (inSet(m, { n, c: s.c, i, j }, s)) vals.push(X[n][s.c][i][j]);
    const mu = vals.reduce((a, v) => a + v, 0) / vals.length, va = vals.reduce((a, v) => a + (v - mu) * (v - mu), 0) / vals.length;
    return { m: vals.length, mu, va, sd: Math.sqrt(va + 1e-5) };
  }
  function compute(m, s) {
    const Y = X.map((img, n) => img.map((ch, c) => ch.map((row, i) => row.map((v, j) => { const S = stats(m, { n, c, i, j }); return (v - S.mu) / S.sd; }))));
    const S = stats(m, s);
    return { Y, S, x: X[s.n][s.c][s.i][s.j], y: Y[s.n][s.c][s.i][s.j] };
  }
  const CS = 34, GX = [30, 150, 400, 520], GY = [46, 176];
  function render() {
    const R = compute(mode, sel), svg = $("#svgCax"); svg.innerHTML = "";
    txt(svg, { x: GX[0], y: 16, fill: css("--ink"), "font-size": 12 }, "input x");
    txt(svg, { x: GX[2], y: 16, fill: css("--ink"), "font-size": 12 }, "normalized x̂ (γ = 1, β = 0)");
    for (let half = 0; half < 2; half++) for (let n = 0; n < 2; n++) for (let c = 0; c < 2; c++) {
      const gx = GX[2 * half + c], gy = GY[n];
      txt(svg, { x: gx, y: gy - 8, fill: css("--muted"), "font-size": 10.5 }, `img ${n + 1} · ch ${c + 1}`);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const here = { n, c, i, j }, ins = inSet(mode, here, sel), isSel = n === sel.n && c === sel.c && i === sel.i && j === sel.j;
        const rc = svgEl("rect", { x: gx + j * CS, y: gy + i * CS, width: CS - 2, height: CS - 2, rx: 3, fill: ins ? css("--accent") : css("--sunk"), "fill-opacity": ins ? 0.28 : 1, stroke: isSel ? css("--hot") : "none", "stroke-width": 2.5, style: "cursor:pointer" }, svg);
        rc.dataset.cell = [n, c, i, j].join(",");
        const v = half === 0 ? String(X[n][c][i][j]) : (Math.abs(R.Y[n][c][i][j]) < 0.005 ? "0.00" : R.Y[n][c][i][j].toFixed(2));
        const t = txt(svg, { x: gx + j * CS + (CS - 2) / 2, y: gy + i * CS + CS / 2 + 2, "text-anchor": "middle", fill: css("--ink"), "font-size": half === 0 ? 11.5 : 10 }, v);
        t.style.pointerEvents = "none";
      }
    }
    svgEl("path", { d: "M 268 150 L 384 150 M 376 144 L 384 150 L 376 156", fill: "none", stroke: css("--muted"), "stroke-width": 1.5 }, svg);
    txt(svg, { x: 326, y: 142, "text-anchor": "middle", fill: css("--muted"), "font-size": 10.5 }, "(x − μ) / σ");
    const S = R.S;
    $("#caxRes").innerHTML = resCells([
      ["Values sharing μ, σ", String(S.m), MODES[mode]],
      ["Their mean μ", r2(S.mu), `channel ${sel.c + 1}` + (mode === 2 ? `, image ${sel.n + 1}` : "") + (mode === 1 ? `, row ${sel.i + 1}, col ${sel.j + 1}` : "")],
      ["Their std σ", r2(Math.sqrt(S.va)), "biased: divide by the count"],
      ["Selected value", `${R.x} → ${r2(R.y)}`, `(${R.x} − ${r2(S.mu)}) / ${r2(S.sd)}`]
    ]);
    return R;
  }
  function init() {
    segInit("caxM", mode, v => { mode = v; render(); });
    $("#svgCax").addEventListener("click", e => { const d = e.target.dataset && e.target.dataset.cell; if (!d) return; const [n, c, i, j] = d.split(",").map(Number); sel = { n, c, i, j }; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= BN on one channel, one mini-batch ================= */
const BN = (function () {
  let B = 8, seed = 3;
  const N_BATCHES = 300;
  // Pure: one batch whose first element is a fixed "tracked" example at population value mu + 0.5 sd,
  // plus statistics over N_BATCHES random batches of the same size.
  function compute(Bn, mu, sd, g, be, sd0) {
    const gauss = gaussFrom(mulberry32(sd0 * 101 + Bn)), tracked = mu + 0.5 * sd;
    const batch = [tracked]; for (let i = 1; i < Bn; i++) batch.push(mu + sd * gauss());
    const m = batch.reduce((a, v) => a + v, 0) / Bn, v = batch.reduce((a, x) => a + (x - m) * (x - m), 0) / Bn, s = Math.sqrt(v + 1e-5);
    const out = batch.map(x => g * (x - m) / s + be);
    const g2 = gaussFrom(mulberry32(sd0 * 977 + Bn * 13)), mus = [], sds = [], trk = [];
    for (let k = 0; k < N_BATCHES; k++) {
      // statistics of a fully random batch of size Bn
      const bb = []; for (let i = 0; i < Bn; i++) bb.push(mu + sd * g2());
      const mm = bb.reduce((a, x) => a + x, 0) / Bn, vv = bb.reduce((a, x) => a + (x - mm) * (x - mm), 0) / Bn;
      mus.push(mm); sds.push(Math.sqrt(vv));
      // the tracked example normalized together with Bn − 1 random batch-mates
      bb[0] = tracked;
      const m2 = bb.reduce((a, x) => a + x, 0) / Bn, v2 = bb.reduce((a, x) => a + (x - m2) * (x - m2), 0) / Bn;
      trk.push((tracked - m2) / Math.sqrt(v2 + 1e-5));
    }
    const sdMu = Math.sqrt(mus.reduce((a, x) => a + (x - mu) * (x - mu), 0) / N_BATCHES);
    const meanSd = sds.reduce((a, x) => a + x, 0) / N_BATCHES;
    const t = trk.slice().sort((a, b) => a - b);
    return { batch, out, m, sdB: Math.sqrt(v), mus, sds, trk, sdMu, meanSd, lo: t[15], hi: t[284] };
  }
  function hist(svg, x0, y0, w, h, vals, lo, hi, mark, title, color) {
    const NB = 24, bins = new Array(NB).fill(0);
    vals.forEach(v => { const k = Math.floor((v - lo) / (hi - lo) * NB); if (k >= 0 && k < NB) bins[k]++; });
    const mx = Math.max(1, ...bins), bw = w / NB;
    txt(svg, { x: x0, y: y0 - 8, fill: css("--ink"), "font-size": 11.5 }, title);
    bins.forEach((c, k) => { const hh = c / mx * h; svgEl("rect", { x: x0 + k * bw, y: y0 + h - hh, width: bw - 1, height: hh, fill: color, "fill-opacity": 0.8 }, svg); });
    svgEl("line", { x1: x0, y1: y0 + h, x2: x0 + w, y2: y0 + h, stroke: css("--line") }, svg);
    const mx_ = x0 + (mark - lo) / (hi - lo) * w;
    svgEl("line", { x1: mx_, y1: y0 - 2, x2: mx_, y2: y0 + h, stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: x0, y: y0 + h + 13 }, lo.toFixed(1));
    txt(svg, { x: x0 + w, y: y0 + h + 13, "text-anchor": "end" }, hi.toFixed(1));
  }
  function render() {
    const mu = +$("#bnMu").value, sd = +$("#bnSd").value, g = +$("#bnG").value, be = +$("#bnBe").value;
    $("#bnMuOut").textContent = mu.toFixed(1); $("#bnSdOut").textContent = sd.toFixed(2); $("#bnGOut").textContent = g.toFixed(1); $("#bnBeOut").textContent = be.toFixed(1);
    const R = compute(B, mu, sd, g, be, seed), svg = $("#svgBn"); svg.innerHTML = "";
    const X0 = 170, X1 = 660;
    const rawX = x => X0 + (x - (mu - 4 * sd)) / (8 * sd) * (X1 - X0), outX = y => X0 + (y + 4) / 8 * (X1 - X0);
    const lab = (y, t1, t2) => { txt(svg, { x: 6, y, fill: css("--ink"), "font-size": 12 }, t1); txt(svg, { x: 6, y: y + 14 }, t2); };
    lab(30, "raw x", `μ_B ${R.m.toFixed(2)}, σ_B ${R.sdB.toFixed(2)}`); lab(96, "output y", "γ x̂ + β");
    svgEl("line", { x1: X0, y1: 34, x2: X1, y2: 34, stroke: css("--line") }, svg);
    svgEl("line", { x1: X0, y1: 100, x2: X1, y2: 100, stroke: css("--line") }, svg);
    [[-4, "μ−4σ"], [0, "μ"], [4, "μ+4σ"]].forEach(([k, t]) => txt(svg, { x: rawX(mu + k * sd), y: 52, "text-anchor": "middle" }, t));
    [-4, -2, 0, 2, 4].forEach(k => txt(svg, { x: outX(k), y: 118, "text-anchor": "middle" }, String(k)));
    svgEl("line", { x1: rawX(R.m), y1: 22, x2: rawX(R.m), y2: 40, stroke: css("--hot"), "stroke-width": 2 }, svg);
    R.batch.forEach((x, i) => {
      const tr = i === 0, col = tr ? css("--hot") : css("--accent");
      if (B <= 32 || tr) svgEl("line", { x1: rawX(x), y1: 34, x2: outX(R.out[i]), y2: 100, stroke: col, "stroke-opacity": tr ? 0.9 : 0.18, "stroke-width": tr ? 1.5 : 1 }, svg);
    });
    R.batch.forEach((x, i) => {
      const tr = i === 0, col = tr ? css("--hot") : css("--accent"), rr = tr ? 5.5 : (B > 32 ? 2.5 : 4);
      svgEl("circle", { cx: rawX(x), cy: 34, r: rr, fill: col, "fill-opacity": tr ? 1 : 0.75 }, svg);
      svgEl("circle", { cx: outX(R.out[i]), cy: 100, r: rr, fill: col, "fill-opacity": tr ? 1 : 0.75 }, svg);
    });
    hist(svg, 20, 166, 190, 96, R.mus, mu - 2.5 * sd, mu + 2.5 * sd, mu, "batch mean μ_B", css("--accent"));
    hist(svg, 250, 166, 190, 96, R.sds, 0, 2.5 * sd, sd, "batch std σ_B", css("--accent"));
    hist(svg, 480, 166, 190, 96, R.trk, -3, 3, 0.5, "orange example's x̂", css("--hot"));
    $("#bnRes").innerHTML = resCells([
      ["Std of μ_B", R.sdMu.toFixed(2), `over 300 batches; theory σ/√m = ${(sd / Math.sqrt(B)).toFixed(2)}`],
      ["Average σ_B", R.meanSd.toFixed(2), `true σ = ${sd.toFixed(2)}; small batches underestimate it`],
      ["Orange example's x̂", `${R.lo.toFixed(2)} to ${R.hi.toFixed(2)}`, "90% of batches; with population statistics it is 0.50"],
      ["This batch", `μ_B ${R.m.toFixed(2)}, σ_B ${R.sdB.toFixed(2)}`, `batch size ${B}; press "New batch"`]
    ]);
    return R;
  }
  function init() {
    segInit("bnB", B, v => { B = v; render(); });
    ["bnMu", "bnSd", "bnG", "bnBe"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#bnNew").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= scale invariance: one BN unit with two weights ================= */
const Sci = (function () {
  // 24 fixed 2-D inputs; unit z_i = w·x_i, then BN (γ = 1, β = 0); target t_i = BN(w*·x_i).
  // Loss L(w) = mean_i (x̂_i(w) − t_i)², which depends only on the direction of w.
  const M = 24, STEPS = 40, ANG0 = 2.4, TARGET = 0.3, WD = 0.1;
  const D = (function () { const g = gaussFrom(mulberry32(21)), Xs = []; for (let i = 0; i < M; i++) { const a = g(), b = g(); Xs.push([a + 0.3 * b, 0.6 * b]); } return Xs; })();
  const bnf = (z) => { const mu = z.reduce((a, b) => a + b, 0) / M, va = z.reduce((a, b) => a + (b - mu) * (b - mu), 0) / M, s = Math.sqrt(va + 1e-8); return { xh: z.map(v => (v - mu) / s), s }; };
  const WS = [Math.cos(TARGET), Math.sin(TARGET)];
  const T = bnf(D.map(x => WS[0] * x[0] + WS[1] * x[1])).xh;
  function lossGrad(w) {
    const B = bnf(D.map(x => w[0] * x[0] + w[1] * x[1]));
    let L = 0; const gx = B.xh.map((v, i) => { L += (v - T[i]) * (v - T[i]) / M; return 2 * (v - T[i]) / M; });
    let s1 = 0, s2 = 0; gx.forEach((v, i) => { s1 += v; s2 += v * B.xh[i]; });
    const g = [0, 0];
    gx.forEach((v, i) => { const gz = (M * v - s1 - B.xh[i] * s2) / (M * B.s); g[0] += gz * D[i][0]; g[1] += gz * D[i][1]; });   // backward pass of BN (math M1)
    return { L, g };
  }
  function run(n0, eta, wd) {
    let w = [n0 * Math.cos(ANG0), n0 * Math.sin(ANG0)]; const path = [w.slice()], Ls = [];
    for (let t = 0; t < STEPS; t++) { const { L, g } = lossGrad(w); Ls.push(L); w = [w[0] - eta * (g[0] + wd * w[0]), w[1] - eta * (g[1] + wd * w[1])]; path.push(w.slice()); }
    Ls.push(lossGrad(w).L);
    return { path, Ls };
  }
  const NORMS = [0.5, 1, 2, 4];
  function compute(n0, eta, wdOn) {
    const wd = wdOn ? WD : 0, runs = NORMS.map(n => run(n, eta, wd)), R = runs[NORMS.indexOf(n0)];
    const w0 = R.path[0], g0 = lossGrad(w0).g, cos = (w0[0] * g0[0] + w0[1] * g0[1]) / (Math.hypot(...w0) * Math.hypot(...g0));
    const hit = R.Ls.findIndex(l => l < 0.1);
    const wE = R.path[STEPS];
    return { runs, R, cosAng: Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI, g0n: Math.hypot(...g0), hit, wEnd: Math.hypot(...wE), Lend: R.Ls[STEPS] };
  }
  let n0 = 2, eta = 0.3;
  function render() {
    const wdOn = $("#sciWd").checked, R = compute(n0, eta, wdOn), svg = $("#svgSci"); svg.innerHTML = "";
    // left: the weight plane
    const cx = 150, cy = 130, S = 24, RMAX = 5.2;
    const P = (w) => [cx + S * w[0], cy - S * w[1]];
    const clip = svgEl("clipPath", { id: "sciClip" }, svg); svgEl("rect", { x: 10, y: 10, width: 280, height: 240 }, clip);
    const g = svgEl("g", { "clip-path": "url(#sciClip)" }, svg);
    svgEl("rect", { x: 10, y: 10, width: 280, height: 240, rx: 6, fill: css("--sunk") }, g);
    // loss depends only on the angle: shade 36 wedges by loss
    for (let k = 0; k < 72; k++) {
      const a0 = k / 72 * 2 * Math.PI, a1 = (k + 1) / 72 * 2 * Math.PI, L = lossGrad([Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)]).L;
      const p0 = P([8 * Math.cos(a0), 8 * Math.sin(a0)]), p1 = P([8 * Math.cos(a1), 8 * Math.sin(a1)]);
      svgEl("path", { d: `M ${cx} ${cy} L ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]} Z`, fill: css("--hot"), "fill-opacity": (0.32 * L / 4).toFixed(3) }, g);
    }
    [1, 2, 3, 4, 5].forEach(r => svgEl("circle", { cx, cy, r: r * S, fill: "none", stroke: css("--line"), "stroke-width": 0.8 }, g));
    const tp = P([RMAX * WS[0], RMAX * WS[1]]);
    svgEl("line", { x1: cx, y1: cy, x2: tp[0], y2: tp[1], stroke: css("--good"), "stroke-width": 2, "stroke-dasharray": "5 3" }, g);
    let d = ""; R.R.path.forEach((w, t) => { const p = P(w); d += (t ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 1.6 }, g);
    R.R.path.forEach((w, t) => { const p = P(w); svgEl("circle", { cx: p[0], cy: p[1], r: t === 0 ? 4.5 : 2.4, fill: t === 0 ? css("--ink") : css("--accent") }, g); });
    // first gradient-step arrow
    const w0 = R.R.path[0], w1 = R.R.path[1], p0 = P(w0), p1 = P(w1);
    svgEl("line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: css("--ink"), "stroke-width": 1.8 }, g);
    txt(svg, { x: 18, y: 28, fill: css("--ink"), "font-size": 11.5 }, "weight plane (w₁, w₂)");
    txt(svg, { x: 18, y: 230, fill: css("--muted"), "font-size": 10 }, "dashed: best direction");
    txt(svg, { x: 18, y: 244, fill: css("--muted"), "font-size": 10 }, "circles: ‖w‖ = 1…5 · shading: loss");
    // right: loss curves for the four initial norms
    const x0 = 350, x1 = 664, y0 = 30, y1 = 220, Ymax = 4;
    const X = t => x0 + t / STEPS * (x1 - x0), Y = l => y1 - Math.min(Ymax, l) / Ymax * (y1 - y0);
    txt(svg, { x: x0, y: 18, fill: css("--ink"), "font-size": 11.5 }, `loss over ${STEPS} SGD steps, η = ${eta}${wdOn ? ", weight decay" : ""}`);
    [0, 1, 2, 3, 4].forEach(l => { svgEl("line", { x1: x0, y1: Y(l), x2: x1, y2: Y(l), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(l) + 4, "text-anchor": "end" }, String(l)); });
    [0, 10, 20, 30, 40].forEach(t => txt(svg, { x: X(t), y: y1 + 15, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: x0, y: y1 + 32 }, "initial ‖w‖:");
    R.runs.forEach((run, k) => {
      let dd = ""; run.Ls.forEach((l, t) => { dd += (t ? "L" : "M") + X(t).toFixed(1) + " " + Y(l).toFixed(1); });
      const on = NORMS[k] === n0;
      svgEl("path", { d: dd, fill: "none", stroke: PAL[k], "stroke-width": on ? 2.6 : 1.2, "stroke-opacity": on ? 1 : 0.55 }, svg);
      svgEl("rect", { x: x0 + 96 + k * 56, y: y1 + 26, width: 14, height: 4, fill: PAL[k] }, svg);
      txt(svg, { x: x0 + 114 + k * 56, y: y1 + 32, fill: on ? css("--ink") : css("--muted") }, String(NORMS[k]));
    });
    $("#sciRes").innerHTML = resCells([
      ["Angle(w, ∇L) at start", R.cosAng.toFixed(1) + "°", "the gradient is orthogonal to w"],
      ["‖∇L‖ at start", R.g0n.toFixed(3), "halves each time ‖w₀‖ doubles"],
      ["Steps to loss < 0.1", R.hit < 0 ? `> ${STEPS}` : String(R.hit), `from ‖w₀‖ = ${n0}, same direction`],
      ["‖w‖ after 40 steps", R.wEnd.toFixed(2), wdOn ? "weight decay holds the norm down" : "plain SGD only lets it grow"]
    ]);
    return R;
  }
  function init() {
    segInit("sciN", n0, v => { n0 = v; render(); });
    segInit("sciE", eta, v => { eta = v; render(); });
    $("#sciWd").addEventListener("change", render);
    render();
  }
  return { init, render, compute };
})();

/* ================= a deep MLP trained with and without BN ================= */
const Lr = (function () {
  // Two interleaved spirals, 256 points; 10 hidden layers of 16 ReLU units; mini-batch 32; plain SGD, 400 steps.
  // Training is chaotic at high learning rates, so everything inside it uses only +, −, ×, ÷ and sqrt, which are
  // exactly rounded in every JavaScript engine: Gaussian noise from a sum of 12 uniforms, exp from a polynomial,
  // and the data rounded to 6 decimals (Math.cos/sin/log can differ in the last bit between browsers).
  const NPTS = 256, DEPTH = 10, W = 16, BS = 32, STEPS = 400;
  const gauss12 = (r) => () => { let s = -6; for (let k = 0; k < 12; k++) s += r(); return s; };
  function dexp(x) {   // e^x for x <= 0
    if (x < -700) return 0;
    const k = Math.round(x * 1.4426950408889634), q = x - k * 0.6931471805599453;
    let t = 1, s = 1; for (let n = 1; n <= 14; n++) { t = t * q / n; s += t; }
    let p = 1, b = k >= 0 ? 2 : 0.5, e = Math.abs(k); while (e) { if (e & 1) p *= b; b *= b; e >>= 1; }
    return s * p;
  }
  const rnd6 = (v) => Math.round(v * 1e6) / 1e6;
  const DATA = (function () {
    const r = mulberry32(11), g = gauss12(r), X = new Float64Array(NPTS * 2), Y = new Int32Array(NPTS);
    for (let i = 0; i < NPTS; i++) { const k = i % 2, t = 0.25 + 2.6 * r(), a = t * 2.2 + k * Math.PI; X[2 * i] = rnd6(t * Math.cos(a) * 0.9 + 0.08 * g()); X[2 * i + 1] = rnd6(t * Math.sin(a) * 0.9 + 0.08 * g()); Y[i] = k; }
    return { X, Y };
  })();
  const dims = [2]; for (let l = 0; l < DEPTH; l++) dims.push(W); dims.push(2);
  const L = dims.length - 1;
  function initW(ws) {
    const g = gauss12(mulberry32(5)), Wt = [];
    for (let l = 0; l < L; l++) { const fi = dims[l], fo = dims[l + 1], s = ws * Math.sqrt(2 / fi), w = new Float64Array(fo * fi); for (let i = 0; i < w.length; i++) w[i] = s * g(); Wt.push(w); }
    return Wt;
  }
  // root-mean-square activation at each hidden layer at initialization, over all 256 points:
  // plain network, and the same weights with BN (statistics over all 256 points, γ = 1, β = 0) before each ReLU
  function initStd(ws) {
    const Wt = initW(ws), res = { plain: [], bn: [] };
    [0, 1].forEach(withBN => {
      let A = []; for (let n = 0; n < NPTS; n++) A.push([DATA.X[2 * n], DATA.X[2 * n + 1]]);
      for (let l = 0; l < L - 1; l++) {
        const fi = dims[l], fo = dims[l + 1];
        const Z = A.map(a => { const z = new Array(fo); for (let o = 0; o < fo; o++) { let s = 0; for (let k = 0; k < fi; k++) s += Wt[l][o * fi + k] * a[k]; z[o] = s; } return z; });
        if (withBN) for (let o = 0; o < fo; o++) {
          let mu = 0; Z.forEach(z => { mu += z[o]; }); mu /= NPTS;
          let va = 0; Z.forEach(z => { va += (z[o] - mu) * (z[o] - mu); }); va /= NPTS;
          const sd = Math.sqrt(va + 1e-5); Z.forEach(z => { z[o] = (z[o] - mu) / sd; });
        }
        A = Z.map(z => z.map(v => v > 0 ? v : 0));
        let s2 = 0; A.forEach(a => a.forEach(v => { s2 += v * v; })); (withBN ? res.bn : res.plain).push(Math.sqrt(s2 / (NPTS * fo)));
      }
    });
    return res;
  }
  // variant: 0 plain, 1 BN before every hidden ReLU, 2 BN + Santurkar et al.'s "noisy BN" (random shift and scale after BN)
  function train(lr, variant, ws) {
    const nr = mulberry32(99), ng = gauss12(nr), br = mulberry32(31), Wt = initW(ws);
    const b = [], gam = [], bet = [], rm = [], rv = [];
    for (let l = 0; l < L; l++) { const fo = dims[l + 1]; b.push(new Float64Array(fo)); gam.push(new Float64Array(fo).fill(1)); bet.push(new Float64Array(fo)); rm.push(new Float64Array(fo)); rv.push(new Float64Array(fo).fill(1)); }
    const useBN = []; for (let l = 0; l < L; l++) useBN.push(variant > 0 && l < L - 1);
    const Ain = dims.map(d => new Float64Array(BS * d)), dA = dims.map(d => new Float64Array(BS * d)), Zb = [], Hb = [], Xh = [], Sd = [], Sc = [], dZb = [];
    for (let l = 0; l < L; l++) { const fo = dims[l + 1]; Zb.push(new Float64Array(BS * fo)); Hb.push(new Float64Array(BS * fo)); Xh.push(new Float64Array(BS * fo)); Sd.push(new Float64Array(fo)); Sc.push(new Float64Array(BS * fo)); dZb.push(new Float64Array(BS * fo)); }
    const hist = [], order = new Int32Array(NPTS); for (let i = 0; i < NPTS; i++) order[i] = i;
    const per = NPTS / BS;
    for (let step = 0; step < STEPS; step++) {
      const ep = step % per;
      if (ep === 0) for (let i = NPTS - 1; i > 0; i--) { const j = Math.floor(br() * (i + 1)); const t = order[i]; order[i] = order[j]; order[j] = t; }
      const a0 = Ain[0]; for (let i = 0; i < BS; i++) { const n = order[ep * BS + i]; a0[2 * i] = DATA.X[2 * n]; a0[2 * i + 1] = DATA.X[2 * n + 1]; }
      for (let l = 0; l < L; l++) {
        const fi = dims[l], fo = dims[l + 1], A = Ain[l], w = Wt[l], Z = Zb[l], H = Hb[l], bn = useBN[l];
        for (let i = 0; i < BS; i++) for (let o = 0; o < fo; o++) { let s = bn ? 0 : b[l][o]; const wo = o * fi, ai = i * fi; for (let k = 0; k < fi; k++) s += w[wo + k] * A[ai + k]; Z[i * fo + o] = s; }
        if (bn) {
          const Xl = Xh[l], sd = Sd[l];
          for (let o = 0; o < fo; o++) {
            let mu = 0; for (let i = 0; i < BS; i++) mu += Z[i * fo + o]; mu /= BS;
            let va = 0; for (let i = 0; i < BS; i++) { const d = Z[i * fo + o] - mu; va += d * d; } va /= BS;
            const s = Math.sqrt(va + 1e-5); sd[o] = s;
            rm[l][o] = 0.9 * rm[l][o] + 0.1 * mu; rv[l][o] = 0.9 * rv[l][o] + 0.1 * va * BS / (BS - 1);
            for (let i = 0; i < BS; i++) { const xh = (Z[i * fo + o] - mu) / s; Xl[i * fo + o] = xh; H[i * fo + o] = gam[l][o] * xh + bet[l][o]; }
          }
          if (variant === 2) {   // per step and unit: mean shift ~ U(−0.5, 0.5), scale ~ U(1, 1.25); per example: jitter 0.1
            const S = Sc[l];
            for (let o = 0; o < fo; o++) { const muT = -0.5 + nr(), sgT = 1 + 0.25 * nr();
              for (let i = 0; i < BS; i++) { const s = sgT + 0.1 * ng(), m = muT - 0.1 + 0.2 * nr(); S[i * fo + o] = s; H[i * fo + o] = s * H[i * fo + o] + m; } }
          }
        } else H.set(Z);
        const An = Ain[l + 1];
        if (l < L - 1) for (let j = 0; j < BS * fo; j++) An[j] = H[j] > 0 ? H[j] : 0; else An.set(H);
      }
      const out = Ain[L], dO = dA[L]; let loss = 0;
      for (let i = 0; i < BS; i++) {
        const y = DATA.Y[order[ep * BS + i]], z0 = out[2 * i], z1 = out[2 * i + 1], mx = z0 > z1 ? z0 : z1, e0 = dexp(z0 - mx), e1 = dexp(z1 - mx), s = e0 + e1, p0 = e0 / s, p1 = e1 / s;
        loss -= Math.log(Math.max(y ? p1 : p0, 1e-12)) / BS; dO[2 * i] = (p0 - (y ? 0 : 1)) / BS; dO[2 * i + 1] = (p1 - (y ? 1 : 0)) / BS;
      }
      if (!isFinite(loss) || loss > 50) { hist.push(NaN); break; }
      hist.push(loss);
      for (let l = L - 1; l >= 0; l--) {
        const fi = dims[l], fo = dims[l + 1], dH = dA[l + 1], H = Hb[l], dZ = dZb[l];
        for (let j = 0; j < BS * fo; j++) dZ[j] = (l < L - 1 && H[j] <= 0) ? 0 : dH[j];
        if (useBN[l]) {
          const Xl = Xh[l], sd = Sd[l];
          if (variant === 2) { const S = Sc[l]; for (let j = 0; j < BS * fo; j++) dZ[j] *= S[j]; }
          for (let o = 0; o < fo; o++) {
            let dg = 0, db = 0; for (let i = 0; i < BS; i++) { dg += dZ[i * fo + o] * Xl[i * fo + o]; db += dZ[i * fo + o]; }
            const G = gam[l][o], s1 = G * db, s2 = G * dg;
            for (let i = 0; i < BS; i++) dZ[i * fo + o] = (BS * G * dZ[i * fo + o] - s1 - Xl[i * fo + o] * s2) / (BS * sd[o]);
            gam[l][o] -= lr * dg; bet[l][o] -= lr * db;
          }
        }
        const A = Ain[l], w = Wt[l], dAi = dA[l]; dAi.fill(0);
        for (let o = 0; o < fo; o++) {
          let gb = 0; const wo = o * fi;
          for (let i = 0; i < BS; i++) { const v = dZ[i * fo + o]; if (v === 0) continue; gb += v; const ai = i * fi; for (let k = 0; k < fi; k++) dAi[ai + k] += v * w[wo + k]; }
          for (let k = 0; k < fi; k++) { let gw = 0; for (let i = 0; i < BS; i++) gw += dZ[i * fo + o] * A[i * fi + k]; w[wo + k] -= lr * gw; }
          if (!useBN[l]) b[l][o] -= lr * gb;
        }
      }
    }
    // evaluation on all 256 points, BN in eval mode (running statistics), no injected noise
    let acc = 0, evl = 0;
    for (let n = 0; n < NPTS; n++) {
      let a = [DATA.X[2 * n], DATA.X[2 * n + 1]];
      for (let l = 0; l < L; l++) {
        const fi = dims[l], fo = dims[l + 1], z = new Array(fo);
        for (let o = 0; o < fo; o++) { let s = useBN[l] ? 0 : b[l][o]; for (let k = 0; k < fi; k++) s += Wt[l][o * fi + k] * a[k]; if (useBN[l]) s = gam[l][o] * (s - rm[l][o]) / Math.sqrt(rv[l][o] + 1e-5) + bet[l][o]; z[o] = s; }
        a = l < L - 1 ? z.map(v => v > 0 ? v : 0) : z;
      }
      if (isFinite(a[0]) && isFinite(a[1]) && (a[1] > a[0]) === (DATA.Y[n] === 1)) acc++;
      const mx = Math.max(a[0], a[1]), e0 = dexp(a[0] - mx), e1 = dexp(a[1] - mx);
      evl -= Math.log(Math.max((DATA.Y[n] ? e1 : e0) / (e0 + e1), 1e-12)) / NPTS;
    }
    const tail = hist.slice(-50), diverged = hist.length < STEPS;
    return { hist, diverged, last: diverged ? NaN : tail.reduce((s, v) => s + v, 0) / tail.length, acc: acc / NPTS, evl };
  }
  const cache = {};
  const key = (lr, v, ws) => lr + "|" + v + "|" + ws;
  const get = (lr, v, ws) => cache[key(lr, v, ws)] || (cache[key(lr, v, ws)] = train(lr, v, ws));
  function compute(lr, ws) { return { runs: [0, 1, 2].map(v => get(lr, v, ws)), std: initStd(ws) }; }
  let lr = 1, ws = 1, busy = false;
  const NAMES = ["plain", "BatchNorm", "noisy BN"], COLS = () => [css("--muted"), PAL[0], PAL[1]];
  function render() {
    const svg = $("#svgLr");
    const ready = [0, 1, 2].every(v => cache[key(lr, v, ws)]);
    if (!ready) { svg.innerHTML = ""; txt(svg, { x: 340, y: 120, "text-anchor": "middle", fill: css("--muted"), "font-size": 13 }, "training three 10-layer networks in your browser…"); return null; }
    const R = compute(lr, ws); svg.innerHTML = "";
    const x0 = 46, x1 = 420, y0 = 28, y1 = 206, Ymax = 0.8, cols = COLS();
    const X = t => x0 + t / STEPS * (x1 - x0), Y = l => y1 - Math.min(Ymax, l) / Ymax * (y1 - y0);
    txt(svg, { x: x0, y: 16, fill: css("--ink"), "font-size": 11.5 }, `training loss, η = ${lr}, init ${ws === 1 ? "He" : "He × " + ws}`);
    [0, 0.2, 0.4, 0.6, 0.8].forEach(l => { svgEl("line", { x1: x0, y1: Y(l), x2: x1, y2: Y(l), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(l) + 4, "text-anchor": "end" }, l.toFixed(1)); });
    [0, 100, 200, 300, 400].forEach(t => txt(svg, { x: X(t), y: y1 + 15, "text-anchor": "middle" }, String(t)));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end" }, "step");
    R.runs.forEach((run, v) => {
      let d = "", sm = null;
      run.hist.forEach((l, t) => { if (!isFinite(l)) return; sm = sm === null ? l : 0.9 * sm + 0.1 * l; d += (d ? "L" : "M") + X(t).toFixed(1) + " " + Y(sm).toFixed(1); });
      if (d) svgEl("path", { d, fill: "none", stroke: cols[v], "stroke-width": v === 0 ? 2 : 2.2, "stroke-dasharray": v === 0 ? "5 3" : "" }, svg);
      if (run.diverged) { const t = run.hist.length - 1; txt(svg, { x: X(t) + 4, y: y0 + 12, fill: cols[v], "font-size": 10.5 }, "diverged"); }
      svgEl("rect", { x: x0 + v * 110, y: y1 + 40, width: 14, height: 4, fill: cols[v] }, svg);
      txt(svg, { x: x0 + 18 + v * 110, y: y1 + 46 }, NAMES[v]);
    });
    // right: activation scale at initialization, by layer (plain network)
    const px0 = 476, px1 = 664, LY = v => Math.log10(v), ylo = -4, yhi = 4;
    const PY = v => y1 - (Math.max(ylo, Math.min(yhi, LY(v))) - ylo) / (yhi - ylo) * (y1 - y0), PX = l => px0 + l / (DEPTH - 1) * (px1 - px0);
    txt(svg, { x: px0 - 30, y: 16, fill: css("--ink"), "font-size": 11.5 }, "RMS activation at init");
    [-4, -2, 0, 2, 4].forEach(e => { svgEl("line", { x1: px0, y1: PY(Math.pow(10, e)), x2: px1, y2: PY(Math.pow(10, e)), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: px0 - 6, y: PY(Math.pow(10, e)) + 4, "text-anchor": "end" }, e === 0 ? "1" : "1e" + e); });
    [1, 5, 10].forEach(l => txt(svg, { x: PX(l - 1), y: y1 + 15, "text-anchor": "middle" }, String(l)));
    txt(svg, { x: px1, y: y1 + 30, "text-anchor": "end" }, "layer");
    [["plain", R.std.plain, cols[0], "5 3"], ["with BN", R.std.bn, PAL[0], ""]].forEach(([lab, arr, col, dash], k) => {
      let d = ""; arr.forEach((s, l) => { d += (l ? "L" : "M") + PX(l).toFixed(1) + " " + PY(s).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash }, svg);
      arr.forEach((s, l) => svgEl("circle", { cx: PX(l), cy: PY(s), r: 2.5, fill: col }, svg));
      svgEl("rect", { x: px0 + k * 90, y: y1 + 40, width: 14, height: 4, fill: col }, svg);
      txt(svg, { x: px0 + 18 + k * 90, y: y1 + 46 }, lab);
    });
    const fmtRms = (v) => v < 0.01 || v > 100 ? v.toExponential(1) : v.toFixed(2);
    const show = (run) => run.diverged ? "diverged" : `${Math.round(100 * run.acc)}%`;
    $("#lrRes").innerHTML = resCells([
      ["Plain: accuracy", show(R.runs[0]), R.runs[0].diverged ? "the loss became infinite" : `training loss ${R.runs[0].last.toFixed(2)}, eval loss ${R.runs[0].evl.toFixed(2)}`],
      ["BatchNorm: accuracy", show(R.runs[1]), `training loss ${R.runs[1].last.toFixed(2)}, eval loss ${R.runs[1].evl.toFixed(2)}`],
      ["Noisy BN: accuracy", show(R.runs[2]), `training loss ${R.runs[2].last.toFixed(2)}, eval loss ${R.runs[2].evl.toFixed(2)}`],
      ["Plain net at init", fmtRms(R.std.plain[DEPTH - 1]), `RMS activation at layer 10; with BN ${fmtRms(R.std.bn[DEPTH - 1])}`]
    ]);
    return R;
  }
  function schedule() {
    if (busy) return;
    const todo = [0, 1, 2].filter(v => !cache[key(lr, v, ws)]);
    if (!todo.length) { render(); return; }
    busy = true; render();
    const L0 = lr, W0 = ws;
    setTimeout(() => { get(L0, todo[0], W0); busy = false; schedule(); }, 30);
  }
  function init() {
    segInit("lrE", lr, v => { lr = v; schedule(); });
    segInit("lrW", ws, v => { ws = v; schedule(); });
    render(); schedule();
  }
  return { init, render, compute, train, initStd, DATA };
})();

/* ================= running statistics ================= */
const Run = (function () {
  let B = 8;
  function compute(a, S, frz, Bn) {
    const g = gaussFrom(mulberry32(17 + Bn)), T = 200, bm = [], run = [], tru = [];
    let rm = 0;
    for (let t = 0; t < T; t++) {
      const tm = t < 100 ? 0 : S; tru.push(tm);
      const m = tm + g() / Math.sqrt(Bn); bm.push(m);
      if (!(frz && t >= 100)) rm = (1 - a) * rm + a * m;
      run.push(rm);
    }
    // steps after the jump until the running mean has closed 90% of the gap, in expectation: (1 − a)^k = 0.1
    const k90 = Math.log(10) / -Math.log(1 - a);
    const jitter = Math.sqrt(a / (2 - a)) / Math.sqrt(Bn);
    const err = run[T - 1] - S;
    return { bm, run, tru, k90, jitter, err, T };
  }
  function render() {
    const a = +$("#rnM").value, S = +$("#rnS").value, frz = $("#rnFreeze").checked;
    $("#rnMOut").textContent = a.toFixed(2); $("#rnSOut").textContent = (S >= 0 ? "+" : "") + S.toFixed(1);
    const R = compute(a, S, frz, B), T = R.T, svg = $("#svgRun"); svg.innerHTML = "";
    const lo = Math.min(-2, S - 1.5), hi = Math.max(2, S + 1.5);
    const x0 = 46, x1 = 664, y0 = 12, y1 = 200;
    const X = t => x0 + t / (T - 1) * (x1 - x0), Y = v => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    for (let v = Math.ceil(lo); v <= Math.floor(hi); v++) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, String(v)); }
    [0, 50, 100, 150, 199].forEach(t => txt(svg, { x: X(t), y: y1 + 15, "text-anchor": "middle" }, String(t === 199 ? 200 : t)));
    svgEl("line", { x1: X(100), y1: y0, x2: X(100), y2: y1, stroke: css("--line"), "stroke-dasharray": "3 3" }, svg);
    R.bm.forEach((m, t) => svgEl("circle", { cx: X(t), cy: Y(m), r: 1.8, fill: css("--muted"), "fill-opacity": 0.55 }, svg));
    const path = (arr, col, w, dash) => { let d = ""; arr.forEach((v, t) => { d += (t ? "L" : "M") + X(t).toFixed(1) + " " + Y(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg); };
    path(R.tru, css("--hot"), 1.5, "5 4"); path(R.run, css("--accent"), 2.2);
    [["batch mean", css("--muted"), 0], ["running mean (used in eval)", css("--accent"), 130], ["true mean", css("--hot"), 370]].forEach(([lab, c, dx]) => { svgEl("rect", { x: x0 + dx, y: y1 + 28, width: 14, height: 4, fill: c }, svg); txt(svg, { x: x0 + 18 + dx, y: y1 + 34 }, lab); });
    $("#rnRes").innerHTML = resCells([
      ["Running mean at step 200", R.run[T - 1].toFixed(2), `true mean ${S.toFixed(2)}`],
      ["Eval-mode offset", Math.abs(R.err).toFixed(2), "in units of the channel's std, at this one layer"],
      ["90% of a jump absorbed", frz ? "never" : `${Math.round(R.k90)} steps`, frz ? "frozen statistics keep describing the old data" : "ln 10 / (−ln(1 − momentum))"],
      ["Steady-state jitter", frz ? "—" : R.jitter.toFixed(3), "std of the running mean: √(α/(2−α)) / √m"]
    ]);
    return R;
  }
  function init() {
    segInit("rnB", B, v => { B = v; render(); });
    ["rnM", "rnS"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#rnFreeze").addEventListener("change", render);
    render();
  }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["BN forward", "μ_B = mean, σ²_B = biased variance (÷m) over the batch; x̂ = (x − μ_B)/√(σ²_B + ε); y = γx̂ + β. Example 2, 4, 6, 8 → μ 5, σ² 5 → x̂ ±0.447, ±1.342."],
  ["Conv BN axes", "One μ, σ², γ, β per channel, over N·H·W values (batch 32 at 56×56: 100,352 values per channel). Same treatment at every position keeps the layer convolutional. 2C trainable parameters + 2C buffers."],
  ["Why γ and β", "They let BN represent the identity (γ = σ_B, β = μ_B), so normalizing never removes capacity; the mean and scale become two direct parameters. The bias before BN is useless: the mean subtraction cancels it."],
  ["Train vs eval", "Train: batch statistics. Eval: running averages (PyTorch: new = 0.9·old + 0.1·batch, momentum 0.1; Keras: momentum 0.99 = weight of the OLD value). Paper: population variance with m/(m−1)."],
  ["Folding", "Eval-mode BN is a per-channel affine map, fused into the conv: w' = (γ/s)·w, b' = (γ/s)(b − μ) + β, s = √(σ² + ε). Exact, free at inference."],
  ["BN-Inception (2015)", "72.2% reached in 2.1 M steps instead of 31.0 M (14× fewer, BN-x5). BN-x30: 74.8%. Changes: LR ×5/×30, no dropout, L2 ÷5, LR decay 6× faster, no LRN, better shuffling. 6-model ensemble: 4.9% top-5 val, 4.82% test."],
  ["Scale invariance", "BN(a·Wx) = BN(Wx) for a > 0 ⇒ L(aw) = L(w), ∇L(aw) = ∇L(w)/a, w ⟂ ∇L, ‖w‖ grows every step. Effective LR ≈ η/‖w‖²; weight decay shrinks ‖w‖ and so raises it."],
  ["Why it works (2018 view)", "Noisy BN (random shift and scale after every BN, VGG on CIFAR-10) trained almost as well as BN, so less covariate shift is not the mechanism. Evidence for a smoother loss (better Lipschitz/β-smoothness); ℓ1/ℓ∞ normalizations work about as well."],
  ["Backward pass", "∂L/∂x_i = (1/(m·s))·(m·ĝ_i − Σĝ_j − x̂_i·Σĝ_j x̂_j), ĝ = γ·∂L/∂y. Removes the mean and the x̂ component of the gradient: Σ ∂L/∂x_i = 0."],
  ["Small batches", "Batch of 2 (FC): x̂ = ±1 exactly. Conv: pixels of one image are correlated, so the effective sample ≈ number of images. ResNet-50 BN error 23.6% (32/GPU) → 34.7% (2/GPU); GN 24.1% at both."],
  ["Batch Renormalization", "x̂·r + d with r = σ_B/σ, d = (μ_B − μ)/σ, clipped to [1/r_max, r_max], [−d_max, d_max], no gradient. Train output = eval output. Inception-v3, microbatch 4: 74.2% → 76.5%; non-i.i.d.: 67% → 78.5%."],
  ["BN pitfalls", "model.train() re-enables BN statistics updates (frozen BN needs m.eval() again or FrozenBatchNorm); Keras trainable=False also switches BN to inference mode. Dropout before BN: variance shift. Batch statistics leak between examples (MoCo shuffles BN)."]
];

/* ================= questions ================= */
const QS = [
  { id: "norm", type: "numeric", diff: 1,
    stem: "<p>A batch has values 2, 4, 6, 8 for one feature. With ε ≈ 0, γ = 1 and β = 0, what does BatchNorm output for the value 8? Three decimals.</p>",
    answer: 1.342, tol: 0.003, unit: "",
    mistakes: { 1.162: "That uses the unbiased variance (divide by m − 1). BN normalizes with the biased batch variance (divide by m): σ² = 5.", 0.6: "Divide by the standard deviation √5, not by the variance 5.", 3: "Subtract the mean (5) and divide by the standard deviation (√5)." },
    explain: "μ = 5, σ² = (9 + 1 + 1 + 9)/4 = 5, x̂ = 3/√5 ≈ 1.342. The biased estimate is used because it makes the normalized batch have exactly unit variance." },
  { id: "axes", type: "single", diff: 1,
    stem: "<p>For a convolutional feature map of shape (N, C, H, W), over which values does BatchNorm compute each mean and variance?</p>",
    options: [
      ["Over the C channels, separately for each image and position", "That normalizes across channels at one pixel; it would mix unrelated features and is not what BN does."],
      ["Over N, H and W, separately for each channel", "Correct. All N·H·W values of one channel share one mean, one variance and one pair γ, β."],
      ["Over H and W, separately for each image and channel", "That is instance normalization (lesson 4.3): no batch dependence, but it removes each image's own contrast."],
      ["Over N only, separately for each channel and position", "That is what a fully connected BN would do if every pixel were a separate feature. Each position would get different statistics, so the layer would stop treating all positions alike, and with N = 32 each estimate would rest on only 32 values."]
    ], correct: [1],
    explain: "The paper wants all positions of a feature map normalized the same way, like a convolution applies the same filter everywhere; the effective batch is m·p·q values." },
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>How many trainable parameters does a BatchNorm2d layer with 256 channels have?</p>",
    answer: 512, tol: 0, unit: "parameters",
    mistakes: { 1024: "The running mean and variance are buffers, updated by averaging, not trained by gradient descent.", 256: "Each channel has a scale γ and a shift β." },
    explain: "256 γ + 256 β = 512, plus 512 non-trainable buffer values (running mean and variance)." },
  { id: "wd", type: "numeric", diff: 3,
    stem: "<p>The weight vector of a conv filter feeding a BatchNorm layer has norm 4. Weight decay slowly shrinks it to norm 2 while its direction stays the same. With the same learning rate, by what factor does the change in direction per SGD step grow?</p>",
    answer: 4, tol: 0.01, unit: "×",
    mistakes: { 2: "Two factors of 2: the gradient itself doubles (∇L(aw) = ∇L(w)/a), and a step of a given length turns a shorter vector twice as much.", 1: "The loss does not change, but the size of the steps relative to ‖w‖ does.", 0.25: "Shrinking w makes the effective learning rate larger, not smaller.", 0.5: "Shrinking w makes the steps larger relative to ‖w‖, not smaller." },
    explain: "The angular step is about η‖∇L(w)‖/‖w‖, and ‖∇L(w)‖ ∝ 1/‖w‖, so it scales as η/‖w‖². Halving ‖w‖ multiplies it by 4. This is why weight decay on BN networks acts mainly through the effective learning rate." },
  { id: "bias", type: "single", diff: 1,
    stem: "<p>Why is the bias of a convolution followed by BatchNorm usually removed?</p>",
    options: [
      ["It causes exploding gradients.", "It does not; it is simply redundant."],
      ["BN subtracts the batch mean, which removes any constant added to every value of the channel; β then provides the shift.", "Correct. Adding 10 to every value adds 10 to the mean, and the subtraction takes it away again."],
      ["Biases cannot be fused at inference.", "They can: the fused bias is (γ/s)(b − μ) + β."],