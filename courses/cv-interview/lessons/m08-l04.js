/* Lesson 8.4 · Margin-based softmax losses */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";
const D2R = Math.PI / 180;
const LCOL = ["--muted", "--hot", "--good", "--accent"]; /* no margin, SphereFace, CosFace, ArcFace */

/* ================= margins and decision boundaries ================= */
const Mg = (function () {
  let loss = 3;
  const NAMES = ["No margin", "SphereFace", "CosFace", "ArcFace"];
  const mSphere = m => Math.round(1 + 3 * m);
  function f(kind, th, m) {
    if (kind === 0) return Math.cos(th);
    if (kind === 1) { const ms = mSphere(m), k = Math.min(ms - 1, Math.floor(ms * th / Math.PI)); return (k % 2 ? -1 : 1) * Math.cos(ms * th) - 2 * k; }
    if (kind === 2) return Math.cos(th) - m;
    return th + m <= Math.PI ? Math.cos(th + m) : Math.cos(th) - m * Math.sin(m);
  }
  const angDist = (a, b) => { let d = Math.abs(a - b) % 360; return (d > 180 ? 360 - d : d) * D2R; };
  /* largest angle at which class 1 still wins, for a rival whose cosine is rc(theta) */
  function limit(kind, m, hi, rc) {
    const g = t => f(kind, t, m) - rc(t);
    if (g(1e-9) <= 0) return 0;
    let lo = 0; const n = 400;
    for (let i = 1; i <= n; i++) { const t = hi * i / n; if (g(t) <= 0) { let a = hi * (i - 1) / n, b = t; for (let k = 0; k < 50; k++) { const c = (a + b) / 2; if (g(c) > 0) a = c; else b = c; } return a; } lo = t; }
    return lo;
  }
  const boundary = (kind, m, dl) => limit(kind, m, dl, t => Math.cos(dl - t));
  const sideways = (kind, m, dl) => limit(kind, m, Math.PI / 2, t => Math.cos(t) * Math.cos(dl));
  function render() {
    if (!$("#svgMg")) return;
    const m = +$("#mgM").value, dDeg = +$("#mgD").value, dl = dDeg * D2R;
    $("#mgMOut").textContent = loss === 1 ? `${m.toFixed(2)} (multiplier ${mSphere(m)})` : m.toFixed(2); $("#mgDOut").textContent = dDeg;
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), C = [css("--accent"), css("--hot")];
    const svg = $("#svgMg"); svg.innerHTML = "";
    const X0 = 34, X1 = 332, Y0 = 26, Y1 = 250, ymax = 1.1, ymin = -3.1;
    const sx = t => X0 + (X1 - X0) * t / 180, sy = v => Y0 + (Y1 - Y0) * (ymax - v) / (ymax - ymin);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, "target logit ÷ s");
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: line }, svg);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "mgClip" }, defs); svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0 }, cp);
    [1, 0, -1, -2, -3].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v === 0 ? "" : "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, String(v).replace("-", "−")); });
    [0, 45, 90, 135, 180].forEach(t => { svgEl("line", { x1: sx(t), x2: sx(t), y1: Y1, y2: Y1 + 4, stroke: mu }, svg); txt(svg, { x: Math.min(sx(t), X1 - 8), y: Y1 + 17, "text-anchor": "middle", "font-size": 11, fill: mu }, t + "°"); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 33, "text-anchor": "middle", "font-size": 11, fill: mu }, "angle θ to the own class vector");
    [0, 1, 2, 3].filter(k => k !== loss).concat([loss]).forEach(k => {
      let d = ""; for (let i = 0; i <= 360; i++) { const t = i / 2; d += (i ? "L" : "M") + sx(t).toFixed(1) + "," + sy(f(k, t * D2R, m)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: css(LCOL[k]), "stroke-width": k === loss ? 3.2 : 1.5, opacity: k === loss ? 1 : 0.55, "stroke-dasharray": k === 0 ? "5 3" : "", "clip-path": "url(#mgClip)" }, svg);
    });
    NAMES.forEach((nm, k) => { const y = 303 + 18 * (k % 2), lx = X0 + 150 * Math.floor(k / 2); svgEl("line", { x1: lx, x2: lx + 20, y1: y - 4, y2: y - 4, stroke: css(LCOL[k]), "stroke-width": k === loss ? 3.2 : 1.5, "stroke-dasharray": k === 0 ? "5 3" : "" }, svg); txt(svg, { x: lx + 26, y, "font-size": 11.5, fill: k === loss ? ink : mu, "font-weight": k === loss ? 700 : 400 }, nm + (k === 1 ? ` (×${mSphere(m)})` : "")); });
    /* two class vectors and the directions they win */
    const s2 = $("#svgMg2"); s2.innerHTML = "";
    const CX = 170, CY = 160, R = 112, a1 = 90 + dDeg / 2, a2 = 90 - dDeg / 2;
    txt(s2, { x: 4, y: 14, "font-size": 12, fill: ink }, "who wins in each direction (training rule)");
    const pt = (a, r) => [CX + r * Math.cos(a * D2R), CY - r * Math.sin(a * D2R)];
    const owner = phi => { const t1 = angDist(phi, a1), t2 = angDist(phi, a2); if (f(loss, t1, m) > Math.cos(t2) + 1e-12) return 0; if (f(loss, t2, m) > Math.cos(t1) + 1e-12) return 1; return -1; };
    const step = 0.5, runs = []; let cur = null;
    for (let phi = 0; phi < 360; phi += step) { const o = owner(phi + step / 2); if (!cur || cur.o !== o) { cur = { o, s: phi, e: phi + step }; runs.push(cur); } else cur.e = phi + step; }
    runs.forEach(rn => {
      const col = rn.o < 0 ? mu : C[rn.o], large = rn.e - rn.s > 180 ? 1 : 0, [x1, y1] = pt(rn.s, R), [x2, y2] = pt(rn.e, R);
      svgEl("path", { d: `M${CX},${CY} L${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 ${large},0 ${x2.toFixed(1)},${y2.toFixed(1)} Z`, fill: col, opacity: rn.o < 0 ? 0.1 : 0.18 }, s2);
      svgEl("path", { d: `M${x1.toFixed(1)},${y1.toFixed(1)} A${R},${R} 0 ${large},0 ${x2.toFixed(1)},${y2.toFixed(1)}`, fill: "none", stroke: col, "stroke-width": 8, opacity: rn.o < 0 ? 0.45 : 0.9 }, s2);
    });
    const b = boundary(loss, m, dl) / D2R, sd = sideways(loss, m, dl) / D2R, gap = Math.max(0, dDeg - 2 * b);
    if (b > 0.01) [a1 - b, a2 + b].forEach((a, i) => { const [x, y] = pt(a, R + 10); svgEl("line", { x1: CX, y1: CY, x2: x, y2: y, stroke: C[i], "stroke-width": 1.6, "stroke-dasharray": "4 3" }, s2); });
    [[a1, "W₁", 0], [a2, "W₂", 1]].forEach(([a, lab, i]) => { const [x, y] = pt(a, R), [lx, ly] = pt(a, R + 20); svgEl("line", { x1: CX, y1: CY, x2: x, y2: y, stroke: C[i], "stroke-width": 2.4 }, s2); svgEl("circle", { cx: x, cy: y, r: 5, fill: C[i] }, s2); txt(s2, { x: lx, y: ly + 4, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: C[i] }, lab); });
    svgEl("circle", { cx: CX, cy: CY, r: 2.5, fill: ink }, s2);
    [["class 1", C[0]], ["class 2", C[1]], ["neither", mu]].forEach(([t, c], i) => { svgEl("rect", { x: 46 + i * 90, y: 303, width: 12, height: 12, fill: c, opacity: i === 2 ? 0.45 : 0.9 }, s2); txt(s2, { x: 63 + i * 90, y: 313, "font-size": 11.5, fill: mu }, t); });
    const th60 = 60 * D2R;
    $("#mgRes").innerHTML = resCells([
      ["Loss", NAMES[loss], loss === 0 ? "s·cos θ" : loss === 1 ? `cos(${mSphere(m)}·θ), made monotonic` : loss === 2 ? `s(cos θ − ${m.toFixed(2)})` : `m = ${(m / D2R).toFixed(1)}° added to θ`],
      ["Class 1 wins up to", b > 0.01 ? `θ₁ = ${b.toFixed(1)}°` : "nowhere", "moving straight towards W₂"],
      ["Gap on the arc", gap.toFixed(1) + "°", loss === 0 ? "a shared border" : gap >= dDeg - 0.05 ? "the whole arc: more than these two classes allow" : `of the ${dDeg}° between W₁ and W₂`],
      ["Limit sideways", sd > 0.01 ? sd.toFixed(1) + "°" : "nowhere", "moving at right angles to W₂'s direction"],
      ["Handicap at θ = 60°", (64 * (Math.cos(th60) - f(loss, th60, m))).toFixed(1), "logits, for s = 64"]
    ]);
    return { b, gap, sd };
  }
  function init() { segInit("mgL", loss, v => { loss = v; render(); }); ["#mgM", "#mgD"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, f, boundary, sideways };
})();

/* ================= how large must s be ================= */
/* softmax against C − 1 random class vectors in d dimensions. Their cosines follow the density (1 − t²)^((d − 3)/2);
   the sum over them is an integral, cut where fewer than one of the C − 1 vectors is expected. */
const Rand = (function () {
  const cache = {};
  function dens(d) { if (cache[d]) return cache[d]; const sg = 1 / Math.sqrt(d), a = Math.max(-1, -6 * sg), b = Math.min(1, 14 * sg), n = 700, t = [], w = []; let S = 0; for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, v = Math.pow(1 - x * x, (d - 3) / 2); t.push(x); w.push(v); S += v; } return cache[d] = { t, w: w.map(v => v / S) }; }
  function lnSum(C, d, s) { const { t, w } = dens(d); let tail = 0, i = t.length - 1; while (i > 0 && (C - 1) * (tail + w[i]) < 1) { tail += w[i]; i--; } const m = s * t[i]; let q = 0; for (let k = 0; k <= i; k++) q += w[k] * Math.exp(s * t[k] - m); return Math.log((C - 1) * q) + m; }
  const prob = (C, d, s, c) => 1 / (1 + Math.exp(lnSum(C, d, s) - s * c));
  function minS(C, d, c, P) { let lo = 0, hi = 0; for (let s = 2; s <= 200; s += 2) if (prob(C, d, s, c) >= P) { hi = s; lo = s - 2; break; } if (!hi) return null; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (prob(C, d, m, c) >= P) hi = m; else lo = m; } return hi; }
  /* the angle to the own class vector at which the target probability reaches P, under ArcFace with margin m (degrees; null: never) */
  function stop(C, d, s, m, P) { const c = (lnSum(C, d, s) + Math.log(P / (1 - P))) / s; if (c > 1) return null; const a = Math.acos(c) - m; return a < 0 ? null : a / D2R; }
  return { lnSum, prob, minS, stop };
})();
const Sc = (function () {
  const bound = (C, P) => (C - 1) / C * Math.log((C - 1) * P / (1 - P));
  const round2 = v => { if (v < 100) return Math.round(v); const e = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / e) * e; };
  const bytes = v => v >= 1e9 ? (v / 1e9).toFixed(2) + " GB" : (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + " MB";
  let s = 64;
  function render() {
    const svg = $("#svgSc"); if (!svg) return; svg.innerHTML = "";
    const C = round2(Math.pow(10, +$("#scC").value)), P = +$("#scP").value, d = +$("#scD").value, th = +$("#scT").value, m = +$("#scM").value;
    $("#scCOut").textContent = comma(C); $("#scPOut").textContent = P.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""); $("#scDOut").textContent = d; $("#scTOut").textContent = th; $("#scMOut").textContent = m.toFixed(2);
    const c = Math.cos(th * D2R + m), mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), good = css("--good");
    const X0 = 34, X1 = 430, Y0 = 26, Y1 = 226, smax = 100, sx = l => X0 + (X1 - X0) * (l - 1) / 6, sy = v => Y1 - (Y1 - Y0) * Math.min(v, smax) / smax;
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, "smallest s that reaches the target probability");
    [0, 20, 40, 60, 80, 100].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, String(v)); });
    ["10", "100", "1k", "10k", "100k", "1M", "10M"].forEach((lab, i) => txt(svg, { x: sx(i + 1), y: Y1 + 16, "text-anchor": i === 6 ? "end" : "middle", "font-size": 11, fill: mu }, lab));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 33, "text-anchor": "middle", "font-size": 11, fill: mu }, "number of classes C (log scale)");
    svgEl("line", { x1: X0, x2: X1, y1: sy(s), y2: sy(s), stroke: good, "stroke-width": 1.6, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: X0 + 6, y: sy(s) - 5, "font-size": 11, fill: good, "font-weight": 600 }, "your s = " + s);
    const curve = (fn, col, w) => { let dd = "", pen = false; for (let i = 0; i <= 48; i++) { const l = 1 + 6 * i / 48, v = fn(Math.pow(10, l)); if (v === null || v > smax) { pen = false; continue; } dd += (pen ? "L" : "M") + sx(l).toFixed(1) + "," + sy(v).toFixed(1); pen = true; } if (dd) svgEl("path", { d: dd, fill: "none", stroke: col, "stroke-width": w }, svg); };
    curve(K => bound(K, P), hot, 2); curve(K => Rand.minS(K, d, c, P), acc, 2.8);
    const sb = bound(C, P), sr = Rand.minS(C, d, c, P), lx = sx(Math.log10(C));
    svgEl("circle", { cx: lx, cy: sy(sb), r: 4.5, fill: hot }, svg);
    if (sr !== null && sr <= smax) svgEl("circle", { cx: lx, cy: sy(sr), r: 5, fill: acc }, svg);
    const st = Rand.stop(C, d, s, m, P), w = C * d * 4;
    $("#scRes").innerHTML = resCells([
      ["CosFace's bound", "s ≥ " + sb.toFixed(1), "photo on its class vector, no margin"],
      ["Your photo needs", sr === null ? "no s is enough" : "s ≥ " + sr.toFixed(1), `θ = ${th}°, m = ${m.toFixed(2)}: target logit ${c.toFixed(2).replace("-", "−")}·s`],
      [`The push fades at`, st === null ? "never" : st.toFixed(1) + "°", st === null ? `s = ${s} cannot reach P = ${$("#scPOut").textContent}` : `where P = ${$("#scPOut").textContent} is reached with s = ${s}`],
      ["Class vectors", bytes(w), `${comma(C)} × ${d} × 4 bytes`],
      ["With gradient, momentum", bytes(3 * w), "3 × the weights, before the logits"]
    ]);
    return { sb, sr, st };
  }
  function init() { segInit("scS", s, v => { s = v; render(); }); ["#scC", "#scP", "#scD", "#scT", "#scM"].forEach(q => $(q).addEventListener("input", render)); render(); }
  return { init, render, bound };
})();

/* ================= AdaFace: margin against quality ================= */
const Ada = (function () {
  const C = 85000, DIM = 512, S = 64, H = 0.33;
  let LS = null;
  const zh = z => Math.max(-1, Math.min(1, H * z));
  const val = (z, m, t) => Math.cos(t - m * zh(z)) - m * zh(z) - m;            /* target logit / s */
  const slope = (z, m, t) => Math.sin(t - m * zh(z)) / Math.sin(t);            /* its derivative with respect to cos θ */
  function push(z, m, t) { if (LS === null) LS = Rand.lnSum(C, DIM, S); const p = 1 / (1 + Math.exp(LS - S * val(z, m, t))); return (1 - p) * slope(z, m, t); }
  function chart(svg, title, lo, hi, ticks, fn, z, m) {
    svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), X0 = 38, X1 = 332, Y0 = 26, Y1 = 208, T0 = 15, T1 = 120;
    const sx = t => X0 + (X1 - X0) * (t - T0) / (T1 - T0), sy = v => Y1 - (Y1 - Y0) * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, title);
    ticks.forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, String(v).replace("-", "−")); });
    [30, 60, 90, 120].forEach(t => txt(svg, { x: t === 120 ? X1 - 8 : sx(t), y: Y1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, t + "°"));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 32, "text-anchor": "middle", "font-size": 11, fill: mu }, "angle θ to the own class vector");
    [[-3, "--hot", "4 3", 1.6], [0, "--muted", "4 3", 1.6], [3, "--good", "4 3", 1.6], [z, "--accent", "", 3]].forEach(([q, c, da, w]) => { let d = ""; for (let i = 0; i <= 210; i++) { const t = T0 + (T1 - T0) * i / 210; d += (i ? "L" : "M") + sx(t).toFixed(1) + "," + sy(fn(q, m, t * D2R)).toFixed(1); } svgEl("path", { d, fill: "none", stroke: css(c), "stroke-width": w, "stroke-dasharray": da }, svg); });
  }
  function render() {
    if (!$("#s84adL")) return;
    const z = +$("#s84adZ").value, m = +$("#s84adM").value, q = zh(z), sg = v => (v < 0 ? "−" : "") + Math.abs(v).toFixed(2);
    $("#s84adZo").textContent = (z > 0 ? "+" : z < 0 ? "−" : "") + Math.abs(z).toFixed(1) + " σ"; $("#s84adMo").textContent = m.toFixed(2);
    chart($("#s84adL"), "target logit ÷ s", -1.6, 1, [-1.5, -1, -0.5, 0, 0.5, 1], val, z, m);
    chart($("#s84adG"), "push on the photo: (1 − p) × slope", -0.2, 1.4, [0, 0.5, 1], push, z, m);
    const p = t => push(z, m, t * D2R);
    $("#s84adRes").innerHTML = resCells([
      ["Quality score ẑ", sg(q), "0.33 × (norm − mean) / σ, clipped to ±1"],
      ["Angular margin", sg(-m * q), `g_angle = −m·ẑ (${(-m * q / D2R).toFixed(1).replace("-", "−")}°)`],
      ["Cosine margin", sg(m * q + m), "g_add = m·ẑ + m"],
      ["Acts like", q <= -0.98 ? "ArcFace" : Math.abs(q) < 0.02 ? "CosFace" : q < 0 ? "Arc–CosFace mix" : "beyond CosFace", q > 0.02 ? "negative angular, larger cosine margin" : "of the additive margins"],
      ["Push at 60° / 100°", p(60).toFixed(2) + " / " + p(100).toFixed(2), `very hard gets ${(p(100) / p(60)).toFixed(2)}× the medium one`]
    ]);
  }
  function init() { ["#s84adZ", "#s84adM"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, push };
})();

/* ================= live lab: toy faces, four losses ================= */
/* The core below is the exact code that was run in Node for seeds 1–5. */
const LabCore = (function () {
  const SZ = 14, DX = SZ * SZ, H1 = 64, H2 = 48, DE = 16, NP = 10;
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(u) { return () => { let s = -6; for (let i = 0; i < 12; i++) s += u(); return s; }; }
  const ex = (x) => { if (x < -30) return 0; let y = 1 + x / 1024 * (1 + x / 2048 * (1 + x / 3072)); for (let i = 0; i < 10; i++) y *= y; return y; };
  const ln = (v) => { let y = 0, k = 0; while (v < 0.5) { v *= 2; k--; } const z = (v - 1) / (v + 1), q = z * z; for (let i = 19; i >= 1; i -= 2) y = y * q + 1 / i; return 2 * z * y + k * 0.6931471805599453; };
  /* one toy face: ten identity numbers in [0, 1], and the conditions of the photo */
  const person = (u) => { const p = []; for (let i = 0; i < NP; i++) p.push(u()); return p; };
  const blob = (x, y, cx, cy, sx, sy) => { const a = (x - cx) / sx, b = (y - cy) / sy, r = 1 + (a * a + b * b) / 2; return 1 / (r * r); };
  function photo(p, u, g, D, out, o) {
    const n = D.nuis, dx = 0.12 * n * (2 * u() - 1), dy = 0.12 * n * (2 * u() - 1), si = 0.2 * n * (2 * u() - 1), co = Math.sqrt(1 - si * si), sc = 1 + 0.12 * n * (2 * u() - 1);
    const yaw = 0.35 * n * (2 * u() - 1), lx = 0.45 * n * (2 * u() - 1), ly = 0.3 * n * (2 * u() - 1), gain = 1 + 0.4 * n * (2 * u() - 1), smile = 0.12 * n * (2 * u() - 1), low = u() < D.low;
    const fw = 0.62 + 0.24 * p[0], fh = 0.8 + 0.2 * p[1], ed = 0.24 + 0.2 * p[2], ey = -0.3 + 0.24 * p[3], es = 0.09 + 0.09 * p[4], bw = 0.12 + 0.2 * p[5], nl = 0.1 + 0.25 * p[6], mw = 0.14 + 0.24 * p[7], my = 0.38 + 0.2 * p[8], hair = -0.85 + 0.35 * p[9];
    const im = new Float64Array(DX);
    for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) {
      const X0 = (c + 0.5) / SZ * 2.2 - 1.1 - dx, Y0 = (r + 0.5) / SZ * 2.2 - 1.1 - dy, x = (co * X0 + si * Y0) / sc, y = (co * Y0 - si * X0) / sc;
      const e = (x * x) / (fw * fw) + (y * y) / (fh * fh), fin = 1 / (1 + e * e * e * e * e * e), xs = x + yaw * (1 - Math.min(1, x * x)) * 0.5;
      let v = 0.75 - 0.5 * blob(xs, y, -ed, ey, es, es * 0.8) - 0.5 * blob(xs, y, ed, ey, es, es * 0.8) - 0.3 * blob(xs, y, -ed, ey - 0.2, bw, 0.05) - 0.3 * blob(xs, y, ed, ey - 0.2, bw, 0.05)
        - 0.22 * blob(xs * 1.1, y, yaw * 0.2, ey + 0.1 + nl, 0.07, nl * 0.6) - 0.45 * blob(xs, y + (x * x) * smile * 6, 0, my, mw, 0.07);
      const h = (hair - y) * 8, hs = 0.5 + 0.5 * h / (1 + (h < 0 ? -h : h)); v = v * (1 - hs) + 0.12 * hs;
      im[r * SZ + c] = 0.1 + fin * (v * (1 + lx * x + ly * y) * gain - 0.1);
    }
    if (low) for (let k = 0; k < 3; k++) { const t = im.slice(); for (let r = 0; r < SZ; r++) for (let c = 0; c < SZ; c++) { let s = 0, w = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const rr = r + a, cc = c + b; if (rr >= 0 && cc >= 0 && rr < SZ && cc < SZ) { s += t[rr * SZ + cc]; w++; } } im[r * SZ + c] = s / w; } }
    const nz = low ? 2.5 * D.noise : D.noise; for (let i = 0; i < DX; i++) out[o + i] = (im[i] + nz * g() - 0.35) * 4;
    return low;
  }
  function makeSet(nc, m, seed, D) { const u = rngU(seed), g = gaussOf(u), n = nc * m, X = new Float32Array(n * DX), y = new Int32Array(n), low = new Uint8Array(n); for (let c = 0; c < nc; c++) { const p = person(u); for (let k = 0; k < m; k++) { low[c * m + k] = photo(p, u, g, D, X, (c * m + k) * DX) ? 1 : 0; y[c * m + k] = c; } } return { n, nc, m, X, y, low }; }
  /* layers */
  function par(n) { return { P: new Float32Array(n), G: new Float32Array(n), M: new Float32Array(n), V: new Float32Array(n) }; }
  function fc(i, o, g, gain) { const W = par(i * o), b = par(o), s = gain * Math.sqrt(2 / i); for (let k = 0; k < W.P.length; k++) W.P[k] = g() * s; return { i, o, W, b }; }
  function fF(L, X, n, relu) {
    const { i: I, o: O } = L, W = L.W.P, b = L.b.P, Y = new Float32Array(n * O);
    for (let r = 0; r < n; r++) {
      const yo = r * O, xo = r * I; for (let o = 0; o < O; o++) Y[yo + o] = b[o];
      for (let k = 0; k < I; k += 4) { const x0 = X[xo + k], x1 = X[xo + k + 1], x2 = X[xo + k + 2], x3 = X[xo + k + 3], w = k * O, w1 = w + O, w2 = w1 + O, w3 = w2 + O; for (let o = 0; o < O; o++) Y[yo + o] += x0 * W[w + o] + x1 * W[w1 + o] + x2 * W[w2 + o] + x3 * W[w3 + o]; }
      if (relu) for (let o = 0; o < O; o++) if (Y[yo + o] < 0) Y[yo + o] = 0;
    }
    return Y;
  }
  function fB(L, X, n, dY, need) {
    const { i: I, o: O } = L, W = L.W.P, gW = L.W.G, gb = L.b.G, dX = need ? new Float32Array(n * I) : null;
    for (let r = 0; r < n; r += 4) for (let k = 0; k < I; k++) { const w = k * O, x0 = X[r * I + k], x1 = X[(r + 1) * I + k], x2 = X[(r + 2) * I + k], x3 = X[(r + 3) * I + k], y0 = r * O, y1 = y0 + O, y2 = y1 + O, y3 = y2 + O; for (let o = 0; o < O; o++) gW[w + o] += x0 * dY[y0 + o] + x1 * dY[y1 + o] + x2 * dY[y2 + o] + x3 * dY[y3 + o]; }
    for (let r = 0; r < n; r++) { const yo = r * O; for (let o = 0; o < O; o++) gb[o] += dY[yo + o]; if (need) for (let k = 0; k < I; k++) { const w = k * O; let s = 0; for (let o = 0; o < O; o++) s += W[w + o] * dY[yo + o]; dX[r * I + k] = s; } }
    return dX;
  }
  function adam(net, lr) { net.b1 *= 0.9; net.b2 *= 0.999; const c1 = 1 - net.b1, c2 = 1 - net.b2; for (const p of net.params) { const { P, G, M, V } = p; for (let k = 0; k < P.length; k++) { const q = G[k]; M[k] = 0.9 * M[k] + 0.1 * q; V[k] = 0.999 * V[k] + 0.001 * q * q; P[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); G[k] = 0; } } }
  function makeNet(seed, nc) { const g = gaussOf(rngU(seed)), L = [fc(DX, H1, g, 1), fc(H1, H2, g, 1), fc(H2, DE, g, 0.7)], C = par(nc * DE); for (let k = 0; k < C.P.length; k++) C.P[k] = g() * 0.25; return { L, C, nc, b1: 1, b2: 1, params: [...L.flatMap(l => [l.W, l.b]), C] }; }
  function forward(net, X, n) { const [A, B, C] = net.L, a1 = fF(A, X, n, true), a2 = fF(B, a1, n, true), f = fF(C, a2, n, false); return { X, n, a1, a2, f }; }
  function backward(net, c, df) { const [A, B, C] = net.L, n = c.n, d2 = fB(C, c.a2, n, df, true); for (let i = 0; i < d2.length; i++) if (c.a2[i] <= 0) d2[i] = 0; const d1 = fB(B, c.a1, n, d2, true); for (let i = 0; i < d1.length; i++) if (c.a1[i] <= 0) d1[i] = 0; fB(A, c.X, n, d1, false); }
  /* the classifier head. kind: soft (plain), norm, cos (CosFace), arc (ArcFace). cm, sm = cos m, sin m */
  function head(net, f, n, y, o, back) {
    const K = net.nc, W = net.C.P, dW = net.C.G, plain = o.kind === "soft", s = plain ? 1 : o.s, df = new Float32Array(n * DE), U = new Float32Array(K * DE), wn = new Float64Array(K).fill(1), lo = new Float64Array(K), cs = new Float64Array(K);
    for (let c = 0; c < K; c++) { if (!plain) { let q = 1e-12; for (let k = 0; k < DE; k++) q += W[c * DE + k] * W[c * DE + k]; wn[c] = Math.sqrt(q); } for (let k = 0; k < DE; k++) U[c * DE + k] = W[c * DE + k] / wn[c]; }
    const gU = new Float64Array(K * DE), x = new Float64Array(DE), gx = new Float64Array(DE);
    let L = 0, ok = 0;
    for (let r = 0; r < n; r++) {
      let fn = 1; if (!plain) { fn = 1e-12; for (let k = 0; k < DE; k++) fn += f[r * DE + k] * f[r * DE + k]; fn = Math.sqrt(fn); }
      for (let k = 0; k < DE; k++) { x[k] = f[r * DE + k] / fn; gx[k] = 0; }
      const t = y[r]; let mx = -1e9, bc = 0, bv = -1e9;
      for (let c = 0; c < K; c++) { const w = c * DE; let d = 0; for (let k = 0; k < DE; k++) d += x[k] * U[w + k]; cs[c] = d; if (d > bv) { bv = d; bc = c; } lo[c] = s * d; }
      if (bc === t) ok++;
      let slope = 1; /* d(target logit / s) / d cos */
      if (o.kind === "cos") lo[t] = s * (cs[t] - o.m);
      if (o.kind === "arc") { const c = Math.max(-0.9999, Math.min(0.9999, cs[t])), sn = Math.sqrt(1 - c * c); if (c > -o.cm) { lo[t] = s * (c * o.cm - sn * o.sm); slope = o.cm + c / sn * o.sm; } else lo[t] = s * (c - o.m * o.sm); }
      for (let c = 0; c < K; c++) if (lo[c] > mx) mx = lo[c];
      let den = 0; for (let c = 0; c < K; c++) { lo[c] = ex(lo[c] - mx); den += lo[c]; }
      L -= ln(Math.max(1e-13, lo[t] / den));
      if (back) {
        for (let c = 0; c < K; c++) { const p = lo[c] / den, ga = (c === t ? (p - 1) * slope : p) * s / n, w = c * DE; if (ga < 1e-9 && ga > -1e-9) continue; for (let k = 0; k < DE; k++) { gx[k] += ga * U[w + k]; gU[w + k] += ga * x[k]; } }
        let d = 0; if (!plain) for (let k = 0; k < DE; k++) d += gx[k] * x[k]; for (let k = 0; k < DE; k++) df[r * DE + k] = (gx[k] - d * x[k]) / fn; /* back through the normalization */
      }
    }
    if (back) for (let c = 0; c < K; c++) { const w = c * DE; let d = 0; if (!plain) for (let k = 0; k < DE; k++) d += gU[w + k] * U[w + k]; for (let k = 0; k < DE; k++) dW[w + k] += (gU[w + k] - d * U[w + k]) / wn[c]; }
    return { L: L / n, acc: ok / n, df };
  }
  /* cosines of all pairs; TAR at a FAR, EER */
  function verify(net, set, keepLow) {
    const { n, y } = set, f = forward(net, set.X, n).f, Z = new Float32Array(n * DE); let nrm = 0;
    for (let i = 0; i < n; i++) { let q = 1e-12; for (let k = 0; k < DE; k++) q += f[i * DE + k] ** 2; q = Math.sqrt(q); nrm += q / n; for (let k = 0; k < DE; k++) Z[i * DE + k] = f[i * DE + k] / q; }
    const gen = [], imp = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { let d = 0; for (let k = 0; k < DE; k++) d += Z[i * DE + k] * Z[j * DE + k]; (y[i] === y[j] ? gen : imp).push(d); }
    const I = Float64Array.from(imp).sort(), G = Float64Array.from(gen).sort(), ge = (A, t) => { let lo = 0, hi = A.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m] < t) lo = m + 1; else hi = m; } return (A.length - lo) / A.length; };
    const tar = (far) => { const k = Math.floor(far * I.length), t = I[I.length - 1 - k]; let lo = 0, hi = G.length; while (lo < hi) { const m = (lo + hi) >> 1; if (G[m] <= t) lo = m + 1; else hi = m; } return { t, v: (G.length - lo) / G.length }; };
    let a = -1, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (ge(I, m) > 1 - ge(G, m)) a = m; else b = m; }
    const mean = (A) => { let q = 0; for (const v of A) q += v; return q / A.length; };
    return { t2: tar(1e-2).v, t3: tar(1e-3).v, th3: tar(1e-3).t, t4: tar(1e-4).v, eer: ge(I, a), mg: mean(G), mi: mean(I), hi: I[I.length - 1], nrm, G, I };
  }
  /* sin by its Taylor series, cos v = 1 − 2 sin²(v/2) */
  const sinT = (v) => { const q = v * v; let y = 1; for (let i = 15; i >= 3; i -= 2) y = 1 - y * q / (i * (i - 1)); return y * v; }, cosT = (v) => { const h = sinT(v / 2); return 1 - 2 * h * h; };
  const DEF = { kind: "arc", s: 16, m: 0.3, nc: 200, per: 20, held: 160, hper: 8, B: 64, steps: 1000, lr: 0.01, wrong: 0, warm: 0, nuis: 0.4, noise: 0.03, low: 0, seed: 1 };
  function job(cfg) {
    const o = Object.assign({}, DEF, cfg); o.cm = cosT(o.m); o.sm = sinT(o.m); const D = { nuis: o.nuis, noise: o.noise, low: o.low }, tr = makeSet(o.nc, o.per, 100 + o.seed, D), te = makeSet(o.held, o.hper, 900 + o.seed, D), net = makeNet(o.seed, o.nc), u = rngU(o.seed * 77 + 5);
    const yn = tr.y.slice(); if (o.wrong) for (let i = 0; i < tr.n; i++) if (u() < o.wrong) { const k = Math.floor(u() * (o.nc - 1)); yn[i] = k >= tr.y[i] ? k + 1 : k; }
    const q = Object.assign({}, o), J = { o, tr, te, net, yn, s: 0, loss: [], acc: [] }, X = new Float32Array(o.B * DX), yb = new Int32Array(o.B);
    J.step = () => { J.s++; for (let b = 0; b < o.B; b++) { const i = Math.floor(u() * tr.n); X.set(tr.X.subarray(i * DX, (i + 1) * DX), b * DX); yb[b] = yn[i]; }
      if (o.warm) { q.m = o.m * Math.min(1, J.s / o.warm); q.cm = cosT(q.m); q.sm = sinT(q.m); }
      const c = forward(net, X, o.B), h = head(net, c.f, o.B, yb, q, true); backward(net, c, h.df); adam(net, o.lr * (0.02 + 0.98 * (1 - (J.s - 1) / o.steps))); J.loss.push(h.L); J.acc.push(h.acc); };
    J.eval = () => verify(net, te);
    J.trainAcc = () => head(net, forward(net, tr.X, tr.n).f, tr.n, tr.y, Object.assign({}, o, { kind: o.kind === "soft" ? "soft" : "norm" }), false).acc;
    J.trainVer = () => { const n = Math.min(o.held, o.nc) * o.hper, X = new Float32Array(n * DX), y = new Int32Array(n); for (let i = 0; i < n; i++) { const c = Math.floor(i / o.hper), j = c * o.per + i % o.hper; X.set(tr.X.subarray(j * DX, (j + 1) * DX), i * DX); y[i] = c; } return verify(net, { n, X, y }); };
    /* angles (cosines) of training samples to their own centre and to the nearest other */
    J.angles = () => { const f = forward(net, tr.X, tr.n).f, W = net.C.P, K = o.nc, own = [], oth = []; const wn = []; for (let c = 0; c < K; c++) { let q = 0; for (let k = 0; k < DE; k++) q += W[c * DE + k] ** 2; wn.push(Math.sqrt(q)); }
      for (let i = 0; i < tr.n; i++) { let q = 0; for (let k = 0; k < DE; k++) q += f[i * DE + k] ** 2; q = Math.sqrt(q); let bo = -2, me = 0; for (let c = 0; c < K; c++) { let d = 0; for (let k = 0; k < DE; k++) d += f[i * DE + k] * W[c * DE + k]; d /= q * wn[c]; if (c === tr.y[i]) me = d; else if (d > bo) bo = d; } own.push(me); oth.push(bo); } return { own, oth }; };
    return J;
  }
  return { job, verify, forward, makeSet, photo, person, rngU, gaussOf, head, makeNet, backward, SZ, DX, DE, DEF };
})();
const Lab = (function () {
  /* ranges over seeds 1–5 measured in Node with this exact code: kind|s|m|wrong labels|warm-up → [min, max]; t3m: the mean */
  const BANDS = {"soft|1|0|0|0":{"t3":[0.283,0.398],"t2":[0.704,0.847],"eer":[0.0347,0.0534],"tr":[0.825,0.963],"own":[38.5,41.8],"oth":[38.5,43.0],"mi":[0.03,0.08],"t3m":0.353},"norm|8|0|0|0":{"t3":[0.363,0.497],"t2":[0.787,0.877],"eer":[0.0292,0.0419],"tr":[0.867,0.955],"own":[22.9,25.1],"oth":[35.3,40.3],"mi":[0.0,0.01],"t3m":0.439},"cos|8|0.1|0|0":{"t3":[0.395,0.509],"t2":[0.818,0.876],"eer":[0.0324,0.0387],"tr":[0.875,0.951],"own":[22.8,24.0],"oth":[35.7,40.8],"mi":[-0.0,0.01],"t3m":0.447},"cos|8|0.3|0|0":{"t3":[0.406,0.485],"t2":[0.84,0.878],"eer":[0.0306,0.0404],"tr":[0.901,0.958],"own":[22.6,24.0],"oth":[37.2,41.4],"mi":[-0.0,0.01],"t3m":0.456},"cos|8|0.5|0|0":{"t3":[0.389,0.488],"t2":[0.82,0.876],"eer":[0.0313,0.0396],"tr":[0.883,0.956],"own":[22.4,24.7],"oth":[37.2,41.8],"mi":[0.0,0.01],"t3m":0.451},"arc|8|0.1|0|0":{"t3":[0.401,0.521],"t2":[0.823,0.882],"eer":[0.0291,0.0411],"tr":[0.901,0.952],"own":[20.1,20.7],"oth":[33.5,37.9],"mi":[-0.0,0.01],"t3m":0.461},"arc|8|0.3|0|0":{"t3":[0.392,0.5],"t2":[0.821,0.881],"eer":[0.0288,0.0393],"tr":[0.905,0.95],"own":[16.7,18.3],"oth":[30.2,35.7],"mi":[-0.0,0.01],"t3m":0.468},"arc|8|0.5|0|0":{"t3":[0.117,0.49],"t2":[0.402,0.901],"eer":[0.025,0.1214],"tr":[0.199,0.937],"own":[14.3,151.5],"oth":[26.6,151.1],"mi":[-0.0,0.94],"t3m":0.385},"norm|16|0|0|0":{"t3":[0.393,0.469],"t2":[0.819,0.849],"eer":[0.0368,0.0404],"tr":[0.906,0.937],"own":[32.4,35.7],"oth":[42.4,43.6],"mi":[0.0,0.01],"t3m":0.427},"cos|16|0.1|0|0":{"t3":[0.38,0.462],"t2":[0.821,0.852],"eer":[0.0331,0.0388],"tr":[0.909,0.935],"own":[29.8,33.0],"oth":[42.1,43.5],"mi":[-0.0,0.01],"t3m":0.438},"cos|16|0.3|0|0":{"t3":[0.417,0.473],"t2":[0.827,0.856],"eer":[0.0348,0.0434],"tr":[0.899,0.924],"own":[28.8,31.9],"oth":[42.5,43.5],"mi":[-0.0,0.01],"t3m":0.447},"cos|16|0.5|0|0":{"t3":[0.394,0.471],"t2":[0.821,0.855],"eer":[0.0354,0.0416],"tr":[0.886,0.927],"own":[28.8,31.7],"oth":[42.6,43.9],"mi":[-0.0,0.01],"t3m":0.437},"arc|16|0.1|0|0":{"t3":[0.388,0.468],"t2":[0.821,0.854],"eer":[0.0351,0.0409],"tr":[0.898,0.955],"own":[25.1,27.1],"oth":[36.5,38.5],"mi":[0.0,0.02],"t3m":0.433},"arc|16|0.3|0|0":{"t3":[0.396,0.498],"t2":[0.839,0.877],"eer":[0.031,0.0348],"tr":[0.908,0.945],"own":[16.8,18.1],"oth":[30.4,32.8],"mi":[0.01,0.01],"t3m":0.46},"arc|16|0.5|0|0":{"t3":[0.145,0.486],"t2":[0.495,0.872],"eer":[0.0306,0.0817],"tr":[0.182,0.937],"own":[15.0,151.8],"oth":[28.7,151.1],"mi":[0.0,0.94],"t3m":0.335},"norm|64|0|0|0":{"t3":[0.188,0.355],"t2":[0.552,0.769],"eer":[0.0466,0.0789],"tr":[0.55,0.841],"own":[57.0,64.5],"oth":[58.7,64.5],"mi":[0.48,0.71],"t3m":0.258},"cos|64|0.1|0|0":{"t3":[0.22,0.401],"t2":[0.606,0.821],"eer":[0.0379,0.0715],"tr":[0.601,0.876],"own":[45.8,60.1],"oth":[50.7,60.7],"mi":[0.14,0.58],"t3m":0.284},"cos|64|0.3|0|0":{"t3":[0.22,0.402],"t2":[0.602,0.822],"eer":[0.038,0.0717],"tr":[0.587,0.845],"own":[44.1,60.5],"oth":[50.1,61.0],"mi":[0.09,0.6],"t3m":0.293},"cos|64|0.5|0|0":{"t3":[0.22,0.401],"t2":[0.601,0.821],"eer":[0.0384,0.0717],"tr":[0.587,0.844],"own":[44.1,60.5],"oth":[50.1,61.0],"mi":[0.09,0.6],"t3m":0.293},"arc|64|0.1|0|0":{"t3":[0.221,0.4],"t2":[0.612,0.811],"eer":[0.0388,0.0698],"tr":[0.653,0.899],"own":[37.0,44.7],"oth":[41.0,46.6],"mi":[0.12,0.37],"t3m":0.297},"arc|64|0.3|0|0":{"t3":[0.305,0.421],"t2":[0.726,0.811],"eer":[0.0398,0.0539],"tr":[0.762,0.889],"own":[20.1,24.6],"oth":[26.7,32.8],"mi":[0.15,0.36],"t3m":0.351},"arc|64|0.5|0|0":{"t3":[0.195,0.283],"t2":[0.546,0.664],"eer":[0.0588,0.0879],"tr":[0.049,0.712],"own":[35.3,151.7],"oth":[39.5,151.1],"mi":[0.12,1.0],"t3m":0.231},"soft|1|0|0.2|0":{"t3":[0.226,0.358],"t2":[0.657,0.773],"eer":[0.0469,0.0621],"tr":[0.675,0.799],"own":[46.3,48.1],"oth":[47.3,49.3],"mi":[0.08,0.16],"t3m":0.291},"norm|8|0|0.2|0":{"t3":[0.324,0.376],"t2":[0.734,0.772],"eer":[0.0473,0.0554],"tr":[0.743,0.814],"own":[36.4,38.9],"oth":[44.2,44.7],"mi":[0.01,0.02],"t3m":0.345},"cos|8|0.1|0.2|0":{"t3":[0.335,0.373],"t2":[0.743,0.776],"eer":[0.0454,0.0559],"tr":[0.781,0.806],"own":[35.5,36.4],"oth":[43.0,43.8],"mi":[0.01,0.02],"t3m":0.355},"cos|8|0.3|0.2|0":{"t3":[0.357,0.388],"t2":[0.758,0.793],"eer":[0.0437,0.0565],"tr":[0.779,0.818],"own":[33.8,35.3],"oth":[42.7,43.2],"mi":[0.0,0.01],"t3m":0.368},"cos|8|0.5|0.2|0":{"t3":[0.354,0.384],"t2":[0.766,0.8],"eer":[0.0437,0.0518],"tr":[0.795,0.819],"own":[33.2,34.5],"oth":[42.4,43.5],"mi":[0.0,0.01],"t3m":0.367},"arc|8|0.1|0.2|0":{"t3":[0.357,0.403],"t2":[0.764,0.806],"eer":[0.0433,0.0491],"tr":[0.804,0.847],"own":[31.0,33.1],"oth":[40.5,41.3],"mi":[0.01,0.01],"t3m":0.373},"arc|8|0.3|0.2|0":{"t3":[0.357,0.405],"t2":[0.794,0.814],"eer":[0.0401,0.0446],"tr":[0.844,0.865],"own":[23.3,24.4],"oth":[34.2,35.5],"mi":[0.01,0.02],"t3m":0.38},"arc|8|0.5|0.2|0":{"t3":[0.159,0.196],"t2":[0.498,0.553],"eer":[0.0763,0.0924],"tr":[0.151,0.264],"own":[151.6,151.7],"oth":[150.8,151.1],"mi":[0.94,0.94],"t3m":0.18},"norm|16|0|0.2|0":{"t3":[0.252,0.311],"t2":[0.638,0.71],"eer":[0.0566,0.0717],"tr":[0.621,0.665],"own":[58.7,60.8],"oth":[60.2,62.0],"mi":[0.42,0.47],"t3m":0.278},"cos|16|0.1|0.2|0":{"t3":[0.253,0.334],"t2":[0.634,0.736],"eer":[0.0544,0.075],"tr":[0.614,0.709],"own":[54.5,57.6],"oth":[57.2,59.1],"mi":[0.3,0.38],"t3m":0.285},"cos|16|0.3|0.2|0":{"t3":[0.274,0.325],"t2":[0.657,0.735],"eer":[0.0547,0.0731],"tr":[0.615,0.703],"own":[52.2,56.5],"oth":[55.4,57.9],"mi":[0.24,0.33],"t3m":0.294},"cos|16|0.5|0.2|0":{"t3":[0.262,0.311],"t2":[0.656,0.742],"eer":[0.0561,0.074],"tr":[0.6,0.719],"own":[51.2,56.8],"oth":[54.9,58.3],"mi":[0.21,0.32],"t3m":0.294},"arc|16|0.1|0.2|0":{"t3":[0.245,0.31],"t2":[0.684,0.731],"eer":[0.054,0.0623],"tr":[0.678,0.714],"own":[47.5,52.2],"oth":[50.4,54.3],"mi":[0.22,0.24],"t3m":0.293},"arc|16|0.3|0.2|0":{"t3":[0.293,0.385],"t2":[0.685,0.765],"eer":[0.049,0.0667],"tr":[0.691,0.774],"own":[36.2,44.1],"oth":[42.0,47.4],"mi":[0.04,0.11],"t3m":0.333},"arc|16|0.5|0.2|0":{"t3":[0.152,0.227],"t2":[0.45,0.635],"eer":[0.0688,0.1015],"tr":[0.14,0.256],"own":[151.8,152.0],"oth":[150.9,151.2],"mi":[0.94,0.95],"t3m":0.176},"norm|64|0|0.2|0":{"t3":[0.115,0.202],"t2":[0.355,0.563],"eer":[0.0799,0.1339],"tr":[0.149,0.288],"own":[76.0,79.3],"oth":[75.2,78.6],"mi":[0.97,0.98],"t3m":0.171},"cos|64|0.1|0.2|0":{"t3":[0.125,0.201],"t2":[0.384,0.547],"eer":[0.079,0.127],"tr":[0.154,0.306],"own":[75.5,78.9],"oth":[74.7,78.2],"mi":[0.97,0.98],"t3m":0.175},"cos|64|0.3|0.2|0":{"t3":[0.125,0.202],"t2":[0.402,0.543],"eer":[0.0799,0.123],"tr":[0.152,0.314],"own":[75.0,78.9],"oth":[74.2,78.1],"mi":[0.97,0.98],"t3m":0.177},"cos|64|0.5|0.2|0":{"t3":[0.125,0.202],"t2":[0.402,0.543],"eer":[0.0799,0.123],"tr":[0.152,0.314],"own":[75.0,78.9],"oth":[74.2,78.1],"mi":[0.97,0.98],"t3m":0.177},"arc|64|0.1|0.2|0":{"t3":[0.125,0.209],"t2":[0.4,0.558],"eer":[0.0737,0.1225],"tr":[0.179,0.375],"own":[61.4,72.4],"oth":[60.4,71.6],"mi":[0.95,0.97],"t3m":0.175},"arc|64|0.3|0.2|0":{"t3":[0.144,0.211],"t2":[0.472,0.573],"eer":[0.0729,0.1003],"tr":[0.181,0.398],"own":[32.4,66.5],"oth":[31.3,65.7],"mi":[0.88,0.96],"t3m":0.185},"arc|64|0.5|0.2|0":{"t3":[0.087,0.127],"t2":[0.306,0.453],"eer":[0.0856,0.1552],"tr":[0.02,0.185],"own":[80.3,152.9],"oth":[79.6,151.7],"mi":[0.98,1.0],"t3m":0.114},"arc|16|0.5|0|1":{"t3":[0.416,0.511],"t2":[0.86,0.876],"eer":[0.0297,0.032],"tr":[0.92,0.94],"own":[15.0,15.3],"oth":[27.9,29.9],"mi":[0.01,0.02],"t3m":0.466},"arc|8|0.5|0|1":{"t3":[0.402,0.551],"t2":[0.84,0.91],"eer":[0.0251,0.0359],"tr":[0.903,0.952],"own":[15.2,16.3],"oth":[27.5,33.0],"mi":[-0.0,0.01],"t3m":0.47},"arc|64|0.5|0|1":{"t3":[0.293,0.458],"t2":[0.711,0.839],"eer":[0.0344,0.0531],"tr":[0.75,0.924],"own":[12.6,22.1],"oth":[18.3,30.0],"mi":[0.13,0.42],"t3m":0.366},"cos|16|0.5|0|1":{"t3":[0.417,0.518],"t2":[0.818,0.867],"eer":[0.0321,0.0418],"tr":[0.883,0.931],"own":[28.4,31.5],"oth":[42.7,45.0],"mi":[0.0,0.01],"t3m":0.453},"cos|8|0.5|0|1":{"t3":[0.387,0.502],"t2":[0.822,0.862],"eer":[0.033,0.0422],"tr":[0.89,0.948],"own":[22.6,24.2],"oth":[37.0,42.1],"mi":[-0.0,0.01],"t3m":0.454},"cos|64|0.5|0|1":{"t3":[0.213,0.375],"t2":[0.596,0.797],"eer":[0.0431,0.0685],"tr":[0.587,0.849],"own":[43.4,60.4],"oth":[50.2,61.0],"mi":[0.08,0.6],"t3m":0.281},"arc|16|0.3|0|1":{"t3":[0.427,0.523],"t2":[0.856,0.879],"eer":[0.0305,0.034],"tr":[0.924,0.951],"own":[17.6,18.3],"oth":[31.2,34.3],"mi":[0.0,0.02],"t3m":0.469},"arc|8|0.3|0|1":{"t3":[0.372,0.536],"t2":[0.802,0.895],"eer":[0.0267,0.0411],"tr":[0.881,0.956],"own":[16.0,17.6],"oth":[27.2,34.6],"mi":[-0.0,0.01],"t3m":0.469},"arc|64|0.3|0|1":{"t3":[0.28,0.452],"t2":[0.679,0.855],"eer":[0.0324,0.06],"tr":[0.704,0.921],"own":[22.5,31.2],"oth":[27.2,34.0],"mi":[0.12,0.38],"t3m":0.34},"cos|16|0.3|0|1":{"t3":[0.412,0.49],"t2":[0.824,0.861],"eer":[0.0337,0.0398],"tr":[0.895,0.933],"own":[28.9,31.3],"oth":[42.9,44.1],"mi":[-0.0,0.01],"t3m":0.45},"cos|8|0.3|0|1":{"t3":[0.416,0.495],"t2":[0.827,0.869],"eer":[0.0319,0.0416],"tr":[0.899,0.944],"own":[22.6,24.0],"oth":[37.7,41.3],"mi":[-0.0,0.01],"t3m":0.45},"cos|64|0.3|0|1":{"t3":[0.196,0.403],"t2":[0.586,0.815],"eer":[0.038,0.069],"tr":[0.6,0.845],"own":[44.3,60.2],"oth":[50.2,60.8],"mi":[0.09,0.59],"t3m":0.289},"arc|16|0.1|0|1":{"t3":[0.403,0.47],"t2":[0.829,0.865],"eer":[0.0313,0.0391],"tr":[0.92,0.947],"own":[25.0,27.5],"oth":[37.2,39.3],"mi":[0.0,0.01],"t3m":0.442},"arc|8|0.1|0|1":{"t3":[0.39,0.552],"t2":[0.831,0.895],"eer":[0.0281,0.0391],"tr":[0.916,0.961],"own":[20.1,20.8],"oth":[34.8,38.9],"mi":[-0.0,0.01],"t3m":0.463},"arc|64|0.1|0|1":{"t3":[0.251,0.419],"t2":[0.646,0.827],"eer":[0.0357,0.0666],"tr":[0.669,0.905],"own":[38.4,48.0],"oth":[43.4,49.3],"mi":[0.13,0.39],"t3m":0.317},"cos|16|0.1|0|1":{"t3":[0.398,0.502],"t2":[0.822,0.861],"eer":[0.0345,0.0424],"tr":[0.906,0.942],"own":[29.7,33.1],"oth":[42.3,43.6],"mi":[0.0,0.01],"t3m":0.445},"cos|8|0.1|0|1":{"t3":[0.38,0.51],"t2":[0.822,0.868],"eer":[0.0329,0.0411],"tr":[0.891,0.95],"own":[22.6,24.7],"oth":[37.2,40.5],"mi":[0.0,0.01],"t3m":0.444},"cos|64|0.1|0|1":{"t3":[0.202,0.412],"t2":[0.584,0.817],"eer":[0.038,0.0723],"tr":[0.565,0.881],"own":[45.9,62.1],"oth":[50.8,62.5],"mi":[0.13,0.65],"t3m":0.28},"arc|16|0.5|0.2|1":{"t3":[0.322,0.386],"t2":[0.722,0.775],"eer":[0.0445,0.0595],"tr":[0.734,0.79],"own":[31.7,38.4],"oth":[38.5,44.2],"mi":[0.02,0.06],"t3m":0.351},"arc|8|0.5|0.2|1":{"t3":[0.375,0.431],"t2":[0.771,0.842],"eer":[0.0361,0.048],"tr":[0.842,0.893],"own":[19.8,20.4],"oth":[31.1,33.4],"mi":[0.01,0.01],"t3m":0.402},"arc|64|0.5|0.2|1":{"t3":[0.152,0.196],"t2":[0.461,0.55],"eer":[0.0819,0.1019],"tr":[0.132,0.333],"own":[33.7,92.1],"oth":[32.5,91.4],"mi":[0.91,0.99],"t3m":0.171},"cos|16|0.5|0.2|1":{"t3":[0.259,0.332],"t2":[0.658,0.721],"eer":[0.0542,0.0665],"tr":[0.667,0.708],"own":[52.5,56.7],"oth":[55.5,58.7],"mi":[0.24,0.32],"t3m":0.297},"cos|8|0.5|0.2|1":{"t3":[0.339,0.375],"t2":[0.739,0.788],"eer":[0.0446,0.0504],"tr":[0.739,0.812],"own":[33.6,37.2],"oth":[42.7,43.6],"mi":[0.01,0.01],"t3m":0.357},"cos|64|0.5|0.2|1":{"t3":[0.109,0.213],"t2":[0.35,0.575],"eer":[0.0768,0.1349],"tr":[0.157,0.311],"own":[75.8,79.0],"oth":[75.0,78.3],"mi":[0.97,0.98],"t3m":0.175},"arc|16|0.3|0.2|1":{"t3":[0.302,0.351],"t2":[0.695,0.765],"eer":[0.0498,0.0623],"tr":[0.702,0.776],"own":[35.0,40.7],"oth":[40.8,45.6],"mi":[0.09,0.16],"t3m":0.325},"arc|8|0.3|0.2|1":{"t3":[0.381,0.408],"t2":[0.771,0.837],"eer":[0.0378,0.0496],"tr":[0.834,0.872],"own":[23.5,25.0],"oth":[35.2,36.1],"mi":[0.01,0.01],"t3m":0.393},"arc|64|0.3|0.2|1":{"t3":[0.128,0.221],"t2":[0.406,0.59],"eer":[0.0738,0.1147],"tr":[0.221,0.361],"own":[42.5,71.6],"oth":[41.4,70.8],"mi":[0.92,0.97],"t3m":0.179},"cos|16|0.3|0.2|1":{"t3":[0.268,0.306],"t2":[0.642,0.719],"eer":[0.0573,0.0737],"tr":[0.644,0.69],"own":[52.7,55.6],"oth":[55.8,58.1],"mi":[0.25,0.3],"t3m":0.286},"cos|8|0.3|0.2|1":{"t3":[0.339,0.376],"t2":[0.744,0.778],"eer":[0.0475,0.0543],"tr":[0.759,0.812],"own":[34.5,36.5],"oth":[42.9,43.6],"mi":[0.01,0.02],"t3m":0.358},"cos|64|0.3|0.2|1":{"t3":[0.108,0.211],"t2":[0.353,0.577],"eer":[0.0771,0.1331],"tr":[0.155,0.308],"own":[75.8,79.0],"oth":[75.0,78.2],"mi":[0.97,0.98],"t3m":0.173},"arc|16|0.1|0.2|1":{"t3":[0.249,0.322],"t2":[0.661,0.725],"eer":[0.0514,0.069],"tr":[0.675,0.738],"own":[47.7,51.6],"oth":[51.0,54.1],"mi":[0.21,0.24],"t3m":0.296},"arc|8|0.1|0.2|1":{"t3":[0.352,0.396],"t2":[0.74,0.794],"eer":[0.0433,0.0509],"tr":[0.753,0.849],"own":[30.8,33.6],"oth":[39.9,41.2],"mi":[0.01,0.01],"t3m":0.373},"arc|64|0.1|0.2|1":{"t3":[0.112,0.215],"t2":[0.36,0.578],"eer":[0.0767,0.1326],"tr":[0.165,0.326],"own":[66.2,74.9],"oth":[65.3,74.2],"mi":[0.96,0.98],"t3m":0.174},"cos|16|0.1|0.2|1":{"t3":[0.263,0.324],"t2":[0.636,0.739],"eer":[0.0567,0.0749],"tr":[0.623,0.704],"own":[54.7,57.2],"oth":[57.1,58.7],"mi":[0.29,0.34],"t3m":0.288},"cos|8|0.1|0.2|1":{"t3":[0.324,0.363],"t2":[0.71,0.788],"eer":[0.0446,0.0596],"tr":[0.737,0.835],"own":[34.3,38.1],"oth":[43.2,44.0],"mi":[0.01,0.01],"t3m":0.343},"cos|64|0.1|0.2|1":{"t3":[0.109,0.211],"t2":[0.356,0.573],"eer":[0.0786,0.1326],"tr":[0.154,0.311],"own":[75.9,79.1],"oth":[75.0,78.4],"mi":[0.97,0.98],"t3m":0.173}};
  const NAME = { soft: "Plain softmax", norm: "Normalized softmax", cos: "CosFace", arc: "ArcFace" }, COL = { soft: "--muted", norm: "--hot", cos: "--good", arc: "--accent" };
  const KINDS = ["soft", "norm", "cos", "arc"];
  let kind = "arc", s = 16, m = 0.3, wrong = 0, seed = 1, warm = false, J = null, raf = 0, phase = "", t0 = 0, last = null, faces = null;
  const results = {}, order = [];
  const conf = (k) => { const q = k === "soft" || k === "norm"; return { kind: k, s: k === "soft" ? 1 : s, m: q ? 0 : m, wrong, seed, warm: warm && !q ? 300 : 0 }; }, cur = () => conf(kind);
  const bk = (o) => `${o.kind}|${o.s}|${o.m}|${o.wrong}|${o.warm ? 1 : 0}`, key = (o) => bk(o) + "|" + o.seed;
  const label = (o) => NAME[o.kind] + (o.kind === "soft" ? "" : `, s = ${o.s}`) + (o.m ? `, m = ${o.m}` : "") + (o.warm ? " (warmed up)" : "") + (o.wrong ? `, ${100 * o.wrong}% wrong labels` : "");
  const deg = (c) => Math.acos(Math.max(-1, Math.min(1, c))) / D2R, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  function start() { if (J) return; const o = cur(); J = { o, wait: true }; t0 = performance.now(); phase = "init"; buttons(true); render(); raf = requestAnimationFrame(frame); }
  function frame() {
    if (!J) return; const tf = performance.now();
    if (phase === "init") { J = Object.assign(LabCore.job(J.o), { ui: J.o }); phase = "train"; t0 = performance.now(); }
    else if (phase === "train") { do { J.step(); } while (J.s < J.o.steps && performance.now() - tf < 40); if (J.s >= J.o.steps) phase = "eval"; }
    else { const e = J.eval(), an = J.angles(), k = key(J.ui); results[k] = { o: J.ui, e, tr: J.trainAcc(), own: an.own.map(deg), oth: an.oth.map(deg), loss: J.loss.slice(), sec: (performance.now() - t0) / 1000 }; if (!order.includes(k)) order.push(k); last = k; J = null; phase = ""; raf = 0; buttons(false); render(); return; }
    status(); raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; phase = ""; buttons(false); }
  function buttons(busy) { const a = $("#s84lbRun"), b = $("#s84lbStop"); if (!a) return; a.disabled = busy; b.disabled = !busy; a.textContent = busy ? "Training…" : "Train"; }
  function band(name, f) { const b = BANDS[bk(cur())]; return b && b[name] ? `seeds 1–5: ${f(b[name][0])}–${f(b[name][1])}` : ""; }
  function status() {
    const st = $("#s84lbStat"), o = cur(), R = results[key(o)]; if (!st) return;
    if (J) st.textContent = phase === "init" ? "Drawing the faces…" : phase === "eval" ? "Comparing all pairs of held-out photos…" : `${label(J.ui)}, seed ${J.ui.seed}: step ${J.s} of ${J.o.steps}, ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    else if (R) st.textContent = `${label(o)}, seed ${o.seed}: trained in ${R.sec.toFixed(1)} s. Final training loss ${mean(R.loss.slice(-50)).toFixed(2)}.`;
    else st.textContent = `${label(o)}, seed ${o.seed}: not trained yet. Press Train.`;
  }
  function render() {
    if (!$("#s84lbStat")) return;
    status();
    const o = cur(), R = results[key(o)], off = o.kind === "soft" || o.kind === "norm";
    $("#s84lbM").classList.toggle("s84-off", off); $("#s84lbS").classList.toggle("s84-off", o.kind === "soft"); $("#s84lbWarmL").classList.toggle("s84-off", off);
    const p0 = v => pct(v, 0), d1 = v => v.toFixed(0) + "°";
    $("#s84lbRes").innerHTML = resCells([
      ["TAR at FAR 0.1%", R ? pct(R.e.t3) : "–", band("t3", p0)],
      ["TAR at FAR 1%", R ? pct(R.e.t2) : "–", band("t2", p0)],
      ["Equal error rate", R ? pct(R.e.eer) : "–", band("eer", v => pct(v))],
      ["Training accuracy", R ? pct(R.tr) : "–", band("tr", p0)],
      ["Angle to own class vector", R ? mean(R.own).toFixed(1) + "°" : "–", band("own", d1)],
      ["Angle to nearest other", R ? mean(R.oth).toFixed(1) + "°" : "–", band("oth", d1)]
    ]);
    renderFaces(); renderPairs(R); renderAngles(R); renderRuns();
  }
  function hist(svg, title, X, lo, hi, nb, sets, foot) {
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), X0 = 10, X1 = 332, Y0 = 40, Y1 = 150;
    svg.innerHTML = ""; txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, title);
    svgEl("line", { x1: X0, x2: X1, y1: Y1, y2: Y1, stroke: line }, svg);
    const px = v => X0 + (X1 - X0) * (v - lo) / (hi - lo);
    X.forEach(v => txt(svg, { x: Math.max(X0 + 6, Math.min(X1 - 10, px(v[0]))), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, v[1]));
    if (foot) txt(svg, { x: (X0 + X1) / 2, y: Y1 + 31, "text-anchor": "middle", "font-size": 11, fill: mu }, foot);
    sets.forEach((q, i) => {
      txt(svg, { x: X0 + i * 165, y: 31, "font-size": 11, fill: css(q.col), "font-weight": 600 }, q.name);
      if (!q.v) return; const n = new Float64Array(nb); for (const v of q.v) n[Math.max(0, Math.min(nb - 1, Math.floor((v - lo) / (hi - lo) * nb)))]++;
      const mx = Math.max(...n); let d = `M${X0},${Y1}`; for (let k = 0; k < nb; k++) { const y = Y1 - (Y1 - Y0) * n[k] / mx; d += `L${(X0 + (X1 - X0) * k / nb).toFixed(1)},${y.toFixed(1)}L${(X0 + (X1 - X0) * (k + 1) / nb).toFixed(1)},${y.toFixed(1)}`; }
      svgEl("path", { d: d + `L${X1},${Y1}Z`, fill: css(q.col), "fill-opacity": 0.28, stroke: css(q.col), "stroke-width": 1.4 }, svg);
    });
    if (!sets[0].v) txt(svg, { x: (X0 + X1) / 2, y: 100, "text-anchor": "middle", "font-size": 12, fill: mu }, "press Train");
    return px;
  }
  function renderPairs(R) {
    const svg = $("#s84lbPairs"), px = hist(svg, "held-out people: cosine of photo pairs", [[-1, "−1"], [-0.5, "−0.5"], [0, "0"], [0.5, "0.5"], [1, "1"]], -1, 1, 50, [{ name: "different people", col: "--hot", v: R && R.e.I }, { name: "same person", col: "--accent", v: R && R.e.G }], "cosine similarity (peaks scaled to equal height)");
    if (R) { const x = px(R.e.th3), ink = css("--ink"); svgEl("line", { x1: x, x2: x, y1: 38, y2: 150, stroke: ink, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: x - 4, y: 50, "text-anchor": "end", "font-size": 11, fill: ink }, "FAR 0.1%"); }
  }
  function renderAngles(R) { hist($("#s84lbAng"), "training photos: angle to class vectors", [[0, "0°"], [45, "45°"], [90, "90°"], [135, "135°"], [180, "180°"]], 0, 180, 60, [{ name: "own", col: "--accent", v: R && R.own }, { name: "nearest other", col: "--hot", v: R && R.oth }], "angle in degrees"); }
  function renderRuns() {
    const svg = $("#s84lbRuns"); svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), X0 = 134, X1 = 326, lo = 0.1, hi = 0.6, px = v => X0 + (X1 - X0) * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, `TAR at FAR 0.1%, s = ${s}, m = ${m}` + (wrong ? ", 20% wrong" : ""));
    [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].forEach(v => { svgEl("line", { x1: px(v), x2: px(v), y1: 24, y2: 150, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: px(v), y: 165, "text-anchor": "middle", "font-size": 11, fill: mu }, 100 * v + "%"); });
    ["soft", "norm", "cos", "arc"].forEach((k, i) => {
      const q = conf(k), b = BANDS[bk(q)], y = 42 + i * 30, c = css(COL[k]);
      txt(svg, { x: 4, y: y + 4, "font-size": 11, fill: k === kind ? ink : mu, "font-weight": k === kind ? 700 : 400 }, NAME[k]);
      if (b) { svgEl("rect", { x: px(b.t3[0]), y: y - 6, width: Math.max(2, px(b.t3[1]) - px(b.t3[0])), height: 12, rx: 3, fill: c, opacity: 0.3 }, svg); svgEl("line", { x1: px(b.t3m), x2: px(b.t3m), y1: y - 8, y2: y + 8, stroke: c, "stroke-width": 2.5 }, svg); }
      order.forEach(r => { const x = results[r]; if (bk(x.o) === bk(q)) svgEl("circle", { cx: px(x.e.t3), cy: y, r: 4, fill: c, stroke: css("--surface"), "stroke-width": 1.2 }, svg); });
    });
    txt(svg, { x: 4, y: 182, "font-size": 11, fill: mu }, "bar: seeds 1–5 · tick: their mean · dots: your runs");
  }
  function renderFaces() {
    const cv = $("#s84lbFaces"); if (!cv) return; if (cv.dataset.seed === String(seed)) return;
    const n = LabCore.SZ, set = LabCore.makeSet(3, 8, 900 + seed, { nuis: 0.4, noise: 0.03, low: 0 }), g = 2, W = 8 * (n + g) - g, H = 3 * (n + g) - g;
    cv.width = W; cv.height = H; const ctx = cv.getContext("2d"), im = ctx.createImageData(W, H);
    for (let i = 0; i < 24; i++) { const r = Math.floor(i / 8), c = i % 8; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const v = Math.max(0, Math.min(255, Math.round(255 * (set.X[i * n * n + a * n + b] / 4 + 0.35)))), q = 4 * ((r * (n + g) + a) * W + c * (n + g) + b); im.data[q] = im.data[q + 1] = im.data[q + 2] = v; im.data[q + 3] = 255; } }
    ctx.putImageData(im, 0, 0); cv.dataset.seed = seed;
  }
  function init() {
    segInit("s84lbL", KINDS.indexOf(kind), v => { kind = KINDS[v]; render(); }); segInit("s84lbS", s, v => { s = v; render(); }); segInit("s84lbM", m, v => { m = v; render(); }); segInit("s84lbW", wrong, v => { wrong = v; render(); }); segInit("s84lbSeed", seed, v => { seed = v; render(); });
    $("#s84lbWarm").addEventListener("change", e => { warm = e.target.checked; render(); }); $("#s84lbRun").addEventListener("click", start); $("#s84lbStop").addEventListener("click", () => { stop(); render(); });
    Course.onCleanup(stop); buttons(false); render();
  }
  return { init, render, results, start };
})();

/* ================= practice data ================= */
const CARDS = [
  ["Why plain softmax is not enough", "It asks for the right side of a boundary, not for closeness, and it can lower the loss by making features longer. Two photos of one person can be 68° apart and both correct; a photo of someone else can be 2° away."],
  ["Normalized softmax", "Features and class vectors have length 1, no bias, logits s·cos θ_j. Same comparison as at test time. s = 1/τ: it is InfoNCE with class vectors instead of images."],
  ["Center loss", "Softmax + (λ/2) Σ‖x_i − c_y‖², centres follow the class means; λ = 0.003. LFW 97.37 → 99.28%. Alone it collapses."],
  ["The three margins", "SphereFace cos(mθ), m = 4. CosFace cos θ − m, m = 0.35. ArcFace cos(θ + m), m = 0.5. Together: s(cos(m₁θ + m₂) − m₃), on the target logit only, in training only."],
  ["Gap between two classes", "No margin: 0. ArcFace: m, for every Δ. CosFace: 2·arcsin(m / (2 sin(Δ/2))), shrinks with Δ. SphereFace: Δ(m − 1)/(m + 1), grows with Δ. Sideways limit of ArcFace: tan θ = (cos m − cos Δ)/sin m."],
  ["Lower bound on s", "s ≥ (C − 1)/C · ln((C − 1)P/(1 − P)). At P = 0.99: 13.8 for 10,000 classes, 15.9 for 85,000, 20.7 for 10 million. Real photos with a margin need far more: about 45 at 38° and m = 0.5."],
  ["Where the loss stops pushing", "θ_stop = arccos((ln C + s²/2d + ln(P/(1 − P)))/s) − m. For C = 85,000, d = 512, s = 64: 72° without a margin, 43° with ArcFace's 0.5."],
  ["First loss with s = 64, m = 0.5", "About 46 for 85,000 classes, not ln C = 11.4: the target logit starts at 64·cos(118.6°) = −30.7 and the rivals' sum at about e^15."],
  ["θ + m > π", "cos rises again beyond 180°, so a worse photo would score better. Fix: use cos θ − m·sin m when cos θ ≤ −cos m. Or apply the margin inside no_grad: the gradient then always has the right sign."],
  ["Partial FC", "All class vectors are stored, split across GPUs. Each step uses the positives plus a random fraction r of the rest. r = 0.1 with 2 M identities: 93.95 against 93.86 in full. 10 M identities on 8 GPUs: 14.1 against 32.0 GB, 5× the speed."],
  ["Sub-center ArcFace", "K = 3 vectors per identity, the closest one counts. Wrong labels settle at a spare center. Noisy data 90.27 → 93.72%, clean data no gain. Use it to clean (drop > 75°), then retrain with one center."],
  ["AdaFace", "s(cos(θ − m·ẑ) − m·ẑ − m), ẑ = standardized feature length, clipped to ±1. Short (poor image): ArcFace, very hard photos count less. Long (good image): they count more. IJB-S rank-1 57.35 → 65.26%."]
];

const QS = [
  { id: "logit", type: "numeric", diff: 1,
    stem: "<p>ArcFace with s = 64 and m = 0.5 (radians). A photo is at θ = 60° from its own class vector. What target logit does the loss use?</p>",
    answer: 1.51, tol: 0.05, unit: "",
    mistakes: { 32: "That is s·cos 60° without the margin.", 0: "That is CosFace with m = 0.5: s(cos 60° − 0.5). ArcFace adds m to the angle.", 0.02: "Now multiply by s = 64." },
    explain: "<p>60° is 1.047 rad; plus 0.5 gives 1.547 rad (88.6°). cos = 0.0236, times 64 is 1.51. Without the margin it would be 32: a photo that looked like a clear win has to start over.</p>" },
  { id: "norm", type: "single", diff: 1,
    stem: "<p>Why do these losses normalize the features during training, instead of only at test time?</p>",
    options: [
      ["To save memory in the classifier", "The number of values stored does not change."],
      ["So the loss can only be lowered by changing angles, which is what the test compares; otherwise longer features buy confidence without getting closer to their class", "Correct. With cosines 0.5 and 0.4, going from length 10 to 40 raises the probability from 0.73 to 0.98 and moves nothing."],
      ["Because cross-entropy only accepts inputs between −1 and 1", "It accepts any real logits. The cosines are even multiplied by s afterwards, because the range [−1, 1] is too narrow."],
      ["To make all classes equally frequent", "Normalization has nothing to do with class frequency."]
    ], correct: [1],
    explain: "<p>NormFace measured the mismatch: normalizing in training as well improved LFW accuracy of the same network, provided the scale was added.</p>" },
  { id: "mem", type: "numeric", diff: 1,
    stem: "<p>A classifier for 2 million identities with 512-dimensional class vectors in FP32. How many GB (10⁹ bytes) do the class vectors alone take?</p>",
    answer: 4.1, tol: 0.06, unit: "GB",
    mistakes: { 2.05: "That would be 2 bytes per number, or 1 million identities.", 12.3: "That includes gradient and momentum. The question asks for the vectors only.", 1.02: "That is the number of weights in billions. Each takes 4 bytes." },
    explain: "<p>2 × 10⁶ × 512 × 4 bytes = 4.10 GB. With gradient and momentum 12.3 GB, before any logits.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these ideas in chronological order, earliest first.</p>",
    items: ["Center loss: pull features to a running class mean", "SphereFace: multiply the angle, class vectors of length 1", "CosFace: subtract a margin from the cosine (CVPR)", "ArcFace: add a margin to the angle (CVPR)", "Partial FC: sample the rivals", "AdaFace: margin from the feature length"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>2016, 2017, 2018, 2019, 2020, 2022. CosFace and ArcFace both appeared on arXiv in January 2018, a year apart as conference papers.</p>" },
  { id: "test", type: "multi", diff: 1,
    stem: "<p>A face model was trained with ArcFace. Which of these are true at test time? Select all that apply.</p>",
    options: [
      ["The margin is not used", "Correct. It is a handicap during training only."],
      ["Features are normalized and compared by cosine similarity", "Correct."],
      ["The class vectors are not needed to verify new people", "Correct. New people have no class vector; the comparison is photo against photo."],
      ["Similarities must be multiplied by s before setting a threshold", "Multiplying all similarities by one constant changes no ranking and no error rate."],
      ["The threshold can be read off the margin: accept if θ &lt; m", "The margin says nothing about the score distribution of new people. The threshold is set on genuine and impostor pairs at the target FAR."]
    ], correct: [0, 1, 2],
    explain: "<p>The network keeps nothing of the head. What remains is the arrangement of the features that the head forced it to learn.</p>" },
  { id: "sbound", type: "numeric", diff: 2,
    stem: "<p>CosFace's bound: s ≥ (C − 1)/C · ln((C − 1)P/(1 − P)). What is the minimum s for C = 10,000 classes and P = 0.99? (one decimal)</p>",
    answer: 13.8, tol: 0.1, unit: "",
    mistakes: { 4.6: "That is ln 99, the part from P. The factor C − 1 inside the logarithm is missing.", 9.2: "That is ln(C − 1) only. Include P/(1 − P) = 99." },
    explain: "<p>ln(9,999 × 99) = ln 989,901 = 13.8. This is for a photo exactly on its class vector and without a margin. With m = 0.5 and an angle of 38° the need is about three times higher, which is why 64 is used.</p>" },
  { id: "const", type: "single", diff: 2,
    stem: "<p>In which loss is the angular gap between two classes the same, however far apart their class vectors are (as long as the gap fits)?</p>",
    options: [
      ["SphereFace", "Its gap Δ(m − 1)/(m + 1) is proportional to Δ, so it is smallest for similar people."],
      ["CosFace", "Its gap 2·arcsin(m/(2 sin(Δ/2))) shrinks as the vectors move apart: 41.0° at Δ = 60°, 28.7° at 90° for m = 0.35."],
      ["ArcFace", "Correct. θ₁ + m &lt; θ₂ gives a gap of m for every Δ."],
      ["Normalized softmax", "It has no gap at all."]
    ], correct: [2],
    explain: "<p>That is ArcFace's geometric argument: a constant angle is a constant distance along the sphere. In the authors' own comparison it was worth 0.6 points over CosFace on AgeDB-30 and about 0.1 on CFP-FP.</p>" },
  { id: "bigs", type: "single", diff: 3,
    stem: "<p>You train a normalized softmax <i>without</i> a margin on 10,000 identities. With s = 20 it works; with s = 64 held-out verification gets clearly worse. What is the most likely reason?</p>",
    options: [
      ["s = 64 is below the lower bound for 10,000 classes", "The bound is 13.8 at P = 0.99. 64 is far above it."],
      ["The logits overflow", "e⁶⁴ is no problem for a log-softmax in FP32, and an overflow would give NaN instead of a slightly worse model."],
      ["With s = 64 a small lead in cosine already gives a probability near 1, so photos stop being pushed at about 74° from their class vector, and classes stay loose", "Correct. At s = 20 the push lasts until about 45°. ArcFace's table shows this: 88.72% against 92.65% on AgeDB-30. A margin restores the push."],
      ["A larger s makes the embedding longer, so cosines change", "The embedding is normalized before the scale is applied."]
    ], correct: [2],
    explain: "<p>s decides how quickly a photo counts as finished. A large s needs a margin to keep the loss working.</p>" },
  { id: "pfc", type: "single", diff: 2,
    stem: "<p>In Partial FC with r = 0.1, which class vectors take part in a training step?</p>",
    options: [
      ["A random 10% of all identities", "Then most photos would have no target: their own class vector must always be in."],
      ["The identities in the batch, plus random others up to 10% of the identities stored on each GPU", "Correct. The rest stay in memory and get their turn in later steps."],
      ["The 10% most similar to the batch, found with a nearest-neighbour index", "Such methods exist, but Partial FC samples at random. That is what makes it simple and fast."],
      ["All of them, but only 10% receive a gradient", "Then the logits, the largest part of the memory, would not get any smaller."]
    ], correct: [1],
    explain: "<p>For 2 million identities the score was 93.95 with sampling and 93.86 without. At r = 0.008 it fell to 91.27.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This head trains without errors, but verification is no better than with a plain normalized softmax. What is wrong?</p><pre><code>c = F.linear(F.normalize(x), F.normalize(W))\nc = c.clamp(-1 + 1e-7, 1 - 1e-7)\ntheta = torch.acos(c)\nlogits = s * torch.cos(theta + m)\nloss = F.cross_entropy(logits, y)</code></pre>",
    options: [
      ["The clamp should be removed", "The clamp is needed: the derivative of arccos is infinite at ±1."],
      ["The margin is added for every class, so the target has no handicap compared with its rivals", "Correct. Apply cos(θ + m) to the entry of the own class only and keep s·cos θ for the others."],
      ["cross_entropy expects probabilities", "It expects logits, and that is what it gets."],
      ["The features must not be normalized before F.linear", "They must: otherwise the result is not a cosine."]
    ], correct: [1],
    explain: "<p>Fix: <code>phi = torch.cos(theta + m)</code>, then take phi where the class equals y and c elsewhere. A unit test finds this in a second: raising m must raise the loss on every sample.</p>" },
  { id: "side", type: "single", diff: 3,
    stem: "<p>The nearest rival's class vector is 72° away and m = 0.5 (28.6°). On the circle the boundary is (72° − 28.6°)/2 = 21.7°. Training photos are on average 38° from their centre, and the loss is low. How is that possible?</p>",
    options: [
      ["The margin is not working", "It is. The condition cos(θ + m) &gt; cos θ_rival is satisfied for these photos."],
      ["In 512 dimensions most deviations are at right angles to the direction of any one rival, and then the angle to the rival hardly shrinks, so the limit is much wider (about 50°)", "Correct. cos θ_rival = cos θ · cos Δ: at 38° the rival is at 76°, and 38° + 28.6° = 66.6° is less than that."],
      ["The angles are measured after scaling by s", "Scaling does not change angles."],
      ["A low loss only means that the photos are on the right side of Δ/2", "That is the condition without a margin."]
    ], correct: [1],
    explain: "<p>The circle shows the worst direction only. The limit at right angles is tan θ = (cos m − cos Δ)/sin m.</p>" },
  { id: "ada", type: "single", diff: 3,
    stem: "<p>Two photos are both at 100° from their own class vector. Photo A has a long feature (sharp image), photo B a short one (blurred). What does AdaFace do?</p>",
    options: [
      ["It pushes B harder, because poor images need more training", "The opposite. If nobody can recognize B, forcing it into its class teaches the network to use the background."],
      ["It pushes A harder than B: for a long feature the push grows with difficulty, for a short one it shrinks", "Correct. In the widget: about 0.99 for +3 σ and 0.85 for −3 σ at 100°."],
      ["It drops B from the batch", "Nothing is dropped. B still counts, only less."],
      ["It lengthens B's feature", "That would be MagFace's idea of rewarding length. AdaFace only reads the length; no gradient flows through it."]
    ], correct: [1],
    explain: "<p>The feature length stands in for image quality. For short features the margin is ArcFace-like, whose slope falls for very hard photos; for long ones the angular part is negative and the slope rises.</p>" },
  { id: "loss0", type: "single", diff: 2,
    stem: "<p>ArcFace, s = 64, m = 0.5, 85,000 identities. In the first step the loss is 46. A colleague says it should be ln 85,000 = 11.4 and wants to stop the run. What do you say?</p>",
    options: [
      ["They are right: a loss above ln C means the labels are shuffled", "ln C is the loss when all logits are equal. Here they are not."],
      ["46 is about what to expect: all angles are near 90°, so the target logit is 64·cos(118.6°) ≈ −31, while the scaled random cosines of the rivals add up to about e¹⁵", "Correct. 15.2 + 30.7 = 45.9."],
      ["The learning rate is too high", "It is the first step. The learning rate has not acted yet."],
      ["s must be lowered until the first loss is ln C", "The starting value of the loss is no reason to choose s. It would destroy the setting you want at the end of training."]
    ], correct: [1],
    explain: "<p>Computing the expected first loss is one of the cheapest checks for a new loss function. For CosFace with m = 0.35 it would be about 37.6, without a margin 15.2.</p>" },
  { id: "trap", type: "single", diff: 3,
    stem: "<p>You train ArcFace with m = 0.5 (28.6°) from scratch on noisy data. The mean angle of the photos to their own class vector starts at 90°, <i>rises</i>, and stays at about 151°. The loss has fallen a little. What has happened?</p>",
    options: [
      ["The labels are inverted, so photos are pushed away from the right class", "Then the loss could still be driven to a small value with the inverted labels, and nothing would stop at this particular angle."],
      ["The network found the angle where the margin costs least, θ = 180° − m, with all photos and class vectors in one bundle each; warm the margin up from 0", "Correct. The handicap cos θ − cos(θ + m) is 0.479 at 90° and 0.122 at 151.4°. Without the margin at the start, the network learns the classes first."],
      ["The fallback for θ + m &gt; π is missing", "The trap is just before that point, where the ordinary formula applies. In the lab the fallback was in place."],
      ["s is too small, so the angles cannot shrink", "s sets when a photo counts as finished. It does not pull angles beyond 90°."]
    ], correct: [1],
    explain: "<p>In the lab this happened in 2 of 5 seeds with clean labels and s = 16, in 5 of 5 with 20% wrong labels, and never with a warm-up at that scale. CosFace's handicap is the same at every angle, so it has no such trap.</p>" }
];

const OES = [
  { id: "walk", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Walk me from a plain softmax classifier to ArcFace. What does each step fix, and what new problem does it create?",
    model: `<ul>
<li><b>Softmax classifier:</b> scales well and needs no pairs. But it only asks for the right side of a boundary. Logits are ‖W‖‖x‖cos θ, so the loss can fall because features grow. New people are compared by distance, and photos of one person can be almost twice the boundary angle apart.</li>
<li><b>Normalize W and x:</b> logits become cosines, the same comparison as at test time. New problem: cosines lie in [−1, 1], and with 85,000 classes even a perfect photo gets probability 0.00003.</li>
<li><b>Scale s:</b> makes confident predictions possible; the minimum grows with ln C (16 for 85,000 classes). It also sets how strongly the loss concentrates on the nearest rivals, like 1/τ in InfoNCE. New problem: with a large s a small lead is enough and the push ends early, at about 72° for s = 64.</li>
<li><b>Margin on the target logit:</b> a handicap during training, cos(θ + m). The push now lasts until about 43°. The classes become compact. New problems: harder start, sensitivity to wrong labels, one more hyperparameter.</li>
<li><b>At test time</b> nothing of this remains: normalized features, cosine, a threshold set at the target FAR.</li>
</ul>`,
    must: ["Separable against compact, and why new identities make it matter", "Normalization: angles only, same metric as at test time", "The role of s, with its dependence on the number of classes", "The margin acts on the target logit, in training only"],
    nice: ["Concrete numbers (floor of the loss without s, s = 64, m = 0.5)", "Class vectors as learned centres; no mining"],
    senior: ["s and m together decide at which angle the push stops", "Names what each step costs"],
    flags: ["Applies the margin at test time", "Says the scale 'only rescales' and has no effect", "Claims that normalization alone always helps"],
    follow: ["Why did normalized softmax with s = 64 do worse than plain softmax in ArcFace's own table?", "What changes if you have 500 classes instead of 85,000?", "Where does the length of the feature still carry information?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the lower bound on the scale s for a normalized softmax with C classes. Then tell me why everyone uses 64 when your bound says 16.",
    model: `<p><b>Bound.</b> Best case: the photo lies on its class vector, logit s. From ‖ΣW_j‖² ≥ 0 the average cosine between class vectors is at least −1/(C − 1). By Jensen's inequality the sum over the rivals is at least (C − 1)e^{−s/(C−1)}, so</p>
<p>P ≤ e^s / (e^s + (C − 1)e^{−s/(C−1)}).</p>
<p>Requiring P ≥ P_W and solving: s ≥ (C − 1)/C · ln((C − 1)P_W/(1 − P_W)). For C = 85,000 and P_W = 0.99: 15.9.</p>
<p><b>Why 64.</b> Three assumptions of the bound fail:</p>
<ul>
<li>Photos do not lie on their class vector. At 38° the cosine is 0.79.</li>
<li>With ArcFace's margin the target logit is s·cos(38° + 28.6°) = 0.40·s.</li>
<li>The class vectors are not evenly spread. For random directions in 512 dimensions the rivals add s²/2d = 4 to the logarithm of the sum.</li>
</ul>
<p>With all three, the needed s is about 45. So 64 leaves some room, for up to a few million classes.</p>
<p><b>Upper side:</b> a larger s ends the push earlier and concentrates it on fewer rivals. Without a margin, s = 64 is worse than s = 20.</p>`,
    must: ["Correct use of the best case (own logit s, others at −s/(C − 1))", "The final formula or an equivalent, with ln C growth", "Explains that real photos and the margin lower the target cosine"],
    nice: ["Where Jensen's inequality enters", "A numerical value for the bound"],
    senior: ["Estimates the sum over random class vectors (ln C + s²/2d)", "Describes what goes wrong if s is too large"],
    flags: ["Thinks the bound grows linearly with C", "Gives 64 as 'the value from the paper' without a reason"],
    follow: ["How does the answer change for a 128-dimensional embedding?", "How does s relate to the temperature in contrastive learning?", "What would you use for 300 classes?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switched a product-recognition model from softmax to ArcFace with s = 64, m = 0.5. The classes come from a scraped catalogue. After ten epochs the training loss is still above 20, and Recall@1 on held-out products is worse than before. How do you proceed?",
    model: `<ol>
<li><b>Know what is normal.</b> The loss starts near 40–50 with these settings, and a high loss alone is no alarm. Plot the angle to the own class vector and to the nearest other, and the plain-cosine accuracy.</li>
<li><b>Test the implementation</b> (an hour): m = 0 reproduces the normalized softmax; the margin changes the target logit only; no ReLU or missing normalization before the head; logits in FP32; labels match the rows of the classifier.</li>
<li><b>Look at the data.</b> Show the 200 photos with the largest angle. In a scraped catalogue expect duplicates (one product under two ids: two class vectors fight for the same photos), wrong photos, and size charts or packaging shots. How many classes have fewer than 5 photos?</li>
<li><b>Relax the setting.</b> m = 0.5 was tuned on clean faces. Calculate the stopping angle for this C and d, start with m = 0.1–0.2 or warm the margin up from 0, and start from the softmax model.</li>
<li><b>Fix the cause.</b> Merge duplicate ids, sub-centers with K = 3 to find outliers and then retrain, larger margins for rare classes, or a minimum class size.</li>
<li><b>Compare fairly:</b> same backbone, same budget, tuned learning rate for both, Recall@1 on held-out products with intervals. If the margin still does not help, keep the normalized softmax.</li>
</ol>`,
    must: ["Separates implementation, data and hyperparameters", "Label noise or duplicate classes as a prime suspect", "Lower or warmed-up margin"],
    nice: ["Monitors angles instead of the loss", "Sub-centers or cleaning by angle"],
    senior: ["Knows that the starting loss is far above ln C", "Is ready to conclude that the margin does not help here"],
    flags: ["Raises the margin to 'force' separation", "Compares training losses across margins", "Only lowers the learning rate"],
    follow: ["How would you detect that two class ids are the same product?", "What do the angle histograms look like if labels are wrong for 20% of the photos?", "Colour variants are separate ids. Is this a problem?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Triplet loss, supervised contrastive loss, ArcFace. You have 3,000 product classes, between 2 and 500 photos each, and 50 new classes every week. Which do you choose, and why?",
    model: `<p><b>What each compares a photo with:</b> triplet: one positive and one negative, so it depends on mining. SupCon: all photos in the batch, so it depends on batch composition. ArcFace: a learned vector for each of the 3,000 classes, so it needs enough photos per class and a fixed class list during training.</p>
<ul>
<li><b>3,000 classes</b> are a small classifier (1.5 million weights at 512 dimensions). Cost is no argument against ArcFace.</li>
<li><b>2 to 500 photos:</b> the class vector of a two-photo class teaches little. Use a margin that depends on class size, or add a pair-based loss on P × K batches.</li>
<li><b>50 new classes a week</b> do not require retraining: at test time only features are compared, so new products are enrolled by adding their photos to the gallery. Retrain every few months, and plan for the re-indexing of the gallery (8.5).</li>
</ul>
<p><b>Choice:</b> a strong pretrained backbone, normalized softmax as the baseline, then CosFace or ArcFace with a moderate setting (s about 30, m 0.1–0.3), judged on classes that were held out <i>and</i> on classes that appeared later. Try SupCon if the tail dominates.</p>
<p><b>What would change my mind:</b> millions of classes or labels that exist only as pairs (then contrastive or triplet with a memory), or users searching by attributes that vary inside a class (then no strong margin).</p>`,
    must: ["States what each loss compares a sample with", "Notes that new classes do not need a new classifier at test time", "Addresses classes with very few photos", "Evaluation on held-out classes"],
    nice: ["A baseline without a margin", "Reasonable starting values for a small class count"],
    senior: ["Cost of re-indexing when the embedding changes", "Names conditions under which the choice changes"],
    flags: ["Rejects ArcFace because 'the class list changes'", "Chooses by popularity"],
    follow: ["How would you combine two of these losses, and what can go wrong?", "How do you split the data for validation?", "What if two products differ only in the label text?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the training of a face embedding on 5 million identities and 100 million photos. It will run on phones for 1:1 verification at FAR 10⁻⁶. You have 32 GPUs with 32 GB each.",
    model: `<ul>
<li><b>Data first:</b> the origin and consent of the photos; aligned crops; merge duplicate identities with an existing model; drop photos far from their centre; a minimum number of photos per identity. The training set must not share people with the test set.</li>
<li><b>Classifier:</b> 5 M × 512 × 4 bytes = 10.2 GB of class vectors. Split over 32 GPUs: 0.32 GB each, 0.64 with momentum. The logits are the problem: with a global batch of 4,096, 4,096 × 156,250 × 4 bytes = 2.6 GB per GPU, twice with gradients. Partial FC with r = 0.1–0.2 makes this small.</li>
<li><b>Loss:</b> ArcFace or CosFace with s = 64; m = 0.4–0.5, warmed up. AdaFace if many photos are poor. Sub-centers only as a cleaning pass.</li>
<li><b>Two models:</b> a large teacher trained as above; a phone-sized student, distilled on the teacher's normalized features (plus a margin loss). The student needs no 5-million-row classifier if it imitates features.</li>
<li><b>Embedding size:</b> 512, or 128–256 if storage matters. Smaller sizes need a smaller margin.</li>
<li><b>Evaluation:</b> at FAR 10⁻⁶ even zero errors in 3 million impostor pairs only prove that the FAR is below 10⁻⁶ (rule of three); plan for tens of millions of pairs, from many people. Report per group, and with pairs of similar people. The threshold is set on the quantized student on the phone, not on the teacher.</li>
<li><b>Around it:</b> presentation-attack detection, protected templates, checkpoints treated as biometric data.</li>
</ul>`,
    must: ["Computes the size of the classifier and splits it", "Sampling of rivals, with positives always kept", "Cleaning and identity-disjoint evaluation", "Threshold and evaluation at the target FAR"],
    nice: ["Distillation to a phone-sized model", "Memory of the logits, not only of the weights"],
    senior: ["Number of impostor pairs needed for FAR 10⁻⁶", "Threshold after quantization, error rates per group", "Provenance and privacy of the data"],
    flags: ["Copies the classifier to every GPU", "Reports LFW accuracy as proof", "Uses one threshold from the teacher for the student"],
    follow: ["Training accuracy is 99% but verification is poor. What do you look at?", "How would you add 1 million identities later?", "Someone asks for deletion of their data. Which artefacts are affected?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l04",
  setup() {
    Mg.init(); Sc.init(); Lab.init(); Ada.init();
    Course.onTheme(() => { Mg.render(); Sc.render(); Lab.render(); Ada.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
