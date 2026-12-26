/* Lesson 8.2 · Deep face recognition */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  st.push("font-size:" + (a["font-size"] || 12) + "px"); delete a["font-size"];
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } let a, b, r; do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0); const f = Math.sqrt(-2 * Math.log(r) / r); spare = b * f; return a * f; }; }
/* upper tail of the standard normal, accurate far into the tail (continued fraction beyond 3, series below) */
function Qn(z) {
  if (z < 0) return 1 - Qn(-z);
  const ph = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  if (z > 3) { let f = 0; for (let k = 60; k >= 1; k--) f = k / (z + f); return ph / (z + f); }
  let t = z, s = z; for (let k = 1; k < 80; k++) { t *= z * z / (2 * k + 1); s += t; } return 0.5 - ph * s;
}
function zOf(p) { let lo = -10, hi = 40; for (let i = 0; i < 90; i++) { const m = (lo + hi) / 2; if (Qn(m) > p) lo = m; else hi = m; } return (lo + hi) / 2; }
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const pow10 = (e) => "10" + String(e).split("").map(c => SUP[c]).join("");
const sciT = (v, d = 1) => { if (v === 0) return "0"; let e = Math.floor(Math.log10(v)), m = v / 10 ** e; if (+m.toFixed(d) >= 10) { m /= 10; e++; } return Math.abs(m - 1) < 0.5 * 10 ** -d ? pow10(e) : `${m.toFixed(d)}×${pow10(e)}`; };
const pctT = (p) => { const v = 100 * p; return (v === 0 ? "0" : v >= 99.95 ? v.toFixed(2) : v >= 10 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v >= 0.001 ? v.toFixed(4) : sciT(v)) + "%"; };

/* ================= schematic face (drawn, not a real person): polylines in template coordinates plus a rough depth z ================= */
const TPL = [[38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041]];
const DEPTH = [0, 0, 20, 4, 4];
const FACE = (function () {
  const ell = (cx, cy, rx, ry, z, a0 = 0, a1 = 2 * Math.PI) => Array.from({ length: 41 }, (_, k) => { const a = a0 + (a1 - a0) * k / 40; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z]; });
  return [
    { p: ell(56, 64, 40, 54, -14), w: 2, fill: true },
    { p: ell(38.3, 51.6, 7, 3.6, 0), w: 1.4 }, { p: ell(73.5, 51.5, 7, 3.6, 0), w: 1.4 },
    { p: [[28, 42, 1], [38, 38, 3], [47, 41, 3]], w: 2 }, { p: [[65, 41, 3], [74, 38, 3], [84, 42, 1]], w: 2 },
    { p: [[54, 53, 6], [55, 62, 13], [56, 71.7, 20], [51, 76, 11], [61, 76, 11]], w: 1.4 },
    { p: [[41.5, 92.4, 4], [49, 90, 8], [56, 91.5, 9], [63, 90, 8], [70.7, 92.2, 4], [63, 97, 8], [56, 98.5, 9], [49, 97, 8], [41.5, 92.4, 4]], w: 1.6 }
  ];
})();
function drawFace(svg, map, ink, skin) {
  FACE.forEach(f => svgEl("path", { d: f.p.map((q, i) => { const r = map(q); return (i ? "L" : "M") + r[0].toFixed(1) + "," + r[1].toFixed(1); }).join(" "), fill: f.fill ? skin : "none", stroke: ink, "stroke-width": f.w, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg));
}

/* ================= five-point alignment ================= */
const Al = (function () {
  const NAMES = ["left eye", "right eye", "nose tip", "left mouth corner", "right mouth corner"], COL = ["--accent", "--accent", "--good", "--hot", "--hot"];
  const NMC = 2000;
  let npts = 5, draw = 0, noise = [], mc = null;
  /* least-squares similarity P -> Q (Umeyama; in 2-D a complex ratio) */
  function fit(P, Q) {
    const n = P.length; let mx = 0, my = 0, nx = 0, ny = 0;
    for (let i = 0; i < n; i++) { mx += P[i][0] / n; my += P[i][1] / n; nx += Q[i][0] / n; ny += Q[i][1] / n; }
    let a = 0, b = 0, v = 0;
    for (let i = 0; i < n; i++) { const px = P[i][0] - mx, py = P[i][1] - my, qx = Q[i][0] - nx, qy = Q[i][1] - ny; a += qx * px + qy * py; b += qy * px - qx * py; v += px * px + py * py; }
    a /= v; b /= v;
    return { a, b, tx: nx - a * mx + b * my, ty: ny - b * mx - a * my };
  }
  const ap = (T, p) => [T.a * p[0] - T.b * p[1] + T.tx, T.b * p[0] + T.a * p[1] + T.ty];
  const inv = (T, q) => { const x = q[0] - T.tx, y = q[1] - T.ty, d = T.a * T.a + T.b * T.b; return [(T.a * x + T.b * y) / d, (T.a * y - T.b * x) / d]; };
  const idxOf = (n) => n === 5 ? [0, 1, 2, 3, 4] : [0, 1];
  function toImage(roll, sc, yaw) {
    const th = roll * Math.PI / 180, ps = yaw * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
    return (q) => { const x = (q[0] - 56) * Math.cos(ps) + (q[2] || 0) * Math.sin(ps), y = q[1] - 64; return [150 + sc * (c * x - s * y), 150 + sc * (s * x + c * y)]; };
  }
  function meanErr(truth, sg, n) {
    const idx = idxOf(n), Q = idx.map(i => TPL[i]); let s = 0;
    for (let k = 0; k < NMC; k++) {
      const T = fit(idx.map(i => [truth[i][0] + sg * mc[10 * k + 2 * i], truth[i][1] + sg * mc[10 * k + 2 * i + 1]]), Q);
      for (let i = 0; i < 5; i++) { const r = ap(T, truth[i]); s += (r[0] - TPL[i][0]) ** 2 + (r[1] - TPL[i][1]) ** 2; }
    }
    return Math.sqrt(s / NMC / 5);
  }
  function newNoise() { const g = gaussOf(rngU(41 + draw)); noise = TPL.map(() => [g(), g()]); }
  function render() {
    const A = $("#s82alA"), B = $("#s82alB"); if (!A) return;
    const roll = +$("#s82alR").value, sc = +$("#s82alS").value, sg = +$("#s82alN").value, yaw = +$("#s82alY").value;
    $("#s82alRo").textContent = roll + "°"; $("#s82alSo").textContent = sc.toFixed(1) + "×"; $("#s82alNo").textContent = sg.toFixed(1) + " px"; $("#s82alYo").textContent = yaw + "°";
    const map = toImage(roll, sc, yaw), truth = TPL.map((q, i) => map([q[0], q[1], DEPTH[i]]));
    const det = truth.map((p, i) => [p[0] + sg * noise[i][0], p[1] + sg * noise[i][1]]), idx = idxOf(npts);
    const T = fit(idx.map(i => det[i]), idx.map(i => TPL[i]));
    const ink = css("--muted"), skin = css("--surface"), acc = css("--accent");
    A.innerHTML = ""; B.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: 300, height: 300, fill: css("--sunk") }, A);
    drawFace(A, map, ink, skin);
    svgEl("polygon", { points: [[0, 0], [112, 0], [112, 112], [0, 112]].map(q => inv(T, q).map(v => v.toFixed(1)).join(",")).join(" "), fill: "none", stroke: acc, "stroke-width": 1.8 }, A);
    det.forEach((p, i) => svgEl("circle", { cx: p[0], cy: p[1], r: idx.includes(i) ? 4 : 2.6, fill: css(COL[i]), opacity: idx.includes(i) ? 1 : 0.45 }, A));
    txt(A, { x: 8, y: 18 }, "image: detected points, crop");
    const K = 300 / 112;
    svgEl("rect", { x: 0, y: 0, width: 300, height: 300, fill: css("--sunk") }, B);
    drawFace(B, (q) => { const r = ap(T, map(q)); return [r[0] * K, r[1] * K]; }, ink, skin);
    TPL.forEach((q, i) => svgEl("circle", { cx: q[0] * K, cy: q[1] * K, r: 9, fill: "none", stroke: css(COL[i]), "stroke-width": 1.8 }, B));
    truth.forEach((p, i) => { const r = ap(T, p); svgEl("circle", { cx: r[0] * K, cy: r[1] * K, r: 3.4, fill: css(COL[i]) }, B); });
    txt(B, { x: 8, y: 18 }, "aligned 112 × 112 crop");
    const err = truth.map((p, i) => { const r = ap(T, p); return Math.hypot(r[0] - TPL[i][0], r[1] - TPL[i][1]); }), w = err.indexOf(Math.max(...err));
    const ang = Math.atan2(T.b, T.a) * 180 / Math.PI + roll, s = Math.hypot(T.a, T.b) * sc - 1;
    const e5 = meanErr(truth, sg, 5), e2 = meanErr(truth, sg, 2);
    $("#s82alRes").innerHTML = resCells([
      ["Roll error, this draw", ang.toFixed(1) + "°", "angle left over after alignment"],
      ["Scale error, this draw", (s >= 0 ? "+" : "") + (100 * s).toFixed(1) + "%", "size of the face in the crop"],
      ["Worst true landmark", err[w].toFixed(1) + " px", NAMES[w] + ", in crop pixels"],
      ["Average error, 5 points", e5.toFixed(2) + " px", "RMS over 2,000 noise draws"],
      ["Average error, eyes only", e2.toFixed(2) + " px", "same noise draws"]
    ]);
  }
  function init() {
    const g = gaussOf(rngU(7)); mc = Float64Array.from({ length: 10 * NMC }, () => g());
    newNoise();
    segInit("s82alP", npts, v => { npts = v; render(); });
    ["#s82alR", "#s82alS", "#s82alN", "#s82alY"].forEach(s => $(s).addEventListener("input", render));
    $("#s82alD").addEventListener("click", () => { draw++; newNoise(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= template builder: simulated embeddings ================= */
const Tp = (function () {
  const D = 64, P = 1500, IMP = 20, WBAD = 0.15;
  /* a good photo = identity direction + 1.1 of noise; the bad photo = weak identity + a direction shared by all bad photos + noise */
  const GOOD = { m: 1, b: 0, s: 1.1 }, BAD = { m: 0.5, b: 0.7, s: 0.8 };
  let on = [true, true, false, false, true], fus = "mean", pb = 0.02, S = null, cache = null;
  function build() {
    const g = gaussOf(rngU(1)), u = rngU(101);
    const unit = () => { const v = new Float32Array(D); let s = 0; for (let i = 0; i < D; i++) { v[i] = g(); s += v[i] * v[i]; } s = 1 / Math.sqrt(s); for (let i = 0; i < D; i++) v[i] *= s; return v; };
    const badDir = unit();
    const img = (mu, q) => { const n = unit(), v = new Float32Array(D); let s = 0; for (let i = 0; i < D; i++) { v[i] = q.m * mu[i] + q.b * badDir[i] + q.s * n[i]; s += v[i] * v[i]; } s = 1 / Math.sqrt(s); for (let i = 0; i < D; i++) v[i] *= s; return v; };
    const mus = Array.from({ length: P }, unit);
    S = { enrol: mus.map(m => [img(m, GOOD), img(m, GOOD), img(m, GOOD), img(m, GOOD), img(m, BAD)]), probe: mus.map(m => img(m, GOOD)), impG: [], impB: [], ub: [] };
    for (let i = 0; i < P; i++) { const m = unit(); S.impG.push(img(m, GOOD)); S.impB.push(img(m, BAD)); S.ub.push(u()); }
  }
  const dot = (a, b) => { let s = 0; for (let i = 0; i < D; i++) s += a[i] * b[i]; return s; };
  function scores(kind) {
    const G = new Float32Array(P), I = new Float32Array(P * IMP), sel = on.map((v, i) => v ? i : -1).filter(i => i >= 0), t = new Float32Array(D);
    const imp = S.ub.map((r, i) => r < pb ? S.impB[i] : S.impG[i]);
    for (let p = 0; p < P; p++) {
      const E = S.enrol[p]; let f;
      if (kind === "max") f = (x) => { let m = -2; for (const i of sel) m = Math.max(m, dot(x, E[i])); return m; };
      else {
        t.fill(0); for (const i of sel) { const w = kind === "qual" && i === 4 ? WBAD : 1; for (let k = 0; k < D; k++) t[k] += w * E[i][k]; }
        const n = 1 / Math.sqrt(dot(t, t)); for (let k = 0; k < D; k++) t[k] *= n; f = (x) => dot(x, t);
      }
      G[p] = f(S.probe[p]);
      for (let j = 0; j < IMP; j++) I[p * IMP + j] = f(imp[(p * 7 + j * 131 + 13) % P]);
    }
    const si = Float32Array.from(I).sort(), th = si[si.length - 1 - Math.floor(0.001 * si.length)];
    let ok = 0, mg = 0; for (const x of G) { if (x > th) ok++; mg += x / P; }
    return { G, I, th, tar: ok / P, mg };
  }
  function compute() { cache = { mean: scores("mean"), qual: scores("qual"), max: scores("max") }; }
  const BLUR = [0, 0, 0, 0, 1], ROT = [0, -8, 6, -3, 14], TAG = ["photo 1", "photo 2", "photo 3", "photo 4", "bad photo"];
  function cards() {
    const host = $("#s82tpI"); host.innerHTML = "";
    on.forEach((v, i) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "s82-card" + (v ? " on" : ""); b.setAttribute("aria-pressed", String(v));
      b.setAttribute("aria-label", `${TAG[i]}, ${v ? "used" : "not used"} for enrolment`);
      const svg = svgEl("svg", { viewBox: "0 0 112 128", "aria-hidden": "true" }, b), th = ROT[i] * Math.PI / 180;
      const map = (q) => { const x = q[0] - 56, y = q[1] - 64; return [56 + Math.cos(th) * x - Math.sin(th) * y, 64 + Math.sin(th) * x + Math.cos(th) * y]; };
      if (BLUR[i]) for (let k = 0; k < 5; k++) { const g = svgEl("g", { transform: `translate(${(k - 2) * 5} ${(k - 2) * 2})`, opacity: 0.32 }, svg); drawFace(g, map, css("--ink"), "none"); }
      else drawFace(svg, map, css("--ink"), css("--surface"));
      const wt = !v ? "off" : fus === "max" ? "compared alone" : "weight " + (fus === "qual" && i === 4 ? WBAD.toFixed(2) : "1.00");
      const s = document.createElement("span"); s.innerHTML = `<b>${TAG[i]}</b><br>${wt}`; b.appendChild(s);
      b.addEventListener("click", () => { if (on[i] && on.filter(Boolean).length === 1) return; on[i] = !on[i]; compute(); render(); const n = $("#s82tpI").children[i]; if (n) n.focus(); });
      host.appendChild(b);
    });
  }
  function render() {
    const svg = $("#s82tpSvg"); if (!svg) return; cards(); svg.innerHTML = "";
    const R = cache[fus], X = (c) => 14 + (c + 0.4) / 1.4 * 392, Y0 = 168, bins = 70, h = (A) => { const c = new Float64Array(bins); for (const x of A) c[Math.max(0, Math.min(bins - 1, Math.floor((x + 0.4) / 1.4 * bins)))] += 1 / A.length; return c; };
    const hg = h(R.G), hi = h(R.I), m = Math.max(...hg, ...hi), bw = 392 / bins;
    [[hi, "--hot"], [hg, "--good"]].forEach(([c, col]) => c.forEach((v, k) => { if (v) svgEl("rect", { x: 14 + k * bw, y: Y0 - 130 * v / m, width: bw - 0.6, height: 130 * v / m, fill: css(col), opacity: 0.6 }, svg); }));
    svgEl("line", { x1: 14, x2: 406, y1: Y0, y2: Y0, stroke: css("--line") }, svg);
    [-0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1].forEach(c => txt(svg, { x: X(c), y: Y0 + 16, "text-anchor": "middle", fill: css("--muted") }, c.toFixed(1)));
    txt(svg, { x: 210, y: Y0 + 34, "text-anchor": "middle", fill: css("--muted") }, "cosine score of a probe against the enrolment");
    svgEl("line", { x1: X(R.th), x2: X(R.th), y1: 22, y2: Y0, stroke: css("--ink"), "stroke-width": 1.6, "stroke-dasharray": "5 3" }, svg);
    txt(svg, { x: X(R.th) + (R.th > 0.55 ? -5 : 5), y: 32, "text-anchor": R.th > 0.55 ? "end" : "start", fill: css("--ink") }, "FMR 0.1%: τ = " + R.th.toFixed(2));
    txt(svg, { x: 14, y: 14, fill: css("--hot"), "font-weight": 600 }, "other people"); txt(svg, { x: 406, y: 14, "text-anchor": "end", fill: css("--good"), "font-weight": 600 }, "the enrolled person");
    const c = (k, n) => [n, (100 * cache[k].tar).toFixed(1) + "%", `accepted at FMR 0.1% · τ = ${cache[k].th.toFixed(2)}`];
    $("#s82tpRes").innerHTML = resCells([c("mean", "Plain mean"), c("qual", "Quality-weighted"), c("max", "Max over photos")]);
  }
  function init() {
    build(); compute();
    segInit("s82tpF", 0, v => { fus = ["mean", "qual", "max"][v]; render(); });
    segInit("s82tpB", pb, v => { pb = v; compute(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= 1:N false alarms ================= */
const Ns = (function () {
  const fp = (a, n) => -Math.expm1(n * Math.log1p(-a));
  function render() {
    const svg = $("#s82nsSvg"); if (!svg) return;
    const a = Math.pow(10, +$("#s82nsF").value), N = Math.round(Math.pow(10, +$("#s82nsN").value)), Q = Math.round(Math.pow(10, +$("#s82nsQ").value)), d = +$("#s82nsD").value;
    $("#s82nsFo").textContent = sciT(a); $("#s82nsNo").textContent = comma(N); $("#s82nsQo").textContent = comma(Q); $("#s82nsDo").textContent = d.toFixed(1);
    svg.innerHTML = "";
    const X0 = 40, X1 = 408, Y0 = 196, Y1 = 22, lx = n => X0 + Math.log10(n) / 8 * (X1 - X0), ly = p => Y0 - p * (Y0 - Y1), mu = css("--muted");
    for (let e = 0; e <= 8; e += 2) { svgEl("line", { x1: lx(10 ** e), y1: Y1, x2: lx(10 ** e), y2: Y0, stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: lx(10 ** e), y: Y0 + 17, "text-anchor": "middle", fill: mu }, e === 0 ? "1" : pow10(e)); }
    [0, 0.5, 1].forEach(p => { svgEl("line", { x1: X0, y1: ly(p), x2: X1, y2: ly(p), stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: X0 - 6, y: ly(p) + 4, "text-anchor": "end", fill: mu }, 100 * p + "%"); });
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 36, "text-anchor": "middle", fill: mu }, "gallery size N (log scale)");
    txt(svg, { x: X0 - 34, y: 13, fill: mu }, "FPIR: chance of a false alarm per unenrolled visitor");
    [[a, "--accent", 2.8], [a / 10, "--muted", 1.6], [a / 100, "--muted", 1.1]].forEach(([al, c, w], j) => {
      let s = ""; for (let k = 0; k <= 160; k++) { const n = Math.pow(10, k / 20); s += (k ? "L" : "M") + lx(n).toFixed(1) + "," + ly(fp(al, n)).toFixed(1); }
      svgEl("path", { d: s, fill: "none", stroke: css(c), "stroke-width": w }, svg);
      const yy = [0.72, 0.5, 0.28][j], n = -Math.log(1 - yy) / al; if (lx(n) < X1 - 66) txt(svg, { x: lx(n) + 7, y: ly(yy) + 4, fill: css(c) }, sciT(al));
    });
    const p = fp(a, N), need = -Math.expm1(Math.log1p(-0.01) / N), z = zOf(need);
    svgEl("circle", { cx: lx(N), cy: ly(p), r: 6, fill: css("--hot") }, svg);
    const fa = Q * p;
    $("#s82nsRes").innerHTML = resCells([
      ["FPIR", pctT(p), `1 − (1 − ${sciT(a)})^${comma(N)}`],
      ["False alarms per day", fa < 10 ? fa.toFixed(fa < 0.1 ? 3 : 1) : comma(fa), `from ${comma(Q)} unenrolled visitors`],
      ["Miss rate at this FMR", pctT(Qn(d - zOf(a))), `equal-variance Gaussians, d′ = ${d.toFixed(1)}`],
      ["FMR needed for FPIR 1%", sciT(need), `at N = ${comma(N)}`],
      ["Miss rate at that FMR", pctT(Qn(d - z)), `threshold ${z.toFixed(2)} σ above the impostor mean`]
    ]);
  }
  function init() { ["#s82nsF", "#s82nsN", "#s82nsQ", "#s82nsD"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= one threshold, several groups: simulated normal scores ================= */
const Gr = (function () {
  const G = [{ n: "A", im: 0, is: 0.075, gm: 0.6, gs: 0.1, w: 0.8, c: "--accent" }, { n: "B", im: 0.02, is: 0.082, gm: 0.595, gs: 0.102, w: 0.15, c: "--hot" }, { n: "C", im: 0.05, is: 0.09, gm: 0.59, gs: 0.104, w: 0.05, c: "--w3" }];
  let pol = "A";
  function groups() { const k = +$("#s82grS").value / 100, L = (a, b) => a + k * (b - a); return G.map(g => ({ n: g.n, w: g.w, c: g.c, im: L(G[0].im, g.im), is: L(G[0].is, g.is), gm: L(G[0].gm, g.gm), gs: L(G[0].gs, g.gs) })); }
  const fmr = (g, t) => Qn((t - g.im) / g.is), fnmr = (g, t) => Qn((g.gm - t) / g.gs);
  const solve = (f, v) => { let lo = -1, hi = 2; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > v) lo = m; else hi = m; } return (lo + hi) / 2; };
  function render() {
    const svg = $("#s82grSvg"); if (!svg) return;
    const al = Math.pow(10, +$("#s82grF").value), gs = groups();
    $("#s82grFo").textContent = sciT(al); $("#s82grSo").textContent = $("#s82grS").value + "%";
    const own = gs.map(g => solve(t => fmr(g, t), al)), pool = solve(t => gs.reduce((s, g) => s + g.w * fmr(g, t), 0), al);
    const th = gs.map((g, i) => pol === "A" ? own[0] : pol === "pool" ? pool : pol === "worst" ? Math.max(...own) : own[i]);
    svg.innerHTML = "";
    const X0 = 40, X1 = 408, X = v => X0 + (v + 0.05) / 0.8 * (X1 - X0), mu = css("--muted"), Y1 = 20, Y0 = 200, Y = p => Y1 + (Y0 - Y1) * Math.min(1, -Math.log10(Math.max(p, 1e-8)) / 7);
    [0, -2, -4, -6].forEach(e => { const y = Y(10 ** e); svgEl("line", { x1: X0, x2: X1, y1: y, y2: y, stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: X0 - 5, y: y + 4, "text-anchor": "end", fill: mu }, e === 0 ? "1" : pow10(e)); });
    [0, 0.2, 0.4, 0.6].forEach(v => txt(svg, { x: X(v), y: Y0 + 17, "text-anchor": "middle", fill: mu }, v.toFixed(1)));
    txt(svg, { x: (X0 + X1) / 2, y: Y0 + 35, "text-anchor": "middle", fill: mu }, "decision threshold τ (cosine)");
    const curve = (f, col, dash) => { let d = "", pen = false; for (let k = 0; k <= 200; k++) { const t = -0.05 + 0.8 * k / 200, p = f(t); if (p < 1e-7) { pen = false; continue; } d += (pen ? "L" : "M") + X(t).toFixed(1) + "," + Y(p).toFixed(1); pen = true; } svgEl("path", { d, fill: "none", stroke: css(col), "stroke-width": dash ? 1.3 : 2.4, "stroke-dasharray": dash || "none" }, svg); };
    gs.forEach(g => { curve(t => fmr(g, t), g.c); curve(t => fnmr(g, t), g.c, "4 3"); });
    gs.forEach((g, i) => { if (pol !== "own" && i) return; svgEl("line", { x1: X(th[i]), x2: X(th[i]), y1: Y1, y2: Y0, stroke: pol === "own" ? css(g.c) : css("--ink"), "stroke-width": 1.5, "stroke-dasharray": "2 2" }, svg); });
    gs.forEach((g, i) => { const p = fmr(g, th[i]); if (p > 1e-7) svgEl("circle", { cx: X(th[i]), cy: Y(p), r: 5, fill: css(g.c) }, svg); });
    txt(svg, { x: X0 - 34, y: 12, fill: mu }, "error rate (log) · solid FMR, dashed FNMR");
    const f = gs.map((g, i) => fmr(g, th[i])), q = gs.map((g, i) => fnmr(g, th[i])), gm = Math.exp(f.reduce((s, x) => s + Math.log(x), 0) / 3);
    $("#s82grT").innerHTML = `<table class="s82-gt"><thead><tr><th>Group</th><th class="num">τ</th><th class="num">FMR</th><th class="num">1 in</th><th class="num">FNMR</th></tr></thead><tbody>${gs.map((g, i) => `<tr><td><span class="s82-key" style="background:${css(g.c)}"></span>${g.n}</td><td class="num">${th[i].toFixed(3)}</td><td class="num">${sciT(f[i])}</td><td class="num">${comma(+(1 / f[i]).toPrecision(2))}</td><td class="num">${pctT(q[i])}</td></tr>`).join("")}</tbody></table>`;
    const mx = Math.max(...f), wi = f.indexOf(mx);
    $("#s82grRes").innerHTML = resCells([
      ["FMR, worst ÷ best", (mx / Math.min(...f)).toFixed(mx / Math.min(...f) < 9.95 ? 1 : 0) + "×", "false matches"],
      ["FMR, worst ÷ geometric mean", (mx / gm).toFixed(1) + "×", "summary measure favoured in NIST IR 8429"],
      ["FNMR, worst ÷ best", (Math.max(...q) / Math.min(...q)).toFixed(1) + "×", "false rejections"],
      ["Worst group against target", (mx / al).toFixed(mx / al < 9.95 ? 1 : 0) + "×", `group ${gs[wi].n}: FMR ${sciT(mx)}, target ${sciT(al)}`]
    ]);
  }
  function init() {
    segInit("s82grP", 0, v => { pol = ["A", "pool", "worst", "own"][v]; render(); });
    ["#s82grF", "#s82grS"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Pipeline", "Detect with five landmarks → check quality and liveness → align to 112 × 112 → embed (often 512-D, unit length) → template → cosine → threshold."],
  ["Alignment", "Least-squares similarity (Umeyama): 4 parameters, removes in-plane rotation, scale and shift, keeps the shape. Cannot undo a turned head."],
  ["Landmark noise", "Angle error ≈ σ / √S, with S the spread of the points. Average landmark error: 0.89 σ with five points, 2.02 σ with two eyes."],
  ["Template", "Mean of unit vectors, normalized again. Genuine score rises from ρ to at most √ρ. Diversity beats count; drop very bad photos."],
  ["Why not the maximum?", "Every stored photo is another chance for a stranger, and bad photos match other bad photos. On IJB-A at FMR 0.1%: closest pair 3.8% TAR, mean 77.1%, learned weights 86.0%."],
  ["LFW", "6,000 pairs, half impostor. Zero false matches in 3,000 only proves FMR < 1 in 1,000. Full since about 2015."],
  ["1:N budget", "FPIR = 1 − (1 − FMR)^N ≈ N · FMR. For 1% at N = 10⁶: FMR ≈ 10⁻⁸. Daily alarms F: FMR ≤ F / (Q · N)."],
  ["FRTE and FATE", "NIST's evaluations since 2023 (before: FRVT). FRTE: recognition, 1:1 and 1:N. FATE: spoofs, morphs, quality, age."],
  ["Group differences", "NIST IR 8280 (2019): false positives differ by 10× to over 100×, even in good photos. False negatives mostly below 3×, driven by photo quality."],
  ["PAD metrics", "APCER: attacks accepted as live, per attack type, never averaged. BPCER: real users refused. IAPAR: attack success against the complete system."],
  ["Morph and injection", "Morph: one document photo matches two people; best defence is trusted live capture. Injection: fake video behind the camera; best defence is a trusted capture path."],
  ["Law (Dec 2026)", "GDPR Art. 9: identifying biometrics prohibited without an exception. AI Act: face scraping banned since Feb 2025; remote identification high-risk from 2 Dec 2027; pure 1:1 verification is outside that list."]
];

/* ================= questions ================= */
const QS = [
  { id: "align", type: "single", diff: 1,
    stem: "<p>Why are faces aligned with a <i>similarity</i> transform before embedding, and not with an affine one?</p>",
    options: [
      ["An affine transform cannot be computed from five points", "It can: five points give ten equations for six unknowns."],
      ["A similarity removes only rotation, scale and position, which say nothing about identity; an affine fit could also stretch the face towards the template and remove proportions that identify the person", "Correct. The aim is to remove nuisance, not to fit the points as closely as possible."],
      ["A similarity also corrects heads that are turned sideways", "No 2-D transform does that. With a 45° turn and perfect landmarks, the widget still shows an average error of 6.6 pixels."],
      ["An affine transform would change the colours of the crop", "Neither transform touches colours; both only move pixels."]
    ], correct: [1], explain: "<p>Four parameters, exactly the ones that belong to the camera and not to the face.</p>" },
  { id: "dof", type: "numeric", diff: 1,
    stem: "<p>How many free parameters does a 2-D similarity transform have?</p>",
    answer: 4, tol: 0.1, unit: "",
    mistakes: { 6: "That is an affine transform.", 3: "That is a rigid transform, which has no scale.", 8: "That is a homography." },
    explain: "<p>One rotation, one scale, two for the shift. Two point pairs determine it exactly, so with only the eyes no noise is averaged out.</p>" },
  { id: "pad", type: "single", diff: 1,
    stem: "<p>A door system matches a printed photo of an employee to that employee's template and opens. Which component failed, and which metric describes it?</p>",
    options: [
      ["The recognizer; its FMR is too high", "The recognizer was right: the photo does show the enrolled person. FMR counts different people who match by chance."],
      ["The threshold was too strict", "A stricter threshold would make acceptance harder, and a good print would still pass."],
      ["Presentation attack detection is missing or failed; its miss rate for one attack type is the APCER", "Correct. APCER is reported per kind of attack. For the complete system, detection plus matching, the rate is IAPAR."],
      ["Alignment; the metric is the landmark error", "The face was aligned well enough to match."]
    ], correct: [2], explain: "<p>A better recognizer makes this worse, if anything. Whether the input is a live face is a separate question with its own test.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these milestones in order, earliest first.</p>",
    items: ["Eigenfaces: PCA on aligned faces", "Labeled Faces in the Wild", "DeepFace reaches 97.35% on LFW", "FaceNet's triplet-trained embedding", "MS-Celeb-1M is taken down", "NIST splits FRVT into FRTE and FATE"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>1991, 2007, 2014, 2015, 2019, 2023.</p>" },
  { id: "pipe", type: "multi", diff: 1,
    stem: "<p>Which statements about a modern face pipeline are correct? Select all that apply.</p>",
    options: [
      ["Replacing only the face detector can change recognition accuracy", "Correct. RetinaFace in place of MTCNN raised an ArcFace system from 98.37% to 99.49% on CFP-FP, through better landmarks."],
      ["New users are added by computing a template, with no training", "Correct. That is the reason to learn an embedding and not a classifier over users."],
      ["A cosine of 0.87 means an 87% probability of being the same person", "No. The scale of the scores depends on the model, and a probability also needs a prior."],
      ["A stricter quality gate can lower FNMR while the user is rejected just as often", "Correct. Refused images move from FNMR to 'failure to acquire'. Report both."],
      ["3-D frontalization is a standard step today", "No. DeepFace used it. With more data, networks learned to handle pose, and 2-D alignment stayed."]
    ], correct: [0, 1, 3], explain: "<p>The stages before the network decide much of the accuracy, and an error rate is only meaningful together with what was refused before it.</p>" },
  { id: "noise", type: "numeric", diff: 2,
    stem: "<p>A face in an image has its eye centres 60 pixels apart. A detector places each eye with independent noise of standard deviation 2 pixels per coordinate. You align with the two eyes only. What is the standard deviation of the rotation error, in degrees? (Hint: only the noise perpendicular to the line between the eyes matters.)</p>",
    answer: 2.7, tol: 0.1, unit: "°",
    mistakes: { "1.91": "That is the noise of one eye, 2/60. Both ends of the line move, so their variances add.", "3.82": "The two noises are independent: add variances, not standard deviations.", "0.047": "That is the answer in radians. Multiply by 57.3.", "0.05": "That is roughly the answer in radians. Multiply by 57.3." },
    explain: "<p>The difference of two independent errors has standard deviation \\(2\\sqrt2 = 2.83\\) pixels. Over a baseline of 60 pixels: \\(2.83/60 = 0.047\\) rad = 2.7°. The formula from M2 agrees: \\(S = 2 \\cdot 30^2 = 1{,}800\\) and \\(2/\\sqrt{1800} = 0.047\\).</p>" },
  { id: "fpir", type: "numeric", diff: 2,
    stem: "<p>A system with an FMR of 10⁻⁵ searches a gallery of 100,000 people. If comparisons are independent, what is the probability that a person who is <i>not</i> enrolled causes a false match? Answer in percent.</p>",
    answer: 63.2, tol: 0.7, unit: "%",
    mistakes: { 100: "N · FMR = 1 is the expected number of false matches, not the probability of at least one. Use 1 − (1 − FMR)^N.", "0.001": "That is a single comparison. This search makes 100,000 of them.", "36.8": "That is the probability of no false match." },
    explain: "<p>\\(1 - (1 - 10^{-5})^{100000} \\approx 1 - e^{-1} = 63.2\\%\\). When N · FMR reaches 1, the approximation FPIR ≈ N · FMR no longer holds.</p>" },
  { id: "lfw", type: "single", diff: 2,
    stem: "<p>Model A scores 99.78% on LFW, model B 99.83%. A colleague wants to choose B for a building's access system. What is the best reply?</p>",
    options: [
      ["Agree: B makes 23% fewer errors", "13 errors against 10. A difference of 3 in 6,000 pairs is well within chance."],
      ["Disagree: LFW is too easy because all its faces are frontal", "The photos vary in pose and light. The problem is the size of the test and where it measures."],
      ["The difference is about three pairs, and with 3,000 impostor pairs LFW says nothing about FMR below 10⁻³; compare both at the FMR you need, on your own kind of images", "Correct. LFW accuracy is measured near the equal error rate, and access control lives in the tail."],
      ["Take the average of both models' accuracies", "That does not make the measurement more relevant or more precise."]
    ], correct: [2], explain: "<p>With zero false matches in 3,000 impostor pairs, the 95% upper bound on FMR is still about 1 in 1,000.</p>" },
  { id: "demo", type: "single", diff: 2,
    stem: "<p>What did NIST's 2019 report on demographic effects (IR 8280) find about most algorithms at one fixed threshold?</p>",
    options: [
      ["False positive rates differed much more between groups than false negative rates, often by a factor of 10 to over 100", "Correct. False negatives usually differed by less than a factor of 3 and depended strongly on photo quality."],
      ["False negatives differed most; false positives were nearly equal", "The other way round."],
      ["Women with darker skin had an error rate of 34.7%", "That number is from Gender Shades (2018), which tested gender <i>classification</i>, not recognition."],
      ["All algorithms showed the same pattern", "No. Several algorithms developed in China did not show raised false positives on East Asian faces, and some 1:N algorithms showed no detectable difference in false positives."]
    ], correct: [0], explain: "<p>Two errors, two causes: false negatives come largely from capture, false positives from how the embedding places people. Always say which error you mean.</p>" },
  { id: "law", type: "multi", diff: 2,
    stem: "<p>Which statements about EU law are correct as of 26 December 2026? Select all that apply.</p>",
    options: [
      ["Building a recognition database by untargeted scraping of faces from the web is prohibited under the AI Act", "Correct. Article 5, applicable since 2 February 2025."],
      ["The duties for high-risk remote biometric identification systems have applied since August 2026", "No longer true. Regulation (EU) 2026/1744 moved them to 2 December 2027."],
      ["A system whose sole purpose is 1:1 verification is outside the AI Act's high-risk biometric category", "Correct. Annex III, point 1 excludes it. The GDPR still applies."],
      ["Since phone unlock is not high-risk, a central database of its templates needs no legal basis", "Wrong. The GDPR prohibits processing biometric data to identify people unless an exception applies, whatever the AI Act's risk class."],
      ["For high-risk remote identification, a match must in general be verified by two people before anyone acts on it", "Correct. Article 14(5), with an exception for some law enforcement and border uses."]
    ], correct: [0, 2, 4], explain: "<p>The line between verification and identification is a technical and a legal one. Dates move, so check them before you rely on them.</p>" },
  { id: "norm", type: "code", diff: 3,
    stem: "<p>After users were asked to enrol five photos and no longer one, the average genuine score stayed at 0.50, although theory promised about 0.65. The code:</p><pre><code>E = F.normalize(net(photos), dim=1)   # 5 x 512\ntemplate = E.mean(0)\nscore = template @ F.normalize(net(probe), dim=1)[0]</code></pre><p>What is wrong?</p>",
    options: [
      ["The five photos should be averaged before the network", "Averaging pixels of different photos gives a ghost image."],
      ["The template is not normalized again; the mean of five unit vectors has length of about 0.775 here, and every score is multiplied by it", "Correct. 0.645 × 0.775 = 0.50. Without the second normalization the score is only the average of the five single scores."],
      ["The photos should not be normalized before averaging", "Then photos with long vectors would dominate. That can act as a quality weight, but it does not explain the score of 0.50."],
      ["Five photos are too few; the gain starts at about twenty", "Most of the gain comes early: 0.577 with two photos, 0.645 with five, at most 0.707."]
    ], correct: [1], explain: "<p>\\(\\lVert \\bar e\\rVert = \\sqrt{\\rho + (1-\\rho)/k} = \\sqrt{0.5 + 0.1} = 0.775\\). The factor differs from person to person, so one threshold means a different FMR for each template.</p>" },
  { id: "maxf", type: "single", diff: 3,
    stem: "<p>A gate stores ten video frames per employee and accepts a visitor if <i>any</i> frame matches. At the design threshold the FMR is far above plan, and most false matches involve blurred visitors. What is the best explanation and fix?</p>",
    options: [
      ["The network is overfitted to the employees; retrain it", "The network has not been trained on the employees at all; they were only enrolled."],
      ["Ten comparisons per person multiply the chances, and blurred images of different people resemble each other; reject poor frames and compare with one quality-weighted mean", "Correct. Unrecognizable faces form their own cluster in the embedding space, and the maximum finds exactly those pairs."],
      ["Use the minimum score over the ten frames", "Then a single bad frame blocks the employee. FNMR would explode."],
      ["Store a hundred frames for a better maximum", "More frames, more chances for a stranger, and more bad frames."]
    ], correct: [1], explain: "<p>On IJB-A at an FMR of 0.1%, taking the closest pair of frames gave a TAR of 3.8%, averaging 77.1%, learned weights 86.0%.</p>" },
  { id: "thr", type: "multi", diff: 3,
    stem: "<p>At one threshold, group C has 136 times the FMR of group A, with nearly equal FNMR. Which statements are correct? Select all that apply.</p>",
    options: [
      ["Setting the threshold on a pooled test set guarantees every group the target FMR", "No. The pooled average is dominated by the large groups. In the widget, C is still 17 times above the target."],
      ["Setting it on the worst group keeps every group at or below the target, at the price of more rejections for all", "Correct. In the widget, A's FNMR rises from 0.25% to 4.83%."],
      ["Separate thresholds can equalize FMR, but then FNMR differs, and the system must know each person's group", "Correct. 0.25% against 6.66% in the widget, plus processing of sensitive data and different treatment for equal scores."],
      ["Brighter lighting at the camera is the most direct remedy", "Capture quality mainly drives false negatives. False positives differ even between excellent portraits."],
      ["Training data with more <i>people</i> from group C is a direct remedy", "Correct. The network must learn what separates people within the group. More photos of the same few people do not teach that."]
    ], correct: [1, 2, 4], explain: "<p>A threshold decides who carries the error. A better embedding makes the error smaller.</p>" },
  { id: "watch", type: "numeric", diff: 3,
    stem: "<p>A venue searches 40,000 visitors a day against a watch list of 500 people and accepts at most 2 false alarms a day. What per-comparison FMR is needed? Give the answer in units of 10⁻⁷.</p>",
    answer: 1, tol: 0.03, unit: "×10⁻⁷",
    mistakes: { 500: "That is 2/40,000 = 5 × 10⁻⁵, the FPIR per visitor. Divide by the 500 comparisons each visitor causes.", 40000: "That is 2/500. The budget must also be divided by the number of visitors.", "0.5": "The budget is 2 alarms a day, not 1." },
    explain: "<p>\\(\\alpha = F/(Q N) = 2/(40{,}000 \\cdot 500) = 10^{-7}\\). If five listed people visit and are found 90% of the time, 4.5 of 6.5 alarms are right. Then ask how many impostor comparisons it would take to <i>verify</i> 10⁻⁷ on your own cameras: tens of millions.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "pipe", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk me through a face verification system from the camera frame to the decision. What does each stage contribute, and where do errors come from?",
    model: "<ul><li><b>Detection and landmarks:</b> boxes and five points. Missed faces never reach the matcher; they count as failure to acquire, and the user sees a rejection.</li><li><b>Quality and liveness:</b> refuse blur, darkness and extreme pose, because bad images cause false matches as well as rejections. Check that the input is a live face, which the matcher cannot know.</li><li><b>Alignment:</b> a least-squares similarity to a 112 × 112 template removes rotation, scale and position. Landmark noise and small faces turn into rotation errors; turned heads remain.</li><li><b>Embedding:</b> a network trained on many identities gives a unit vector. Weak where the training data was thin: ages, poses, cameras, groups.</li><li><b>Template:</b> normalized, quality-weighted mean of several different photos.</li><li><b>Decision:</b> cosine against a threshold that was set for a target FMR on data like the deployment's, and set again after every change of model or preprocessing.</li></ul><p>In the field I would expect most rejections to come from capture and only a minority from the embedding, so I would look at the failures stage by stage before changing the model.</p>",
    must: ["Names the stages in order with the purpose of each", "Alignment: what it removes and what it cannot", "Threshold set for a target FMR on representative data"],
    nice: ["Failure to acquire counted separately", "Template fusion and renormalization"],
    senior: ["Per-camera and per-group monitoring; threshold belongs to the model version"],
    flags: ["Trains a classifier with one class per user", "Never mentions a threshold or an error rate"],
    follow: ["What changes for 1:N?", "How do you find out which stage fails most?", "What do you do when the model is upgraded?"] },
  { id: "umeyama", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the least-squares similarity transform between two sets of 2-D landmarks. Then explain how landmark noise propagates with two and with five points.",
    model: "<p>Minimize \\(\\sum\\lVert sRp_i + t - q_i\\rVert^2\\). The derivative in \\(t\\) gives \\(t = \\bar q - sR\\bar p\\), so centre both sets. Expanding, only the cross term depends on the rotation: \\(A\\cos\\varphi + B\\sin\\varphi\\) with \\(A = \\sum q'\\cdot p'\\) and \\(B = \\sum (q'_y p'_x - q'_x p'_y)\\). The maximum is at \\(\\varphi = \\operatorname{atan2}(B, A)\\), and then \\(s = \\sqrt{A^2+B^2}/\\sum\\lVert p'\\rVert^2\\). In general dimension: SVD of the covariance, with a sign correction by \\(\\det(UV^\\top)\\) to exclude reflections (Umeyama, 1991).</p><p><b>Noise.</b> With complex numbers the fit is a linear regression, so the errors of angle and relative scale have standard deviation \\(\\sigma/\\sqrt S\\), where \\(S\\) is the sum of squared distances from the centre. A point at distance \\(r\\) from the centre moves by \\(\\sigma\\sqrt{2(1/n + r^2/S)}\\). For the usual template S is 621 for two eyes and 2,702 for five points: 2.3° against 1.1° per pixel of noise, and 2.0σ against 0.89σ on average over the landmarks. The mouth is worst with eyes only, because it is far from the short baseline. In the crop σ is the detector's noise divided by the face size, so small faces suffer most.</p>",
    must: ["Shift from the centroids", "Rotation from the cross term with atan2, then the scale", "Noise shrinks with the spread of the points"],
    nice: ["Reflection check in the SVD form", "The lever-arm formula for a distant point"],
    senior: ["Total squared error equals σ² times the number of parameters; effect of face size; why a similarity and not an affine fit"],
    flags: ["Fits an affine transform and calls it a similarity", "Does not centre the points"],
    follow: ["What happens if left and right eye are swapped?", "How would you weight landmarks with different confidence?", "What would you do for profile faces?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "An access system's rejections double after the cameras move from the lobby to a corridor with ceiling lights and steeper angles. False accepts look unchanged. What do you do?",
    model: "<ul><li><b>Locate the loss.</b> Split the rejections: face not found, refused by the quality gate, refused by liveness, or scored below the threshold. Compare each with the lobby numbers, and look at fifty failed captures.</li><li><b>Likely causes.</b> Steep pitch (landmarks and embedding suffer, and a 2-D alignment cannot fix it), shadows from ceiling lights, smaller faces and motion blur.</li><li><b>Fix capture first.</b> Lower the camera or add a second one, add frontal light, use the best of several frames or a fused template of the pass.</li><li><b>Then enrolment.</b> Let users add a photo in the corridor under supervision, so that the template covers the new conditions.</li><li><b>Threshold last.</b> Genuine scores moved down. A lower threshold hides that by raising the FMR. 'False accepts look unchanged' means little, since they are rarely noticed: measure impostor scores in the corridor and decide with intervals.</li><li><b>Model.</b> If pitch remains a problem, fine-tune or switch to a network trained with more pose variation, then set the threshold again.</li><li><b>Prevent it.</b> Score distributions, quality and failure to acquire per camera on a dashboard; acceptance test before a camera goes live. Check whether some groups or body heights are hit harder.</li></ul>",
    must: ["Splits failures by stage before acting", "Improves capture or uses several frames", "Measures FMR on corridor data before touching the threshold"],
    nice: ["Enrolment under the new conditions", "Quality gate can move errors out of sight"],
    senior: ["Points out that unchanged false accepts are not evidence; per-camera monitoring and per-group check"],
    flags: ["Lowers the threshold at once", "Starts by retraining the network"],
    follow: ["How many impostor comparisons do you need to verify FMR 10⁻⁴?", "What are the risks of updating templates automatically?", "How would you choose the best frame?"] },
  { id: "missing", code: "S", label: "System design", diff: 3,
    prompt: "A city in the EU asks you to design a system that finds missing people in live camera feeds. Outline the design, the numbers and the conditions under which you would refuse. Assume it is the end of 2026.",
    model: "<ul><li><b>Law first.</b> This is real-time remote biometric identification in public places. For law enforcement the AI Act prohibits it except for narrow aims, and a targeted search for missing persons is one of them. It then needs national law that allows it, prior authorization for each use (in urgent cases requested within 24 hours), limits in time and place, a fundamental rights impact assessment and registration. The GDPR or the police data protection rules apply as well. High-risk duties start on 2 December 2027; I would build to them now. Counsel confirms all of this.</li><li><b>Design.</b> A small gallery: only authorized cases, good photos, an expiry date. Detection and quality check at the edge; faces that do not match are discarded at once and never stored. Search against the gallery, link detections of the same person over several frames before alerting, and show two trained reviewers both images, the time gap and the quality. Two independent confirmations before anyone is approached.</li><li><b>Budget.</b> 100 cameras, 5,000 people each per day: 500,000 searches; 20 missing people: 10 million comparisons a day. For 5 false alerts a day FMR must be 5 × 10⁻⁷, on crowd images. With perhaps one true sighting a day, most alerts will be false; staff must know that.</li><li><b>Special difficulties.</b> Children and old photos: ageing lowers genuine scores, and FMR is higher for children. Test on such cases and per group.</li><li><b>Safeguards.</b> Encrypted templates, logged searches, independent audit, public figures on alerts and outcomes, deletion when a case is closed.</li><li><b>Refuse if</b> the gallery may grow to other purposes, there is no authorization process, alerts trigger action without review, or tests cannot reach the budget. Offer alternatives: searching recorded video for one authorized case, public appeals.</li></ul>",
    must: ["Legal conditions before architecture", "Error budget with numbers", "Human review before action"],
    nice: ["Discards non-matching faces at once", "Link several frames before alerting"],
    senior: ["Names children and ageing as the hard cases; gives concrete criteria for refusing"],
    flags: ["Treats legality as somebody else's problem", "Automatic action on a match", "Quotes accuracy on LFW"],
    follow: ["What share of alerts will be correct?", "How do you stop the watch list from growing?", "How would you test it without filming the public?"] },
  { id: "nist", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Summarize NIST's 2019 report on demographic effects (IR 8280) for a product team that is about to buy a face recognition system. What did it show, what did it not show, and what should the team do?",
    model: "<p><b>What it did.</b> 189 mostly commercial algorithms from 99 developers, 18.27 million images of 8.49 million people, with errors broken down by sex, age, and race or country of birth, in 1:1 and 1:N.</p><p><b>What it showed.</b> At a fixed threshold, false positive rates differ between groups often by a factor of 10 to more than 100, even with good photos. False negative rates usually differ by less than a factor of 3 and are tied to image quality. Pairing impostors by sex, age and country raises the false match rate by more than ten times compared with random pairs. The size of the effect depends on the algorithm: some identification algorithms had no detectable difference in false positives.</p><p><b>What it did not show.</b> That every system has the same bias; how today's versions behave; the cause, since the training data is not public; or the error rates on your cameras. It is also not the Gender Shades study, which tested gender classification.</p><p><b>What to do.</b> Ask for the FRTE results of the exact version on offer, including its demographic table. Test on your own images, per group, at your threshold, with impostors matched by group. Set the threshold for the worst group and budget the extra rejections. Track both errors per group after launch, and write a limit into the contract. In 1:1, a high false match rate for one group is a security hole for those users; in 1:N, it means more wrongful stops.</p>",
    must: ["Separates false positives from false negatives", "Says that it depends on the algorithm", "Recommends testing the exact version per group at the operating threshold"],
    nice: ["Scale of the study", "Matched impostors raise FMR"],
    senior: ["States limits: closed algorithms, no proof of cause, date; different harm in 1:1 and 1:N"],
    flags: ["Quotes one overall 'bias percentage'", "Confuses it with gender classification studies"],
    follow: ["How large must a group be in your test set?", "Would you use one threshold per group?", "How do FMR differences show up in a 1:N system?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l02",
  setup() {
    Al.init(); Tp.init(); Ns.init(); Gr.init();
    Course.onTheme(() => { Al.render(); Tp.render(); Ns.render(); Gr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
