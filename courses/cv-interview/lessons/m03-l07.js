/* Lesson 3.7 · Channel and spatial attention */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const sig = (x) => 1 / (1 + Math.exp(-x));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= SE toy feature map ================= */
const SE = (function () {
  const N = 64, NAMES = ["horizontal edges", "vertical edges", "blobs", "diagonal edges"], SHORT = ["horiz. edges", "vert. edges", "blobs", "diag. edges"];
  const TINT_VARS = ["--accent", "--hot", "--good", "--bad"];
  let img = 3, imgs = null, maps = null, norms = null;
  function makeImages() {
    const mk = (f) => { const a = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = f(x, y); return a; };
    const hs = (x, y) => (Math.floor(y / 4) % 2 ? 0.9 : 0.15);
    const vs = (x, y) => (Math.floor(x / 4) % 2 ? 0.9 : 0.15);
    const dots = (x, y) => { const dx = ((x + 5) % 10) - 5, dy = ((y + 5) % 10) - 5; return dx * dx + dy * dy <= 5 ? 0.9 : 0.15; };
    const mixed = (x, y) => x < 32 ? hs(x, y) : (y >= 32 ? dots(x, y) : 0.5);
    const blob = (x, y) => { const dx = x - 44, dy = y - 20; return 0.15 + 0.75 * Math.exp(-(dx * dx + dy * dy) / 4); };
    return [mk(hs), mk(vs), mk(dots), mk(mixed), mk(blob)];
  }
  function conv(a, k, sz) {
    const o = new Float32Array(N * N), h = Math.floor(sz / 2);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let s = 0;
      for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) { const yy = Math.min(N - 1, Math.max(0, y + j)), xx = Math.min(N - 1, Math.max(0, x + i)); s += k[(j + h) * sz + (i + h)] * a[yy * N + xx]; }
      o[y * N + x] = s;
    }
    return o;
  }
  const SY = [-1, -2, -1, 0, 0, 0, 1, 2, 1], SX = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const DOG = (() => { const k = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const r2 = i * i + j * j; k.push(Math.exp(-r2 / 1.2) - 0.45 * Math.exp(-r2 / 5)); } const m = k.reduce((a, v) => a + v, 0) / 25; return k.map(v => v - m); })();
  const DG = [2, 1, 0, 1, 0, -1, 0, -1, -2];
  const features = (a) => [conv(a, SY, 3).map(Math.abs), conv(a, SX, 3).map(Math.abs), conv(a, DOG, 5).map(v => Math.max(0, v)), conv(a, DG, 3).map(Math.abs)];
  function prepare() {
    imgs = makeImages();
    maps = imgs.map(features);
    norms = [0, 1, 2, 3].map(c => Math.max(...maps.map(m => Math.max(...m[c]))) || 1);
  }
  function paint(cv, arr, tint, bg) {
    const g = cv.getContext("2d"), d = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, arr[i])); const o = 4 * i; for (let k = 0; k < 3; k++) d.data[o + k] = tint[k] * v + bg[k] * (1 - v); d.data[o + 3] = 255; }
    g.putImageData(d, 0, 0);
  }
  function render() {
    if (!maps) prepare();
    const a = +$("#seA").value; $("#seAOut").textContent = a.toFixed(1);
    const useMax = $("#seMax").checked, sp = $("#seSp").checked;
    const bg = rgbOf("--sunk"), ink = rgbOf("--ink"), tints = TINT_VARS.map(rgbOf);
    const F = maps[img].map((m, c) => m.map(v => v / norms[c]));
    paint($("#seInput"), imgs[img], ink, bg);
    const z = F.map(m => useMax ? Math.max(...m) : m.reduce((s, v) => s + v, 0) / m.length);
    const mu = z.reduce((s, v) => s + v, 0) / 4, sd = Math.sqrt(z.reduce((s, v) => s + (v - mu) ** 2, 0) / 4) + 1e-6;
    const gates = z.map(v => sig(a * (v - mu) / sd));
    const G = F.map((m, c) => m.map(v => v * gates[c]));
    let smap = null;
    if (sp) {
      const comb = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) { let s = 0, mx = 0; for (let c = 0; c < 4; c++) { s += G[c][i]; mx = Math.max(mx, G[c][i]); } comb[i] = 0.5 * (s / 4 + mx); }
      const bl = new Float32Array(N * N), h = 3;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, n = 0; for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) { const yy = y + j, xx = x + i; if (yy >= 0 && yy < N && xx >= 0 && xx < N) { s += comb[yy * N + xx]; n++; } } bl[y * N + x] = s / n; }
      const m2 = bl.reduce((s, v) => s + v, 0) / bl.length, s2 = Math.sqrt(bl.reduce((s, v) => s + (v - m2) ** 2, 0) / bl.length) + 1e-6;
      smap = bl.map(v => sig(3 * (v - m2) / s2));
      for (let c = 0; c < 4; c++) for (let i = 0; i < N * N; i++) G[c][i] *= smap[i];
    }
    for (let c = 0; c < 4; c++) { paint($("#seB" + c), F[c], tints[c], bg); paint($("#seG" + c), G[c], tints[c], bg); }
    const scv = $("#seSpMap");
    if (sp) paint(scv, smap, ink, bg); else { const g = scv.getContext("2d"); g.fillStyle = css("--sunk"); g.fillRect(0, 0, N, N); }
    $("#seSpCap").textContent = sp ? "spatial gate" : "spatial gate (off)";
    const svg = $("#svgSe"); svg.innerHTML = "";
    const x0 = 8, colw = 98, y1 = 116, hmax = 76, zmax = Math.max(...z, 1e-6);
    for (let c = 0; c < 4; c++) {
      const x = x0 + c * colw;
      txt(svg, { x: x + 46, y: 140, "text-anchor": "middle" }, SHORT[c]);
      svgEl("rect", { x: x + 8, y: y1 - z[c] / zmax * hmax, width: 36, height: z[c] / zmax * hmax, rx: 3, fill: css("--muted"), "fill-opacity": 0.7 }, svg);
      svgEl("rect", { x: x + 48, y: y1 - gates[c] * hmax, width: 36, height: gates[c] * hmax, rx: 3, fill: css(TINT_VARS[c]) }, svg);
      txt(svg, { x: x + 26, y: y1 - z[c] / zmax * hmax - 4, "text-anchor": "middle" }, z[c].toFixed(2));
      txt(svg, { x: x + 66, y: y1 - gates[c] * hmax - 4, "text-anchor": "middle", class: "ks-t" }, gates[c].toFixed(2));
    }
    svgEl("line", { x1: x0, y1, x2: x0 + 4 * colw - 6, y2: y1, stroke: css("--line") }, svg);
    [["squeeze z (" + (useMax ? "max" : "mean") + ")", css("--muted")], ["gate s", css("--ink")]].forEach(([l, col], k) => { svgEl("rect", { x: 8 + k * 200, y: 2, width: 12, height: 12, fill: col, "fill-opacity": k ? 0.35 : 0.7 }, svg); txt(svg, { x: 26 + k * 200, y: 12 }, l); });
    const top = gates.indexOf(Math.max(...gates)), low = gates.indexOf(Math.min(...gates));
    $("#seInfo").innerHTML = `most open gate for this image: <b>${NAMES[top]}</b> (${gates[top].toFixed(2)}) · most closed: <b>${NAMES[low]}</b> (${gates[low].toFixed(2)})` + (a === 0 ? " · sharpness 0: every gate is 0.5, no recalibration" : "") + " · same filters, different gates for each image";
  }
  function init() {
    $("#seMaps").innerHTML = NAMES.map((n, c) => `<figure><figcaption class="figcap">${SHORT[c]}</figcaption><canvas id="seB${c}" width="64" height="64" aria-label="${n} before gating"></canvas><canvas id="seG${c}" width="64" height="64" aria-label="${n} after gating"></canvas></figure>`).join("") +
      `<figure><figcaption class="figcap" id="seSpCap">spatial gate</figcaption><canvas id="seSpMap" width="64" height="64" aria-label="Spatial gate"></canvas><span class="figcap se-rowlab">top: before · bottom: after</span></figure>`;
    segInit("seImg", img, v => { img = v; render(); });
    $("#seA").addEventListener("input", render);
    ["seMax", "seSp"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render };
})();

/* ================= context-switch lab: plain head vs SE, trained live ================= */
const Lab = (function () {
  const P = 8, CI = 3, NOISE = 0.3, STEPS = 2000, BS = 32, LR = 0.02, EVAL = 25, NTEST = 1000;
  let seed = 1, nets = [], test = [], tu = null, tg = null, s = 0, raf = 0, running = false;

  function sample(u, g) {
    const X = new Float64Array(P * CI);
    for (let p = 0; p < P; p++) { X[p * CI + 1] = NOISE * g(); X[p * CI + 2] = NOISE * g(); }
    const sceneA = u() < 0.5, mp = Math.floor(u() * P);
    let ep; do { ep = Math.floor(u() * P); } while (ep === mp);
    let dp; do { dp = Math.floor(u() * P); } while (dp === mp || dp === ep);
    X[mp * CI] = sceneA ? 1 : -1;
    const y = u() < 0.5 ? 1 : 0, sg = y ? 1 : -1, d = u() < 0.5 ? 1 : -1;
    if (sceneA) { X[ep * CI + 1] += sg; X[dp * CI + 2] += d; } else { X[ep * CI + 2] += sg; X[dp * CI + 1] += d; }
    return { X, y, sceneA, agree: sg === d };
  }
  function makeNet(H, se, R, sd) {
    const g = gauss(rngU(sd)), m = (n, k) => Float64Array.from({ length: n }, () => g() * k);
    const net = { H, se, R, W1: m(H * CI, Math.sqrt(2 / CI)), b1: new Float64Array(H), wo: m(H, Math.sqrt(1 / H)), bo: new Float64Array(1) };
    if (se) { net.A = m(R * H, Math.sqrt(2 / H)); net.a = new Float64Array(R); net.B = m(H * R, Math.sqrt(1 / R)); net.bb = new Float64Array(H); }
    net.keys = Object.keys(net).filter(k => net[k] instanceof Float64Array);
    net.nParams = net.keys.reduce((t, k) => t + net[k].length, 0);
    net.m = net.keys.map(k => new Float64Array(net[k].length)); net.v = net.keys.map(k => new Float64Array(net[k].length)); net.t = 0;
    net.acc = [];
    return net;
  }
  function fwd(net, X) {
    const H = net.H, a = new Float64Array(P * H), z = new Float64Array(H);
    for (let p = 0; p < P; p++) for (let c = 0; c < H; c++) { let v = net.b1[c]; for (let i = 0; i < CI; i++) v += net.W1[c * CI + i] * X[p * CI + i]; a[p * H + c] = v; if (v > 0) z[c] += v / P; }
    let u = null, gt = null;
    if (net.se) {
      u = new Float64Array(net.R);
      for (let k = 0; k < net.R; k++) { let v = net.a[k]; for (let c = 0; c < H; c++) v += net.A[k * H + c] * z[c]; u[k] = v > 0 ? v : 0; }
      gt = new Float64Array(H);
      for (let c = 0; c < H; c++) { let v = net.bb[c]; for (let k = 0; k < net.R; k++) v += net.B[c * net.R + k] * u[k]; gt[c] = sig(v); }
    }
    let lo = net.bo[0]; for (let c = 0; c < H; c++) lo += net.wo[c] * (gt ? gt[c] : 1) * z[c];
    return { a, z, u, gt, lo };
  }
  function step(net, batch) {
    const G = {}; net.keys.forEach(k => G[k] = new Float64Array(net[k].length));
    const H = net.H, R = net.R;
    for (const { X, y } of batch) {
      const f = fwd(net, X), p = sig(f.lo), dl = (p - y) / batch.length;
      G.bo[0] += dl;
      const dz = new Float64Array(H);
      for (let c = 0; c < H; c++) { const gc = f.gt ? f.gt[c] : 1; G.wo[c] += dl * gc * f.z[c]; dz[c] += dl * net.wo[c] * gc; }
      if (net.se) {
        const du = new Float64Array(R);
        for (let c = 0; c < H; c++) { const d2 = dl * net.wo[c] * f.z[c] * f.gt[c] * (1 - f.gt[c]); G.bb[c] += d2; for (let k = 0; k < R; k++) { G.B[c * R + k] += d2 * f.u[k]; du[k] += d2 * net.B[c * R + k]; } }
        for (let k = 0; k < R; k++) { if (f.u[k] <= 0) continue; G.a[k] += du[k]; for (let c = 0; c < H; c++) { G.A[k * H + c] += du[k] * f.z[c]; dz[c] += du[k] * net.A[k * H + c]; } }
      }
      for (let q = 0; q < P; q++) for (let c = 0; c < H; c++) { if (f.a[q * H + c] <= 0) continue; const d = dz[c] / P; G.b1[c] += d; for (let i = 0; i < CI; i++) G.W1[c * CI + i] += d * X[q * CI + i]; }
    }
    net.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
    net.keys.forEach((k, i) => { const w = net[k], g = G[k], m = net.m[i], v = net.v[i]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= LR * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
  }
  const accOf = (net, subset) => { let ok = 0, n = 0; for (const e of test) { if (subset && !subset(e)) continue; n++; if ((fwd(net, e.X).lo > 0 ? 1 : 0) === e.y) ok++; } return n ? ok / n : NaN; };

  function reset() {
    stop();
    const du = rngU(seed * 7 + 3), dg = gauss(rngU(seed * 11 + 5));
    test = []; for (let i = 0; i < NTEST; i++) test.push(sample(du, dg));
    tu = rngU(seed * 5 + 9); tg = gauss(rngU(seed * 19 + 4));
    nets = [makeNet(24, false, 0, seed * 13 + 1), makeNet(8, true, 4, seed * 17 + 2)];
    nets.forEach(n => n.acc.push([0, accOf(n)]));
    s = 0; render();
  }
  function frame() {
    const t0 = performance.now();
    while (s < STEPS && performance.now() - t0 < 14) {
      const batch = []; for (let i = 0; i < BS; i++) batch.push(sample(tu, tg));
      nets.forEach(n => step(n, batch));
      s++;
      if (s % EVAL === 0) nets.forEach(n => n.acc.push([s, accOf(n)]));
    }
    render();
    if (s < STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#slRun").textContent = "Train again"; }
  }
  function run() { if (s >= STEPS) reset(); running = true; $("#slRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#slRun"); if (b) b.textContent = "Train"; }

  function render() {
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), gA_col = css("--good"), gB_col = css("--muted");
    /* accuracy chart */
    let svg = $("#svgSlAcc"); svg.innerHTML = "";
    const x0 = 40, x1 = 340, y0 = 24, y1 = 200, lo = 0.4, hi = 1;
    const X = (v) => x0 + v / STEPS * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "test accuracy");
    [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    svgEl("line", { x1: x0, y1: Y(0.875), x2: x1, y2: Y(0.875), stroke: mut, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: Y(0.875) + 13, "text-anchor": "end", class: "rs-n" }, "87.5%: best any additive head can do");
    [0, 500, 1000, 1500, 2000].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1 + 14, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "training steps");
    nets.forEach((n, i) => { let d = ""; n.acc.forEach((p, k) => { d += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: i ? acc : hot, "stroke-width": 2, "stroke-linejoin": "round" }, svg); });
    /* gate chart */
    svg = $("#svgSlGate"); svg.innerHTML = "";
    const se = nets[1], H = se.H;
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "SE gates by scene" + (s ? "" : " (before training)"));
    const gA = new Float64Array(H), gB = new Float64Array(H); let nA = 0, nB = 0;
    for (const e of test.slice(0, 400)) { const f = fwd(se, e.X); for (let c = 0; c < H; c++) (e.sceneA ? gA : gB)[c] += f.gt[c]; e.sceneA ? nA++ : nB++; }
    const lab = [...Array(H).keys()].map(c => Math.abs(se.W1[c * CI + 1]) >= Math.abs(se.W1[c * CI + 2]) ? "E1" : "E2");
    const order = [...Array(H).keys()].sort((p, q) => (lab[p] === lab[q] ? 0 : lab[p] === "E1" ? -1 : 1));
    const gx0 = 34, gw = (350 - gx0) / H, gy1 = 200, gh = 160;
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: gx0, y1: gy1 - v * gh, x2: 350, y2: gy1 - v * gh, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: gx0 - 5, y: gy1 - v * gh + 4, "text-anchor": "end", class: "rs-n" }, v); });
    order.forEach((c, k) => {
      const x = gx0 + k * gw, a = gA[c] / (nA || 1), b = gB[c] / (nB || 1);
      svgEl("rect", { x: x + gw * 0.12, y: gy1 - a * gh, width: gw * 0.36, height: a * gh, fill: gA_col }, svg);
      svgEl("rect", { x: x + gw * 0.52, y: gy1 - b * gh, width: gw * 0.36, height: b * gh, fill: gB_col }, svg);
      txt(svg, { x: x + gw / 2, y: gy1 + 14, "text-anchor": "middle", class: "rs-n" }, lab[c]);
    });
    txt(svg, { x: 350, y: gy1 + 27, "text-anchor": "end", class: "rs-n" }, "channel, by the evidence it reads most");
    $("#slLeg").innerHTML = [["Plain head, 24 channels (" + nets[0].nParams + " params)", hot], ["SE, 8 channels (" + se.nParams + " params)", acc], ["gate on scene A images", gA_col, 1], ["gate on scene B images", gB_col, 1]]
      .map(([l, c, bar]) => `<span class="rs-key"><i style="${bar ? `border-top:8px solid ${c};width:10px` : `border-top:2px solid ${c}`}"></i>${l}</span>`).join("");
    const last = (n) => n.acc[n.acc.length - 1][1], pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
    const done = s >= STEPS;
    const rows = [
      ["Plain head", pct(last(nets[0])), done ? `agree ${pct(accOf(nets[0], e => e.agree))} · disagree ${pct(accOf(nets[0], e => !e.agree))}` : `step ${s} of ${STEPS}`],
      ["SE", pct(last(nets[1])), done ? `agree ${pct(accOf(nets[1], e => e.agree))} · disagree ${pct(accOf(nets[1], e => !e.agree))}` : "same batches, same optimizer"]
    ];
    $("#labRes").innerHTML = resHTML(rows);
  }
  function init() {
    $("#slRun").addEventListener("click", () => { if (!running) run(); });
    $("#slSeed").addEventListener("click", () => { seed++; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= overhead calculator ================= */
const Cost = (function () {
  const C = [256, 512, 1024, 2048], NB = [3, 4, 6, 3], HW = [56, 28, 14, 7], SP = [215808, 1219584, 7098368, 14964736];
  const BASE_P = 25557032, BASE_M = 4089184256, ECA_K = 5;
  const MODS = ["SE", "CBAM", "ECA", "Coordinate attention"];
  const MEASURED = ["−13% / −26%", "−35% / −54%", "−3% / −23%", "—"];
  let r = 16, mod = 0;
  function block(c, h) {
    const hw = h * h;
    if (mod === 0) return { p: 2 * c * c / r + c / r + c, m: 2 * c * c / r + 2 * c * hw, passes: 3 };
    if (mod === 1) return { p: 2 * c * c / r + c / r + c + 98, m: 4 * c * c / r + 6 * c * hw + 98 * hw, passes: 6 };
    if (mod === 2) return { p: ECA_K, m: ECA_K * c + 2 * c * hw, passes: 3 };
    const mip = Math.max(8, c / 32);
    return { p: c * mip + mip + 2 * mip + 2 * (mip * c + c), m: 4 * c * mip * h + 4 * c * hw, passes: 3 };
  }
  function render() {
    const skip = $("#scLast").checked;
    let tP = 0, tM = 0, tB = 0;
    const rows = C.map((c, i) => {
      if (skip && i === 3) return [i, c, 0, 0, 0];
      const b = block(c, HW[i]), bytes = b.passes * c * HW[i] * HW[i] * 4 * NB[i];
      tP += b.p * NB[i]; tM += b.m * NB[i]; tB += bytes;
      return [i, c, b.p * NB[i], b.m * NB[i], bytes];
    });
    $("#scTable").innerHTML = `<thead><tr><th>Stage</th><th class="num">Channels</th><th class="num">Blocks</th><th class="num">Map</th><th class="num">Params added</th><th class="num">vs stage</th><th class="num">MACs added</th><th class="num">Extra memory passes</th></tr></thead><tbody>` +
      rows.map(([i, c, p, m, by]) => `<tr><td>stage ${i + 1}</td><td class="num">${c}</td><td class="num">${NB[i]}</td><td class="num">${HW[i]}×${HW[i]}</td><td class="num">${p ? comma(p) : "—"}</td><td class="num">${p ? "+" + (100 * p / SP[i]).toFixed(p / SP[i] < 0.001 ? 3 : 1) + "%" : "—"}</td><td class="num">${m ? big(m) : "—"}</td><td class="num">${by ? (by / 1e6).toFixed(1) + " MB" : "—"}</td></tr>`).join("") +
      `<tr class="tot"><td>total</td><td></td><td></td><td></td><td class="num">${comma(tP)}</td><td class="num">+${(100 * tP / BASE_P).toFixed(tP / BASE_P < 0.001 ? 4 : 1)}%</td><td class="num">${big(tM)}</td><td class="num">${(tB / 1e6).toFixed(1)} MB</td></tr></tbody>`;
    $("#scRes").innerHTML = resHTML([
      [`${MODS[mod]}-ResNet-50 parameters`, big(BASE_P + tP), `+${(100 * tP / BASE_P).toFixed(tP / BASE_P < 0.001 ? 4 : 1)}% over 25.56 M`],
      ["Multiply-adds", big(BASE_M + tM), `+${(100 * tM / BASE_M).toFixed(2)}% over 4.09 G`],
      ["Stage 4's share of the new parameters", skip ? "0%" : (100 * rows[3][2] / tP).toFixed(0) + "%", mod === 2 ? "ECA's cost does not grow with C" : "cost grows with C², and C doubles every stage"],
      ["Measured throughput, inference / training", MEASURED[mod], mod === 3 ? "not in the ECA paper's comparison" : "ResNet-50, from the ECA paper's table 3"]
    ]);
    $("#scRnote").textContent = mod >= 2 ? (mod === 2 ? "ECA has no reduction ratio: k = 5." : "Coordinate attention uses its own hidden size, max(8, C/32).") : "";
  }
  function init() {
    segInit("scR", r, v => { r = v; render(); });
    segInit("scMod", mod, v => { mod = v; render(); });
    $("#scLast").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= sigmoid vs softmax gates ================= */
const Gate = (function () {
  let C = 256;
  function render() {
    const mEl = $("#sgM"); mEl.max = Math.min(C, 64); if (+mEl.value > +mEl.max) mEl.value = mEl.max;
    const m = +mEl.value, gap = +$("#sgA").value, re = $("#sgRe").checked;
    $("#sgMOut").textContent = m; $("#sgAOut").textContent = gap.toFixed(1);
    const a = gap / 2, sR = sig(a), sO = sig(-a);
    const den = m * Math.exp(a) + (C - m) * Math.exp(-a), k = re ? C : 1;
    const fR = k * Math.exp(a) / den, fO = k * Math.exp(-a) / den;
    const svg = $("#svgSg"); svg.innerHTML = "";
    const show = Math.min(C, 32), x0 = 96, x1 = 670, bw = (x1 - x0) / show;
    const top = Math.max(1, fR, sR), rows = [["sigmoid", sR, sO, 24], ["softmax" + (re ? " × C" : ""), fR, fO, 140]], rh = 90;
    const acc = css("--accent"), mut = css("--muted"), line = css("--line");
    rows.forEach(([name, vr, vo, y0]) => {
      txt(svg, { x: 4, y: y0 + rh / 2, class: "ks-t" }, name);
      const Y = (v) => y0 + rh - Math.min(v, top) / top * rh;
      svgEl("line", { x1: x0, y1: y0 + rh, x2: x1, y2: y0 + rh, stroke: line }, svg);
      if (top > 1) { svgEl("line", { x1: x0, y1: Y(1), x2: x1, y2: Y(1), stroke: mut, "stroke-dasharray": "3 3" }, svg); txt(svg, { x: x0 - 4, y: Y(1) + 4, "text-anchor": "end", class: "rs-n" }, "1"); }
      txt(svg, { x: x0 - 4, y: y0 + 8, "text-anchor": "end", class: "rs-n" }, top > 1 ? top.toFixed(top >= 10 ? 0 : 1) : "1");
      for (let i = 0; i < show; i++) {
        const v = i < m ? vr : vo, h = Math.max(0.6, Math.min(v, top) / top * rh);
        svgEl("rect", { x: x0 + i * bw + 1, y: y0 + rh - h, width: Math.max(1, bw - 2), height: h, fill: i < m ? acc : mut, "fill-opacity": i < m ? 1 : 0.55 }, svg);
      }
      txt(svg, { x: x1, y: y0 - 4, "text-anchor": "end", class: "rs-n" }, `relevant ${vr < 0.01 ? vr.toExponential(1) : vr.toFixed(vr >= 10 ? 1 : 3)} · other ${vo < 0.01 ? vo.toExponential(1) : vo.toFixed(3)}`);
    });
    const meanS = (m * sR + (C - m) * sO) / C, meanF = (m * fR + (C - m) * fO) / C;
    const den2 = Math.min(2 * m, C) * Math.exp(a) + (C - Math.min(2 * m, C)) * Math.exp(-a), fR2 = k * Math.exp(a) / den2;
    $("#sgRes").innerHTML = resHTML([
      ["Output scale (mean gate)", `${meanS.toFixed(3)} vs ${meanF < 0.01 ? meanF.toFixed(4) : meanF.toFixed(3)}`, "sigmoid vs softmax" + (re ? " × C" : "; softmax is always 1/C")],
      ["Relevant channel's gate", `${sR.toFixed(3)} vs ${fR.toFixed(fR >= 10 ? 1 : 3)}`, "sigmoid vs softmax" + (re ? " × C" : "")],
      [`If ${Math.min(2 * m, C)} channels were relevant`, `${sR.toFixed(3)} vs ${fR2.toFixed(fR2 >= 10 ? 1 : 3)}`, "sigmoid gates do not change; softmax gates share a fixed total"]
    ]);
  }
  function init() {
    segInit("sgC", C, v => { C = v; render(); });
    $("#sgM").addEventListener("input", render); $("#sgA").addEventListener("input", render); $("#sgRe").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["SE block", "Squeeze: z = global average pool. Excitation: s = σ(W₂ ReLU(W₁ z)), C → C/r → C, r = 16. Scale: ũ_c = s_c·u_c. On the residual branch, before the addition."],
  ["SE cost on ResNet-50", "2C²/r weights per block: +2.51 M (+9.9%), 62.5% of it in stage 4. +0.33% multiply-adds (3.86 → 3.87 GFLOPs). Measured: CPU +2%, GPU training +10%."],
  ["SE gain", "ResNet-50 top-1 error 24.80% → 23.29% (ResNet-101: 23.17% at twice the compute). ILSVRC 2017: 2.251% top-5, about 25% below the 2016 winner."],
  ["Why global pooling", "Early layers have small effective receptive fields. NoSqueeze (position-wise gates, no pooling): 22.93% vs 22.28%, and 4.27 vs 3.87 GFLOPs."],
  ["Why sigmoid", "Several channels can matter at once: independent gates in (0, 1). Ablation: sigmoid 22.28%, tanh 23.00%, ReLU 23.47% (worse than no SE). Softmax: mean gate 1/C, channels compete."],
  ["Placement", "Gate the branch, never the stream. SE 22.28, SE-PRE 22.23, SE-Identity 22.20, SE-POST 22.78 (gates the identity path in every block)."],
  ["Why it helps", "GAP + linear head is additive over positions. A gate s(z) makes the head image-dependent: logit = Σ w_c s_c(z) z_c. Equivalent to rescaling the next conv's weights per image."],
  ["Why slower than FLOPs", "Extra memory passes (pool, scale), a global synchronization that blocks fusion, small kernels, extra stored tensors for backward."],
  ["CBAM", "Channel gate: σ(MLP(avg) + MLP(max)), shared MLP. Then spatial gate: σ(conv7×7([mean_c; max_c])), 98 weights. ResNet-50: 24.56 → 23.14 (SE) → 22.66% (CBAM)."],
  ["ECA", "No bottleneck: s = σ(conv1d_k(z)), k = |log₂C/2 + 1/2|_odd (C = 512 → k = 5). About 80 extra parameters on ResNet-50; 77.48% vs SE 76.71% top-1."],
  ["SKNet vs CA", "SKNet: softmax over 3×3 and dilated-5×5 branches per channel (alternatives, so softmax fits). Coordinate Attention: pool along rows and columns, gates g^h(i)·g^w(j) keep position."],
  ["SE today", "MobileNetV3 (hard sigmoid, 1/4 of expanded width, 8 of 15 blocks), EfficientNet, RegNetY, ResNet-RS (+0.7 under a modern recipe), X3D (every other block). ConvNeXt V2: GRN instead."]
];

/* ================= questions ================= */
const QS = [
  { id: "squeeze", type: "single", diff: 1,
    stem: "<p>What does the squeeze step of an SE block compute, and why?</p>",
    options: [
      ["A 1×1 convolution that reduces the channels, to save compute", "That is closer to the first layer of the excitation network, which runs after the squeeze."],
      ["Global average pooling: one number per channel, so the gates can use information from the whole image", "Correct. Early convolutions see a small patch; the pooled vector gives every block a global view."],
      ["Max pooling with stride 2, to halve the resolution", "SE pools globally, over all positions, and does not change the feature map's size."],
      ["A softmax over positions, to find where to look", "That is closer to self-attention. SE's squeeze has no softmax."]
    ], correct: [1],
    explain: "<p>The NoSqueeze ablation (gates computed at each position without pooling) was worse (22.93% against 22.28% top-1 error) and cost more FLOPs (4.27 against 3.87 G).</p>" },
  { id: "par", type: "numeric", diff: 1,
    stem: "<p>How many weights does the excitation network of one SE block have for C = 512 channels and r = 16? Ignore biases.</p>",
    answer: 32768, tol: 0, unit: "weights",
    mistakes: { 16384: "There are two layers: C → C/r and C/r → C.", 262144: "Divide by r: 2 · 512² / 16.", 524288: "That is 2C², without the reduction." },
    explain: "<p>2 · 512 · 32 = 32,768.</p>" },
  { id: "tot", type: "numeric", diff: 2,
    stem: "<p>ResNet-50 gets an SE block (r = 16) on the output of each of its bottleneck blocks: 3, 4, 6 and 3 blocks with 256, 512, 1,024 and 2,048 channels. How many weights is that in total, in millions? Two decimals, ignore biases.</p>",
    answer: 2.51, tol: 0.01, unit: "M",
    mistakes: { 1.57: "That is stage 4 alone (3 · 2 · 2,048² / 16).", 5.03: "Each block has 2C²/r weights, not 4C²/r.", 40.24: "Divide by r = 16." },
    explain: "<p>3 · 8,192 + 4 · 32,768 + 6 · 131,072 + 3 · 524,288 = 2,514,944, about 10% of ResNet-50. Stage 4 holds 62.5% of it.</p>" },
  { id: "sigm", type: "single", diff: 2,
    stem: "<p>Why does SE use a sigmoid for its gates rather than a softmax over channels?</p>",
    options: [
      ["A softmax is not differentiable.", "It is differentiable."],
      ["Several channels can matter at once. Sigmoid gates are independent values in (0, 1); a softmax would force channels to compete and make the gates average 1/C.", "Correct. With C = 256 a softmax would scale the branch output down about 256 times."],
      ["A sigmoid is cheaper to compute.", "Not the reason; on phones MobileNetV3 even replaced it with a hard sigmoid for cost."],
      ["A softmax needs more parameters.", "The gate network is the same; only the final function differs."]
    ], correct: [1],
    explain: "<p>The paper's ablation: sigmoid 22.28%, tanh 23.00%, ReLU 23.47% top-1 error, the last worse than no SE (23.30%).</p>" },
  { id: "post", type: "single", diff: 3,
    stem: "<p>SENet tested SE after the residual addition (SE-POST) and found it clearly worse (22.78% against 22.28%), while gating the shortcut in parallel (SE-Identity, 22.20%) was fine. What explains this?</p>",
    options: [
      ["SE-POST has more parameters, so it overfits.", "It has the same parameters as standard SE."],
      ["After the addition the gate multiplies the whole stream, so every block multiplies the identity path by a number below 1, and the clean gradient path through the shortcuts is lost.", "Correct. Over 16 blocks, gates of 0.8 give 0.8¹⁶ ≈ 0.03."],
      ["The pooled descriptor after the addition contains no useful information.", "It contains the same kind of information; the problem is what the gate multiplies."],
      ["SE-POST breaks BatchNorm statistics.", "Not the reason given or supported by the ablation."]
    ], correct: [1],
    explain: "<p>Gate the branch, never the stream: the same rule as for dropout and stochastic depth (lesson 3.6).</p>" },
  { id: "lat", type: "multi", diff: 3,
    stem: "<p>SE adds 0.33% FLOPs to ResNet-50, but GPU training throughput drops by about a quarter in one measurement. Which are real reasons? Select all that apply.</p>",
    options: [
      ["Pooling and scaling are extra passes over the whole feature map with one operation per value, so they are limited by memory bandwidth.", "True. About 66 MB of extra traffic per image for ResNet-50, if each step is a separate kernel."],
      ["The gate needs the global mean, so the block cannot be fused or tiled through: the whole tensor is written out, pooled and read back.", "True. It is a synchronization point."],
      ["The ungated tensor must be stored for the backward pass, adding memory traffic and capacity.", "True. The gradient of the gate needs the ungated values."],
      ["The excitation network runs at every position.", "False. It runs once per image on a C-vector; that is why its FLOPs are tiny."]
    ], correct: [0, 1, 2],
    explain: "<p>On a phone CPU the slowdown was small (MnasNet: 77 → 78 ms); on GPUs, and in training, it is larger. Measure on the target hardware.</p>" },
  { id: "additive", type: "single", diff: 3,
    stem: "<p>A network computes features at each position from that position alone, then applies global average pooling and a linear layer. The label depends on a marker in one place <i>and</i> a pattern in another (an exclusive-or). Why can it not exceed 87.5% on the lab's task, while the same network with an SE block can?</p>",
    options: [
      ["Its receptive field is too small to see the pattern.", "Each pattern is seen at its own position; the problem is combining what is seen at different positions."],
      ["Its logit is a sum of one term per position, so the marker can only add a constant; it cannot change how the pattern evidence is weighed. SE multiplies each channel by a gate computed from the pooled vector, which includes the marker.", "Correct. Additive models cannot represent the exclusive-or; the gate gives a product of context and evidence."],
      ["It has fewer parameters than the SE model.", "In the lab it has more (121 against 117)."],
      ["Global average pooling loses the sign of the pattern.", "The sign survives in the mean of the right channel; what is lost is the interaction between positions."]
    ], correct: [1],
    explain: "<p>M4 proves the ceiling: at most 3 of the 4 disagreeing cases can be right. A deeper CNN with a large receptive field could also solve it, at the price of more layers.</p>" },
  { id: "cbam", type: "multi", diff: 2,
    stem: "<p>Which statements describe CBAM? Select all that apply.</p>",
    options: [
      ["The channel gate pools with both the average and the max, through one shared network.", "True. The two outputs are added before the sigmoid."],
      ["The spatial gate applies a 7×7 convolution to the channel-wise mean and max maps, then a sigmoid.", "True. That is 98 weights per block."],
      ["The spatial gate uses a softmax over all positions.", "False. Each position gets an independent sigmoid gate."],
      ["Channel gate first, then spatial gate, worked best in the ablation.", "True: 22.66% against 22.78% (spatial first) and 22.95% (parallel)."]
    ], correct: [0, 1, 3],
    explain: "<p>The margins between arrangements are 0.1 to 0.3 points from single runs: a sensible default, not a law.</p>" },
  { id: "sp98", type: "numeric", diff: 1,
    stem: "<p>How many weights does CBAM's spatial convolution have (7×7 kernel, 2 input maps, 1 output map, no bias)?</p>",
    answer: 98, tol: 0, unit: "weights",
    mistakes: { 49: "There are two input maps: the channel-wise mean and max.", 14: "A 7×7 kernel has 49 weights per input map, not 7." },
    explain: "<p>7 · 7 · 2 = 98, negligible next to the convolutions.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>After inserting this SE module into a ResNet, training becomes unstable and accuracy falls below the baseline. What is wrong?</p><pre><code>class SE(nn.Module):\n    def __init__(self, c, r=16):\n        super().__init__()\n        self.fc = nn.Sequential(nn.Linear(c, c // r), nn.ReLU(),\n                                nn.Linear(c // r, c), nn.Softmax(dim=1))\n    def forward(self, x):\n        s = self.fc(x.mean((2, 3)))\n        return x * s[:, :, None, None]</code></pre>",
    options: [
      ["<code>x.mean((2, 3))</code> should be <code>x.mean(1)</code>.", "Averaging over height and width (dims 2 and 3) is the correct squeeze."],
      ["The gate is a softmax over channels: gates sum to 1 and average 1/C (0.004 for 256 channels), shrinking the branch and making channels compete. It should be <code>nn.Sigmoid()</code>.", "Correct."],
      ["<code>s[:, :, None, None]</code> broadcasts the wrong way.", "It correctly reshapes (N, C) to (N, C, 1, 1)."],
      ["The ReLU should be removed.", "The hidden ReLU is part of SE's design."]
    ], correct: [1],
    explain: "<p>Independent sigmoid gates let several channels stay fully open.</p>" },
  { id: "eca", type: "numeric", diff: 2,
    stem: "<p>ECA chooses its 1-D kernel size as k = |log₂(C)/2 + 1/2|, rounded to the nearest odd number. What is k for C = 1,024?</p>",
    answer: 5, tol: 0, unit: "",
    mistakes: { 6: "log₂(1,024)/2 + 1/2 = 5.5; the nearest odd number is 5, not 6 (k must be odd).", 7: "5.5 is closer to 5 than to 7.", 11: "Divide log₂(C) = 10 by γ = 2 before adding 1/2." },
    explain: "<p>log₂ 1,024 = 10; 10/2 + 0.5 = 5.5; nearest odd: 5. The gate costs 5 weights instead of SE's 131,072 for this block.</p>" },
  { id: "sk", type: "single", diff: 3,
    stem: "<p>SKNet uses a softmax in its gate, while SE must not. Why is a softmax appropriate in SKNet?</p>",
    options: [
      ["SKNet has fewer channels, so 1/C is not small.", "SKNet's softmax is not over channels at all."],
      ["Its softmax is over the branches (3×3 and dilated 5×5) for each channel: the branches are alternative versions of one channel, so a convex combination with weights summing to 1 is a soft choice and keeps the output scale.", "Correct. With two branches the mean weight is 0.5 and the output stays on the scale of one branch."],
      ["A softmax trains faster than a sigmoid.", "Not the reason."],
      ["SKNet applies the softmax only at test time.", "It is used in training and at test time."]
    ], correct: [1],
    explain: "<p>Rule of thumb: softmax for alternatives (kernels, positions in attention, experts); sigmoid for features that can all be needed at once.</p>" },
  { id: "ca", type: "single", diff: 2,
    stem: "<p>How does Coordinate Attention keep positional information that SE's gate discards?</p>",
    options: [
      ["It adds positional encodings to the feature map before pooling.", "No positional encodings are used."],
      ["It pools along each row and along each column separately, and multiplies each value by a row gate and a column gate: y(i, j) = x(i, j) · gʰ(i) · gʷ(j).", "Correct. A channel can be turned up along some rows and columns only."],
      ["It computes a full H×W attention map with a softmax.", "That would be closer to self-attention; CA's gates are sigmoids per row and per column."],
      ["It uses max pooling instead of average pooling.", "Both of its pools are averages, just along one axis each."]
    ], correct: [1],
    explain: "<p>That is why its gains are largest on dense tasks: Cityscapes mIoU 71.4% → 74.0% (SE 72.2%).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["LSTM gates", "Squeeze-and-Excitation networks", "CBAM", "ECA-Net", "Coordinate Attention"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>1997 → 2017 → 2018 → 2019 → 2021.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how a squeeze-and-excitation block works and why it improves accuracy at such a low cost in FLOPs.",
    model: `<p><b>Mechanism.</b> For a feature map \\(U \\in \\mathbb{R}^{C\\times H\\times W}\\): (1) squeeze with global average pooling to \\(z \\in \\mathbb{R}^C\\); (2) excite with a bottleneck network and a sigmoid, \\(s = \\sigma(W_2\\,\\text{ReLU}(W_1 z))\\), \\(C \\to C/16 \\to C\\); (3) scale every channel, \\(\\tilde u_c = s_c u_c\\). In SE-ResNet it gates the residual branch before the addition, so the shortcut stays an identity.</p>
<p><b>Why it helps.</b></p>
<ul>
<li><b>Global context:</b> the squeeze gives every block a view of the whole image, which early convolutions with small effective receptive fields lack. Removing the pooling (NoSqueeze) lost most of the gain.</li>
<li><b>Input-dependent weighting:</b> a convolution weighs channels the same way for every image; the gates change per image. Equivalently the next layer's weights are rescaled per image, a cheap dynamic layer. A plain GAP + linear head is additive over positions; the gate adds a product of context and features.</li>
<li><b>Independent sigmoid gates</b> let several channels be on at once; tanh and ReLU gates were worse.</li>
</ul>
<p><b>Why cheap.</b> The gate network runs once per image on a C-vector: \\(2C^2/r\\) multiply-adds, while convolutions run at every position. ResNet-50: +2.5 M parameters (+10%, mostly in stage 4), +0.33% FLOPs, top-1 error 24.80% → 23.29%, close to ResNet-101.</p>
<p><b>Caveat.</b> Pooling and scaling are memory-bound and a synchronization point, so measured slowdowns are larger than FLOPs suggest, especially on GPUs and in training.</p>`,
    must: ["Squeeze (GAP), excitation (bottleneck + sigmoid), scale", "Input-dependent channel reweighting with global context", "Cost argument: gate network runs once per image"],
    nice: ["Numbers for ResNet-50", "Placement on the residual branch, before the addition"],
    senior: ["Additivity of a GAP head, or the dynamic-weights view", "Latency caveat with a reason"],
    flags: ["Says SE uses a softmax over positions", "Claims large FLOP overhead", "Cannot say why a sigmoid"],
    follow: ["Why a sigmoid and not a softmax?", "Where would you remove SE blocks to save parameters?", "What would you lose with max pooling as the squeeze?"] },
  { id: "costm", code: "M", label: "Derivation", diff: 2,
    prompt: "Compute the parameter, FLOP and memory-traffic overhead of adding SE (r = 16) to every bottleneck block of ResNet-50, and explain where it concentrates and how to reduce it.",
    model: `<p><b>Per block:</b> \\(2C^2/r\\) weights (+ \\(C/r + C\\) biases); multiply-adds \\(2C^2/r\\) for the gate network plus \\(2CHW\\) for pooling and scaling.</p>
<p><b>Parameters</b> (r = 16): stage 1: \\(3 \\cdot 8{,}192\\); stage 2: \\(4 \\cdot 32{,}768\\); stage 3: \\(6 \\cdot 131{,}072\\); stage 4: \\(3 \\cdot 524{,}288 = 1{,}572{,}864\\). Total 2,514,944 weights (2.53 M with biases), +9.9% over 25.56 M. Stage 4 holds 62.5%, because cost grows with \\(C^2\\) and \\(C\\) doubles per stage.</p>
<p><b>FLOPs:</b> 2.51 M for the gate networks plus 11.04 M for pooling and scaling: 13.6 M against 4,089 M, +0.33%.</p>
<p><b>Memory traffic:</b> the gated tensors hold 5.52 M values per image; pooling reads them, scaling reads and writes them: about 66 MB per image in float32, at one operation per value. Training also stores the ungated tensors: about 22 MB more per image.</p>
<p><b>Reducing it:</b></p>
<ul>
<li>Drop SE in stage 4 (gates saturate there): overhead 0.94 M (3.7%) for under 0.1% top-5.</li>
<li>Place SE inside the bottleneck, after the 3×3, where there are 4 times fewer channels (25.8 M total instead of 28.1 M, 22.48% against 22.28%), and size the hidden layer from the block input (RegNetY, EfficientNet).</li>
<li>Use ECA: about 80 parameters in total.</li>
<li>For latency rather than parameters: fewer SE blocks, hard sigmoid, a runtime that fuses the scale into the next convolution's input.</li>
</ul>`,
    must: ["2C²/r per block", "≈ 2.5 M total with stage-4 dominance", "FLOP overhead ≈ 0.3% with the reason"],
    nice: ["Removing last-stage SE", "ECA or bottleneck placement as alternatives"],
    senior: ["Memory traffic and stored tensors, not just FLOPs", "Sizing relative to block input in modern networks"],
    flags: ["Multiplies the gate network's cost by H·W", "Forgets the reduction ratio"],
    follow: ["What does r = 2 cost and gain?", "Why can SE not be folded into the weights at inference like BatchNorm?", "Where is SE's latency cost highest?"] },
  { id: "family", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare SE, CBAM, ECA, Coordinate Attention and SKNet: what each gates, how, at what cost, and when you would pick it.",
    model: `<p><b>SE:</b> one sigmoid gate per channel from the global average through a bottleneck network. \\(2C^2/r\\) weights, negligible FLOPs, 3 extra memory passes. Default cheap upgrade for classification backbones.</p>
<p><b>CBAM:</b> channel gate from average and max through a shared network, then a sigmoid gate per position from a 7×7 convolution on the channel-wise mean and max. SE's weights + 98 per block, but twice the memory passes; ECA measured −35% inference throughput on ResNet-50 (SE −13%). Gains over SE: 0.5–0.8 points in its own paper, a few tenths or none elsewhere. Useful for dense tasks if the latency budget allows.</p>
<p><b>ECA:</b> no bottleneck; each gate from the channel and its k neighbours with a shared 1-D convolution, k from log₂C (k = 5 for 256–1,024). About 80 parameters on ResNet-50, 77.48% against SE's 76.71% in its paper. Pick it when parameters matter or SE's network is large (wide stages).</p>
<p><b>Coordinate Attention:</b> pools along rows and columns separately; gates per row and per column keep position. \\(3C^2/32\\) weights but more multiply-adds (the gate network runs on H + W positions). Pick it for segmentation and detection on mobile backbones (Cityscapes 71.4 → 74.0 mIoU, SE 72.2).</p>
<p><b>SKNet:</b> not a gate on features but a soft choice between a 3×3 and a dilated 5×5 branch per channel, with a softmax over the branches. Replaces the 3×3 layer, adds compute (SKNet-50 4.47 against ResNeXt-50's 4.24 GFLOPs). Pick it when the right receptive field varies with object size.</p>
<p><b>Distinctions:</b> what is gated (channels, positions, rows/columns, branches); descriptor (average, max, per-axis); gate function (sigmoid for independent features, softmax for alternatives); cost in parameters versus memory passes versus measured speed.</p>`,
    must: ["Correct mechanism for each", "Cost comparison including memory traffic, not only parameters", "Sigmoid vs softmax distinction (SKNet)"],
    nice: ["Paper numbers for at least two modules", "A use case for each"],
    senior: ["Notes that gains are small and recipe-dependent; would compare under one recipe", "Places them relative to self-attention (lesson 10.2)"],
    flags: ["Claims SE mixes positions", "Says CBAM's spatial gate is a softmax over positions", "Treats FLOPs as the cost"],
    follow: ["Why does CA help dense tasks more than classification?", "Why is a softmax fine in SKNet?", "How does GCNet relate to SE?"] },
  { id: "mobile", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your team added SE to every block of a segmentation backbone running on an embedded GPU. FLOPs rose by 0.5% and mIoU by 1 point, but latency rose 15% and peak training memory 20%. Diagnose and propose a plan.",
    model: `<p><b>Diagnosis.</b> FLOPs do not measure what SE costs:</p>
<ul>
<li><b>Memory passes:</b> pooling reads the whole branch output, scaling reads and writes it again, at one operation per value: memory-bound. At segmentation resolutions these tensors are large.</li>
<li><b>Synchronization:</b> the gate needs the global mean, so the runtime cannot fuse the block's convolutions with what follows or process it tile by tile; the tensor goes out to memory and back.</li>
<li><b>Small kernels:</b> two tiny matrix multiplies and a sigmoid per block, each a kernel launch.</li>
<li><b>Training memory:</b> the ungated tensors are stored for the backward pass (the gate's gradient needs them); +20% is plausible with SE in every block at high resolution.</li>
</ul>
<p><b>Measure first:</b> per-layer profile on the device, SE's share of latency by stage, and check for operators falling back to a slower path.</p>
<p><b>Plan:</b></p>
<ol>
<li>Keep SE where it pays: later, low-resolution stages; remove it from high-resolution blocks; measure mIoU and latency per configuration. Video and segmentation networks (X3D) put SE in only some blocks for memory.</li>
<li>Move SE inside the bottleneck, where there are fewer channels, and size it from the block input.</li>
<li>Try ECA (fewer kernels) or, for dense prediction, Coordinate Attention if position-aware gates help more per millisecond.</li>
<li>Deployment: hard sigmoid; let the runtime fuse the channel scale into the next convolution's input load where supported.</li>
<li>Memory: recompute SE in the backward pass (checkpointing) or fewer blocks.</li>
<li>Gate the change in CI on measured latency and memory, not FLOPs.</li>
</ol>`,
    must: ["Explains why FLOPs underestimate SE's cost (memory-bound, synchronization)", "Explains the memory increase (stored ungated tensors)", "Profiles on device before changing"],
    nice: ["Selective placement by resolution", "ECA or CA as alternatives"],
    senior: ["Fusion and tiling argument", "Latency and memory in CI as the acceptance criterion"],
    flags: ["Trusts FLOPs", "Removes all SE without measuring the accuracy trade-off"],
    follow: ["Could SE be folded into the weights at inference time?", "How would you decide placement automatically?", "Which stage would you test first, and why?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "SENet reports that the reduction ratio barely matters (r = 2 to 16 give the same accuracy). ECA-Net reports that SE's dimensionality reduction hurts and that a 1-D convolution with a few weights does better. Reconcile the two and say how you would settle it.",
    model: `<p><b>What each measured.</b> SENet varied r from 2 to 16 within the bottleneck design: 22.29% to 22.28% top-1 error, 22.72% at r = 32 (ablation baseline 23.30%). ECA compared designs on ResNet-50 in its own recipe: SE 76.71% accuracy; one full \\(C\\times C\\) layer (no reduction) 77.42%; one weight per channel 77.07%; ECA's shared 1-D convolution 77.43%; no gate network (σ of the pooled value) 76.00%.</p>
<p><b>Reconciling.</b> Both can hold: within the bottleneck family, the width of the bottleneck hardly matters; leaving that family, so every channel keeps a direct weight, helped by about 0.7 points in ECA's setup. And full cross-channel mixing seems unnecessary: k neighbours did as well as a full layer.</p>
<p><b>Caveats.</b> Different recipes and baselines (23.30% against 24.80% error); single runs; differences of a few tenths. Channel order is arbitrary, so "neighbouring channels" only have meaning after training places related features together. Gather-Excite found a parameter-free global gate close to SE, so most of the gain may be the global context itself, with the gate network a refinement.</p>
<p><b>How to settle it.</b> One codebase, one modern recipe, several seeds, ResNet-50 and a mobile network: no gate, σ(pooled), per-channel weight, SE at r = 4/16, SE without reduction, ECA k = 3/5. Report mean and spread of accuracy, parameters and measured throughput. Also test on a dense task, where the conclusions may differ.</p>`,
    must: ["States both results with their setups", "A reading that reconciles them", "Notes the size of the differences and run-to-run noise"],
    nice: ["Mentions Gather-Excite or the 'no gate network' variant", "Points out the arbitrary channel order"],
    senior: ["Proposes a controlled experiment with seeds and throughput", "Considers transfer to dense tasks"],
    flags: ["Picks a winner from a single paper", "Ignores different baselines"],
    follow: ["Why might ECA's 1-D convolution work if channel order is arbitrary?", "What would change your recommendation for a mobile network?", "How many seeds would you need to detect a 0.3-point difference?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l07",
  setup() {
    SE.init(); Lab.init(); Cost.init(); Gate.init();
    Course.onTheme(() => { SE.render(); Lab.render(); Cost.render(); Gate.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
