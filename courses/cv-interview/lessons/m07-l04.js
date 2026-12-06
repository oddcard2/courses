/* Lesson 7.4 · Context and receptive field */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const G1 = (v) => (v / 1e9).toFixed(1);
const pct = (v) => isFinite(v) ? (100 * v).toFixed(0) + "%" : "–";

/* ================= output-stride cost (ResNet-101 + optional ASPP), exact layer-by-layer count ================= */
const Os = (function () {
  const STAGES = [[64, 3, 1], [128, 4, 2], [256, 23, 2], [512, 3, 2]];
  const out = (n, k, s, p) => Math.floor((n + 2 * p - (k - 1) - 1) / s) + 1;
  /* returns [{name, side, blocks, rate, macs, act}] for input side H and output stride os */
  function count(H, os, aspp) {
    const rows = [];
    let h = out(H, 7, 2, 3); let macs = h * h * 49 * 3 * 64, act = h * h * 64;
    h = out(h, 3, 2, 1); act += h * h * 64;
    rows.push({ name: "stem", side: h, blocks: "", rate: 1, macs, act });
    let cin = 64, jump = 4, rate = 1;
    STAGES.forEach(([m, nb, s], i) => {
      let st = s;
      if (s === 2) { if (jump >= os) { st = 1; rate *= 2; } else jump *= 2; }
      macs = 0; act = 0;
      for (let b = 0; b < nb; b++) {
        const hin = h, hout = b === 0 ? out(hin, 3, st, 1) : hin;
        macs += hin * hin * cin * m + hout * hout * 9 * m * m + hout * hout * m * 4 * m;
        act += hin * hin * m + hout * hout * m + hout * hout * 4 * m;
        if (b === 0) { macs += hout * hout * cin * 4 * m; act += hout * hout * 4 * m; }
        cin = 4 * m; h = hout;
      }
      rows.push({ name: "conv" + (i + 2), side: h, blocks: "× " + nb, rate, macs, act });
    });
    if (aspp) {
      const C = 2048, f = h;
      rows.push({ name: "ASPP", side: f, blocks: "", rate: 0,
        macs: f * f * (C * 256 + 3 * 9 * C * 256 + 5 * 256 * 256 + 256 * 21) + C * 256,
        act: f * f * (256 * 6 + 21) });
    }
    return rows;
  }
  let os = 16;
  function render() {
    const H = +$("#s74OsH").value, aspp = $("#s74OsA").checked;
    $("#s74OsHo").textContent = H;
    const all = { 32: count(H, 32, aspp), 16: count(H, 16, aspp), 8: count(H, 8, aspp) };
    const sum = (rows, k) => rows.reduce((t, r) => t + r[k], 0);
    const svg = $("#s74OsSvg"); svg.innerHTML = "";
    const line = css("--line"), ink = css("--ink"), mut = css("--muted");
    const cols = { 32: css("--muted"), 16: css("--accent"), 8: css("--hot") };
    const rows = all[os], n = rows.length, x0 = 52, x1 = 410, y0 = 22, y1 = 210;
    const mx = Math.max(...all[8].map(r => r.macs)) * 1.08;
    const Y = (v) => y1 - v / mx * (y1 - y0);
    const step = (x1 - x0) / n, bw = Math.min(16, step / 4);
    const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200];
    const tick = nice.find(t => mx / 1e9 / t <= 5) || 500;
    for (let v = 0; v * 1e9 <= mx; v += tick) { svgEl("line", { x1: x0, y1: Y(v * 1e9), x2: x1, y2: Y(v * 1e9), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: x0 - 5, y: Y(v * 1e9) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); }
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "G multiply-adds per stage");
    rows.forEach((r, i) => {
      const cx = x0 + step * (i + 0.5);
      [32, 16, 8].forEach((o, k) => {
        const v = all[o][i].macs, x = cx + (k - 1.5) * bw;
        svgEl("rect", { x, y: Y(v), width: bw - 1.5, height: y1 - Y(v), fill: cols[o], "fill-opacity": o === os ? 1 : 0.35 }, svg);
      });
      txt(svg, { x: cx, y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, r.name);
      txt(svg, { x: cx, y: y1 + 28, "text-anchor": "middle", class: "rs-n" }, r.side + "²");
      txt(svg, { x: cx, y: Y(r.macs) - 4, "text-anchor": "middle", class: "rs-n", style: `fill:${ink}` }, G1(r.macs));
    });
    svgEl("line", { x1: x0, y1: y1, x2: x1, y2: y1, stroke: mut }, svg);
    txt(svg, { x: x1, y: y1 + 42, "text-anchor": "end", class: "rs-n" }, "stage · map side at the chosen stride");
    const T = (o) => sum(all[o], "macs"), A = (o) => sum(all[o], "act") * 4 / 1e6;
    $("#s74OsTab").innerHTML = `<thead><tr><th>Stage</th><th class="num">Map</th><th class="num">Rate</th><th class="num">G MACs</th><th class="num">MB</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${r.name} <span class="muted small">${r.blocks}</span></td><td class="num">${r.side}²</td><td class="num">${r.rate ? r.rate : [6, 12, 18].map(q => q * 16 / os).join(", ")}</td><td class="num">${G1(r.macs)}</td><td class="num">${(r.act * 4 / 1e6).toFixed(0)}</td></tr>`).join("") +
      `<tr class="tot"><td>Total</td><td></td><td></td><td class="num">${G1(T(os))}</td><td class="num">${A(os).toFixed(0)}</td></tr></tbody>`;
    const f = rows[rows.length - 1].side, vfr = (N, r) => ((1 + 2 * Math.max(0, N - r) / N) / 3) ** 2;
    const rates = [6, 12, 18].map(q => q * 16 / os);
    $("#s74OsRes").innerHTML = resHTML([
      ["Total", G1(T(os)) + " G", `${(T(os) / T(16)).toFixed(2)}× stride 16 · ${(T(os) / T(32)).toFixed(2)}× stride 32`],
      ["Conv outputs", A(os).toFixed(0) + " MB", `${(A(os) / A(16)).toFixed(2)}× stride 16, fp32, one image`],
      ["Final map", `${f} × ${f}`, `one cell per ${os} × ${os} pixels`],
      ["ASPP rates", rates.join(", "), `taps ${rates.map(r => r * os).join(", ")} px apart · valid ${rates.map(r => pct(vfr(f, r))).join(", ")} on average`]
    ]);
  }
  function init() {
    segInit("s74OsS", os, v => { os = +v; render(); });
    $("#s74OsH").addEventListener("input", render); $("#s74OsA").addEventListener("change", render);
    render();
  }
  return { init, render, count };
})();

/* ================= which inputs does one output see? (dilated stack, exact path counts) ================= */
const Dl = (function () {
  const PRESETS = [[1, 1, 1], [2, 2, 2], [1, 2, 4], [1, 2, 5], [1, 2, 9], [3, 3, 3], [1, 1, 2, 4, 8, 16, 1]];
  let pi = 1, shade = 0;
  function counts(rates) {
    let c = new Map([[0, 1]]);
    rates.forEach(r => { const n = new Map(); c.forEach((v, d) => [-r, 0, r].forEach(k => n.set(d + k, (n.get(d + k) || 0) + v))); c = n; });
    return c;
  }
  function render() {
    const rates = PRESETS[pi], c1 = counts(rates), R = rates.reduce((a, b) => a + b, 0), size = 2 * R + 1;
    const svg = $("#s74DlSvg"); svg.innerHTML = "";
    const CS = Math.min(14, 268 / size), x0 = 10, y0 = 22;
    let mx = 0; c1.forEach(v => { mx = Math.max(mx, v); });
    let reached = 0;
    const g = svgEl("g", {}, svg), acc = css("--accent"), sunk = css("--sunk");
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const v = (c1.get(i) || 0) * (c1.get(j) || 0); if (v) reached++;
      const op = v ? (shade ? 0.12 + 0.88 * v / (mx * mx) : 0.75) : 1;
      svgEl("rect", { x: x0 + (j + R) * CS, y: y0 + (i + R) * CS, width: Math.max(0.5, CS - 0.5), height: Math.max(0.5, CS - 0.5), fill: v ? acc : sunk, "fill-opacity": op.toFixed(3) }, g);
    }
    svgEl("rect", { x: x0 + R * CS, y: y0 + R * CS, width: CS, height: CS, fill: "none", stroke: css("--hot"), "stroke-width": 2 }, svg);
    txt(svg, { x: x0, y: 14, class: "rs-t" }, `receptive field ${size} × ${size}`);
    const px = 330, pw = 300, ph = 200, py = 44, bw = pw / size;
    txt(svg, { x: px, y: 30, class: "rs-t" }, "middle row: paths from each input");
    svgEl("rect", { x: px, y: py, width: pw, height: ph, fill: "none", stroke: css("--line") }, svg);
    for (let j = -R; j <= R; j++) { const v = (c1.get(j) || 0) * (c1.get(0) || 0); if (!v) continue; const hh = ph * v / (mx * mx); svgEl("rect", { x: px + (j + R) * bw, y: py + ph - hh, width: Math.max(0.6, bw - 0.6), height: hh, fill: acc, "fill-opacity": 0.85 }, svg); }
    txt(svg, { x: px, y: py + ph + 16, class: "rs-n" }, `−${R}`); txt(svg, { x: px + pw, y: py + ph + 16, "text-anchor": "end", class: "rs-n" }, `+${R}`);
    txt(svg, { x: px + pw / 2, y: py + ph + 16, "text-anchor": "middle", class: "rs-n" }, "0");
    const cov = reached / (size * size), tot = [...c1.values()].reduce((a, b) => a + b, 0);
    let gg = rates.reduce((a, b) => { while (b) [a, b] = [b, a % b]; return a; });
    $("#s74DlRes").innerHTML = resHTML([
      ["Rates", rates.join(", "), `${rates.length} layers of 3×3, stride 1 · gcd ${gg}`],
      ["Receptive field", `${size} × ${size}`, "1 + 2 Σ r"],
      ["Coverage", (100 * cov).toFixed(0) + "%", cov < 1 ? "gaps: gridding" : "every pixel in the window is reached"],
      ["Centre weight", `${(100 * (c1.get(0) || 0) ** 2 / tot ** 2).toFixed(2)}%`, "share of all paths that start at the central input"]
    ]);
  }
  function init() { segInit("s74DlP", pi, v => { pi = +v; render(); }); segInit("s74DlS", shade, v => { shade = +v; render(); }); render(); }
  return { init, render };
})();

/* ================= valid weights at large rates ================= */
const Vw = (function () {
  const frac = (N, r) => ((1 + 2 * Math.max(0, N - r) / N) / 3) ** 2;
  function render() {
    const N = +$("#s74VwN").value, r = +$("#s74VwR").value; $("#s74VwNo").textContent = N; $("#s74VwRo").textContent = r;
    const svg = $("#s74VwSvg"); svg.innerHTML = "";
    const X0 = 50, X1 = 330, Y0 = 228, Y1 = 22, RM = 80, sx = v => X0 + v / RM * (X1 - X0), sy = v => Y0 - v * (Y0 - Y1);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, y1: sy(v), x2: X1, y2: sy(v), stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(2)); });
    [0, 20, 40, 60, 80].forEach(v => txt(svg, { x: sx(v), y: Y0 + 16, "text-anchor": "middle", class: "rs-n" }, String(v)));
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 32, "text-anchor": "middle", class: "rs-n" }, "atrous rate");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "average valid fraction");
    svgEl("line", { x1: X0, y1: sy(1 / 9), x2: X1, y2: sy(1 / 9), stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X1, y: sy(1 / 9) - 5, "text-anchor": "end", class: "rs-n" }, "1/9: only the centre tap");
    let d = ""; for (let k = 1; k <= RM; k++) d += (k === 1 ? "M" : "L") + sx(k).toFixed(1) + "," + sy(frac(N, k)).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2.4 }, svg);
    [6, 12, 18, 24, 36].forEach(k => svgEl("circle", { cx: sx(k), cy: sy(frac(N, k)), r: 3.5, fill: css("--hot") }, svg));
    svgEl("circle", { cx: sx(r), cy: sy(frac(N, r)), r: 6, fill: "none", stroke: css("--ink"), "stroke-width": 2 }, svg);
    const M0x = 440, M0y = 24, MS = 220, sc = MS / N;
    svgEl("rect", { x: M0x, y: M0y, width: MS, height: MS, fill: css("--sunk"), stroke: css("--line") }, svg);
    const drawK = (cx, cy, col) => {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const x = cx + a * r, y = cy + b * r, ins = x >= 0 && x < N && y >= 0 && y < N;
        const Xp = M0x + (x + 0.5) * sc, Yp = M0y + (y + 0.5) * sc;
        if (Xp < M0x - 26 || Xp > 676 || Yp < 4 || Yp > 266) continue;
        svgEl("circle", { cx: Xp, cy: Yp, r: 4.5, fill: ins ? css(col) : "none", stroke: css(col), "stroke-width": 1.6 }, svg);
      }
    };
    const c = Math.floor(N / 2);
    drawK(c, c, "--accent"); drawK(2, 2, "--hot");
    const per = (p) => [-1, 0, 1].map(a => (p + a * r >= 0 && p + a * r < N) ? 1 : 0).reduce((s, v) => s + v, 0);
    $("#s74VwRes").innerHTML = resHTML([
      ["Average valid weights", (100 * frac(N, r)).toFixed(0) + "%", `rate ${r} on ${N} × ${N}`],
      ["At the centre", `${per(c) ** 2} of 9`, "blue taps"],
      ["Near the corner", `${per(2) ** 2} of 9`, "orange taps (position 2, 2)"],
      ["Kernel span", `${2 * r + 1} cells`, 2 * r + 1 > N ? "wider than the map" : `${(100 * (2 * r + 1) / N).toFixed(0)}% of the map's width`]
    ]);
  }
  function init() { ["#s74VwN", "#s74VwR"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= lab: context at a distance (plain, dilated, global), trained live ================= */
/* The lab's training code sits between the two markers below. The lesson's numbers were measured by running
   exactly this code in Node over seeds 1 to 5 (the script extracts the text between the markers). */
/* LAB-CORE-BEGIN */
/* Toy "context at a distance": 1-D strips of N pixels with 2 input channels.
   Channel 0 marks a grey region (W pixels, value 1) and channel 1 holds a short cue (3 pixels of +1 or -1) somewhere
   outside it, at a random gap. Both channels carry Gaussian noise. Every region pixel must be labelled with the cue's sign.
   Three nets of the same depth train on the same batches: a plain stack of 3-tap convolutions, the same stack with
   dilations 1, 2, 4, 8, 16, and the plain stack plus a global-average-pooling branch. */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

const LAB = { N: 64, CIN: 2, C: 8, R: 2, W: 8, GMAX: 30, NOISE: 0.3, STEPS: 600, BS: 8, LR: 0.003, NTEST: 240, DMAX: 40 };
const KINDS = [
  { key: "plain", rates: [1, 1, 1, 1], glob: false },
  { key: "dil", rates: [1, 2, 4, 8], glob: false },
  { key: "glob", rates: [1, 1, 1, 1], glob: true }
];

/* one strip: returns inputs X (CIN×N, channel-major), the labelled pixels with their targets and distances to their cue.
   Mode 1: one region and one cue beside it. Mode 2: two regions, each with its own cue on its outer side, signs independent.
   Training gaps are skewed to short ones (gap = 1 + ⌊G·u²⌋); test strips use a flat gap so every distance is sampled. */
function makeStrip(u, g, flat, two) {
  const { N, W, GMAX, NOISE, CIN } = LAB, X = new Float64Array(CIN * N), px = [], cues = [];
  for (let i = 0; i < CIN * N; i++) X[i] = NOISE * g();
  const gapOf = (G) => { const r0 = u(); return 1 + Math.floor((flat ? r0 : r0 * r0) * G); };
  const put = (p, cue, s, ag) => {
    for (let x = p; x < p + W; x++) { X[x] += 1; px.push({ x, y: s > 0 ? 1 : 0, d: Math.abs(x - cue), ag }); }
    for (let x = cue - 1; x <= cue + 1; x++) X[N + x] += s;
    cues.push({ c: cue, s });
  };
  if (!two) {
    const gap = gapOf(GMAX), left = u() < 0.5, s = u() < 0.5 ? 1 : -1;
    const span = W + gap + 2, start = 1 + Math.floor(u() * (N - span - 1));
    if (left) put(start + 1 + gap, start, s); else put(start, start + W + gap, s);
  } else {
    const G2 = Math.floor((N - 2 * W - 10) / 2), g1 = gapOf(G2), g2 = gapOf(G2), mid = 2 + Math.floor(u() * 5);
    const span = 2 + g1 + W + mid + W + g2 + 2, start = 1 + Math.floor(u() * (N - span));
    const s1 = u() < 0.5 ? 1 : -1, s2 = u() < 0.5 ? 1 : -1, c1 = start + 1, p1 = c1 + 1 + g1, p2 = p1 + W + mid, c2 = p2 + W + g2;
    put(p1, c1, s1, s1 === s2); put(p2, c2, s2, s1 === s2);
  }
  return { X, px, cues };
}

function makeNet(kind, seed) {
  const g = gauss(rngU(seed)), { CIN, C, R } = LAB, m = (n, k) => Float64Array.from({ length: n }, () => g() * k);
  const net = { kind, L: kind.rates.length };
  net.Wc = kind.rates.map((r, l) => m(C * (l ? C : CIN) * 3, Math.sqrt(2 / (3 * (l ? C : CIN)))));
  net.bc = kind.rates.map(() => new Float64Array(C));
  net.Wf = m(C * C, Math.sqrt(2 / C)); net.bf = new Float64Array(C);
  if (kind.glob) { net.Wr = m(R * C, Math.sqrt(1 / C)); net.br = new Float64Array(R); net.Wg = m(C * R, Math.sqrt(1 / R)); }
  net.wo = m(C, Math.sqrt(1 / C)); net.bo = new Float64Array(1);
  net.params = [...net.Wc, ...net.bc, net.Wf, net.bf, ...(kind.glob ? [net.Wr, net.br, net.Wg] : []), net.wo, net.bo];
  net.nParams = net.params.reduce((t, a) => t + a.length, 0);
  net.grads = net.params.map(a => new Float64Array(a.length));
  net.m1 = net.params.map(a => new Float64Array(a.length)); net.m2 = net.params.map(a => new Float64Array(a.length)); net.t = 0;
  return net;
}

/* 3-tap convolution with dilation d, zero padding, ReLU applied by the caller */
function convF(inp, ci, W, b, d, out) {
  const { N, C } = LAB;
  for (let c = 0; c < C; c++) {
    const o = c * N;
    for (let x = 0; x < N; x++) out[o + x] = b[c];
    for (let i = 0; i < ci; i++) {
      const w0 = W[(c * ci + i) * 3], w1 = W[(c * ci + i) * 3 + 1], w2 = W[(c * ci + i) * 3 + 2], q = i * N;
      for (let x = 0; x < N; x++) {
        let v = w1 * inp[q + x];
        if (x - d >= 0) v += w0 * inp[q + x - d];
        if (x + d < N) v += w2 * inp[q + x + d];
        out[o + x] += v;
      }
    }
  }
}
function convB(inp, ci, W, d, dout, gW, gb, din) {
  const { N, C } = LAB;
  if (din) din.fill(0);
  for (let c = 0; c < C; c++) {
    const o = c * N;
    let sb = 0; for (let x = 0; x < N; x++) sb += dout[o + x]; gb[c] += sb;
    for (let i = 0; i < ci; i++) {
      const k = (c * ci + i) * 3, q = i * N, w0 = W[k], w1 = W[k + 1], w2 = W[k + 2];
      let g0 = 0, g1 = 0, g2 = 0;
      for (let x = 0; x < N; x++) {
        const gd = dout[o + x];
        if (gd === 0) continue;
        g1 += gd * inp[q + x];
        if (x - d >= 0) g0 += gd * inp[q + x - d];
        if (x + d < N) g2 += gd * inp[q + x + d];
        if (din) { din[q + x] += gd * w1; if (x - d >= 0) din[q + x - d] += gd * w0; if (x + d < N) din[q + x + d] += gd * w2; }
      }
      gW[k] += g0; gW[k + 1] += g1; gW[k + 2] += g2;
    }
  }
}

function forward(net, X) {
  const { N, C, CIN, R } = LAB, L = net.L, acts = [X];
  for (let l = 0; l < L; l++) {
    const out = new Float64Array(C * N);
    convF(acts[l], l ? C : CIN, net.Wc[l], net.bc[l], net.kind.rates[l], out);
    for (let i = 0; i < out.length; i++) if (out[i] < 0) out[i] = 0;
    acts.push(out);
  }
  const h = acts[L];
  let gp = null, u = null;
  const bias = Float64Array.from(net.bf);
  if (net.kind.glob) {
    gp = new Float64Array(C);
    for (let c = 0; c < C; c++) { let s = 0; for (let x = 0; x < N; x++) s += h[c * N + x]; gp[c] = s / N; }
    u = new Float64Array(R);
    for (let k = 0; k < R; k++) { let s = net.br[k]; for (let c = 0; c < C; c++) s += net.Wr[k * C + c] * gp[c]; u[k] = s; }
    for (let c = 0; c < C; c++) for (let k = 0; k < R; k++) bias[c] += net.Wg[c * R + k] * u[k];
  }
  const f = new Float64Array(C * N), z = new Float64Array(N);
  for (let c = 0; c < C; c++) for (let x = 0; x < N; x++) {
    let s = bias[c]; for (let i = 0; i < C; i++) s += net.Wf[c * C + i] * h[i * N + x];
    f[c * N + x] = s > 0 ? s : 0;
  }
  for (let x = 0; x < N; x++) { let s = net.bo[0]; for (let c = 0; c < C; c++) s += net.wo[c] * f[c * N + x]; z[x] = s; }
  return { acts, gp, u, f, z };
}

/* backward from dz (gradient of the loss w.r.t. each position's logit); accumulates into net.grads */
function backward(net, fw, dz) {
  const { N, C, CIN, R } = LAB, L = net.L, G = net.grads;
  const iWf = 2 * L, ibf = 2 * L + 1, iWr = 2 * L + 2, ibr = 2 * L + 3, iWg = 2 * L + 4, iwo = net.kind.glob ? 2 * L + 5 : 2 * L + 2, ibo = iwo + 1;
  const df = new Float64Array(C * N);
  for (let x = 0; x < N; x++) {
    const g = dz[x]; if (g === 0) continue;
    G[ibo][0] += g;
    for (let c = 0; c < C; c++) { G[iwo][c] += g * fw.f[c * N + x]; if (fw.f[c * N + x] > 0) df[c * N + x] = g * net.wo[c]; }
  }
  const h = fw.acts[L], dh = new Float64Array(C * N), dbias = new Float64Array(C);
  for (let c = 0; c < C; c++) for (let x = 0; x < N; x++) {
    const g = df[c * N + x]; if (g === 0) continue;
    dbias[c] += g;
    for (let i = 0; i < C; i++) { G[iWf][c * C + i] += g * h[i * N + x]; dh[i * N + x] += g * net.Wf[c * C + i]; }
  }
  for (let c = 0; c < C; c++) G[ibf][c] += dbias[c];
  if (net.kind.glob) {
    const du = new Float64Array(R);
    for (let c = 0; c < C; c++) for (let k = 0; k < R; k++) { G[iWg][c * R + k] += dbias[c] * fw.u[k]; du[k] += dbias[c] * net.Wg[c * R + k]; }
    const dgp = new Float64Array(C);
    for (let k = 0; k < R; k++) { G[ibr][k] += du[k]; for (let c = 0; c < C; c++) { G[iWr][k * C + c] += du[k] * fw.gp[c]; dgp[c] += du[k] * net.Wr[k * C + c]; } }
    for (let c = 0; c < C; c++) { const v = dgp[c] / N; for (let x = 0; x < N; x++) dh[c * N + x] += v; }
  }
  let dout = dh;
  for (let l = L - 1; l >= 0; l--) {
    const out = fw.acts[l + 1];
    for (let i = 0; i < dout.length; i++) if (out[i] <= 0) dout[i] = 0;
    const din = l ? new Float64Array(C * N) : null;
    convB(fw.acts[l], l ? C : CIN, net.Wc[l], net.kind.rates[l], dout, G[l], G[L + l], din);
    dout = din;
  }
}

function adam(net) {
  net.t++;
  const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t, lr = LAB.LR;
  net.params.forEach((w, i) => {
    const g = net.grads[i], m = net.m1[i], v = net.m2[i];
    for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); g[j] = 0; }
  });
}

/* one training step on a batch: binary cross-entropy on the region's pixels only (all other pixels are "ignore") */
function trainStep(net, batch) {
  const N = LAB.N, nPix = batch.reduce((t, s) => t + s.px.length, 0);
  let loss = 0;
  for (const s of batch) {
    const fw = forward(net, s.X), dz = new Float64Array(N);
    for (const { x, y } of s.px) {
      const z = fw.z[x], p = 1 / (1 + Math.exp(-z));
      loss += y ? -Math.log(p + 1e-12) : -Math.log(1 - p + 1e-12);
      dz[x] = (p - y) / nPix;
    }
    backward(net, fw, dz);
  }
  adam(net);
  return loss / nPix;
}

/* accuracy of region pixels by the pixel's distance to its cue (1-pixel bins up to DMAX), overall,
   and in mode 2 split by whether the two cues agree */
function evalNet(net, test) {
  const ok = new Float64Array(LAB.DMAX + 1), n = new Float64Array(LAB.DMAX + 1), ag = [0, 0, 0, 0];
  let tot = 0, all = 0;
  for (const s of test) {
    const z = forward(net, s.X).z;
    for (const { x, y, d, ag: a } of s.px) {
      const right = (z[x] > 0 ? 1 : 0) === y;
      if (d <= LAB.DMAX) { n[d]++; if (right) ok[d]++; }
      all++; if (right) tot++;
      if (a !== undefined) { const k = a ? 0 : 2; ag[k + 1]++; if (right) ag[k]++; }
    }
  }
  return { ok, n, acc: tot / all, agree: ag[1] ? ag[0] / ag[1] : NaN, differ: ag[3] ? ag[2] / ag[3] : NaN };
}

function makeRun(seed, two) {
  const tu = rngU(9001 + seed * 31), tg = gauss(rngU(77 + seed * 13)), test = [];
  for (let i = 0; i < LAB.NTEST; i++) test.push(makeStrip(tu, tg, true, two));
  const nets = KINDS.map((k, i) => makeNet(k, seed * 1009 + i * 7 + 1));
  return { seed, two: !!two, s: 0, nets, test, du: rngU(seed * 4099 + 5), dg: gauss(rngU(seed * 8191 + 3)) };
}
function runStep(run) {
  const batch = []; for (let i = 0; i < LAB.BS; i++) batch.push(makeStrip(run.du, run.dg, false, run.two));
  run.nets.forEach(n => trainStep(n, batch));
  run.s++;
}
/* LAB-CORE-END */

const Lab = (function () {
  const EVAL = 150, NAMES = ["Plain 3×3 stack", "Dilated 1, 2, 4, 8", "Plain + global pooling"], COLS = ["--hot", "--accent", "--good"];
  const REACH = [5, 16];
  let seed = 1, two = 0, run = null, evals = null, raf = 0, running = false, exIdx = 0;
  function evalAll() { evals = run.nets.map(n => evalNet(n, run.test)); }
  function pickExample() {
    /* a test strip that separates the nets: one cue at a distance between the two reaches, or (two cues) with different signs */
    exIdx = 0;
    for (let i = 0; i < run.test.length; i++) {
      const s = run.test[i], ds = s.px.map(p => p.d), mn = Math.min(...ds), mxd = Math.max(...ds);
      if (!two && mn >= 7 && mxd <= 15) { exIdx = i; break; }
      if (two && s.px[0].ag === false && Math.min(...s.px.slice(0, LAB.W).map(p => p.d)) <= 4) { exIdx = i; break; }
    }
  }
  /* after training: show a strip where the networks disagree (plain wrong and dilated right with one cue; global wrong with two) */
  function pickShowcase() {
    const right = (net, s, idx) => { const z = forward(net, s.X).z; let ok = 0; idx.forEach(i => { const p = s.px[i]; if ((z[p.x] > 0 ? 1 : 0) === p.y) ok++; }); return ok / idx.length; };
    for (let i = 0; i < run.test.length; i++) {
      const s = run.test[i], all = s.px.map((p, k) => k), ds = s.px.map(p => p.d);
      if (!two && Math.min(...ds) >= 7 && Math.max(...ds) <= 15 && right(run.nets[0], s, all) < 0.5 && right(run.nets[1], s, all) > 0.9) { exIdx = i; return; }
      if (two && s.px[0].ag === false && right(run.nets[2], s, all) < 0.75 && right(run.nets[1], s, all) > 0.9) { exIdx = i; return; }
    }
  }
  function reset() { stop(); run = makeRun(seed, two); pickExample(); evalAll(); render(); }
  function frame() {
    const t0 = performance.now();
    while (run.s < LAB.STEPS && performance.now() - t0 < 14) { runStep(run); if (run.s % EVAL === 0) evalAll(); }
    render();
    if (run.s < LAB.STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; pickShowcase(); render(); $("#s74LabRun").textContent = "Train again"; }
  }
  function start() { if (run.s >= LAB.STEPS) reset(); running = true; $("#s74LabRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#s74LabRun"); if (b) b.textContent = "Train"; }
  const binAcc = (e, lo, hi) => { let o = 0, c = 0; for (let d = lo; d <= hi && d <= LAB.DMAX; d++) { o += e.ok[d]; c += e.n[d]; } return c ? o / c : NaN; };
  function render() {
    if (!run) return;
    const line = css("--line"), mut = css("--muted"), ink = css("--ink"), cols = COLS.map(c => css(c));
    /* accuracy against distance */
    let svg = $("#s74LabAcc"); svg.innerHTML = "";
    const x0 = 40, x1 = 348, y0 = 24, y1 = 196, DM = 38, lo = 0.3;
    const X = (d) => x0 + (d - 0.5) / DM * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(1, v)) - lo) / (1 - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "test accuracy by distance to the cue");
    [0.3, 0.5, 0.7, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    svgEl("line", { x1: x0, y1: Y(0.5), x2: x1, y2: Y(0.5), stroke: mut, "stroke-dasharray": "2 3" }, svg);
    REACH.forEach((r, i) => { svgEl("line", { x1: X(r + 0.5), y1: y0, x2: X(r + 0.5), y2: y1, stroke: cols[i], "stroke-dasharray": "4 3", "stroke-width": 1.2 }, svg); txt(svg, { x: X(r + 0.5) + 3, y: y0 + 10 + 12 * i, class: "rs-n" }, `reach ${r}`); });
    [1, 10, 20, 30, 38].forEach(d => txt(svg, { x: X(d), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, d));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "distance from region pixel to its cue (px)");
    evals.forEach((e, k) => {
      let dd = "";
      for (let b = 1; b <= DM; b += 2) { const a = binAcc(e, b, b + 1); if (!isFinite(a)) continue; dd += (dd ? "L" : "M") + X(b + 0.5).toFixed(1) + " " + Y(a).toFixed(1); }
      svgEl("path", { d: dd, fill: "none", stroke: cols[k], "stroke-width": 2, "stroke-linejoin": "round" }, svg);
    });
    /* one example strip */
    svg = $("#s74LabEx"); svg.innerHTML = "";
    const s = run.test[exIdx], N = LAB.N, ex0 = 92, ex1 = 352, cw = (ex1 - ex0) / N, CY = [40, 68], PY = [112, 146, 180];
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "one test strip" + (run.s ? ` · step ${run.s}` : " · before training"));
    txt(svg, { x: ex0 - 6, y: CY[0] + 9, "text-anchor": "end", class: "rs-n" }, "region");
    txt(svg, { x: ex0 - 6, y: CY[1] + 9, "text-anchor": "end", class: "rs-n" }, "cue");
    svgEl("rect", { x: ex0, y: CY[0], width: ex1 - ex0, height: 12, fill: css("--sunk") }, svg);
    svgEl("rect", { x: ex0, y: CY[1], width: ex1 - ex0, height: 12, fill: css("--sunk") }, svg);
    s.px.forEach(({ x }) => svgEl("rect", { x: ex0 + x * cw, y: CY[0], width: cw, height: 12, fill: mut }, svg));
    s.cues.forEach(({ c, s: sg }) => svgEl("rect", { x: ex0 + (c - 1) * cw, y: CY[1] - 2, width: 3 * cw, height: 16, fill: sg > 0 ? ink : "none", stroke: ink, "stroke-width": 1.2 }, svg));
    txt(svg, { x: ex1, y: CY[1] + 30, "text-anchor": "end", class: "rs-n" }, "filled cue = +, hollow = −");
    run.nets.forEach((net, k) => {
      const z = forward(net, s.X).z;
      txt(svg, { x: ex0 - 6, y: PY[k] + 9, "text-anchor": "end", class: "rs-n" }, ["plain", "dilated", "global"][k]);
      svgEl("line", { x1: ex0, y1: PY[k] + 6, x2: ex1, y2: PY[k] + 6, stroke: line }, svg);
      s.px.forEach(({ x, y }) => { const ok = (z[x] > 0 ? 1 : 0) === y; svgEl("rect", { x: ex0 + x * cw + 0.5, y: PY[k], width: cw - 1, height: 12, fill: ok ? cols[k] : "none", stroke: cols[k], "stroke-width": 1 }, svg); });
    });
    const ds = s.px.map(p => p.d);
    txt(svg, { x: ex0, y: 214, class: "rs-n" }, `distances ${Math.min(...ds)}–${Math.max(...ds)} px · filled = correct label`);
    $("#s74LabLeg").innerHTML = run.nets.map((n, k) => `<span class="rs-key"><i style="border-top:2px solid ${cols[k]}"></i>${NAMES[k]} (${n.nParams} weights)</span>`).join("");
    const done = run.s >= LAB.STEPS;
    $("#s74LabRes").innerHTML = resHTML(evals.map((e, k) => {
      let sub = `≤ 4 px ${pct(binAcc(e, 1, 4))} · 5–16 ${pct(binAcc(e, 5, 16))} · ≥ 17 ${pct(binAcc(e, 17, LAB.DMAX))}`;
      if (two && k === 2) sub += ` · cues agree ${pct(e.agree)}, differ ${pct(e.differ)}`;
      return [NAMES[k], (100 * e.acc).toFixed(1) + "%", done ? sub : `step ${run.s} of ${LAB.STEPS} · ${sub}`];
    }));
  }
  function init() {
    segInit("s74LabM", two, v => { two = +v; reset(); });
    $("#s74LabRun").addEventListener("click", () => { if (!running) start(); });
    $("#s74LabSeed").addEventListener("click", () => { seed++; $("#s74LabSeedO").textContent = seed; reset(); start(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Atrous convolution", "y[i] = Σ x[i + r·k] w[k]: same weights and cost, taps r apart. A 3-tap kernel spans 2r + 1. Padding p = r keeps the size of a 3×3."],
  ["Densifying a backbone", "Set a stage's stride to 1 and multiply every later rate by 2 per removed stride. OS 16: conv5 rate 2. OS 8: conv4 rate 2, conv5 rate 4. Exact dense evaluation, no new weights."],
  ["Cost of output stride", "ResNet-101 + ASPP at 513²: 71 G (OS 16) vs 246 G (OS 8) by hand count, 3.46×; paper 81.02 B vs 276.18 B. Memory ≈ 2.5×."],
  ["Receptive field of a dilated stack", "R = 1 + (K − 1) Σ r_l. Rates 1, 2, 4, 8 → 31; doubling rates → 2^(L+1) − 1. Densifying keeps R unchanged."],
  ["Gridding", "Rates with gcd g > 1 reach only multiples of g: ≈ 1/g² of the window (2, 2, 2: 29%). Adjacent outputs read disjoint lattices."],
  ["HDC rule", "M_n = r_n, M_i = max[M_{i+1} − 2r_i, M_{i+1} − 2(M_{i+1} − r_i), r_i]; need M_2 ≤ K. 1, 2, 5 → 2 (pass); 1, 2, 9 → 5 (fail)."],
  ["Effective receptive field", "Roughly Gaussian, std ∝ √depth, so its share of the theoretical field shrinks like 1/√n. ParseNet: 404-px field, about a quarter of the image used."],
  ["ASPP (v3)", "1×1 + three 3×3 at rates 6, 12, 18 (OS 16; doubled at OS 8) + image pooling; 256 ch + BN each; concat 1,280 → 1×1 256. ≈ 15.5 M weights."],
  ["Why image pooling", "Large rates on small maps put taps in the padding; at r ≥ N a 3×3 is a 1×1. Valid fraction ((1 + 2(N − r)₊/N)/3)²: rate 18 on 33² → 40%."],
  ["PSPNet", "Average-pool to 1, 2, 3, 6 bins, 1×1 to 512, upsample, concat (4,096), 3×3. ADE20K R50: 37.23 → 41.68. VOC 85.4 (COCO), Cityscapes 80.2."],
  ["DeepLabv3+", "OS 16 encoder; ×4 up, concat stride-4 features reduced to 48 ch, two 3×3 256, ×4 up. 78.85 at 101 B vs OS 8 78.51 at 276 B. VOC 89.0 (JFT), Cityscapes 82.1."],
  ["After 2018", "HRNet: parallel streams, 1/4 kept. OCRNet: context from soft object regions. BiSeNet: spatial + context paths. SegFormer: transformer + all-MLP decoder."]
];

/* ================= questions ================= */
const QS = [
  { id: "def", type: "single", diff: 1,
    stem: "<p>What does a 3×3 convolution with dilation rate 4 do, compared with an ordinary 3×3 convolution?</p>",
    options: [
      ["It uses a 9×9 kernel with 81 weights.", "Wrong: the kernel still has 9 weights; only their spacing changes."],
      ["It applies the same 9 weights to inputs 4 pixels apart, covering 9×9 pixels at the cost of a 3×3 convolution.", "Correct. Span = r(K − 1) + 1 = 4 · 2 + 1 = 9."],
      ["It downsamples the input by 4 before convolving.", "Wrong: dilation changes where the taps read, not the stride; the output has the input's resolution (with padding 4)."],
      ["It runs the 3×3 convolution 4 times in a row.", "Wrong: that would be a stack of four layers with receptive field 9 but 4 times the weights and cost."]
    ], correct: [1],
    explain: "<p>Atrous convolution changes the field of view, not the number of weights or the cost per output.</p>" },
  { id: "rf", type: "numeric", diff: 1,
    stem: "<p>Four stride-1 3×3 convolutions have dilation rates 1, 2, 4 and 8. What is their receptive field (pixels along one side)?</p>",
    answer: 31, tol: 0.1, unit: "px",
    mistakes: { 9: "That is four undilated 3×3 layers: 1 + 2·4.", 15: "That is 1 + 2 + 4 + 8, the half-width; the field is 1 + 2·15.", 16: "Half-width plus one; double the half-width and add the centre." },
    explain: "<p>R = 1 + (K − 1) Σ r = 1 + 2 · 15 = 31, the lab's dilated network.</p>" },
  { id: "os", type: "single", diff: 2,
    stem: "<p>You want a ResNet-101 at output stride 8 that reuses its ImageNet weights. What do you change?</p>",
    options: [
      ["Remove conv4 and conv5.", "Wrong: that throws away most of the pretrained network and its semantics."],
      ["Set the strides of conv4's and conv5's first blocks to 1; use rate 2 in conv4's 3×3 convolutions and rate 4 in conv5's.", "Correct: each removed stride doubles the rate of every later layer, which makes the dense network reproduce the original features."],
      ["Upsample the input image 4×.", "Wrong: it multiplies the cost of every stage by 16, and the filters see objects at 4 times their trained size."],
      ["Set the strides to 1 and keep rate 1 everywhere.", "Wrong: without dilation each later filter sees a neighbourhood half as wide as during pretraining, so the weights no longer fit and the receptive field shrinks."]
    ], correct: [1],
    explain: "<p>In torchvision: <code>replace_stride_with_dilation=[False, True, True]</code>. Stride 16 changes only conv5 (rate 2).</p>" },
  { id: "grid", type: "single", diff: 2,
    stem: "<p>A model stacks three 3×3 convolutions, all with rate 2, and its predictions show a fine checkerboard pattern. What is the most likely cause and fix?</p>",
    options: [
      ["Dilated convolutions always cause artifacts; remove them.", "Wrong: well-chosen rates do not leave holes; removing dilation also removes the context."],
      ["All reachable offsets are even, so neighbouring outputs read disjoint input lattices (gridding). Use rates without a common factor, such as 1, 2, 5, or include a rate-1 layer.", "Correct. The HDC rule checks a sequence: 1, 2, 5 gives M₂ = 2 ≤ 3."],
      ["The rate is too small; use 4, 4, 4.", "Wrong: a common factor of 4 makes it worse: about 1/16 of the window is reached."],
      ["Batch normalization is missing.", "Wrong: normalization does not change which inputs each output can see."]
    ], correct: [1],
    explain: "<p>Rates 2, 2, 2 reach a 13 × 13 window but only 29% of its pixels.</p>" },
  { id: "hdc", type: "numeric", diff: 3,
    stem: "<p>Apply the HDC recurrence to rates 1, 2, 7 with K = 3: M₃ = r₃, M_i = max[M_{i+1} − 2r_i, M_{i+1} − 2(M_{i+1} − r_i), r_i]. What is M₂?</p>",
    answer: 3, tol: 0.01, unit: "",
    mistakes: { 7: "That is M₃ = r₃; continue one step down with r₂ = 2.", 5: "That would be the result for rates 1, 2, 9 (9 − 4).", 2: "That is r₂ alone; M₃ − 2r₂ = 7 − 4 = 3 is larger." },
    explain: "<p>M₂ = max[7 − 4, 7 − 2(7 − 2), 2] = max[3, −3, 2] = 3 ≤ 3: the sequence passes, just.</p>" },
  { id: "valid", type: "numeric", diff: 3,
    stem: "<p>A 3×3 kernel with rate 18 runs with zero padding on a 33 × 33 map (output stride 16 on a 513-pixel crop). On average over positions, what fraction of its 9 weights land inside the map? Three decimals.</p>",
    answer: 0.405, tol: 0.004, unit: "",
    mistakes: { 0.636: "That is the 1-D fraction v₁/3; the 2-D fraction is its square.", 0.111: "That is the limit r ≥ N, where only the centre is valid; 18 is still less than 33.", 0.333: "Some outer taps are still valid at positions near the middle." },
    explain: "<p>v₁ = 1 + 2(33 − 18)/33 = 1.909; (1.909/3)² = 0.405. Rate 24 would give 0.265.</p>" },
  { id: "img", type: "single", diff: 2,
    stem: "<p>Why does DeepLabv3's ASPP include an image-level (global average pooling) branch?</p>",
    options: [
      ["To normalize the features before the classifier.", "Wrong: batch normalization does that; the branch adds context."],
      ["Large rates on a small map put most taps in the padding, so a 3×3 branch degenerates toward a 1×1; global pooling supplies long-range context directly.", "Correct. Adding it took VOC val from 76.58 to 77.21, while a fourth rate (24) lowered it to 76.46."],
      ["To reduce memory.", "Wrong: it adds a (tiny) branch; it saves nothing."],
      ["To replace the dense CRF.", "Wrong: dropping the CRF was a separate decision; the CRF refined boundaries, not global context."]
    ], correct: [1],
    explain: "<p>On 33 × 33, rate 24 leaves 27% of weights valid on average; image pooling uses all 1,089 cells.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>An ASPP branch is defined as below. On a 33 × 33 map its output does not match the 1×1 branch's size, and concatenation fails. What is wrong?</p><pre><code>branch = nn.Conv2d(2048, 256, kernel_size=3,\n                   dilation=12, padding=1)</code></pre>",
    options: [
      ["The dilation must be 1 inside ASPP.", "Wrong: dilation is the point of the branch."],
      ["Padding must equal the dilation (padding=12) to keep the size: the output is n + 2p − 2r = 33 + 2 − 24 = 11.", "Correct: for a 3×3 kernel, 'same' padding is p = r."],
      ["The stride must be 12.", "Wrong: that downsamples the map by 12."],
      ["kernel_size must be 1.", "Wrong: that turns the branch into a 1×1 convolution."]
    ], correct: [1],
    explain: "<p>Output size n_out = ⌊(n + 2p − r(K − 1) − 1)/s⌋ + 1 = n + 2p − 2r for K = 3, s = 1.</p>" },
  { id: "psp", type: "single", diff: 1,
    stem: "<p>Which pooled grids does PSPNet's pyramid pooling module use, and what does each level go through before concatenation?</p>",
    options: [
      ["Grids 1, 2, 4, 8; max pooling, no reduction.", "Wrong: the paper used 1, 2, 3, 6, average pooling (better in its ablation) and channel reduction."],
      ["Grids 1×1, 2×2, 3×3 and 6×6; average pooling, a 1×1 convolution to a quarter of the channels, bilinear upsampling.", "Correct: 2,048 + 4 · 512 = 4,096 channels go into a 3×3 convolution."],
      ["Atrous rates 6, 12, 18.", "Wrong: those are ASPP's rates."],
      ["Only global pooling.", "Wrong: that is ParseNet; PSPNet adds the finer bins."]
    ], correct: [1],
    explain: "<p>ADE20K (ResNet-50): global bin only 40.07, all four levels 41.07, with reduction 41.68, against 37.23 without the module.</p>" },
  { id: "dlv3p", type: "multi", diff: 2,
    stem: "<p>Which are part of DeepLabv3+? Select all that apply.</p>",
    options: [
      ["ASPP with an image-pooling branch, at output stride 16.", "Correct: DeepLabv3 is its encoder."],
      ["A decoder that concatenates the 4× upsampled encoder output with stride-4 backbone features reduced to 48 channels.", "Correct: then two 3×3 convolutions of 256 and a final 4× upsampling."],
      ["Atrous depthwise separable convolutions in a modified Xception, ASPP and the decoder.", "Correct: 33–41% fewer multiply-adds at similar accuracy."],
      ["A dense CRF as post-processing.", "Wrong: dropped since DeepLabv3."],
      ["Pyramid pooling with bins 1, 2, 3, 6.", "Wrong: that is PSPNet."]
    ], correct: [0, 1, 2],
    explain: "<p>87.8 mean IoU on VOC 2012 test (89.0 with JFT pretraining), 82.1 on Cityscapes test.</p>" },
  { id: "cost", type: "single", diff: 3,
    stem: "<p>From DeepLabv3+'s table (ResNet-101, VOC val): OS 16 without decoder 77.21 at 81.02 B multiply-adds; OS 8 without decoder 78.51 at 276.18 B; OS 16 with decoder 78.85 at 101.28 B. Your budget is 150 B. What should you deploy, and why?</p>",
    options: [
      ["OS 8 without decoder: denser features always win.", "Wrong: it is over budget and also less accurate than the decoder at OS 16."],
      ["OS 16 with decoder: it beats OS 8 (78.85 vs 78.51) at 37% of its cost, because the decoder recovers boundaries from stride-4 features cheaply.", "Correct."],
      ["OS 16 without decoder: the decoder only helps boundaries, which mean IoU does not measure.", "Wrong: boundary pixels are counted in IoU, and the decoder adds 1.64 points."],
      ["OS 32 without decoder, and spend the rest on a bigger backbone.", "Possible in principle, but the table shows OS 32 even with a decoder at 77.37, below OS 16 with one; nothing supports it here."]
    ], correct: [1],
    explain: "<p>Dilation sets the encoder's resolution and field of view; a light decoder is the cheaper way to recover detail.</p>" },
  { id: "lab", type: "single", diff: 3,
    stem: "<p>In the lab's two-cue setting, the network with a global-pooling branch reaches about 100% on strips whose two cues agree and about 50% when they differ, at every distance. Why?</p>",
    options: [
      ["Its receptive field is too small.", "Wrong: the pooled branch sees the whole strip."],
      ["The pooled vector is the same for every pixel: it can say which cue signs occur in the strip, not which cue belongs to which region. Only the local stack could, and its reach is 5 pixels.", "Correct: scene-level context cannot resolve position-dependent questions; finer bins or attention can."],
      ["Average pooling cancels the + and − cues.", "Wrong: the ReLU features before pooling can detect + and − cues in separate channels; the problem is position, not cancellation."],
      ["It has fewer weights than the dilated network.", "Wrong: it has 771 against 737."]
    ], correct: [1],
    explain: "<p>The dilated network gets both cases right within its reach of 16 pixels, because its context is local to each pixel.</p>" },
  { id: "erf", type: "single", diff: 3,
    stem: "<p>A model's theoretical receptive field covers the whole image, yet it still confuses road and sidewalk that differ only by a curb 300 pixels away. What is the best explanation and remedy?</p>",
    options: [
      ["The theoretical field is too small; add layers.", "Wrong: it already covers the image; more plain layers widen the effective field only like √depth."],
      ["The effective receptive field is much smaller and centre-weighted; add an explicit long-range path (larger dilation, pooled context, attention) or run a context branch at lower resolution.", "Correct."],
      ["The model uses too much context and should be made shallower.", "Wrong: the failure is a lack of the right context."],
      ["Increase the batch size.", "Wrong: unrelated to which inputs influence a pixel."]
    ], correct: [1],
    explain: "<p>Luo et al.: influence is roughly Gaussian with width ∝ √n. ParseNet: a 404-pixel field barely uses a quarter of the image.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Fully connected CRF with efficient inference", "DeepLab v1: atrous VGG-16 + CRF", "DeepLabv2: ASPP", "DeepLabv3: image pooling, no CRF", "DeepLabv3+: decoder", "SegFormer: all-MLP decoder"],
    start: [4, 2, 5, 0, 3, 1],
    explain: "<p>2011 → 2014 → 2016 → 2017 → 2018 → 2021.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "ctx", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why does semantic segmentation need large context, and how do atrous convolution, ASPP and pyramid pooling each provide it? What are their pitfalls?",
    model: `<ul>
<li><b>Need:</b> local appearance is ambiguous (road vs sidewalk, water vs shadow, boat vs car). Downsampling widens the receptive field but costs resolution; the effective receptive field is much smaller than the theoretical one (Gaussian, width ∝ √depth).</li>
<li><b>Atrous convolution:</b> taps r apart, same weights; removing strides and dilating later layers gives exact dense evaluation of a pretrained backbone at OS 16 or 8. Pitfalls: cost (ResNet-101 OS 8 ≈ 3.4× OS 16), gridding with common rates, operator speed on some hardware.</li>
<li><b>ASPP:</b> parallel rates (6, 12, 18 at OS 16) for several fields of view, plus image pooling, because large rates on small maps fall into padding and degenerate to 1×1. Rates double at OS 8.</li>
<li><b>Pyramid pooling:</b> average-pooled 1, 2, 3, 6 bins give scene and regional descriptors to every pixel; the global bin gives most of the gain, finer bins add coarse position.</li>
<li><b>Limits:</b> pooled context is the same for every pixel in its bin; when context depends on object membership, OCR or attention do better. Train/test size changes shift pooled statistics.</li>
</ul>`,
    must: ["Resolution versus context tension", "Atrous mechanism with no new weights", "ASPP and pyramid pooling with their roles"],
    nice: ["Gridding", "Degenerate large rates and image pooling"],
    senior: ["Cost of output stride with numbers", "Effective vs theoretical receptive field; scene vs position-specific context"],
    flags: ["Says dilation adds parameters", "Confuses ASPP rates with pooling bins"],
    follow: ["How would you pick rates for a 1,024-pixel input at OS 16?", "When would attention beat ASPP?", "Why did CRFs disappear?"] },
  { id: "rfmath", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the receptive field of a stack of dilated convolutions, show that densifying a backbone keeps it, state when a rate sequence grids, and derive the average fraction of valid weights of a 3×3 atrous kernel on an N × N map.",
    model: `<p><b>Receptive field:</b> a 3-tap kernel at rate r reads {−r, 0, r}; stride-1 layers add offsets, so R = 1 + 2Σ r_l (general K: 1 + (K − 1)Σ r_l). With strides each term is multiplied by the product of earlier strides. Removing a stride s divides that product by s for every later layer; multiplying their rates by s restores each term, so R is unchanged.</p>
<p><b>Gridding:</b> reachable offsets are Σ r_l k_l with k_l ∈ {−1, 0, 1}; if g = gcd(r_l) > 1 all are multiples of g, so about 1/g² of the 2-D window is used (2, 2, 2: 49/169). gcd 1 is necessary, not sufficient (1, 2, 9 covers 71%). HDC: M_n = r_n, M_i = max[M_{i+1} − 2r_i, M_{i+1} − 2(M_{i+1} − r_i), r_i], require M_2 ≤ K; 1, 2, 5 → 2.</p>
<p><b>Valid weights:</b> a tap at offset d is inside for N − |d| of N positions (0 if |d| ≥ N); v₁ = 1 + 2(N − r)₊/N valid taps on average per axis; 2-D fraction (v₁/3)² because the axes are independent. N = 33: rates 6, 12, 18 → 0.77, 0.57, 0.41; r ≥ N → 1/9. Depends on r/N only, which is why rates double when the map doubles.</p>`,
    must: ["R = 1 + (K − 1)Σ r", "gcd argument", "Valid-weight formula"],
    nice: ["Strided generalization and invariance under densifying", "HDC recurrence with an example"],
    senior: ["Consequence for ASPP design and rate doubling", "Distinguishes coverage from local consistency in deep dilated nets"],
    flags: ["Says gridding depends on kernel size only", "Forgets the padding when counting valid taps"],
    follow: ["Does 1, 3, 9 grid?", "What rates would you use at OS 4?", "How does image pooling compare to a rate larger than the map?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tuned DeepLabv3 on 512 × 512 crops of aerial images. On full 4,096 × 4,096 tiles at inference, large lakes are often labelled as shadow or asphalt, while the crops looked fine. Diagnose and fix.",
    model: `<ul>
<li><b>Global context shift:</b> the image-pooling branch averages over 64 times more area at inference, with a different class mix; the atrous branches also see a different share of valid taps. Fix: sliding-window inference at the training crop size with overlap and blending, or train with larger crops or multi-scale.</li>
<li><b>Object larger than the effective receptive field:</b> the inside of a 1,700-pixel lake is a featureless dark surface; the shoreline is out of reach. Fix: add a downsampled context input or run a coarse pass and fuse it with the full-resolution prediction.</li>
<li><b>Training crops:</b> a 512 crop inside a lake is all water with no shoreline; check that such crops exist in training with the right label, and sample crops that include context.</li>
<li><b>Verify:</b> compare whole-tile and sliding-window predictions; ablate the image-pooling branch; plot errors against distance to the nearest shoreline.</li>
<li><b>Basics:</b> eval mode for batch normalization; same normalization of inputs.</li>
</ul>`,
    must: ["Image-pooling statistics change with input size", "Sliding windows at the training size", "Object larger than the effective receptive field"],
    nice: ["Downsampled context branch", "Crop sampling that includes context"],
    senior: ["Measures error against distance to the deciding evidence", "Treats train–test consistency as a design principle"],
    flags: ["Only retrains longer", "Ignores the change of input size"],
    follow: ["How much overlap for the sliding windows?", "How would you fuse a coarse and a fine pass?", "Would a SegFormer-style model behave differently?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare five ways of getting high-resolution, context-aware features: an encoder–decoder with skips (U-Net), a dilated backbone with ASPP (DeepLabv3), ASPP plus a light decoder (DeepLabv3+), a high-resolution network (HRNet), and a transformer encoder with an MLP decoder (SegFormer).",
    model: `<ul>
<li><b>U-Net:</b> downsample deeply for context, recover detail through skips at every level; cheap encoder, decoder work at high resolution; strong boundaries; context limited by depth and patch size.</li>
<li><b>Dilated + ASPP:</b> keep OS 16 or 8 in the late stages; multi-scale context in one module plus image pooling; OS 8 costs ≈ 3.4× OS 16; boundaries limited by the stride; gridding and degenerate-rate pitfalls.</li>
<li><b>DeepLabv3+:</b> OS 16 + ASPP + one stride-4 skip; beat OS 8 at about a third of its cost in the paper; long the default CNN baseline.</li>
<li><b>HRNet:</b> a 1/4-resolution stream throughout, exchanging information with lower streams; strong on thin structures and keypoints; 81.1 Cityscapes val at 696 GFLOPs in its paper, against 78.5 for DeepLabv3 at 1,779.</li>
<li><b>SegFormer:</b> the encoder's self-attention supplies non-local context, so a 0.4–3.3 M-parameter MLP decoder suffices; the same decoder is much worse on a CNN encoder.</li>
</ul>
<p>Choice depends on the context distance the task needs, resolution, compute and the available pretrained weights.</p>`,
    must: ["How each gets context", "How each keeps resolution", "Cost trade-offs"],
    nice: ["Numbers from the papers", "Where each is typically used"],
    senior: ["Why a light decoder only works with a strong-context encoder", "Hardware and pretraining availability"],
    flags: ["Says U-Net uses atrous convolution", "Ignores compute entirely"],
    follow: ["Which for real time on a phone?", "Which for 3D medical volumes?", "Why does OCR help on top of HRNet?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design semantic segmentation for a delivery robot's front camera (1,280 × 720, 30 FPS) on an embedded GPU with a 25 ms budget. Classes include road, sidewalk, grass, curb and people. Where does context come from, and how do you check it works?",
    model: `<ul>
<li><b>Context needs first:</b> road vs sidewalk is decided by curbs and layout tens to hundreds of pixels away; people are small and need resolution. State the distances in pixels at the chosen input size.</li>
<li><b>Architecture:</b> a mobile or two-path design: a light backbone at OS 16 (or a BiSeNet-style context path with global pooling) for context, plus a shallow high-resolution path or a stride-4/8 skip for curbs and people. LR-ASPP-style pooled gating adds image-level context almost for free. Avoid OS 8 dilation in the whole backbone: about 3.4 times the cost.</li>
<li><b>Runtime:</b> check that dilated and depthwise convolutions are fast in the target runtime (TensorRT etc.); otherwise use space-to-batch or a decoder at a coarser stride. Measure latency with the real input size and batch 1.</li>
<li><b>Training:</b> crops large enough to contain curbs and the road edge; train and test at the deployment resolution so pooled statistics match.</li>
<li><b>Evaluation:</b> per-class IoU and the road/sidewalk confusion; boundary F-score on curbs; accuracy against distance to the nearest curb; recall on people by size; temporal stability across frames.</li>
</ul>`,
    must: ["Context distances and resolution needs stated", "Architecture meets the latency budget", "Evaluation beyond mean IoU"],
    nice: ["Pooled or gated context branch", "Runtime support for dilation checked"],
    senior: ["Error-by-distance or confusion analysis to verify context", "Train/test size consistency"],
    flags: ["Picks DeepLabv3 at OS 8 without counting cost", "Uses only mean IoU"],
    follow: ["What if people at 30 m are only 15 pixels tall?", "How would you use the previous frame?", "How do you handle night images?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l04",
  setup() {
    const has = (id) => !!document.getElementById(id);
    const W = [];
    if (has("s74Os")) W.push(Os);
    if (has("s74Dl")) W.push(Dl);
    if (has("s74Vw")) W.push(Vw);
    if (has("s74Lab")) W.push(Lab);
    W.forEach(w => w.init());
    Course.onTheme(() => W.forEach(w => w.render()));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
