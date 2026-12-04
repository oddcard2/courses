/* Lesson 4.2 · Optimizers and schedules */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const keyHTML = (items) => items.map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");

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

/* ================= optimizer race ================= */
const Race = (function () {
  const TH = 0.5, CT = Math.cos(TH), ST = Math.sin(TH);
  const FUNCS = [
    { name: "narrow valley", dom: [-3, 3, -2, 2], start: [-2.5, 1.6], min: [0, 0], lam: [1, 30],
      f: (x, y) => { const u = x * CT + y * ST, v = -x * ST + y * CT; return 0.5 * (u * u + 30 * v * v); },
      g: (x, y) => { const u = x * CT + y * ST, v = -x * ST + y * CT, gu = u, gv = 30 * v; return [gu * CT - gv * ST, gu * ST + gv * CT]; } },
    { name: "Rosenbrock", dom: [-2, 2, -1, 3], start: [-1.5, 2.2], min: [1, 1], lam: null,
      f: (x, y) => (1 - x) ** 2 + 20 * (y - x * x) ** 2,
      g: (x, y) => [-2 * (1 - x) - 80 * x * (y - x * x), 40 * (y - x * x)] },
    { name: "badly scaled", dom: [-3, 3, -2, 2], start: [-2.5, 1.6], min: [0, 0], lam: [1, 100],
      f: (x, y) => 0.5 * x * x + 50 * y * y,
      g: (x, y) => [x, 100 * y] }
  ];
  const OPTS = [["SGD", "--muted", true], ["Momentum", "--accent", true], ["Nesterov", "--good", false], ["RMSProp", "--hot", false], ["Adam", "--bad", true], ["Lion", "--ink", false]];
  const N = 200;
  let fi = 0, start = null, heat = null, heatKey = "";
  function runOpt(k, F, lr, la, noise) {
    const r = gauss(rngU(1234 + k)), path = [];
    let [x, y] = start; let vx = 0, vy = 0, sx = 0, sy = 0, mx = 0, my = 0, t = 0, div = false;
    const grad = (a, b) => { const g = F.g(a, b); return [g[0] + noise * r(), g[1] + noise * r()]; };
    path.push([x, y]);
    for (let i = 0; i < N; i++) {
      if (k === 0) { const [gx, gy] = grad(x, y); x -= lr * gx; y -= lr * gy; }
      else if (k === 1) { const [gx, gy] = grad(x, y); vx = 0.9 * vx + gx; vy = 0.9 * vy + gy; x -= lr * vx; y -= lr * vy; }
      else if (k === 2) { const [gx, gy] = grad(x - lr * 0.9 * vx, y - lr * 0.9 * vy); vx = 0.9 * vx + gx; vy = 0.9 * vy + gy; x -= lr * vx; y -= lr * vy; }
      else if (k === 3) { const [gx, gy] = grad(x, y); sx = 0.9 * sx + 0.1 * gx * gx; sy = 0.9 * sy + 0.1 * gy * gy; x -= la * gx / (Math.sqrt(sx) + 1e-8); y -= la * gy / (Math.sqrt(sy) + 1e-8); }
      else if (k === 4) { const [gx, gy] = grad(x, y); t++; mx = 0.9 * mx + 0.1 * gx; my = 0.9 * my + 0.1 * gy; sx = 0.999 * sx + 0.001 * gx * gx; sy = 0.999 * sy + 0.001 * gy * gy; const c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t); x -= la * (mx / c1) / (Math.sqrt(sx / c2) + 1e-8); y -= la * (my / c1) / (Math.sqrt(sy / c2) + 1e-8); }
      else { const [gx, gy] = grad(x, y); const cx = 0.9 * mx + 0.1 * gx, cy = 0.9 * my + 0.1 * gy; x -= la * Math.sign(cx); y -= la * Math.sign(cy); mx = 0.99 * mx + 0.01 * gx; my = 0.99 * my + 0.01 * gy; }
      if (!isFinite(x) || !isFinite(y) || Math.abs(x) > 1e4 || Math.abs(y) > 1e4) { div = true; break; }
      path.push([x, y]);
    }
    return { path, div };
  }
  function drawHeat(cv, F) {
    const base = rgbOf("--sunk"), acc = rgbOf("--accent");
    const key = fi + "|" + base.join(",") + "|" + acc.join(",");
    if (key === heatKey && heat) { cv.getContext("2d").putImageData(heat, 0, 0); return; }
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, img = g.createImageData(W, H);
    const [a, b, c, d] = F.dom, fmin = F.f(F.min[0], F.min[1]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = a + (b - a) * i / W, y = d - (d - c) * j / H, v = Math.log10(F.f(x, y) - fmin + 1e-3);
      const lv = (v + 3) / 6, band = Math.abs((v * 2) % 1);
      const t = Math.max(0, Math.min(1, lv)) * 0.55 + (band < 0.06 ? 0.25 : 0);
      const o = 4 * (j * W + i);
      for (let q = 0; q < 3; q++) img.data[o + q] = base[q] + (acc[q] - base[q]) * t;
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0); heat = img; heatKey = key;
  }
  function render() {
    const F = FUNCS[fi]; if (!start) start = F.start.slice();
    const lr = Math.pow(10, +$("#orLr").value), la = Math.pow(10, +$("#orLa").value), noise = +$("#orNoise").value;
    $("#orLrOut").textContent = lr.toFixed(lr < 0.01 ? 4 : 3); $("#orLaOut").textContent = la.toFixed(la < 0.01 ? 4 : 3); $("#orNoiseOut").textContent = noise.toFixed(1);
    const cv = $("#orCv"), g = cv.getContext("2d"), W = cv.width, H = cv.height, [a, b, c, d] = F.dom;
    drawHeat(cv, F);
    const X = x => (x - a) / (b - a) * W, Y = y => (d - y) / (d - c) * H;
    const fmin = F.f(F.min[0], F.min[1]), res = [];
    OPTS.forEach(([name, col], k) => {
      if (!$("#or_" + k).checked) return;
      const { path, div } = runOpt(k, F, lr, la, noise);
      g.strokeStyle = css(col); g.lineWidth = 2; g.beginPath();
      path.forEach(([x, y], i) => { const px = X(x), py = Y(y); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
      g.stroke();
      const [ex, ey] = path[path.length - 1];
      g.fillStyle = css(col); g.beginPath(); g.arc(X(ex), Y(ey), 4.5, 0, 7); g.fill();
      let reach = -1; for (let i = 0; i < path.length; i++) if (F.f(path[i][0], path[i][1]) - fmin < 1e-3) { reach = i; break; }
      res.push(`<span style="color:${css(col)}">●</span> ${name}: ${div ? "<b>diverged</b>" : `loss <b>${(F.f(ex, ey) - fmin).toExponential(1)}</b>` + (reach >= 0 ? `, below 10⁻³ at step ${reach}` : "")}`);
    });
    g.fillStyle = css("--ink"); g.beginPath(); g.arc(X(start[0]), Y(start[1]), 5, 0, 7); g.fill();
    const [mx, my] = F.min;
    g.strokeStyle = css("--ink"); g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(mx) - 6, Y(my)); g.lineTo(X(mx) + 6, Y(my)); g.moveTo(X(mx), Y(my) - 6); g.lineTo(X(mx), Y(my) + 6); g.stroke();
    $("#orInfo").innerHTML = res.join(" · ") || "Select at least one optimizer.";
    if (F.lam) {
      const [l1, l2] = F.lam, k = l2 / l1;
      $("#orCond").innerHTML = `Curvatures ${l1} and ${l2}: condition number κ = ${k}. Plain SGD diverges above lr = 2/${l2} = ${(2 / l2).toFixed(4)}; its best fixed lr is 2/(${l1} + ${l2}) = ${(2 / (l1 + l2)).toFixed(4)}, which shrinks the error by ${((k - 1) / (k + 1)).toFixed(3)} per step (M2).`;
    } else $("#orCond").textContent = "Rosenbrock is not a quadratic: its curvature changes along the curved valley, so no single learning rate is right everywhere.";
  }
  function init() {
    $("#orOpts").innerHTML = OPTS.map(([n, col, on], k) => `<label class="check"><input type="checkbox" id="or_${k}" ${on ? "checked" : ""}> <span style="color:var(${col})">●</span> ${n}</label>`).join("");
    OPTS.forEach((_, k) => $("#or_" + k).addEventListener("change", render));
    segInit("orF", fi, v => { fi = v; start = null; heat = null; render(); });
    ["orLr", "orLa", "orNoise"].forEach(id => $("#" + id).addEventListener("input", render));
    const cv = $("#orCv");
    cv.addEventListener("click", e => { const r = cv.getBoundingClientRect(), [a, b, c, d] = FUNCS[fi].dom; start = [a + (b - a) * (e.clientX - r.left) / r.width, d - (d - c) * (e.clientY - r.top) / r.height]; render(); });
    cv.addEventListener("keydown", e => {
      const [a, b, c, d] = FUNCS[fi].dom, dx = (b - a) / 30, dy = (d - c) / 30;
      const mv = { ArrowLeft: [-dx, 0], ArrowRight: [dx, 0], ArrowUp: [0, dy], ArrowDown: [0, -dy] }[e.key];
      if (mv) { e.preventDefault(); start = [Math.min(b, Math.max(a, start[0] + mv[0])), Math.min(d, Math.max(c, start[1] + mv[1]))]; render(); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); start = FUNCS[fi].start.slice(); render(); }
    });
    render();
  }
  return { init, render: () => { heat = null; render(); } };
})();

/* ================= Adam's per-coordinate steps ================= */
const Adm = (function () {
  const B1 = 0.9, EPS = 1e-8, NC = 200, T1 = 1000;
  let b2 = 0.999;
  const cache = {};
  /* mean step / lr over NC coordinates, each fed g = s (1 + r ξ), for steps 1..T1, with and without bias correction */
  function trace(s, r, beta2) {
    const key = [s, r, beta2].join("|"); if (cache[key]) return cache[key];
    const g = gauss(rngU(7)), m = new Float64Array(NC), v = new Float64Array(NC);
    const cor = new Float64Array(T1 + 1), raw = new Float64Array(T1 + 1);
    for (let t = 1; t <= T1; t++) {
      const c1 = 1 - B1 ** t, c2 = 1 - beta2 ** t; let sc = 0, sr = 0;
      for (let i = 0; i < NC; i++) {
        const gi = s * (1 + r * g());
        m[i] = B1 * m[i] + (1 - B1) * gi; v[i] = beta2 * v[i] + (1 - beta2) * gi * gi;
        sc += (m[i] / c1) / (Math.sqrt(v[i] / c2) + EPS); sr += m[i] / (Math.sqrt(v[i]) + EPS);
      }
      cor[t] = sc / NC; raw[t] = sr / NC;
    }
    return (cache[key] = { cor, raw });
  }
  function steady(s, r) { const tr = trace(s, r, b2).cor; let a = 0; for (let t = 501; t <= T1; t++) a += tr[t]; return a / 500; }
  function render() {
    const lg = +$("#admS").value, s = Math.pow(10, lg), r = +$("#admR").value;
    $("#admSOut").textContent = lg === 0 ? "1" : "1e" + lg; $("#admROut").textContent = r.toFixed(2);
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const tr = trace(s, r, b2);
    /* chart 1: step size over the first 1,000 steps, log x */
    let svg = $("#svgAdmT"); svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, top = 7;
    const X = (t) => x0 + Math.log10(t) / 3 * (x1 - x0), Y = (v) => y1 - Math.max(0, Math.min(top, v)) / top * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "step size ÷ learning rate, first 1,000 steps");
    [0, 1, 2, 3, 4, 5, 6, 7].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": v === 1 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    [1, 10, 100, 1000].forEach(t => txt(svg, { x: X(t), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, t));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "step t (log scale)");
    [["raw", hot, "5 3"], ["cor", acc, null]].forEach(([k, col, dash]) => {
      let d = ""; for (let t = 1; t <= T1; t++) d += (t > 1 ? "L" : "M") + X(t).toFixed(1) + " " + Y(tr[k][t]).toFixed(1);
      const a = { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-linejoin": "round" }; if (dash) a["stroke-dasharray"] = dash;
      svgEl("path", a, svg);
    });
    /* chart 2: steady step against gradient scale, log-log */
    svg = $("#svgAdmS"); svg.innerHTML = "";
    const lo = -6, hi = 2, sx0 = -12, sx1 = 2;
    const XS = (l) => x0 + (l - sx0) / (sx1 - sx0) * (x1 - x0), YS = (l) => y1 - (Math.max(lo, Math.min(hi, l)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "step ÷ learning rate against gradient size");
    for (let l = lo; l <= hi; l += 2) { svgEl("line", { x1: x0, y1: YS(l), x2: x1, y2: YS(l), stroke: line, "stroke-width": l === 0 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 5, y: YS(l) + 4, "text-anchor": "end", class: "rs-n" }, l === 0 ? "1" : "1e" + l); }
    for (let l = sx0; l <= sx1; l += 2) txt(svg, { x: XS(l), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, l === 0 ? "1" : "1e" + l);
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "mean gradient (log scale)");
    svgEl("line", { x1: XS(-8), y1: y0, x2: XS(-8), y2: y1, stroke: mut, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: XS(-8) + 4, y: y0 + 10, class: "rs-n" }, "ε = 1e-8");
    let d = ""; for (let l = lo; l <= sx1; l += 0.5) d += (l > lo ? "L" : "M") + XS(l).toFixed(1) + " " + YS(l).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: mut, "stroke-width": 2 }, svg);
    d = ""; for (let l = sx0; l <= sx1 + 1e-9; l += 0.5) d += (l > sx0 ? "L" : "M") + XS(l).toFixed(1) + " " + YS(Math.log10(Math.max(1e-9, steady(Math.pow(10, l), r)))).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2.5 }, svg);
    svgEl("line", { x1: XS(lg), y1: y0, x2: XS(lg), y2: y1, stroke: ink, "stroke-width": 1 }, svg);
    $("#admKey").innerHTML = keyHTML([["Adam with bias correction", acc], ["Adam without it", hot, 1], ["SGD (step = lr × gradient)", mut]]);
    let mx = 0, mt = 1; for (let t = 1; t <= T1; t++) if (tr.raw[t] > mx) { mx = tr.raw[t]; mt = t; }
    const st = steady(s, r);
    $("#admRes").innerHTML = resHTML([
      ["First step ÷ lr", `${tr.cor[1].toFixed(3)} vs ${tr.raw[1].toFixed(3)}`, "with vs without bias correction"],
      ["Largest uncorrected step", `${mx.toFixed(2)} × lr`, `at step ${mt}; still ${tr.raw[100].toFixed(2)} × at step 100`],
      ["Steady Adam step", `${st.toFixed(3)} × lr`, `mean over steps 501–1,000; noise/signal ${r.toFixed(2)}`],
      ["SGD step at this gradient", `${s >= 0.01 && s < 1000 ? s.toPrecision(3) : s.toExponential(0)} × lr`, "grows in proportion to the gradient"]
    ]);
  }
  function init() {
    segInit("admB", b2, v => { b2 = +v; render(); });
    ["admS", "admR"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= live lab: Adam + L2 versus AdamW ================= */
const Dwl = (function () {
  const D = 50, NTR = 50, NTE = 1000, SIG = 1, BS = 8, STEPS = 3000, LR = 0.01, EVAL = 50, PER = 40;
  const LAM_L2 = 0.3, LAM_W = 1, B1 = 0.9, B2 = 0.999, EPS = 1e-8;
  const RUNS = [["Adam + L2, head A", "l2", LAM_L2, 1], ["Adam + L2, head B", "l2", LAM_L2, "k"], ["AdamW, head A", "w", LAM_W, 1], ["AdamW, head B", "w", LAM_W, "k"], ["No regularization", "w", 0, 1]];
  const COLS = ["--hot", "--hot", "--accent", "--accent", "--muted"], DASH = [null, "5 3", null, "5 3", "2 3"];
  let seed = 1, k = 100, data = null, runs = [], s = 0, raf = 0, running = false, smp = null;
  function makeData(sd) {
    const g = gauss(rngU(sd)); const ws = Array.from({ length: D }, () => g() * Math.sqrt(1 / D) * 2);
    const mk = (n) => { const X = [], y = []; for (let i = 0; i < n; i++) { const x = Float64Array.from({ length: D }, () => g()); let t = 0; for (let j = 0; j < D; j++) t += x[j] * ws[j]; X.push(x); y.push(t + SIG * g()); } return { X, y }; };
    return { tr: mk(NTR), te: mk(NTE) };
  }
  function testMSE(w) { let e = 0; for (let i = 0; i < NTE; i++) { const x = data.te.X[i]; let p = 0; for (let j = 0; j < D; j++) p += x[j] * w[j]; e += (p - data.te.y[i]) ** 2; } return e / NTE; }
  const norm = (w) => Math.sqrt(w.reduce((a, v) => a + v * v, 0));
  function reset() {
    stop();
    data = makeData(seed * 101); smp = rngU(seed);
    runs = RUNS.map(([name, mode, lam, kk]) => ({ name, mode, lam, mult: kk === "k" ? k : 1, w: new Float64Array(D), m: new Float64Array(D), v: new Float64Array(D), err: [], nrm: [] }));
    runs.forEach(r => { r.err.push([0, testMSE(r.w)]); r.nrm.push([0, 0]); });
    s = 0; render();
  }
  function step() {
    const t = s + 1, eta = LR * 0.5 * (1 + Math.cos(Math.PI * s / STEPS));
    const idx = []; for (let b = 0; b < BS; b++) idx.push(Math.floor(smp() * NTR));
    const c1 = 1 - B1 ** t, c2 = 1 - B2 ** t;
    for (const r of runs) {
      const g = new Float64Array(D), w = r.w;
      for (const i of idx) { const x = data.tr.X[i]; let p = 0; for (let j = 0; j < D; j++) p += x[j] * w[j]; const e = r.mult * (p - data.tr.y[i]) / BS; for (let j = 0; j < D; j++) g[j] += e * x[j]; }
      if (r.mode === "l2") for (let j = 0; j < D; j++) g[j] += r.lam * w[j];
      else for (let j = 0; j < D; j++) w[j] -= eta * r.lam * w[j];
      for (let j = 0; j < D; j++) { r.m[j] = B1 * r.m[j] + (1 - B1) * g[j]; r.v[j] = B2 * r.v[j] + (1 - B2) * g[j] * g[j]; w[j] -= eta * (r.m[j] / c1) / (Math.sqrt(r.v[j] / c2) + EPS); }
    }
    s = t;
    if (s % EVAL === 0) runs.forEach(r => { r.err.push([s, testMSE(r.w)]); r.nrm.push([s, norm(r.w)]); });
  }
  function frame() {
    for (let i = 0; i < PER && s < STEPS; i++) step();
    render();
    if (s < STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#dwlRun").textContent = "Train again"; }
  }
  function run() { if (s >= STEPS) reset(); running = true; $("#dwlRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#dwlRun"); if (b) b.textContent = "Train"; }
  function chart(svg, key, title, lo, hi, ticks) {
    svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, line = css("--line");
    const X = (v) => x0 + v / STEPS * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, title);
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    [0, 1000, 2000, 3000].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "training steps");
    if (key === "err") { svgEl("line", { x1: x0, y1: Y(SIG * SIG), x2: x1, y2: Y(SIG * SIG), stroke: css("--muted"), "stroke-dasharray": "2 4" }, svg); txt(svg, { x: x1, y: Y(SIG * SIG) - 4, "text-anchor": "end", class: "rs-n" }, "noise floor 1.0"); }
    runs.forEach((r, i) => {
      let d = ""; r[key].forEach((p, q) => { d += (q ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
      const a = { d, fill: "none", stroke: css(COLS[i]), "stroke-width": i === 4 ? 1.5 : 2.2, "stroke-linejoin": "round" }; if (DASH[i]) a["stroke-dasharray"] = DASH[i];
      svgEl("path", a, svg);
    });
  }
  function render() {
    chart($("#svgDwlErr"), "err", "test error (mean squared)", 0, 10, [0, 2, 4, 6, 8, 10]);
    chart($("#svgDwlNrm"), "nrm", "weight norm ‖w‖ of each head", 0, 8, [0, 2, 4, 6, 8]);
    $("#dwlKey").innerHTML = keyHTML(runs.map((r, i) => [r.name + (r.mult > 1 ? ` (loss × ${r.mult})` : ""), css(COLS[i]), !!DASH[i]]));
    const last = (r) => r.err[r.err.length - 1][1];
    const med = (a) => { const b = Array.from(a).sort((p, q) => p - q); return b[b.length >> 1]; };
    const vA = med(runs[0].v.map(Math.sqrt)), vB = med(runs[1].v.map(Math.sqrt));
    const done = s >= STEPS, f = (v) => v.toFixed(2);
    $("#dwlRes").innerHTML = resHTML([
      ["Adam + L2: test error A / B", `${f(last(runs[0]))} / ${f(last(runs[1]))}`, done ? `‖w‖ ${f(norm(runs[0].w))} / ${f(norm(runs[1].w))}` : `step ${s} of ${STEPS}`],
      ["AdamW: test error A / B", `${f(last(runs[2]))} / ${f(last(runs[3]))}`, done ? `‖w‖ ${f(norm(runs[2].w))} / ${f(norm(runs[3].w))}` : "same batches, same data"],
      ["No regularization", f(last(runs[4])), "Adam, λ = 0"],
      ["Adam + L2: √v̂, head B ÷ head A", s ? (vB / vA).toFixed(0) + "×" : "–", "median over weights; B's decay step is that many times smaller"]
    ]);
  }
  function init() {
    segInit("dwlK", k, v => { k = +v; reset(); });
    $("#dwlRun").addEventListener("click", () => { if (!running) run(); });
    $("#dwlSeed").addEventListener("click", () => { seed++; $("#dwlSeedOut").textContent = seed; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= schedule visualizer ================= */
const Lrs = (function () {
  const NAMES = ["step", "cosine", "warmup + cosine", "one-cycle", "SGDR", "warmup + linear"];
  const COLS = ["--muted", "--accent", "--hot", "--good", "--bad", "--ink"];
  const PEAKS = [[1, "1 (relative)"], [0.4, "0.4: SGD, ResNet-50, batch 1,024"], [0.004, "0.004: AdamW, ConvNeXt, batch 4,096"]];
  let sel = 2, pk = 0;
  function lrAt(k, t, E, Wu) {
    const wu = (f) => t < Wu ? t / Wu : f((t - Wu) / Math.max(E - Wu, 1e-9));
    switch (k) {
      case 0: return t < E / 3 ? 1 : t < 2 * E / 3 ? 0.1 : t < 8 * E / 9 ? 0.01 : 0.001;
      case 1: return 0.5 * (1 + Math.cos(Math.PI * t / E));
      case 2: return wu(p => 0.5 * (1 + Math.cos(Math.PI * p)));
      case 3: { const p1 = 0.3 * E, lo = 1 / 25, fin = lo / 1e4; if (t < p1) return lo + (1 - lo) * 0.5 * (1 - Math.cos(Math.PI * t / p1)); return fin + (1 - fin) * 0.5 * (1 + Math.cos(Math.PI * (t - p1) / (E - p1))); }
      case 4: { let T = 10, s0 = 0; while (t >= s0 + T) { s0 += T; T *= 2; } return 0.5 * (1 + Math.cos(Math.PI * (t - s0) / T)); }
      default: return wu(p => 1 - p);
    }
  }
  const fmtLR = (v) => v === 0 ? "0" : v >= 0.01 ? v.toFixed(3) : v.toExponential(2);
  function render() {
    const E = +$("#lrsE").value, Wu = Math.min(+$("#lrsW").value, E - 1), P = Math.min(+$("#lrsP").value, E);
    $("#lrsEOut").textContent = E; $("#lrsWOut").textContent = Wu; $("#lrsP").max = E; $("#lrsPOut").textContent = P;
    const peak = PEAKS[pk][0];
    const svg = $("#svgLrs"); svg.innerHTML = "";
    const x0 = 40, x1 = 392, y0 = 14, y1 = 196, X = t => x0 + t / E * (x1 - x0), Y = v => y1 - v * (y1 - y0);
    const line = css("--line");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    const stepE = E <= 100 ? 10 : E <= 200 ? 50 : 100;
    for (let e = 0; e <= E; e += stepE) txt(svg, { x: X(e), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, e);
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "epoch (learning rate ÷ peak on the left)");
    const N = 800, stats = [];
    NAMES.forEach((n, k) => {
      let d = "", area = 0, hi = 0;
      for (let i = 0; i <= N; i++) { const t = i / N * E, v = lrAt(k, t, E, Wu); if (i < N) { area += v; if (v > 0.5) hi++; } d += (i ? "L" : "M") + X(t).toFixed(1) + " " + Y(v).toFixed(1); }
      stats.push({ area: area / N, hi: hi / N, at: lrAt(k, P >= E ? E * 0.9999 : P, E, Wu) });
      svgEl("path", { d, fill: "none", stroke: css(COLS[k]), "stroke-width": k === sel ? 3 : 1.2, "stroke-opacity": k === sel ? 1 : 0.4 }, svg);
    });
    svgEl("line", { x1: X(P), y1: y0, x2: X(P), y2: y1, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    $("#lrsKey").innerHTML = keyHTML(NAMES.map((n, k) => [k === sel ? `<b>${n}</b>` : n, css(COLS[k])]));
    $("#lrsTable").innerHTML = `<thead><tr><th>Schedule</th><th class="num">lr at epoch ${P}</th><th class="num">average lr</th><th class="num">time above ½ peak</th></tr></thead><tbody>` +
      NAMES.map((n, k) => `<tr${k === sel ? ' class="tot"' : ""}><td>${n}</td><td class="num">${fmtLR(peak * stats[k].at)}</td><td class="num">${fmtLR(peak * stats[k].area)}</td><td class="num">${(100 * stats[k].hi).toFixed(0)}%</td></tr>`).join("") + "</tbody>";
    $("#lrsInfo").innerHTML = `Peak ${PEAKS[pk][1]}` + (sel === 4 ? " · SGDR restarts at epochs 10, 30, 70, 150" : "") + (sel === 2 || sel === 5 ? ` · ${Wu} warmup epochs` : "");
  }
  function init() {
    segInit("lrsS", sel, v => { sel = +v; render(); });
    segInit("lrsPk", pk, v => { pk = +v; render(); });
    ["lrsE", "lrsW", "lrsP"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Momentum (PyTorch form)", "v ← μv + g; w ← w − ηv. Constant gradient: v → g/(1 − μ), so μ = 0.9 takes 10× the SGD step. Velocity averages the last ~1/(1 − μ) gradients."],
  ["Nesterov", "Gradient at the look-ahead point w − ημv. Corrects a bad velocity one step earlier; more stable at large μ (Sutskever et al., 2013)."],
  ["Condition number", "κ = λmax/λmin. GD with the best fixed step: error × (κ − 1)/(κ + 1) per step. Heavy ball, tuned: (√κ − 1)/(√κ + 1). κ = 100: 345 → 34 steps per 1,000× error reduction."],
  ["AdaGrad → RMSProp → Adam", "AdaGrad divides by the root of all past g² (steps shrink forever). RMSProp: an EMA of g² instead. Adam: RMSProp + an EMA of g (momentum) + bias correction."],
  ["Adam update", "m = β₁m + (1−β₁)g; v = β₂v + (1−β₂)g²; m̂ = m/(1−β₁ᵗ), v̂ = v/(1−β₂ᵗ); w −= η m̂/(√v̂ + ε). Defaults η = 10⁻³, β = (0.9, 0.999), ε = 10⁻⁸."],
  ["Bias correction", "m₀ = v₀ = 0, so E[m_t] = (1 − β₁ᵗ)E[g]. First corrected step: η·sign(g₁). Without correction, β₂ = 0.999 makes early steps up to 6.6× too large (step 12)."],
  ["Adam step size", "≈ η per coordinate, invariant to gradient scale (above ε). Shrinks with noise: about η/√(1 + noise²/signal²)."],
  ["AdamW", "w ← w − η(m̂/(√v̂ + ε) + λw): decay outside the adaptive denominator. Adam + L2 divides the decay by √v̂, so weights with large gradients are barely regularized; multiplying the loss by k weakens L2 k-fold."],
  ["Adam vs SGD on CNNs", "Wilson 2017: VGG CIFAR-10 SGD 7.65% vs best adaptive 9.60% error. Tuned under one recipe the gap is small: ResNet-50 SGD 76.22%, AdamW 76.34%, Lion 76.45% (Lion paper)."],
  ["Cosine and SGDR", "η_t = η_min + ½(η_max − η_min)(1 + cos(πt/T)). Average = midpoint. SGDR restarts with T₀, T_mult: 10, 30, 70, 150."],
  ["Warmup", "Linear ramp: Goyal 2017, 5 epochs to 0.1·B/256 (8k batch: 23.74% vs 24.84% without). Adam rule of thumb: 2/(1 − β₂) steps (2,000 for 0.999)."],
  ["EMA and Lion", "Weight EMA: w̄ ← βw̄ + (1 − β)w, β = 0.9999 averages ~10,000 steps. Lion: update = sign(β₁m + (1−β₁)g), one state, lr 3–10× smaller and λ 3–10× larger than AdamW."]
];

/* ================= questions ================= */
const QS = [
  { id: "eff", type: "numeric", diff: 1,
    stem: "<p>PyTorch's SGD with momentum μ = 0.9 (no dampening) sees the same gradient g at every step. In the steady state, the step is how many times the plain SGD step η·g?</p>",
    answer: 10, tol: 0.01, unit: "×",
    mistakes: { 0.9: "That is μ itself. The velocity sums a geometric series: v → g/(1 − μ).", 9: "1/(1 − 0.9) = 10, not 9.", 1: "That holds for Adam's m, which is an average with weight (1 − β₁) on the new gradient. PyTorch's velocity is a sum." },
    explain: "<p>v = μv + g converges to g/(1 − μ) = 10g, so the step is 10ηg. Adam's first moment uses (1 − β₁)g, which removes this factor (M1).</p>" },
  { id: "kappa", type: "numeric", diff: 2,
    stem: "<p>Gradient descent with the best fixed step runs on a quadratic with condition number κ = 100. About how many steps does it need to shrink the error 1,000-fold? Use the rate (κ − 1)/(κ + 1).</p>",
    answer: 345, tol: 10, unit: "steps",
    mistakes: { 34: "That is heavy-ball momentum with tuned parameters, rate (√κ − 1)/(√κ + 1).", 100: "Steps grow with κ, but the constant is ½·ln(1,000) ≈ 3.45, not 1.", 690: "The rate is (κ − 1)/(κ + 1) ≈ 1 − 2/κ, so you need about (κ/2)·ln 1,000 steps." },
    explain: "<p>ln(1,000)/−ln(99/101) = 6.908/0.0200 ≈ 345. With tuned heavy-ball momentum the rate is 9/11 and about 34 steps suffice: κ becomes √κ.</p>" },
  { id: "first", type: "single", diff: 1,
    stem: "<p>What is the size of Adam's very first update for a parameter, with bias correction and ε negligible?</p>",
    options: [
      ["η times the gradient", "That is SGD. Adam divides by the root of the second moment."],
      ["η, in the direction of −sign(g₁)", "Correct. m̂₁ = g₁ and v̂₁ = g₁², so the step is η·g₁/|g₁|."],
      ["Zero, because m₀ = 0", "Bias correction divides m₁ = 0.1·g₁ by 1 − 0.9 = 0.1, so m̂₁ = g₁."],
      ["η/(1 − β₁) = 10η", "That is the steady state of PyTorch's SGD momentum, not Adam's first step."]
    ], correct: [1],
    explain: "<p>Every coordinate moves by exactly η at first, whatever its gradient scale. Small gradients get the same step as large ones, which is one reason Adam needs a warmup.</p>" },
  { id: "nobias", type: "single", diff: 2,
    stem: "<p>Someone removes bias correction from Adam (β₁ = 0.9, β₂ = 0.999) and feeds it a constant gradient. What happens to the step size in the first few hundred steps?</p>",
    options: [
      ["Steps are too small, because m starts at zero.", "m is biased low, but v is biased much more. The step divides by √v, so it ends up too large."],
      ["Steps are too large: up to about 6.6η near step 12, still about 3.2η at step 100.", "Correct. The step is η(1 − β₁ᵗ)/√(1 − β₂ᵗ): at t = 1, 0.1/0.0316 = 3.16."],
      ["Steps are exactly η, as with correction.", "Only after a few thousand steps, when 1 − 0.999ᵗ ≈ 1."],
      ["The optimizer divides by zero at t = 1.", "v₁ = 0.001·g₁², not zero."]
    ], correct: [1],
    explain: "<p>The Adam paper notes that without correction, β₂ close to 1 gives much larger initial steps, which can diverge. The widget in part 1 shows the curve.</p>" },
  { id: "scale", type: "single", diff: 2,
    stem: "<p>A segmentation loss is summed over 512×512 pixels instead of averaged, so every gradient is 262,144 times larger. What changes with Adam (no weight decay)?</p>",
    options: [
      ["The steps become 262,144 times larger and training diverges.", "That would happen with SGD. Adam divides by √v̂, which grows by the same factor."],
      ["Almost nothing: Adam's step m̂/√v̂ is invariant to the gradient scale, as long as the gradients stay well above ε.", "Correct. Both m̂ and √v̂ scale by the same factor."],
      ["The steps become 262,144 times smaller.", "Scaling cancels; nothing gets smaller (unless gradients fall below ε)."],
      ["Only the bias correction changes.", "Bias correction depends on t and β, not on the gradient scale."]
    ], correct: [1],
    explain: "<p>That invariance is why the scale does matter for Adam + L2: the L2 term λw is not scaled, so it becomes 262,144 times weaker relative to the data gradient. AdamW's decay is unaffected.</p>" },
  { id: "adamw", type: "single", diff: 2,
    stem: "<p>With <code>torch.optim.Adam(params, weight_decay=λ)</code>, how is the decay applied, and why is that a problem?</p>",
    options: [
      ["It is decoupled from the gradient; there is no problem.", "That is AdamW. Adam's weight_decay argument adds λw to the gradient."],
      ["λw is added to the gradient before Adam's scaling, so it is divided by √v̂: weights with large gradients are barely decayed.", "Correct. Use AdamW for decay that shrinks every weight by the same factor."],
      ["It is ignored by Adam.", "It is applied, just distorted by the adaptive denominator."],
      ["It multiplies the learning rate by λ.", "It changes the gradient, not the learning rate."]
    ], correct: [1],
    explain: "<p>For plain SGD the two forms coincide (with λ rescaled by the learning rate); for adaptive methods they do not (M4).</p>" },
  { id: "lab", type: "multi", diff: 3,
    stem: "<p>In the lab, head B's loss is multiplied by k = 100. Which statements are true? Select all that apply.</p>",
    options: [
      ["Under AdamW, heads A and B end with the same test error.", "True. Adam's step ignores the scale, and the decay ηλw does not depend on the gradient."],
      ["Under Adam + L2, head B behaves as if λ were 100 times smaller, so it overfits almost like the unregularized run.", "True. Its √v̂ is about 100 times A's, so its decay step is about 100 times smaller."],
      ["Under Adam + L2, setting λ 100 times larger would fix head B without hurting head A.", "False. A single λ applies to both heads; 100× larger would over-regularize A. You would need one λ per head."],
      ["Under SGD with L2, multiplying B's loss by 100 would leave B's regularization unchanged.", "False. With SGD the data gradient grows 100× while λw does not, so B's L2 is also relatively 100× weaker (and its step 100× larger)."]
    ], correct: [0, 1],
    explain: "<p>The lesson: with coupled L2, the strength of regularization depends on the gradient scale of each weight. Decoupled decay does not.</p>" },
  { id: "eps", type: "single", diff: 3,
    stem: "<p>Choi et al. (2019) argue that Adam can always match SGD with momentum if all its hyperparameters are tuned. Which setting makes Adam behave like momentum SGD?</p>",
    options: [
      ["β₂ = 0", "Then v̂ = g², and the step is close to sign(g): more like Lion or signSGD."],
      ["A very large ε, with the learning rate scaled up by ε", "Correct. When ε ≫ √v̂, the step is η·m̂/ε: momentum SGD with learning rate η/ε."],
      ["β₁ = 0", "That removes momentum and gives RMSProp with bias correction."],
      ["Turning off bias correction", "That only changes the first few thousand steps."]
    ], correct: [1],
    explain: "<p>That is the “inclusion” argument: a more general optimizer contains the special case, so with enough tuning it cannot be worse. In practice ε is rarely tuned, which is one source of reported gaps.</p>" },
  { id: "cos", type: "numeric", diff: 1,
    stem: "<p>Cosine annealing from η_max = 0.1 to η_min = 0 over T = 100 epochs. What is the learning rate at epoch 25? Four decimals.</p>",
    answer: 0.0854, tol: 0.0005, unit: "",
    mistakes: { 0.075: "That is linear decay. Use ½·0.1·(1 + cos(π/4)).", 0.05: "That is the value at epoch 50.", 0.0146: "That is the value at epoch 75." },
    explain: "<p>½ · 0.1 · (1 + cos(π · 25/100)) = 0.05 · 1.7071 ≈ 0.0854.</p>" },
  { id: "warm", type: "multi", diff: 3,
    stem: "<p>Which are supported reasons to use a learning-rate warmup? Select all that apply.</p>",
    options: [
      ["In large-batch SGD, the linear scaling rule fails in the first epochs, when the network changes fast (Goyal et al.).", "True. At batch 8k, no warmup gave 24.84% error, gradual warmup 23.74%."],
      ["Adam's early updates are large: its second-moment estimate rests on few gradients, and each coordinate moves by about η regardless of its gradient size.", "True. RAdam and Ma & Yarats give two accounts of this; untuned linear warmup over 2/(1 − β₂) steps works as well as RAdam."],
      ["Warmup lets the network reach flatter regions where the large target learning rate is stable.", "True. Kalra and Barkeshli (2024) find this the main benefit."],
      ["Warmup halves the number of training steps needed.", "False. It costs a few percent of training; it does not shorten it."]
    ], correct: [0, 1, 2],
    explain: "<p>A step is stable on a quadratic only if η &lt; 2/λmax. Warmup keeps η below that limit while the curvature is high.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>Training a ResNet-50 with batch 8,192 diverges in the first hundred iterations. What is the most likely fix?</p><pre><code>opt = torch.optim.SGD(model.parameters(), lr=3.2, momentum=0.9,\n                      nesterov=True, weight_decay=1e-4)\nsched = torch.optim.lr_scheduler.CosineAnnealingLR(\n            opt, T_max=90 * steps_per_epoch)</code></pre>",
    options: [
      ["Use a smaller momentum.", "Momentum is standard here; the problem is the full learning rate from step 1."],
      ["Add a linear warmup over about 5 epochs from 0.1 to 3.2 before the cosine decay.", "Correct. 3.2 = 0.1 × 8,192/256 is right for later training but unstable at the start."],
      ["Switch to Adam with lr=3.2.", "Adam's lr is a per-coordinate step size; 3.2 would be absurd."],
      ["Remove weight decay.", "Weight decay of 1e-4 does not cause early divergence."]
    ], correct: [1],
    explain: "<p>Goyal et al. (2017): gradual warmup, 5 epochs, ramping from 0.1 to 0.1·kn/256. In PyTorch: <code>LinearLR</code> followed by <code>CosineAnnealingLR</code> in a <code>SequentialLR</code>.</p>" },
  { id: "sgdr", type: "numeric", diff: 1,
    stem: "<p>SGDR with T₀ = 10 epochs and T_mult = 2. At which epoch does the third restart happen (the start of the fourth cycle)?</p>",
    answer: 70, tol: 0, unit: "epoch",
    mistakes: { 30: "That is the second restart (10 + 20).", 40: "That is the third cycle's length. Restarts are at the cumulative sums: 10, 30, 70.", 80: "Cycles are 10, 20 and 40 epochs: cumulative 70." },
    explain: "<p>Cycles of 10, 20 and 40 epochs: restarts at 10, 30 and 70. SGDR saved snapshots at epochs 30, 70 and 150 for its ensembles.</p>" },
  { id: "ema", type: "numeric", diff: 3,
    stem: "<p>A detector keeps an EMA of its weights with decay β = 0.9999. Roughly how many of the most recent steps carry 63% of the average's total weight?</p>",
    answer: 10000, tol: 500, unit: "steps",
    mistakes: { 9999: "Close: the window is 1/(1 − β) = 10,000 steps.", 1000: "That would be β = 0.999.", 6931: "That is the half-life, ln 2/(1 − β): the number of steps for 50% of the weight." },
    explain: "<p>The last n steps carry 1 − βⁿ of the weight. For n = 1/(1 − β) = 10,000: 1 − 0.9999¹⁰⁰⁰⁰ ≈ 1 − e⁻¹ = 0.632. On ImageNet at batch 1,024 that is about 8 epochs.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["Polyak's heavy-ball momentum", "Nesterov's accelerated gradient", "AdaGrad", "Adam", "AdamW (decoupled weight decay)", "Lion"],
    start: [2, 5, 0, 3, 1, 4],
    explain: "<p>1964 → 1983 → 2011 → 2014 → 2017 → 2023.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "adam", code: "M", label: "Derivation", diff: 2,
    prompt: "Write Adam's update rule, derive why bias correction is needed, and say what goes wrong in the first steps without it.",
    model: `<p><b>Adam:</b> \\(m_t = \\beta_1 m_{t-1} + (1-\\beta_1)g_t\\), \\(v_t = \\beta_2 v_{t-1} + (1-\\beta_2)g_t^2\\), \\(\\hat m_t = m_t/(1-\\beta_1^t)\\), \\(\\hat v_t = v_t/(1-\\beta_2^t)\\), \\(w_t = w_{t-1} - \\eta\\,\\hat m_t/(\\sqrt{\\hat v_t}+\\epsilon)\\). Defaults \\(\\eta = 10^{-3}\\), \\(\\beta_1 = 0.9\\), \\(\\beta_2 = 0.999\\), \\(\\epsilon = 10^{-8}\\).</p>
<p><b>Bias:</b> with \\(m_0 = 0\\), unrolling gives \\(m_t = (1-\\beta_1)\\sum_{i\\le t}\\beta_1^{t-i}g_i\\). If the gradient's mean is stationary, \\(\\mathbb{E}[m_t] = (1-\\beta_1^t)\\,\\mathbb{E}[g]\\), because the weights \\((1-\\beta_1)\\beta_1^{t-i}\\) sum to \\(1-\\beta_1^t\\). The same holds for \\(v_t\\) with \\(\\beta_2\\). Dividing by \\(1-\\beta^t\\) makes both estimates unbiased.</p>
<p><b>Without correction:</b> the step is \\(\\eta\\,(1-\\beta_1^t)/\\sqrt{1-\\beta_2^t}\\) for a constant gradient. At \\(t = 1\\): \\(0.1/\\sqrt{0.001} = 3.16\\eta\\); the maximum is about \\(6.6\\eta\\) at \\(t = 12\\), and it is still \\(3.2\\eta\\) at \\(t = 100\\). The second-moment bias is the bigger one, because \\(\\beta_2\\) is closer to 1, so the uncorrected steps are too <i>large</i>, not too small. The paper warns this can diverge.</p>
<p><b>With correction:</b> the first step is exactly \\(\\eta\\,\\text{sign}(g_1)\\) in every coordinate. Early \\(\\hat v\\) still rests on few samples, which is one reason warmup helps Adam.</p>`,
    must: ["Correct Adam equations", "E[m_t] = (1 − β^t)E[g] from the geometric sum", "Uncorrected early steps are too large because of v's bias"],
    nice: ["First corrected step = η·sign(g)", "Numbers: 3.16η at t = 1, peak ≈ 6.6η"],
    senior: ["Links remaining early noise in v̂ to warmup / RAdam", "Notes the step is invariant to gradient scale and shrinks with noise"],
    flags: ["Says bias correction handles exploding gradients", "Claims uncorrected steps are too small"],
    follow: ["What does ε do, and when does its value matter?", "Why might β₂ = 0.95 be used instead of 0.999?", "How much memory does Adam's state take for a 25.6 M-parameter ResNet-50?"] },
  { id: "decouple", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why is L2 regularization inside Adam not the same as weight decay, and what does AdamW change? Give a concrete case where the difference matters.",
    model: `<p><b>For SGD they coincide.</b> Adding \\(\\tfrac{\\lambda}{2}\\lVert w\\rVert^2\\) to the loss adds \\(\\lambda w\\) to the gradient, and the step \\(-\\eta\\lambda w\\) shrinks every weight by the factor \\(1-\\eta\\lambda\\): that is weight decay.</p>
<p><b>In Adam they do not.</b> The term \\(\\lambda w\\) goes into \\(m\\) and \\(v\\) and is divided by \\(\\sqrt{\\hat v}\\). A weight's decay per step is about \\(\\eta\\lambda/\\sqrt{\\hat v_j}\\): weights with large gradients (large, frequent or noisy) are barely decayed; weights with tiny gradients are decayed hard. The paper: weights with large gradients "do not get regularized as much".</p>
<p><b>AdamW</b> applies the decay outside the adaptive step: \\(w \\leftarrow w - \\eta\\,(\\hat m/(\\sqrt{\\hat v}+\\epsilon) + \\lambda w)\\). Every weight shrinks by \\(1-\\eta\\lambda\\) per step. With a fixed preconditioner this equals an L2 penalty scaled per weight by \\(\\sqrt{\\hat v_j}\\) (their proposition 3).</p>
<p><b>Concrete case:</b> a loss summed over pixels instead of averaged, or a task with loss weight 100. Adam's step ignores the scale, but the L2 term is now 100 times weaker relative to the data gradient: effective \\(\\lambda/100\\). In the lab, head B then overfits almost like an unregularized run (seed 1: test error 7.01 against 2.86 for head A and 7.45 with no regularization), while AdamW's two heads are identical.</p>
<p><b>Practical effects:</b> with AdamW the best λ depends much less on the learning rate (their figure 2), and it gave about 15% lower test error than Adam + L2 on CIFAR-10 and ImageNet 32×32. PyTorch's AdamW multiplies λ by the learning rate (\\(\\gamma\\lambda\\)); the paper multiplies it only by the schedule factor \\(\\eta_t\\), so λ values do not transfer between the two conventions.</p>`,
    must: ["L2 = weight decay for SGD only", "In Adam the decay is divided by √v̂: uneven regularization", "AdamW's update with decay outside the denominator"],
    nice: ["Loss-scale example", "Decoupling of the best λ from the learning rate"],
    senior: ["Per-weight L2 equivalence (scaled by √v̂)", "PyTorch's ηλ convention versus the paper's η_t λ"],
    flags: ["Says L2 and weight decay are always the same", "Thinks AdamW changes Adam's adaptive step itself"],
    follow: ["Which parameters should get no weight decay, and why?", "How does weight decay interact with BatchNorm (lesson 3.4)?", "If you change the learning rate in PyTorch's AdamW, what happens to the effective decay?"] },
  { id: "sgdadam", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "SGD with momentum or AdamW for a CNN? Compare them, summarize the evidence on generalization, and recommend for (a) ResNet-50 on ImageNet from scratch, (b) fine-tuning a pretrained ConvNeXt on 20,000 product images.",
    model: `<p><b>Mechanism.</b> SGD + momentum takes one global step size, scaled by each gradient; AdamW gives each coordinate a step of about η, scaled by its signal-to-noise ratio. SGD stores one extra copy of the weights, AdamW two.</p>
<p><b>Evidence.</b></p>
<ul>
<li>Wilson et al. (2017): on VGG / CIFAR-10, SGD reached 7.65% test error, the best adaptive method 9.60%; adaptive methods also found poor solutions on a constructed linear problem. But Adam's ε, β and weight decay were left at defaults.</li>
<li>AdamW (2017–19): part of the gap was coupled L2; decoupled decay closed most of the CIFAR-10 gap.</li>
<li>Choi et al. (2019): with every hyperparameter tuned, adaptive methods never lost to momentum; NAdam reached 77.1% on ResNet-50.</li>
<li>Lion paper (2023), one recipe: ResNet-50 SGD 76.22%, AdamW 76.34%, Lion 76.45%.</li>
</ul>
<p>So the classic gap came mostly from tuning and coupled L2; tuned, they are within a few tenths on CNNs.</p>
<p><b>(a)</b> SGD with Nesterov momentum 0.9, lr 0.1 × B/256, 5-epoch warmup, cosine, weight decay 10⁻⁴ (not on BN or biases), label smoothing. Proven, cheap in memory. AdamW also works with a modern recipe.</p>
<p><b>(b)</b> AdamW, matching ConvNeXt's pretraining: small learning rate (about 10⁻⁴ to 5·10⁻⁵ for the backbone, larger for the new head, or layer-wise decay), short warmup, cosine, early stopping on validation. ConvNeXt's own ImageNet-22K→1K fine-tuning used AdamW at 5·10⁻⁵ for 30 epochs with layer-wise decay.</p>
<p>Either way: sweep the learning rate for each optimizer under the same budget and augmentation before comparing.</p>`,
    must: ["Mechanistic difference (global vs per-coordinate step)", "At least two pieces of evidence, with the caveat about tuning", "Sensible recommendation for both cases"],
    nice: ["Memory cost difference", "Layer-wise learning rates for fine-tuning"],
    senior: ["Explains why old comparisons were unfair (ε, coupled L2, untuned schedules)", "Matching the pretraining optimizer"],
    flags: ["Claims Adam always generalizes worse", "Uses the same learning rate value for both optimizers"],
    follow: ["What is layer-wise learning-rate decay?", "Why could SGD find flatter minima?", "When would you use LAMB or LARS (lesson 4.7)?"] },
  { id: "diverge", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A ConvNeXt trained from scratch with AdamW (batch 4,096, peak lr 4·10⁻³) shows loss spikes in the first few thousand steps and sometimes diverges. What do you check and change?",
    model: `<p><b>Check first:</b></p>
<ul>
<li><b>Warmup:</b> is it there and long enough? ConvNeXt uses 20 epochs, about 6,260 steps at batch 4,096. A rule of thumb for Adam is at least 2/(1 − β₂) = 2,000 steps.</li>
<li><b>Peak lr scaling:</b> was the lr scaled up for a bigger batch without lengthening warmup?</li>
<li><b>Gradient norms over time</b> by layer: do spikes start in one place (stem, last layer, a normalization layer)?</li>
<li><b>Mixed precision:</b> loss-scaler skips, overflow in fp16 (prefer bf16).</li>
<li><b>Weight-decay groups:</b> are norms and biases excluded? Is λ in PyTorch's convention (multiplied by lr)?</li>
<li><b>Data:</b> log the batch indices around spikes; look for corrupt or extreme samples.</li>
</ul>
<p><b>Changes, in order:</b></p>
<ol>
<li>Longer warmup or lower peak lr; check stability with a short lr range test.</li>
<li>Gradient clipping by global norm (for example 1.0).</li>
<li>Lower β₂ (0.999 → 0.99 or 0.95) so v̂ adapts faster when gradients suddenly grow; a stale, small v̂ makes the next steps huge.</li>
<li>bf16, with normalization statistics in fp32.</li>
<li>Architectural stabilizers: layer scale with a small initial value (ConvNeXt uses 10⁻⁶), zero-γ on residual branches (lesson 3.5).</li>
<li>Operationally: checkpoint often; restart from before a spike with a lower lr, skipping the offending batches.</li>
</ol>`,
    must: ["Warmup length and peak lr", "Gradient-norm monitoring and clipping", "At least one Adam-specific cause (β₂, ε, early v̂)"],
    nice: ["Precision issues", "Weight-decay parameter groups"],
    senior: ["Explains why a small, stale v̂ causes spikes", "Operational restart strategy"],
    flags: ["Switches to SGD without diagnosis", "Only lowers the batch size"],
    follow: ["Why does a lower β₂ help with spikes?", "How do you choose the clipping threshold?", "Would an EMA of the weights hide or fix the problem?"] },
  { id: "sched", code: "S", label: "System design", diff: 3,
    prompt: "Design the optimizer and learning-rate schedule for training a detector on a new 200,000-image dataset when you do not know the final training budget, and you want a deployable model at any time.",
    model: `<p><b>Constraint:</b> cosine and linear decay need the total length in advance; stopping a cosine run early leaves a model trained at a high learning rate, which is noisy and worse than a decayed one.</p>
<p><b>Plan:</b></p>
<ol>
<li><b>Optimizer:</b> the one the backbone was pretrained with, or SGD + momentum for a classic CNN detector (detectron2's "1×": lr 0.02 at batch 16, 90k iterations, about 12 COCO epochs); AdamW for transformer-style detectors. Exclude norms and biases from decay.</li>
<li><b>Find the peak lr</b> with a short range test: raise it exponentially over a few hundred steps, note where the loss falls fastest and where it blows up; take a value somewhat below the blow-up.</li>
<li><b>Warmup:</b> linear, about 1,000 iterations (detectron2's default ramps from 0.001 × lr).</li>
<li><b>Schedule:</b> warmup–stable–decay: hold the peak, save checkpoints, and when a model is needed, branch off a short decay (for example the last 10–20% of the steps, linear to zero). Step decay at fixed iterations is the classic equivalent.</li>
<li><b>EMA of weights</b> (decay about 0.9999 with a ramp at the start) gives a usable model even mid-training, and usually a better final one.</li>
<li><b>Evaluate</b> the EMA and the decayed branch on a fixed validation set; compare with a full cosine run once the budget is known.</li>
</ol>
<p><b>Why it works:</b> the high-lr phase makes progress and explores; the decay phase removes the gradient noise that a constant lr leaves (the iterate bounces in a region whose size grows with η). Defazio et al. (2023) found linear decay to zero at least as good as cosine across 10 problems.</p>`,
    must: ["Recognizes that cosine needs the budget", "Warmup and peak-lr choice (range test)", "A schedule that allows deployable checkpoints (WSD / branch-off decay or step)"],
    nice: ["Weight EMA", "Concrete detection defaults"],
    senior: ["Explains why decay helps (noise floor ∝ η)", "Plans an evaluation that compares with a full schedule"],
    flags: ["Uses a constant lr and deploys without decay or averaging", "No warmup at a large lr"],
    follow: ["How long should the final decay be?", "How does the EMA decay interact with batch size?", "What would you change for fine-tuning instead of training from scratch?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l02",
  setup() {
    Race.init(); Adm.init(); Dwl.init(); Lrs.init();
    Course.onTheme(() => { Race.render(); Adm.render(); Dwl.render(); Lrs.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
