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
      ["FMR, worst ÷ geometric mean", (mx / gm).toFixed(1) + "×", "the summary NIST prefers"],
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

//__DATA__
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
