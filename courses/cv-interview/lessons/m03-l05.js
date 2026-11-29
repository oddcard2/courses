/* Lesson 3.5 · ResNet: residual learning */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");

/* seeded Gaussian random numbers */
function rng(seed) {
  let a = seed >>> 0, spare = null;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); spare = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); };
}

/* small log-scale line chart used by the two new widgets */
function logChart(svg, o) {
  // o: { W, H, xMax, lo, hi (log10 range), series: [{ pts:[[x, log10y]], col, dash, w }], title, xLabel, yTicks }
  svg.innerHTML = "";
  const x0 = 44, x1 = o.W - 10, y0 = 24, y1 = o.H - 30;
  const X = (x) => x0 + x / o.xMax * (x1 - x0);
  const Y = (v) => { const c = Math.max(o.lo, Math.min(o.hi, v)); return y1 - (c - o.lo) / (o.hi - o.lo) * (y1 - y0); };
  const line = css("--line"), mut = css("--muted");
  const tt = svgEl("text", { x: x0 - 34, y: 13, class: "rs-t" }, svg); tt.textContent = o.title;
  for (let e = Math.ceil(o.lo); e <= Math.floor(o.hi); e += o.step || 1) {
    svgEl("line", { x1: x0, y1: Y(e), x2: x1, y2: Y(e), stroke: line, "stroke-width": e === 0 ? 1 : 0.5 }, svg);
    const t = svgEl("text", { x: x0 - 5, y: Y(e) + 4, "text-anchor": "end", class: "rs-n" }, svg);
    t.textContent = e === 0 ? "1" : e === 1 ? "10" : e === -1 ? "0.1" : "10" + (e < 0 ? "⁻" : "") + String(Math.abs(e)).split("").map(d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]).join("");
  }
  (o.xTicks || [0, o.xMax / 2, o.xMax]).forEach(v => { const t = svgEl("text", { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, svg); t.textContent = v; });
  const xl = svgEl("text", { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n", fill: mut }, svg); xl.textContent = o.xLabel;
  o.series.forEach(s => {
    let d = ""; s.pts.forEach((p, i) => { if (!isFinite(p[1])) return; d += (d ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
    if (d) svgEl("path", { d, fill: "none", stroke: s.col, "stroke-width": s.w || 2, "stroke-dasharray": s.dash || "none", "stroke-linejoin": "round" }, svg);
  });
  return { X, Y };
}

/* ================= degradation lab: train plain and residual nets live ================= */
const Degr = (function () {
  const P = 64, Wd = 10, STEPS = 400, LR = 0.01, WARM = 80, MOM = 0.9, SHALLOW = 6;
  let deep = 40, seed = 1, nets = [], s = 0, raf = 0, running = false;
  const xs = [], ys = [];
  for (let p = 0; p < P; p++) { const x = -1 + 2 * p / (P - 1); xs.push(x); ys.push(Math.sin(6 * x) + 0.5 * Math.sin(17 * x + 1) + 0.3 * Math.cos(29 * x)); }

  function makeNet(L, residual, sd) {
    const r = rng(sd);
    const lin = (nin, nout) => { const w = new Float64Array(nin * nout), k = Math.sqrt(2 / nin); for (let i = 0; i < w.length; i++) w[i] = r() * k; return { nin, nout, w, b: new Float64Array(nout), gw: new Float64Array(nin * nout), gb: new Float64Array(nout), mw: new Float64Array(nin * nout), mb: new Float64Array(nout) }; };
    const bn = () => ({ g: new Float64Array(Wd).fill(1), be: new Float64Array(Wd), gg: new Float64Array(Wd), gbe: new Float64Array(Wd), mg: new Float64Array(Wd), mbe: new Float64Array(Wd) });
    const hid = []; for (let i = 0; i < L; i++) hid.push({ lin: lin(Wd, Wd), bn: bn() });
    return { L, residual, inp: lin(1, Wd), out: lin(Wd, 1), hid, loss: [], g0: 0 };
  }
  // one full-batch SGD step; returns the loss before the update. lr = 0 only computes gradients.
  function step(net, lr) {
    const linF = (l, h) => { const o = new Float64Array(P * l.nout); for (let p = 0; p < P; p++) for (let j = 0; j < l.nout; j++) { let a = l.b[j]; for (let i = 0; i < l.nin; i++) a += l.w[j * l.nin + i] * h[p * l.nin + i]; o[p * l.nout + j] = a; } return o; };
    const linB = (l, h, go) => { const gi = new Float64Array(P * l.nin); for (let p = 0; p < P; p++) for (let j = 0; j < l.nout; j++) { const g = go[p * l.nout + j]; if (g === 0) continue; l.gb[j] += g; for (let i = 0; i < l.nin; i++) { l.gw[j * l.nin + i] += g * h[p * l.nin + i]; gi[p * l.nin + i] += g * l.w[j * l.nin + i]; } } return gi; };
    const bnF = (b, z) => { const xh = new Float64Array(P * Wd), inv = new Float64Array(Wd), o = new Float64Array(P * Wd); for (let j = 0; j < Wd; j++) { let m = 0; for (let p = 0; p < P; p++) m += z[p * Wd + j]; m /= P; let v = 0; for (let p = 0; p < P; p++) { const d = z[p * Wd + j] - m; v += d * d; } v /= P; const iv = 1 / Math.sqrt(v + 1e-5); inv[j] = iv; for (let p = 0; p < P; p++) { const t = (z[p * Wd + j] - m) * iv; xh[p * Wd + j] = t; o[p * Wd + j] = b.g[j] * t + b.be[j]; } } return { o, xh, inv }; };
    const bnB = (b, c, go) => { const gi = new Float64Array(P * Wd); for (let j = 0; j < Wd; j++) { let s1 = 0, s2 = 0; for (let p = 0; p < P; p++) { const g = go[p * Wd + j]; s1 += g; s2 += g * c.xh[p * Wd + j]; } b.gbe[j] += s1; b.gg[j] += s2; const k = b.g[j] * c.inv[j] / P; for (let p = 0; p < P; p++) gi[p * Wd + j] = k * (P * go[p * Wd + j] - s1 - c.xh[p * Wd + j] * s2); } return gi; };
    const relu = (z) => z.map(v => v > 0 ? v : 0), mask = (g, a) => g.map((v, i) => a[i] > 0 ? v : 0);
    const X = Float64Array.from(xs);
    let h = relu(linF(net.inp, X)); const h0 = h, cache = [];
    if (!net.residual) {
      for (const L of net.hid) { const c = bnF(L.bn, linF(L.lin, h)), a = relu(c.o); cache.push({ h, c, a }); h = a; }
    } else {
      for (let k = 0; k < net.hid.length; k += 2) {
        const A = net.hid[k], B = net.hid[k + 1];
        const c1 = bnF(A.bn, linF(A.lin, h)), a1 = relu(c1.o), c2 = bnF(B.bn, linF(B.lin, a1));
        const sum = new Float64Array(P * Wd); for (let i = 0; i < sum.length; i++) sum[i] = h[i] + c2.o[i];
        const a = relu(sum); cache.push({ h, c1, a1, c2, sum }); h = a;
      }
    }
    const yh = linF(net.out, h); let loss = 0; const gy = new Float64Array(P);
    for (let p = 0; p < P; p++) { const d = yh[p] - ys[p]; loss += d * d; gy[p] = 2 * d / P; }
    loss /= P;
    const all = [net.inp, net.out, ...net.hid.map(x => x.lin)];
    all.forEach(l => { l.gw.fill(0); l.gb.fill(0); }); net.hid.forEach(x => { x.bn.gg.fill(0); x.bn.gbe.fill(0); });
    let g = linB(net.out, h, gy);
    if (!net.residual) {
      for (let k = net.hid.length - 1; k >= 0; k--) { const L = net.hid[k], c = cache[k]; g = linB(L.lin, c.h, bnB(L.bn, c.c, mask(g, c.a))); }
    } else {
      for (let k = cache.length - 1; k >= 0; k--) {
        const A = net.hid[2 * k], B = net.hid[2 * k + 1], c = cache[k];
        const gs = mask(g, c.sum);
        const gh = linB(A.lin, c.h, bnB(A.bn, c.c1, mask(linB(B.lin, c.a1, bnB(B.bn, c.c2, gs)), c.a1)));
        g = new Float64Array(P * Wd); for (let i = 0; i < g.length; i++) g[i] = gs[i] + gh[i];
      }
    }
    linB(net.inp, X, mask(g, h0));
    if (lr > 0) {
      const upd = (w, gw, m) => { for (let i = 0; i < w.length; i++) { m[i] = MOM * m[i] + gw[i]; w[i] -= lr * m[i]; } };
      all.forEach(l => { upd(l.w, l.gw, l.mw); upd(l.b, l.gb, l.mb); });
      net.hid.forEach(x => { upd(x.bn.g, x.bn.gg, x.bn.mg); upd(x.bn.be, x.bn.gbe, x.bn.mbe); });
    }
    return loss;
  }
  const relGrad = (lin) => { let a = 0, b = 0; for (let i = 0; i < lin.w.length; i++) { a += lin.gw[i] * lin.gw[i]; b += lin.w[i] * lin.w[i]; } return Math.sqrt(a / b); };

  function reset() {
    stop();
    nets = [[SHALLOW, false], [deep, false], [SHALLOW, true], [deep, true]].map(([L, r], i) => makeNet(L, r, seed * 97 + (i % 2) * 13 + (r ? 5 : 0)));
    nets.forEach(n => { step(n, 0); n.g0 = relGrad(n.hid[0].lin) / relGrad(n.hid[n.L - 1].lin); });
    s = 0; render();
  }
  function frame() {
    const t0 = performance.now();
    while (s < STEPS && performance.now() - t0 < 14) {
      const lr = s < WARM ? LR * (0.1 + 0.9 * s / WARM) : LR;
      nets.forEach(n => { const l = step(n, lr); n.loss.push(isFinite(l) ? l : 1e3); });
      s++;
    }
    render();
    if (s < STEPS) raf = requestAnimationFrame(frame); else { running = false; $("#dgRun").textContent = "Train again"; }
  }
  function run() { if (s >= STEPS) reset(); running = true; $("#dgRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#dgRun"); if (b) b.textContent = "Train"; }

  function render() {
    const hot = css("--hot"), acc = css("--accent");
    const cols = [hot, hot, acc, acc], dash = ["5 4", "none", "5 4", "none"];
    logChart($("#svgDg"), {
      W: 360, H: 230, xMax: STEPS, lo: -4, hi: 0.5, title: "training loss (log scale)", xLabel: "SGD steps",
      xTicks: [0, 100, 200, 300, 400],
      series: nets.map((n, i) => ({ pts: n.loss.map((l, k) => [k, Math.log10(l)]), col: cols[i], dash: dash[i] }))
    });
    const last = (n) => n.loss.length ? n.loss[n.loss.length - 1] : NaN, f = (v) => isFinite(v) ? v.toFixed(4) : "–";
    const lab = ["Plain", "Plain", "Residual", "Residual"];
    $("#dgLeg").innerHTML = nets.map((n, i) => `<span class="rs-key"><i style="border-top:2px ${i % 2 ? "solid" : "dashed"} ${cols[i]}"></i>${lab[i]}, ${n.L} layers</span>`).join("");
    const [p6, pd, r6, rd] = nets;
    const done = s >= STEPS;
    $("#dgRes").innerHTML = resHTML([
      [`Plain ${SHALLOW} → ${deep} layers`, `${f(last(p6))} → ${f(last(pd))}`, done ? (last(pd) > last(p6) ? `deeper is <b>${(last(pd) / last(p6)).toFixed(0)}× worse</b> on training data` : "deeper did not degrade with this seed") : `step ${s} of ${STEPS}`],
      [`Residual ${SHALLOW} → ${deep} layers`, `${f(last(r6))} → ${f(last(rd))}`, done ? (last(rd) <= last(r6) ? "deeper is as good or better" : `deeper is ${(last(rd) / last(r6)).toFixed(1)}× worse`) : "same data, same optimizer"],
      [`Gradient at start, layer 1 vs layer ${deep}`, `plain ${pd.g0.toFixed(0)}×`, `residual ${rd.g0.toFixed(1)}× (relative to weight size)`]
    ]);
  }
  function init() {
    segInit("dgD", deep, v => { deep = v; reset(); });
    $("#dgRun").addEventListener("click", () => { if (!running) run(); });
    $("#dgSeed").addEventListener("click", () => { seed++; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= architecture explorer ================= */
const Arch = (function () {
  const CFG = { 18: ["basic", [2, 2, 2, 2]], 34: ["basic", [3, 4, 6, 3]], 50: ["bottleneck", [3, 4, 6, 3]], 101: ["bottleneck", [3, 4, 23, 3]], 152: ["bottleneck", [3, 8, 36, 3]] };
  let depth = 50, v15 = 1;
  function build() {
    const [type, blocks] = CFG[depth], exp = type === "basic" ? 1 : 4;
    const rows = [{ name: "stem", out: "56×56×64", spec: "7×7, 64, stride 2 · 3×3 max pool", P: 9408 + 128, M: 112 * 112 * 147 * 64 }];
    let cin = 64, H = 56;
    blocks.forEach((n, si) => {
      const c = [64, 128, 256, 512][si]; let P = 0, M = 0;
      for (let b = 0; b < n; b++) {
        const s = b === 0 && si > 0 ? 2 : 1, Ho = H / s; let cout;
        if (type === "basic") { P += 9 * cin * c + 2 * c + 9 * c * c + 2 * c; M += Ho * Ho * 9 * cin * c + Ho * Ho * 9 * c * c; cout = c; }
        else {
          P += cin * c + 2 * c + 9 * c * c + 2 * c + c * 4 * c + 8 * c;
          // v1.5: stride on the 3×3, so the first 1×1 runs at the input resolution H; v1: stride on the first 1×1
          M += (v15 ? H * H : Ho * Ho) * cin * c + Ho * Ho * 9 * c * c + Ho * Ho * c * 4 * c; cout = 4 * c;
        }
        if (s !== 1 || cin !== cout) { P += cin * cout + 2 * cout; M += Ho * Ho * cin * cout; }
        cin = cout; H = Ho;
      }
      const spec = type === "basic" ? `[3×3, ${c} · 3×3, ${c}] × ${n}` : `[1×1, ${c} · 3×3, ${c} · 1×1, ${4 * c}] × ${n}`;
      rows.push({ name: `stage ${si + 1}`, out: `${H}×${H}×${c * exp}`, spec, P, M });
    });
    rows.push({ name: "head", out: "1000", spec: `global avg pool · FC ${cin}→1000`, P: cin * 1000 + 1000, M: cin * 1000 });
    const layers = 2 + blocks.reduce((a, n) => a + n, 0) * (type === "basic" ? 2 : 3);
    return { rows, type, layers, exp };
  }
  function drawBlock(type) {
    const svg = $("#svgBlock"); svg.innerHTML = "";
    const acc = css("--accent"), sunk = css("--sunk"), line = css("--line"), ink = css("--ink");
    const ops = type === "basic" ? [["3×3 conv, C", true], ["BN, ReLU", false], ["3×3 conv, C", true], ["BN", false]] : [["1×1 conv, C/4", true], ["BN, ReLU", false], ["3×3 conv, C/4", true], ["BN, ReLU", false], ["1×1 conv, C", true], ["BN", false]];
    const t = svgEl("text", { x: 130, y: 16, "text-anchor": "middle", class: "rs-t" }, svg); t.textContent = type === "basic" ? "basic block" : "bottleneck block";
    const x = 110, w = 150, top = 44, step = type === "basic" ? 46 : 32, hh = type === "basic" ? 30 : 24;
    const tx = svgEl("text", { x, y: 36, "text-anchor": "middle" }, svg); tx.textContent = "x";
    ops.forEach(([lab, conv], i) => {
      const y = top + i * step;
      svgEl("rect", { x: x - w / 2, y, width: w, height: hh, rx: 5, fill: conv ? sunk : "none", stroke: conv ? acc : line, "stroke-width": 1.3 }, svg);
      const l = svgEl("text", { x, y: y + hh / 2 + 4, "text-anchor": "middle", class: conv ? "rs-t" : "" }, svg); l.textContent = lab;
      if (i < ops.length - 1) svgEl("line", { x1: x, y1: y + hh, x2: x, y2: y + step, stroke: line }, svg);
    });
    const yEnd = top + (ops.length - 1) * step + hh, yAdd = yEnd + 22;
    svgEl("line", { x1: x, y1: yEnd, x2: x, y2: yAdd - 9, stroke: line }, svg);
    svgEl("circle", { cx: x, cy: yAdd, r: 9, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
    const p = svgEl("text", { x, y: yAdd + 4, "text-anchor": "middle", class: "rs-t" }, svg); p.textContent = "+";
    svgEl("path", { d: `M ${x} 40 C 235 40, 235 40, 235 ${top + 10} L 235 ${yAdd - 10} C 235 ${yAdd}, 235 ${yAdd}, ${x + 9} ${yAdd}`, fill: "none", stroke: css("--hot"), "stroke-width": 2 }, svg);
    const sl = svgEl("text", { x: 244, y: (top + yAdd) / 2, "text-anchor": "middle", transform: `rotate(90 244 ${(top + yAdd) / 2})` }, svg); sl.textContent = "identity (or 1×1 projection)";
    svgEl("line", { x1: x, y1: yAdd + 9, x2: x, y2: yAdd + 26, stroke: line }, svg);
    const r = svgEl("text", { x, y: yAdd + 40, "text-anchor": "middle" }, svg); r.textContent = "ReLU → y";
  }
  function render() {
    const { rows, type, layers } = build();
    drawBlock(type);
    $("#rsV").style.display = type === "basic" ? "none" : "";
    const P = rows.reduce((a, r) => a + r.P, 0), M = rows.reduce((a, r) => a + r.M, 0);
    $("#rsTable").innerHTML = `<thead><tr><th>Part</th><th class="num">Output</th><th>Blocks</th><th class="num">Params</th><th class="num">MACs</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${r.name}</td><td class="num">${r.out}</td><td>${r.spec}</td><td class="num">${big(r.P)}</td><td class="num">${big(r.M)}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td><td></td><td>${layers} weight layers</td><td class="num">${big(P)}</td><td class="num">${big(M)}</td></tr></tbody>`;
    const s4 = rows[4];
    $("#rsRes").innerHTML = resHTML([
      [`ResNet-${depth} parameters`, big(P), comma(P)],
      ["Multiply-adds per image", big(M), `≈ ${(2 * M / 1e9).toFixed(1)} GFLOPs if one multiply-add = 2 FLOPs`],
      ["Stage 4's share", (100 * s4.P / P).toFixed(0) + "% of params", `${(100 * s4.M / M).toFixed(0)}% of compute`],
      ["Compared with VGG-16", (138.36e6 / P).toFixed(1) + "× fewer params", `${(15.47e9 / M).toFixed(1)}× fewer MACs`]
    ]);
  }
  function init() { segInit("rsD", depth, v => { depth = v; render(); }); segInit("rsV", v15, v => { v15 = v; render(); }); render(); }
  return { init, render };
})();

/* ================= shattered gradients ================= */
const Shat = (function () {
  const W = 48, NP = 256, NMAX = 50;
  let seed = 1, scaleMode = 0, N = 24, data = null, key = "";
  function compute() {
    const k = `${seed}|${scaleMode}`;
    if (k === key) return;
    const r = rng(seed * 31337);
    const w0 = [], b0 = [];
    for (let i = 0; i < W; i++) { w0.push(r() * 1.5); b0.push(r() * 1.5); }
    const Ws = []; const sd = Math.sqrt(2 / W);
    for (let l = 0; l < NMAX; l++) { const m = new Float64Array(W * W); for (let i = 0; i < W * W; i++) m[i] = r() * sd; Ws.push(m); }
    const v = []; for (let i = 0; i < W; i++) v.push(r() / Math.sqrt(W));
    const alpha = scaleMode ? 1 / Math.sqrt(NMAX) : 1;
    const xs = []; for (let p = 0; p < NP; p++) xs.push(-2 + 4 * p / (NP - 1));
    const gPlain = [], gRes = [];
    const dotv = (t, p) => { let s = 0; const o = p * W; for (let i = 0; i < W; i++) s += v[i] * t[o + i]; return s; };
    let hP = new Float64Array(NP * W), tP = new Float64Array(NP * W);
    xs.forEach((x, p) => { for (let i = 0; i < W; i++) { const z = w0[i] * x + b0[i]; hP[p * W + i] = z > 0 ? z : 0; tP[p * W + i] = z > 0 ? w0[i] : 0; } });
    let hR = Float64Array.from(hP), tR = Float64Array.from(tP);
    const grads = (t) => { const g = new Float64Array(NP); for (let p = 0; p < NP; p++) g[p] = dotv(t, p); return g; };
    gPlain.push(grads(tP)); gRes.push(grads(tR));
    // one layer: z = BN(M h) over the NP inputs; tangent tz = (M t) / sd  (batch statistics treated as constants)
    const layer = (m, h, t) => {
      const z = new Float64Array(NP * W), tz = new Float64Array(NP * W);
      for (let p = 0; p < NP; p++) { const o = p * W; for (let i = 0; i < W; i++) { let s = 0, st = 0; const mo = i * W; for (let j = 0; j < W; j++) { s += m[mo + j] * h[o + j]; st += m[mo + j] * t[o + j]; } z[o + i] = s; tz[o + i] = st; } }
      for (let i = 0; i < W; i++) {
        let mu = 0; for (let p = 0; p < NP; p++) mu += z[p * W + i]; mu /= NP;
        let va = 0; for (let p = 0; p < NP; p++) { const d = z[p * W + i] - mu; va += d * d; } const sd = Math.sqrt(va / NP) + 1e-5;
        for (let p = 0; p < NP; p++) { z[p * W + i] = (z[p * W + i] - mu) / sd; tz[p * W + i] /= sd; }
      }
      return [z, tz];
    };
    for (let l = 0; l < NMAX; l++) {
      const m = Ws[l];
      let [z, tz] = layer(m, hP, tP);
      for (let k = 0; k < NP * W; k++) { const on = z[k] > 0; hP[k] = on ? z[k] : 0; tP[k] = on ? tz[k] : 0; }
      [z, tz] = layer(m, hR, tR);
      for (let k = 0; k < NP * W; k++) { if (z[k] > 0) { hR[k] += alpha * z[k]; tR[k] += alpha * tz[k]; } }
      gPlain.push(grads(tP)); gRes.push(grads(tR));
    }
    const corr = (g) => { let mx = 0, my = 0; const n = NP - 1; for (let i = 0; i < n; i++) { mx += g[i]; my += g[i + 1]; } mx /= n; my /= n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const a = g[i] - mx, b = g[i + 1] - my; sxy += a * b; sxx += a * a; syy += b * b; } return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0; };
    data = { xs, gPlain, gRes, cP: gPlain.map(corr), cR: gRes.map(corr) };
    key = k;
  }
  function render() {
    compute();
    const svg = $("#svgShat"); svg.innerHTML = "";
    const x0 = 50, x1 = 664;
    const panel = (g, y0, h, col, title) => {
      const mx = Math.max(1e-12, ...Array.from(g).map(Math.abs));
      const X = i => x0 + i / (NP - 1) * (x1 - x0), Y = vv => y0 + h / 2 - vv / mx * (h / 2 - 2);
      svgEl("line", { x1: x0, y1: y0 + h / 2, x2: x1, y2: y0 + h / 2, stroke: css("--line") }, svg);
      let d = ""; for (let i = 0; i < NP; i++) d += (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(g[i]).toFixed(1);
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 1.4 }, svg);
      const t = svgEl("text", { x: x0, y: y0 + 2, class: "rs-t" }, svg); t.textContent = title;
    };
    panel(data.gPlain[N], 14, 80, css("--hot"), `plain, ${N} blocks: df/dx over x ∈ [−2, 2]`);
    panel(data.gRes[N], 112, 80, css("--accent"), `residual, ${N} blocks`);
    const cy0 = 222, cy1 = 300, X = l => x0 + l / NMAX * (x1 - x0), Y = c => cy1 - Math.max(-0.2, Math.min(1, c)) / 1 * (cy1 - cy0);
    const tt = svgEl("text", { x: x0, y: cy0 - 8, class: "rs-t" }, svg); tt.textContent = "correlation of gradients at neighboring inputs, by number of blocks";
    [0, 0.5, 1].forEach(c => { svgEl("line", { x1: x0, y1: Y(c), x2: x1, y2: Y(c), stroke: css("--line"), "stroke-width": 0.6 }, svg); const t = svgEl("text", { x: x0 - 6, y: Y(c) + 4, "text-anchor": "end" }, svg); t.textContent = c; });
    [0, 10, 20, 30, 40, 50].forEach(l => { const t = svgEl("text", { x: X(l), y: cy1 + 14, "text-anchor": "middle" }, svg); t.textContent = l; });
    const path = (arr, col) => { let d = ""; arr.forEach((c, l) => { d += (l ? "L" : "M") + X(l).toFixed(1) + " " + Y(c).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2 }, svg); };
    path(data.cP, css("--hot")); path(data.cR, css("--accent"));
    svgEl("line", { x1: X(N), y1: cy0, x2: X(N), y2: cy1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    $("#shInfo").innerHTML = `after ${N} blocks: neighbor correlation plain <b>${data.cP[N].toFixed(2)}</b>, residual <b>${data.cR[N].toFixed(2)}</b>` +
      ` · white noise would give 0, a smooth function close to 1`;
  }
  function init() {
    $("#shN").addEventListener("input", e => { N = +e.target.value; $("#shNOut").textContent = N; render(); });
    segInit("shA", 0, v => { scaleMode = v; render(); });
    $("#shSeed").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= residual stream at initialization ================= */
const Stream = (function () {
  const W = 64, B = 64;
  let N = 50, mode = 1, lam = 1, post = false, seed = 1;
  // mode 0: no normalization, He init · 1: BN in branch, gamma 1 · 2: BN, gamma 1/sqrt(N) · 3: BN, last gamma 0
  function compute() {
    const r = rng(seed * 7919 + 3);
    const he = Math.sqrt(2 / W);
    let x = new Float64Array(B * W); for (let i = 0; i < x.length; i++) x[i] = r();
    const gamma = mode === 2 ? 1 / Math.sqrt(N) : mode === 3 ? 0 : 1;
    const std = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
    const mm = (Wt, a) => { const o = new Float64Array(B * W); for (let p = 0; p < B; p++) for (let j = 0; j < W; j++) { let s = 0; const wo = j * W, ao = p * W; for (let i = 0; i < W; i++) s += Wt[wo + i] * a[ao + i]; o[ao + j] = s; } return o; };
    const mmT = (Wt, g) => { const o = new Float64Array(B * W); for (let p = 0; p < B; p++) { const go = p * W; for (let j = 0; j < W; j++) { const v = g[go + j]; if (v === 0) continue; const wo = j * W; for (let i = 0; i < W; i++) o[go + i] += Wt[wo + i] * v; } } return o; };
    // BN over the batch per channel; returns output and 1/sd (statistics treated as constants in the backward pass)
    const bn = (z) => { const inv = new Float64Array(W), o = new Float64Array(B * W); for (let j = 0; j < W; j++) { let m = 0; for (let p = 0; p < B; p++) m += z[p * W + j]; m /= B; let v = 0; for (let p = 0; p < B; p++) { const d = z[p * W + j] - m; v += d * d; } const iv = 1 / Math.sqrt(v / B + 1e-8); inv[j] = iv; for (let p = 0; p < B; p++) o[p * W + j] = (z[p * W + j] - m) * iv; } return { o, inv }; };
    const stds = [std(x)], cache = [];
    for (let l = 0; l < N; l++) {
      const W1 = new Float64Array(W * W), W2 = new Float64Array(W * W);
      for (let i = 0; i < W1.length; i++) { W1[i] = r() * he; W2[i] = r() * he; }
      let z1 = mm(W1, x), n1 = null;
      if (mode > 0) { n1 = bn(z1); z1 = n1.o; }
      const a1 = z1.map(v => v > 0 ? v : 0);
      let u = mm(W2, a1), n2 = null;
      if (mode > 0) { n2 = bn(u); u = n2.o.map(v => v * gamma); }
      const s = new Float64Array(B * W); for (let i = 0; i < s.length; i++) s[i] = lam * x[i] + u[i];
      const xn = post ? s.map(v => v > 0 ? v : 0) : s;
      cache.push({ W1, W2, n1, n2, a1, s });
      x = xn; stds.push(std(x));
    }
    // backward from a random top gradient
    let g = new Float64Array(B * W); for (let i = 0; i < g.length; i++) g[i] = r();
    const gn = [std(g)];
    for (let l = N - 1; l >= 0; l--) {
      const c = cache[l];
      const gs = post ? g.map((v, i) => c.s[i] > 0 ? v : 0) : g;
      let gu = gs;
      if (mode > 0) { gu = new Float64Array(B * W); for (let p = 0; p < B; p++) for (let j = 0; j < W; j++) gu[p * W + j] = gs[p * W + j] * gamma * c.n2.inv[j]; }
      let ga = mmT(c.W2, gu);
      for (let i = 0; i < ga.length; i++) if (c.a1[i] <= 0) ga[i] = 0;
      if (mode > 0) for (let p = 0; p < B; p++) for (let j = 0; j < W; j++) ga[p * W + j] *= c.n1.inv[j];
      const gx = mmT(c.W1, ga);
      g = new Float64Array(B * W); for (let i = 0; i < g.length; i++) g[i] = lam * gs[i] + gx[i];
      gn.unshift(std(g));
    }
    return { stds, gn };
  }
  function render() {
    const { stds, gn } = compute();
    const lg = (v) => Math.log10(Math.max(v, 1e-300));
    const sS = stds.map(lg), gR = gn.map(v => lg(v / gn[N]));
    const rng2 = (a, pad) => { const f = a.filter(isFinite); let lo = Math.min(...f), hi = Math.max(...f); lo = Math.floor(Math.min(lo, -1) - pad); hi = Math.ceil(Math.max(hi, 1) + pad); return [lo, hi]; };
    const [lo1, hi1] = rng2(sS, 0), [lo2, hi2] = rng2(gR, 0);
    const xt = [0, Math.round(N / 2), N];
    const st = (lo, hi) => Math.max(1, Math.ceil((hi - lo) / 6));
    logChart($("#svgStF"), { W: 340, H: 210, xMax: N, lo: lo1, hi: hi1, step: st(lo1, hi1), xTicks: xt, title: "forward: std of the residual stream", xLabel: "block", series: [{ pts: sS.map((v, l) => [l, v]), col: css("--accent") }] });
    logChart($("#svgStB"), { W: 340, H: 210, xMax: N, lo: lo2, hi: hi2, step: st(lo2, hi2), xTicks: xt, title: "backward: gradient size ÷ size at the top", xLabel: "block", series: [{ pts: gR.map((v, l) => [l, v]), col: css("--hot") }] });
    const fx = (v) => v >= 1e4 || v < 1e-3 ? v.toExponential(1) : v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v.toPrecision(2);
    const pred = mode === 1 && lam === 1 && !post ? ` · prediction √(1 + N) = ${Math.sqrt(1 + N).toFixed(2)}` : mode === 3 && lam === 1 ? " · exactly 1: every block is the identity" : "";
    $("#stRes").innerHTML = resHTML([
      [`Stream std after ${N} blocks`, fx(stds[N]), `started at ${stds[0].toFixed(2)}${pred}`],
      ["Gradient at block 0 ÷ at the top", fx(gn[0] / gn[N]) + "×", (lam !== 1 ? `direct path alone: λ^N = ${fx(Math.pow(lam, N))}` : "direct path alone: 1") + " · ideal: 1"]
    ]);
  }
  function init() {
    const n = $("#stN"), l = $("#stL");
    n.addEventListener("input", () => { N = +n.value; $("#stNOut").textContent = N; render(); });
    l.addEventListener("input", () => { lam = +l.value; $("#stLOut").textContent = lam.toFixed(2); render(); });
    segInit("stM", mode, v => { mode = v; render(); });
    $("#stPost").addEventListener("change", e => { post = e.target.checked; render(); });
    $("#stSeed").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= paths ================= */
const Paths = (function () {
  const lgam = (x) => { // Lanczos log-gamma
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y; return -tmp + Math.log(2.5066282746310005 * ser / x);
  };
  const lC = (n, k) => lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1);
  function render() {
    const n = +$("#paN").value, g = +$("#paG").value;
    $("#paNOut").textContent = n; $("#paGOut").textContent = g.toFixed(2);
    const cnt = [], con = [];
    for (let k = 0; k <= n; k++) { cnt.push(Math.exp(lC(n, k) - n * Math.LN2)); con.push(Math.exp(lC(n, k) + k * Math.log(g) - n * Math.log(1 + g))); }
    const svg = $("#svgPaths"); svg.innerHTML = "";
    const x0 = 46, x1 = 664, y0 = 16, y1 = 200, mx = Math.max(...cnt, ...con);
    const bw = (x1 - x0) / (n + 1), X = k => x0 + k * bw, Y = v => y1 - v / mx * (y1 - y0);
    cnt.forEach((v, k) => svgEl("rect", { x: X(k), y: Y(v), width: Math.max(1, bw * 0.48), height: y1 - Y(v), fill: css("--accent"), "fill-opacity": 0.75 }, svg));
    con.forEach((v, k) => svgEl("rect", { x: X(k) + bw * 0.5, y: Y(v), width: Math.max(1, bw * 0.48), height: y1 - Y(v), fill: css("--hot"), "fill-opacity": 0.8 }, svg));
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    const ticks = n <= 20 ? 5 : n <= 60 ? 10 : 20;
    for (let k = 0; k <= n; k += ticks) { const t = svgEl("text", { x: X(k) + bw / 2, y: y1 + 14, "text-anchor": "middle" }, svg); t.textContent = k; }
    const xl = svgEl("text", { x: x1, y: y1 + 30, "text-anchor": "end" }, svg); xl.textContent = "path length k (residual branches traversed)";
    [["share of paths", css("--accent")], ["share of gradient", css("--hot")]].forEach(([lab, c], k) => { svgEl("rect", { x: x0 + 8 + k * 150, y: y0, width: 12, height: 12, fill: c }, svg); const t = svgEl("text", { x: x0 + 26 + k * 150, y: y0 + 10 }, svg); t.textContent = lab; });
    let peak = 0; con.forEach((v, k) => { if (v > con[peak]) peak = k; });
    let cum = 0, lo = -1, hi = -1; con.forEach((v, k) => { cum += v; if (lo < 0 && cum >= 0.05) lo = k; if (hi < 0 && cum >= 0.95) hi = k; });
    $("#paInfo").innerHTML = `2<sup>${n}</sup> ≈ <b>${Math.pow(2, n).toExponential(1)}</b> paths · typical path length <b>${(n / 2).toFixed(1)}</b> ± ${(Math.sqrt(n) / 2).toFixed(1)} branches · gradient-weighted paths peak at <b>k = ${peak}</b> (formula n·g/(1+g) ≈ ${(n * g / (1 + g)).toFixed(1)}), 90% of the gradient from k = <b>${lo}–${hi}</b>`;
  }
  function init() { ["paN", "paG"].forEach(id => $("#" + id).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Degradation problem", "Deeper plain nets reach higher <i>training</i> error (plain-34 28.54% vs plain-18 27.94% top-1). With BN and He init, so not overfitting and not vanishing gradients: an optimization difficulty."],
  ["Residual block", "y = ReLU(x + F(x)). Identity means F = 0: easy to reach. Shortcut has no parameters, or a 1×1 projection where the shape changes."],
  ["Basic vs bottleneck", "Basic: two 3×3 (18C² weights). Bottleneck: 1×1 to C/4, 3×3, 1×1 back to C (17C²/16). At C = 256: 1.18 M vs 70 K weights."],
  ["ResNet layouts", "18 [2,2,2,2] and 34 [3,4,6,3] basic; 50 [3,4,6,3], 101 [3,4,23,3], 152 [3,8,36,3] bottleneck. Stem 7×7/2 + max pool; global average pool + one FC."],
  ["ResNet-50 in numbers", "25.6 M params. 3.8 G multiply-adds in v1 (stride on the first 1×1), 4.1 G in v1.5 (stride on the 3×3, about 0.5% better top-1). ResNet-152: 60 M, 11.3–11.5 G, still less than VGG-16's 15.5 G."],
  ["2015 results", "ILSVRC: 3.57% top-5 (ensemble), 1st in classification, detection and localization. COCO: VGG-16 → ResNet-101 in Faster R-CNN raised mAP@[.5,.95] from 21.2 to 27.2 (+28% relative)."],
  ["Shortcut options", "A: zero-pad new channels (no parameters). B: projections only where the shape changes (standard). C: projections everywhere. ResNet-34 top-1: A 25.03, B 24.52, C 24.19."],
  ["Gradient", "x_L = x_l + Σ F_i ⇒ ∂L/∂x_l = ∂L/∂x_L · (1 + ∂ΣF_i/∂x_l). The 1 carries the top gradient to every block, unchanged."],
  ["Identity mappings (2016)", "Shortcut scaled by λ ⇒ factor λ^(L−l). Pre-activation: BN-ReLU-conv inside the branch, nothing after the addition. ResNet-1001 on CIFAR-10: 7.61% → 4.92%."],
  ["Ensemble view", "2^n paths. Deleting one block barely hurts (except downsampling blocks). Gradient comes from paths 5–17 blocks long, 0.45% of all paths (110-layer CIFAR ResNet)."],
  ["Initialization tricks", "Zero-init the last BN γ in each branch: every block starts as the identity (Goyal et al. 2017). Fixup: no normalization, scaled branch init, 10,000 layers."],
  ["Training recipes", "Original: SGD, batch 256, lr 0.1 ÷10 on plateaus, wd 1e-4, momentum 0.9, no dropout: ≈ 76% top-1. ResNet strikes back (2021): same ResNet-50, 80.4%."]
];

/* ================= questions ================= */
const QS = [
  { id: "degr", type: "single", diff: 1,
    stem: "<p>What is the degradation problem that motivated ResNet?</p>",
    options: [
      ["Deeper networks overfit more.", "Overfitting shows up as low training error and high test error. Deeper plain networks had higher <i>training</i> error too, which overfitting cannot explain."],
      ["Deeper plain networks reach higher training error than shallower ones, even though they could represent the shallow network's solution.", "Correct. Copying the shallow network and making the extra layers identities would give the same error, so the optimizer is failing to find a solution that exists."],
      ["Image quality degrades as features pass through deeper layers.", "Not what the term means. Features are not images and nobody measured their 'quality'."],
      ["Accuracy degrades when the input resolution drops.", "Unrelated: resolution was fixed at 224×224 in these experiments."]
    ], correct: [1],
    explain: "<p>ImageNet top-1, 10-crop: plain-18 27.94%, plain-34 28.54%. With shortcuts and the same layers, 34 layers gave 25.03%.</p>" },
  { id: "layers", type: "numeric", diff: 1,
    stem: "<p>A ResNet has bottleneck blocks with stage depths [3, 4, 6, 3]. Count each block's convolutions, the stem convolution and the final dense layer (not the projection shortcuts). How many weight layers is that?</p>",
    answer: 50, tol: 0, unit: "layers",
    mistakes: { 34: "That would be basic blocks with 2 convolutions each. Bottlenecks have 3.", 48: "Add the stem convolution and the final dense layer: 48 + 2.", 16: "That is the number of blocks; each has 3 convolutions.", 54: "The projection shortcuts are not counted in the name: there are 4 of them, one per stage." },
    explain: "<p>16 blocks × 3 + 2 = 50: ResNet-50. The same stage depths with basic blocks give 16 × 2 + 2 = 34.</p>" },
  { id: "paths", type: "numeric", diff: 1,
    stem: "<p>In the unraveled view, how many distinct input-to-output paths does a network of 10 residual blocks have?</p>",
    answer: 1024, tol: 0, unit: "paths",
    mistakes: { 20: "Each block doubles the number of paths, so they multiply: 2¹⁰, not 2 · 10.", 11: "That counts the possible path lengths (0 to 10), not the paths.", 100: "10² counts something else. Each block is a binary choice: 2¹⁰." },
    explain: "<p>Each block can be passed through (branch) or skipped (shortcut): 2 choices, 10 times, 2¹⁰ = 1024 paths.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["LSTM: additive cell-state updates", "Highway networks: gated shortcuts", "ResNet: identity shortcuts, 152 layers", "Identity Mappings: pre-activation, 1001 layers", "Transformer: residual connections around every sublayer"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>1997 → May 2015 → December 2015 → March 2016 → 2017.</p>" },
  { id: "notvan", type: "single", diff: 2,
    stem: "<p>Why did He et al. argue that the degradation problem was <i>not</i> caused by vanishing gradients?</p>",
    options: [
      ["Their plain networks used BatchNorm, and they checked that forward signals and backward gradients had healthy magnitudes.", "Correct. They called it an optimization difficulty and conjectured that deep plain nets may have exponentially low convergence rates."],
      ["They used sigmoid activations, which cannot have vanishing gradients.", "They used ReLU. Sigmoids are the classic cause of vanishing gradients (lesson 3.3)."],
      ["Their plain networks reached zero training error.", "The opposite: plain-34 had higher training error than plain-18. That is the problem being explained."],
      ["Vanishing gradients only happen in recurrent networks.", "False. Vanishing gradients were a known problem in deep feedforward networks too, which is why He initialization and BN were developed."]
    ], correct: [0],
    explain: "<p>A common wrong interview answer is that ResNets 'solve vanishing gradients'. Later theory even showed that BatchNorm makes gradients <i>grow</i> toward the input in deep plain networks (Yang et al., 2019).</p>" },
  { id: "bneck", type: "numeric", diff: 2,
    stem: "<p>A bottleneck block at 256 channels has a 1×1 conv 256→64, a 3×3 conv 64→64 and a 1×1 conv 64→256. How many convolution weights does it have (no biases, no BN)?</p>",
    answer: 69632, tol: 0, unit: "weights",
    mistakes: { 1179648: "That is a basic block with two 3×3 convolutions at 256 channels, the alternative being compared.", 53248: "You counted only one of the two 1×1 convolutions: add another 16,384.", 36864: "That is only the 3×3 convolution; add the two 1×1 convolutions (16,384 each).", 32768: "That is the two 1×1 convolutions only; add the 3×3 (9 · 64 · 64 = 36,864)." },
    explain: "<p>256·64 + 9·64·64 + 64·256 = 16,384 + 36,864 + 16,384 = 69,632. Two 3×3 convolutions at 256 channels have 1,179,648, about 17× more.</p>" },
  { id: "lam", type: "numeric", diff: 2,
    stem: "<p>Suppose every shortcut scales its input by λ = 0.9 instead of 1. By what factor is the direct gradient term multiplied across 50 blocks? Give four decimal places.</p>",
    answer: 0.0052, tol: 0.0002, unit: "×",
    mistakes: { 0.9: "The factor applies once per block, so it compounds: 0.9⁵⁰.", 45: "Multiply, don't add: 0.9 · 0.9 · … fifty times.", 0.05: "That would be a linear decrease. The decrease is exponential: 0.9⁵⁰ ≈ 0.005." },
    explain: "<p>0.9⁵⁰ ≈ 0.0052, and 0.9¹⁰⁰ ≈ 2.7·10⁻⁵. Only λ = 1 keeps the direct path intact at any depth (Identity Mappings, 2016).</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This block works in stage 1 but crashes at the first block of stage 2, which uses stride 2 and 64 → 128 channels. Why?</p><pre><code>class Block(nn.Module):\n    def __init__(self, cin, cout, stride):\n        super().__init__()\n        self.c1 = nn.Conv2d(cin, cout, 3, stride, 1, bias=False)\n        self.b1 = nn.BatchNorm2d(cout)\n        self.c2 = nn.Conv2d(cout, cout, 3, 1, 1, bias=False)\n        self.b2 = nn.BatchNorm2d(cout)\n    def forward(self, x):\n        out = F.relu(self.b1(self.c1(x)))\n        out = self.b2(self.c2(out))\n        return F.relu(out + x)</code></pre>",
    options: [
      ["The second convolution needs stride 2 as well.", "Then the branch would downsample twice, to a quarter of the size, and the shapes would still not match x."],
      ["The shortcut adds x unchanged: x has 64 channels at full resolution, out has 128 channels at half resolution. Where the shape changes, the shortcut needs a projection (strided 1×1 conv + BN) or zero-padding with subsampling.", "Correct. torchvision passes a <code>downsample</code> module to the first block of each stage for exactly this."],
      ["ReLU must not be applied after the addition.", "The original ResNet does apply it. Pre-activation removes it for better gradient flow, but it does not cause a crash."],
      ["BatchNorm cannot follow a strided convolution.", "It can and does in every ResNet stage."]
    ], correct: [1],
    explain: "<p>Inside a stage the shapes match and the identity works. At a stage boundary (stride 2, channels doubled) the addition needs both tensors to have the same shape.</p>" },
  { id: "lesion", type: "single", diff: 2,
    stem: "<p>Veit et al. deleted single residual blocks from a trained 110-layer ResNet at test time. What did they find?</p>",
    options: [
      ["Accuracy collapsed to chance, as it does when a layer is deleted from VGG.", "That is what happened to VGG. The ResNet was robust."],
      ["Deleting most single blocks had no noticeable effect, except the downsampling blocks; error rose smoothly as more blocks were deleted, like an ensemble losing members.", "Correct. With 10 of 54 blocks deleted, error was still around 0.2."],
      ["Accuracy improved, showing the blocks were harmful.", "Not on average. Some deletions changed error by tiny amounts in either direction, but deleting blocks does not help."],
      ["The network could not run, because the shapes no longer matched.", "Inside a stage, a block maps a tensor to one of the same shape, so removing it leaves valid shapes. Only downsampling blocks change shape (and the shortcut there still runs)."]
    ], correct: [1],
    explain: "<p>Evidence for the view of ResNets as collections of many paths that do not strongly depend on each other.</p>" },
  { id: "preact", type: "single", diff: 2,
    stem: "<p>Which is the order of operations in a <b>pre-activation</b> residual unit, from its input x to its output?</p>",
    options: [
      ["conv → BN → ReLU → conv → BN → add x → ReLU", "That is the original (post-activation) unit from 2015. The ReLU after the addition is exactly what pre-activation removes."],
      ["BN → ReLU → conv → BN → ReLU → conv → add x, with nothing after the addition", "Correct. The shortcut path from any unit to any later unit is then a pure sum."],
      ["conv → BN → add x → ReLU → conv", "Not a residual unit: the addition sits in the middle of the branch, so the second convolution is on the shortcut path."],
      ["add x → BN → ReLU → conv → BN → ReLU → conv", "This puts BN and the convolutions on the shortcut path, so it is no longer an identity. In the paper, 'BN after addition' trained worse than the original unit."]
    ], correct: [1],
    explain: "<p>Moving BN and ReLU into the branch, before the convolutions, makes \\(x_L = x_l + \\sum F_i\\) exact. Transformers' pre-norm (LayerNorm at the start of each branch) is the same idea.</p>" },
  { id: "gate", type: "single", diff: 3,
    stem: "<p>In the Identity Mappings paper, a 'shortcut-only gate' multiplies the shortcut by \\(1 - g(x)\\), where \\(g = \\sigma(Wx + b_g)\\). On ResNet-110 / CIFAR-10, initializing \\(b_g = 0\\) gave 12.86% error, \\(b_g = -6\\) gave 6.91%, and the plain identity gave 6.61%. What is the best explanation?</p>",
    options: [
      ["Gates add parameters, and more parameters always overfit.", "The gate adds very few parameters, and \\(b_g = -6\\) has exactly as many as \\(b_g = 0\\) yet is far better. The parameter count is not the difference."],
      ["With \\(b_g = 0\\) the gate starts near 0.5, so the shortcut is scaled by about 0.5 per unit and the direct path shrinks exponentially with depth. With \\(b_g = -6\\), \\(1 - g \\approx 0.998\\): the shortcut starts almost as an identity, and the result is close to the identity's.", "Correct. It is the λ analysis again: the closer the shortcut stays to 1, the better it trains."],
      ["A sigmoid gate causes vanishing gradients through its own derivative.", "The gate's derivative matters little here. What matters is the value it multiplies the shortcut by: about 0.5 versus about 1."],
      ["\\(b_g = -6\\) closes the gate, turning the network into a plain network.", "Backwards: \\(g = \\sigma(-6) \\approx 0.0025\\), so \\(1 - g \\approx 1\\) and the shortcut is almost fully open."]
    ], correct: [1],
    explain: "<p>Every shortcut variant that departs from the identity (scaling, gating, 1×1 convolutions, dropout) trained worse. Gates only work when they start almost fully open, that is, almost as an identity.</p>" },
  { id: "relupre", type: "code", diff: 3,
    stem: "<p>A colleague 'simplifies' the block by applying the ReLU to the branch before the addition, so the stream is never passed through a ReLU. In the Identity Mappings paper this variant was worse than the original (7.84% vs 6.61% on ResNet-110). Why?</p><pre><code>def forward(self, x):\n    out = F.relu(self.b1(self.c1(x)))\n    out = F.relu(self.b2(self.c2(out)))   # ReLU moved here\n    return x + out</code></pre>",
    options: [
      ["The branch output is now always ≥ 0, so every block can only add to the stream, never subtract. A residual should be able to correct the stream in both directions.", "Correct. The paper's own explanation: the residual function becomes non-negative, which limits what it can represent."],
      ["Two ReLUs in a row cause vanishing gradients.", "There are not two ReLUs in a row: a convolution and a BN sit between them. And ReLU's gradient is 1 where it is active."],
      ["The addition now overflows in float16.", "The magnitudes are no larger than in the original block. Precision is not the problem."],
      ["It is equivalent to the original block, so the difference is noise.", "It is not equivalent: in the original, the ReLU acts on the sum x + F(x), so negative values of F can reduce the output."]
    ], correct: [0],
    explain: "<p>The fix that does work is to move both BN and ReLU <i>before</i> the convolutions (full pre-activation): 6.37% on ResNet-110 and 5.46% on ResNet-164.</p>" },
  { id: "var", type: "numeric", diff: 3,
    stem: "<p>At initialization, a pre-activation stack has input variance 1. Each branch ends in BN with γ = 1, so it outputs variance 1, uncorrelated with its input. What is the standard deviation of the stream after 48 blocks? One decimal place.</p>",
    answer: 7.0, tol: 0.05, unit: "",
    mistakes: { 49: "That is the variance (1 + 48). The question asks for the standard deviation: √49.", 48: "Variances add, starting from the input's 1: 1 + 48 = 49, so the standard deviation is 7.", 1: "That would be true if the last γ were zero (every block the identity), not with γ = 1.", 2: "Doubling per block would give 2⁴⁸. Uncorrelated variances add: 1 + 48." },
    explain: "<p>Var(x + F) = Var(x) + Var(F) for uncorrelated terms, so the variance grows by 1 per block: 1 + 48 = 49, standard deviation 7. The stream grows like √N. That is why the last block before the head needs a final BN, and why zero-γ or 1/√N scaling keeps the start of training calm.</p>" },
  { id: "deep", type: "multi", diff: 3,
    stem: "<p>On CIFAR-10 the 1202-layer ResNet (19.4 M parameters) reached under 0.1% training error but 7.93% test error, worse than the 110-layer network's 6.43% (1.7 M). Which conclusions are justified? Select all that apply.</p>",
    options: [
      ["Optimization succeeded at 1202 layers: the network fit the training set.", "True. Training error under 0.1% means the degradation problem is gone at this depth."],
      ["The degradation problem came back at 1202 layers.", "False. Degradation means high <i>training</i> error; here training error is tiny."],
      ["The gap is most likely overfitting: a much larger model on a small dataset without strong regularization.", "True. The authors suggested this and noted they used no dropout or maxout."],
      ["Depth beyond about 100 layers can never help.", "Too strong. Pre-activation ResNet-1001 (10.2 M parameters) reached 4.92% on CIFAR-10. With a better unit and the right capacity, depth helped."]
    ], correct: [0, 2],
    explain: "<p>Once shortcuts fix optimization, the usual trade-off returns: capacity has to be matched to the data and the regularization.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain why residual connections let much deeper networks train. Avoid the vague answer \"they fix vanishing gradients\".",
    model: `<p><b>The problem they fix.</b> Deeper plain networks, with BN and He initialization, reached higher <i>training</i> error than shallower ones: plain-34 28.5% vs plain-18 27.9% top-1. Adding identity layers to a trained shallow network gives a deeper one with the same error, so a good solution exists; SGD fails to find it. That is an optimization problem, not overfitting, and the authors checked that gradient norms were healthy.</p>
<p><b>Mechanisms:</b></p>
<ol>
<li><b>Identity is the default.</b> A block computes \\(x + F(x)\\). The identity is \\(F = 0\\), which weight decay and small weights reach naturally. A stack of ReLU layers has to coordinate all its weights to represent the identity. Each block only has to learn a correction, which is easy when the best mapping is close to the identity.</li>
<li><b>Direct gradient path.</b> Unrolled, \\(x_L = x_l + \\sum F_i\\), so \\(\\partial L/\\partial x_l = \\partial L/\\partial x_L (1 + \\partial \\sum F_i/\\partial x_l)\\). Every block receives the top gradient directly. Each block's Jacobian is \\(I + J_F\\), close to the identity, so products of them stay well-conditioned.</li>
<li><b>Structured gradients.</b> In deep plain networks the gradient with respect to the input decorrelates into white noise (shattered gradients); residual networks keep gradients at nearby inputs correlated, so gradient steps carry information.</li>
<li><b>Many short paths.</b> \\(2^n\\) paths of mostly moderate length; training effectively optimizes many shallower networks at once.</li>
</ol>
<p>Evidence: ResNet-34 25.0% vs plain-34 28.5%; 152 layers on ImageNet, more than 1,000 on CIFAR.</p>`,
    must: ["Describes the degradation problem as higher training error", "Identity is easy to represent (F = 0)", "Gradient decomposition with the identity term"],
    nice: ["Shattered gradients or the ensemble view", "Numbers from the paper"],
    senior: ["Explicitly separates it from vanishing gradients (BN was already present, gradient norms were checked)", "Mentions the near-identity Jacobian I + J_F"],
    flags: ["Only says 'fixes vanishing gradients'", "Claims ResNets work by preventing overfitting"],
    follow: ["Why must the shortcut be an identity rather than a learned layer?", "Why does the ensemble view predict robustness to deleting blocks?", "How do transformers use the same idea?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the gradient through a stack of pre-activation residual blocks. Then show what happens if every shortcut is scaled by a constant λ, and what that implies for gates and for the ReLU after the addition.",
    model: `<p><b>Identity shortcuts.</b> \\(x_{i+1} = x_i + F_i(x_i)\\). Unrolling from \\(l\\) to \\(L\\): \\(x_L = x_l + \\sum_{i=l}^{L-1} F_i(x_i)\\). Chain rule:</p>
\\[ \\frac{\\partial L}{\\partial x_l} = \\frac{\\partial L}{\\partial x_L}\\Big(1 + \\frac{\\partial}{\\partial x_l}\\sum_{i=l}^{L-1}F_i\\Big). \\]
<p>The term \\(\\partial L/\\partial x_L\\) arrives unchanged at any depth. To cancel it, the second term would have to equal exactly −1 for every example in the batch, which is very unlikely. Equivalently, each block's Jacobian is \\(I + J_{F_i}\\).</p>
<p><b>Scaled shortcuts.</b> \\(x_{i+1} = \\lambda x_i + F_i(x_i)\\) gives</p>
\\[ x_L = \\lambda^{L-l} x_l + \\sum_{i=l}^{L-1}\\lambda^{L-1-i}F_i(x_i), \\]
<p>so the direct gradient becomes \\(\\lambda^{L-l}\\,\\partial L/\\partial x_L\\). For \\(\\lambda \\lt 1\\) it vanishes exponentially (0.9¹⁰⁰ ≈ 3·10⁻⁵); for \\(\\lambda > 1\\) it explodes (1.1¹⁰⁰ ≈ 1.4·10⁴). The gradient then has to flow through the branches, as in a plain network.</p>
<p><b>Consequences.</b> A gate \\(1 - g(x)\\) acts like a data-dependent \\(\\lambda\\); it only trains well when initialized almost open (\\(b_g = -6\\): 6.91% vs \\(b_g = 0\\): 12.86% on ResNet-110). A ReLU after the addition makes the shortcut path nonlinear, so the clean sum no longer holds exactly; that is why pre-activation (no ReLU after the addition) trains a 1001-layer network well (4.92% vs 7.61% on CIFAR-10).</p>`,
    must: ["Unrolled form x_L = x_l + ΣF", "Gradient with the additive 1 term", "λ^(L−l) factor for scaled shortcuts"],
    nice: ["Numbers for λ ≠ 1", "Link to gates and pre-activation"],
    senior: ["Jacobian I + J_F view", "Why exact cancellation is unlikely"],
    flags: ["Multiplies Jacobians for the residual case as if it were plain", "Ignores the ReLU after the addition"],
    follow: ["What about a learnable gate (highway network)?", "How does BN on the shortcut path change things?", "Where does λ ≠ 1 appear in practice (for example layer scale)?"] },
  { id: "prepost", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare original (post-activation) and pre-activation residual blocks, and residual connections with highway networks' gated shortcuts. Which would you use today and why?",
    model: `<p><b>Post-activation (2015):</b> \\(y = \\text{ReLU}(x + \\text{BN}(\\text{conv}(\\text{ReLU}(\\text{BN}(\\text{conv}(x))))))\\). The ReLU after the addition makes the shortcut path nonlinear: across many blocks the stream passes through many ReLUs, so the clean gradient path is only approximate. It works very well up to about 150 layers, and standard torchvision ResNets use it.</p>
<p><b>Pre-activation (2016):</b> branch = BN → ReLU → conv → BN → ReLU → conv; \\(y = x + \\text{branch}(x)\\). The shortcut path is an exact identity from input to output. BN also normalizes the input of every weight layer, which regularized: slightly higher training loss, lower test error. It is better at extreme depth (ResNet-1001 on CIFAR-10 4.92% vs 7.61%; ResNet-200 on ImageNet 20.7% vs 21.8% top-1) and is the template for transformer pre-norm. It needs a final BN-ReLU before the head, because the stream itself is never normalized.</p>
<p><b>Highway networks:</b> \\(y = T(x)\\,H(x) + (1 - T(x))\\,x\\) with a learned sigmoid gate \\(T\\). The gate can close the shortcut, which in the λ analysis behaves like λ &lt; 1. They add parameters and did not show accuracy gains beyond about 100 layers. ResNet's ungated identity is simpler and always open.</p>
<p><b>Today:</b> for CNNs, ResNet-style blocks: post-activation when you want standard pretrained weights, pre-activation or ConvNeXt-style 'normalization inside the branch' for new designs, with zero-init of the last γ or layer scale. For transformers, pre-norm residual streams. Gated shortcuts are rare, though gating survives inside branches (squeeze-and-excitation in lesson 3.7, gated MLPs).</p>`,
    must: ["Correct order of operations for both block types", "Pre-activation keeps the shortcut an exact identity", "Highway gate as a learned shortcut that can close"],
    nice: ["Extreme-depth results", "Connection to transformer pre-norm"],
    senior: ["Practical choice (pretrained weights, zero-init or layer scale)", "Gate as λ < 1 in the propagation analysis"],
    flags: ["Says gates are strictly better because they are more flexible", "Puts BN on the shortcut path"],
    follow: ["What is 'layer scale' in CaiT and ConvNeXt?", "Why do pre-norm transformers need a final LayerNorm?", "Is post-norm ever preferred?"] },
  { id: "bigbatch", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You scale ResNet-50 training from 256 to 8,192 images per batch. With the learning rate scaled linearly to 3.2, the loss spikes and the final accuracy is clearly worse than the 256 baseline. What do you do?",
    model: `<p>This is the setting of Goyal et al. (2017), "ImageNet in 1 hour". The linear scaling rule (\\(\\eta = 0.1 \\times B/256\\), so 3.2 at 8,192) is right after the first few epochs, but at the start the network changes quickly and the large step is unstable. Without warmup they got 24.84% top-1 error at 8k, against 23.60% for the 256 baseline.</p>
<p><b>Fixes:</b></p>
<ol>
<li><b>Gradual warmup:</b> ramp the learning rate linearly from 0.1 to 3.2 over the first 5 epochs. In the paper this gave 23.74%, matching the baseline. (Constant warmup at 0.1 for 5 epochs was worse: 25.88%.)</li>
<li><b>Zero-init the last BN γ in each residual block,</b> so every block starts as the identity and the network effectively starts shallow.</li>
<li><b>BN statistics per worker:</b> keep the per-GPU batch for BN at a sensible size (32 in the paper).</li>
<li><b>Implementation details:</b> divide each worker's loss by the <i>total</i> batch size, not the per-worker size; apply momentum correction when the learning rate changes; do not confuse scaling the loss with scaling the learning rate, because weight decay then behaves differently. No weight decay on γ and β.</li>
<li>Beyond about 8k, accuracy degraded even with these fixes; layer-wise adaptive methods (LARS, LAMB) keep each layer's update-to-weight ratio bounded.</li>
</ol>
<p><b>Diagnose:</b> log per-layer weight norms, gradient norms and the update-to-weight ratio in the first hundred steps. A spike that starts in a few layers points to those layers' effective learning rate. Compare the 8k curve with the 256 curve per epoch, not per step.</p>`,
    must: ["Learning-rate warmup", "Zero-init of the residual γ or an equivalent", "At least one implementation check (BN batch per GPU, loss normalization, weight decay)"],
    nice: ["States the linear scaling rule", "LARS or LAMB for larger batches"],
    senior: ["Monitors update-to-weight ratios per layer", "Compares curves per epoch against the baseline"],
    flags: ["Simply lowers the learning rate back to 0.1", "Blames the dataset"],
    follow: ["Why does warmup help mechanistically?", "How does SyncBN change this setup?", "What generalization differences appear at very large batch sizes?"] },
  { id: "ensemble", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Veit et al. (2016) claim residual networks 'behave like ensembles of relatively shallow networks'. Summarize the evidence, then say where the analogy with a real ensemble breaks down.",
    model: `<p><b>The claim.</b> Expanding \\((I + F_n)\\circ\\dots\\circ(I + F_1)\\) gives \\(2^n\\) paths, one for each subset of branches taken. The output is a sum over these paths, like an ensemble's sum over members.</p>
<p><b>Evidence (110-layer CIFAR-10 ResNet, 54 blocks):</b></p>
<ul>
<li><b>Lesions.</b> Deleting any single block at test time barely changed error, except for the downsampling blocks; deleting a layer from VGG dropped it to chance. Deleting several blocks raised error smoothly: with 10 of 54 deleted, error was still around 0.2; with 20 it dropped severely.</li>
<li><b>Reordering</b> blocks raised error smoothly with the amount of shuffling.</li>
<li><b>Short effective paths.</b> Gradient magnitude falls roughly exponentially with path length, so almost all gradient during training came from paths 5–17 blocks long, only 0.45% of all paths. Training only such paths (23 random blocks per batch) gave 5.96% error, against 6.10% for the full model.</li>
</ul>
<p><b>Where the analogy breaks.</b> (1) Paths share weights, so they are not independently trained members; their errors are strongly correlated. (2) Paths are not added with independent inputs: each block sees the sum of all earlier paths, so the members interact. (3) Lesions at downsampling blocks hurt, because they change the representation every later block expects. (4) It describes the network at a fixed point; it does not by itself explain why the deep network reaches lower training error than its shallow paths would alone.</p>
<p><b>Why it matters in practice:</b> it explains why stochastic depth and dropping blocks work, why ResNets degrade gracefully, and why extreme depth adds little: the gradient comes from moderate-length paths anyway, so wider, shallower networks (Wide ResNet, lesson 3.6) can match very deep ones.</p>`,
    must: ["2^n paths from the unraveled view", "Lesion results: single deletions barely hurt, smooth degradation", "Short effective paths carry the gradient"],
    nice: ["Numbers (5–17 blocks, 0.45%, 5.96% vs 6.10%)", "Downsampling blocks as the exception"],
    senior: ["Explains where the ensemble analogy fails (shared weights, interaction)", "Connects to stochastic depth and Wide ResNets"],
    flags: ["Claims ResNets are literally independent ensembles", "Says long paths carry most of the gradient"],
    follow: ["What does stochastic depth do, in this view?", "Would a transformer show the same lesion behavior?", "How would you test whether two paths are redundant?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l05",
  setup() {
    Degr.init(); Arch.init(); Shat.init(); Stream.init(); Paths.init();
    Course.onTheme(() => { Degr.render(); Arch.render(); Shat.render(); Stream.render(); Paths.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
