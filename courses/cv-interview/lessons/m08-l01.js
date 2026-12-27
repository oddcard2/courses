/* Lesson 8.1 · Siamese networks and the contrastive loss */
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
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const sup = (n) => String(n).split("").map(c => SUP[c]).join("");
/* 0.00012 → "1.2 × 10⁻⁴"; values of 0.1% and more as a percentage */
const rate = (v) => {
  if (v === 0) return "0";
  if (v >= 0.001) return (100 * v).toFixed(v >= 0.1 ? 1 : 2) + "%";
  let e = Math.floor(Math.log10(v)), m = v / Math.pow(10, e);
  if (m >= 9.95) { m = 1; e++; }
  return `${m.toFixed(1)} × 10${sup(e)}`;
};
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }

/* ================= exact probability functions ================= */
const Pr = (function () {
  const G = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  function lgamma(z) {
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    if (z > 1e5) return (z - 0.5) * Math.log(z) - z + 0.9189385332046727 + 1 / (12 * z) - 1 / (360 * z * z * z);
    z -= 1; let x = 0.99999999999980993; for (let i = 0; i < 8; i++) x += G[i] / (z + i + 1);
    const t = z + 7.5; return 0.9189385332046727 + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }
  /* regularized incomplete beta I_x(a, b): continued fraction (Lentz) */
  function betacf(a, b, x) {
    const T = 1e-300; let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < T) d = T; d = 1 / d; let h = d;
    for (let m = 1; m <= 20000; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((a - 1 + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < T) d = T; c = 1 + aa / c; if (Math.abs(c) < T) c = T; d = 1 / d; h *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + 1 + m2));
      d = 1 + aa * d; if (Math.abs(d) < T) d = T; c = 1 + aa / c; if (Math.abs(c) < T) c = T; d = 1 / d;
      const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break;
    }
    return h;
  }
  function betai(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log1p(-x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  /* quantile of Beta(a, b) by bisection on log x */
  function betaq(p, a, b) {
    const mean = a / (a + b), sd = Math.sqrt(a) / (a + b);
    let lo = Math.log(Math.max(1e-16, mean - 12 * sd - 1e-16)), hi = Math.log(Math.min(1, mean + 12 * sd + 12 / (a + b)));
    if (betai(a, b, Math.exp(lo)) > p) lo = Math.log(1e-300);
    for (let i = 0; i < 60 && hi - lo > 1e-9; i++) { const mid = (lo + hi) / 2; if (betai(a, b, Math.exp(mid)) < p) lo = mid; else hi = mid; }
    return Math.exp((lo + hi) / 2);
  }
  /* Clopper–Pearson exact interval for k successes in n trials */
  const cp = (k, n, conf = 0.95) => { const al = (1 - conf) / 2; return [k === 0 ? 0 : betaq(al, k, n - k + 1), k === n ? 1 : betaq(1 - al, k + 1, n - k)]; };
  /* standard normal CDF: series for small |x|, continued fraction in the tail */
  function Phi(x) {
    const a = Math.abs(x); let q;
    if (a < 3) { let t = a, s = a; for (let k = 1; k < 120; k++) { t *= a * a / (2 * k + 1); s += t; if (t < 1e-17 * s) break; } q = 0.5 - s * Math.exp(-a * a / 2) / 2.5066282746310002; }
    else { let f = 0; for (let k = 80; k >= 1; k--) f = k / (a + f); q = Math.exp(-a * a / 2) / 2.5066282746310002 / (a + f); }
    return x > 0 ? 1 - q : q;
  }
  function PhiInv(p) { let lo = -40, hi = 40; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (Phi(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
  return { lgamma, betai, betaq, cp, Phi, PhiInv };
})();
/* class colours come from the theme; classes also differ by shape, so colour is not needed to tell them apart */
const PAL = ["--accent", "--hot", "--good", "--w3"];
function mark(svg, shape, x, y, col, r) {
  const a = { fill: col, "fill-opacity": 0.85, stroke: css("--surface") };
  if (shape === 0) return svgEl("circle", Object.assign({ cx: x, cy: y, r }, a), svg);
  const p = shape === 1 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => [q[0] * 0.9, q[1] * 0.9]) : shape === 2 ? [[0, -1.25], [1.15, 0.85], [-1.15, 0.85]] : [[0, -1.3], [1.3, 0], [0, 1.3], [-1.3, 0]];
  return svgEl("path", Object.assign({ d: "M" + p.map(q => (x + q[0] * r).toFixed(1) + " " + (y + q[1] * r).toFixed(1)).join("L") + "Z" }, a), svg);
}

/* ================= contrastive training toy ================= */
const Ce = (function () {
  const N = 32, LR = 1, DX = 6, LRW = 0.12;
  let P0 = [], Y = [], pairs = [], XS = [], W0 = [], model = 0;
  function setup() {
    P0 = []; Y = []; pairs = []; XS = [];
    const r = mulberry32(5);
    for (let c = 0; c < 4; c++) for (let i = 0; i < 8; i++) { P0.push([r() * 3 - 1.5, r() * 3 - 1.5]); Y.push(c); }
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) pairs.push([i, j, Y[i] === Y[j]]);
    /* inputs for the shared layer: 6 numbers per item, a class centre plus noise of the same size */
    const g = gaussFrom(mulberry32(7)), cen = Array.from({ length: 4 }, () => Array.from({ length: DX }, () => g()));
    for (let i = 0; i < N; i++) XS.push(cen[Y[i]].map(v => v + 0.7 * g()));
    W0 = [0, 1].map(() => Array.from({ length: DX }, () => 0.45 * g()));
  }
  /* shared linear layer: every embedding is W·x with the same 2 × 6 matrix W, so items cannot move on their own */
  function trainShared(T, m, o) {
    const W = W0.map(r => r.slice()), hist = []; let P = [], raw = [];
    const fwd = () => { raw = XS.map(x => W.map(r => r.reduce((a, v, k) => a + v * x[k], 0))); P = raw.map(p => { if (!o.norm) return p; const q = Math.hypot(p[0], p[1]) + 1e-12; return [p[0] / q, p[1] / q]; }); };
    fwd(); hist.push(lossGrad(P, m, o).L);
    for (let t = 0; t < T; t++) {
      const { G } = lossGrad(P, m, o);
      for (let i = 0; i < N; i++) {
        let a = G[i][0], b = G[i][1];
        if (o.norm) { const q = Math.hypot(raw[i][0], raw[i][1]) + 1e-12, d = a * P[i][0] + b * P[i][1]; a = (a - d * P[i][0]) / q; b = (b - d * P[i][1]) / q; }
        for (let k = 0; k < DX; k++) { W[0][k] -= LRW * a * XS[i][k]; W[1][k] -= LRW * b * XS[i][k]; }
      }
      fwd(); hist.push(lossGrad(P, m, o).L);
    }
    return { P, hist };
  }
  function lossGrad(P, m, o) {
    const np = N * 7 / 2, nn = pairs.length - np, G = P.map(() => [0, 0]); let L = 0;
    for (const [i, j, s] of pairs) {
      const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], d = Math.hypot(dx, dy) + 1e-9; let g;
      if (s) { g = d / np; L += 0.5 * d * d / np; } else { if (!o.neg || (o.hinge && d >= m)) continue; g = -(m - d) / nn; L += 0.5 * (m - d) ** 2 / nn; }
      G[i][0] += g * dx / d; G[i][1] += g * dy / d; G[j][0] -= g * dx / d; G[j][1] -= g * dy / d;
    }
    return { L, G };
  }
  function train(T, m, o) {
    if (o.shared) return trainShared(T, m, o);
    const P = P0.map(p => p.slice()), hist = [];
    const proj = () => { if (o.norm) for (const p of P) { const q = Math.hypot(p[0], p[1]) + 1e-12; p[0] /= q; p[1] /= q; } };
    proj();
    for (let t = 0; t < T; t++) {
      const { L, G } = lossGrad(P, m, o); hist.push(L);
      for (let i = 0; i < N; i++) { P[i][0] -= LR * G[i][0]; P[i][1] -= LR * G[i][1]; }
      proj();
    }
    hist.push(lossGrad(P, m, o).L);
    return { P, hist };
  }
  function stats(P, m) {
    let intra = 0, inter = 0, ni = 0, ne = 0, beyond = 0; const D = [];
    for (const [i, j, s] of pairs) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); D.push([d, s]); if (s) { intra += d; ni++; } else { inter += d; ne++; if (d >= m) beyond++; } }
    D.sort((a, b) => a[0] - b[0]);
    let best = 0, tp = 0, fp = 0;
    for (let k = 0; k <= D.length; k++) { const acc = (tp / ni + 1 - fp / ne) / 2; if (acc > best) best = acc; if (k < D.length) { if (D[k][1]) tp++; else fp++; } }
    return { intra: intra / ni, inter: inter / ne, ni, ne, beyond: beyond / ne, best };
  }
  const opts = () => ({ neg: $("#ceN").checked, hinge: $("#s81CeH").checked, norm: $("#s81CeU").checked, shared: model === 1 });
  function render() {
    const svg = $("#svgCe"); if (!svg) return;
    const T = +$("#ceT").value, m = +$("#ceM").value, o = opts();
    $("#ceTOut").textContent = T; $("#ceMOut").textContent = m.toFixed(1);
    const { P, hist } = train(T, m, o), mu = css("--muted"); svg.innerHTML = "";
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    let cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    let span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), m * 2.2, 0.5) * 1.15;
    if (o.norm) { cx = 0; cy = 0; span = 2.4; }
    const S = 260 / span, X = x => 140 + (x - cx) * S, Yp = y => 160 + (y - cy) * S;
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "s81CeClip" }, defs); svgEl("rect", { x: 10, y: 30, width: 260, height: 260 }, cp);
    svgEl("rect", { x: 10, y: 30, width: 260, height: 260, fill: css("--sunk") }, svg);
    if (o.norm) svgEl("circle", { cx: X(0), cy: Yp(0), r: S, fill: "none", stroke: css("--line"), "stroke-width": 1.5 }, svg);
    svgEl("circle", { cx: X(P[0][0]), cy: Yp(P[0][1]), r: m * S, fill: "none", stroke: mu, "stroke-dasharray": "4 3", "clip-path": "url(#s81CeClip)" }, svg);
    P.forEach((p, i) => mark(svg, Y[i], X(p[0]), Yp(p[1]), css(PAL[Y[i]]), 5));
    txt(svg, { x: 10, y: 18, "font-size": 12, fill: mu }, `embeddings · dashed circle: m = ${m.toFixed(1)}`);
    const LX = 330, LW = 335, LY = 30, LH = 230, mx = Math.max(...hist, 1e-6);
    svgEl("rect", { x: LX, y: LY, width: LW, height: LH, fill: "none", stroke: css("--line") }, svg);
    let d = ""; hist.forEach((v, t) => { d += (t ? "L" : "M") + (LX + t / 400 * LW).toFixed(1) + "," + (LY + LH - v / mx * LH).toFixed(1); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("circle", { cx: LX + T / 400 * LW, cy: LY + LH - hist[hist.length - 1] / mx * LH, r: 4, fill: css("--accent") }, svg);
    txt(svg, { x: LX, y: 18, "font-size": 12, fill: mu }, "loss against training step");
    txt(svg, { x: LX - 5, y: LY + 9, "text-anchor": "end", "font-size": 11, fill: mu }, mx.toFixed(2)); txt(svg, { x: LX - 5, y: LY + LH, "text-anchor": "end", "font-size": 11, fill: mu }, "0");
    txt(svg, { x: LX, y: LY + LH + 16, "font-size": 11, fill: mu }, "0"); txt(svg, { x: LX + LW, y: LY + LH + 16, "text-anchor": "end", "font-size": 11, fill: mu }, "400");
    const s = stats(P, m);
    $("#ceRes").innerHTML = resCells([
      ["Mean distance, same class", s.intra.toFixed(3), `${s.ni} positive pairs`],
      ["Mean distance, different", s.inter.toFixed(3), `${s.ne} negative pairs`],
      ["Negatives beyond m", (100 * s.beyond).toFixed(0) + "%", !o.neg ? "no negative term: nothing pushes apart" : o.hinge ? "these get no gradient" : "no hinge: these are pulled back to m"],
      ["Balanced pair accuracy", (100 * s.best).toFixed(1) + "%", s.inter < 0.001 ? "all distances are below 0.001: a ranking of rounding-size numbers, useless in practice" : "best single threshold; 50% is chance"],
      ["Loss", hist[hist.length - 1].toFixed(4), `was ${hist[0].toFixed(3)} at step 0`]
    ]);
  }
  function init() { setup(); segInit("s81CeW", model, v => { model = v; render(); }); ["#ceT", "#ceM"].forEach(s => $(s).addEventListener("input", render)); ["#ceN", "#s81CeH", "#s81CeU"].forEach(s => $(s).addEventListener("change", render)); render(); }
  return { init, render, setup, train, stats };
})();

/* ================= ROC, DET and thresholds ================= */
const Rc = (function () {
  const NG = 20000, NI = 200000, MG = 0.5, SD = 0.18, SHARE = [0, 0.001, 0.01];
  let zg = null, zi = null, lk = null, si = 0, view = 0; const split = {};
  function setup() {
    const g = gaussFrom(mulberry32(81)); zg = new Float64Array(NG).map(() => g()).sort(); zi = new Float64Array(NI).map(() => g());
    const u = mulberry32(82); lk = new Float64Array(NI).map(() => u());
  }
  /* impostors: ordinary ones at d′, look-alikes at d′/2; both parts pre-sorted, so a merge is enough */
  function parts(k) {
    if (!split[k]) { const q = SHARE[k]; split[k] = [zi.filter((z, i) => lk[i] >= q).sort(), zi.filter((z, i) => lk[i] < q).sort()]; }
    return split[k];
  }
  const below = (arr, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < t) lo = mid + 1; else hi = mid; } return lo; };
  function compute(dp, k) {
    const [a, b] = parts(k), ma = MG + dp * SD, mb = MG + dp / 2 * SD, I = new Float64Array(NI), G = zg.map(z => MG + SD * z);
    let i = 0, j = 0; for (let n = 0; n < NI; n++) { const x = i < a.length ? ma + SD * a[i] : Infinity, y = j < b.length ? mb + SD * b[j] : Infinity; if (x <= y) { I[n] = x; i++; } else { I[n] = y; j++; } }
    const far = t => below(I, t) / NI, frr = t => 1 - below(G, t) / NG;
    let lo = -1, hi = 4; for (let n = 0; n < 60; n++) { const m = (lo + hi) / 2; if (far(m) < frr(m)) lo = m; else hi = m; }
    const tarAt = al => { const t = I[Math.round(al * NI)]; return { t, tar: below(G, t) / NG }; };
    return { G, I, far, frr, eer: (far(hi) + frr(hi)) / 2, teer: hi, tarAt };
  }
  function render() {
    const svg = $("#svgRc"); if (!svg) return;
    const dp = +$("#rcS").value, tau = +$("#rcT").value; $("#rcSOut").textContent = dp.toFixed(1); $("#rcTOut").textContent = tau.toFixed(2);
    const R = compute(dp, si), far = R.far(tau), tar = 1 - R.frr(tau), mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), good = css("--good"), bad = css("--bad");
    svg.innerHTML = "";
    const HX = 14, HW = 316, HY = 30, HH = 190, h0 = 0, h1 = 2.4, nb = 72, bw = (h1 - h0) / nb, sx = v => HX + Math.min(1, Math.max(0, (v - h0) / (h1 - h0))) * HW;
    const hist = (A) => { const h = new Float64Array(nb); for (const v of A) { const b = Math.floor((v - h0) / bw); if (b >= 0 && b < nb) h[b]++; } return h; };
    const hg = hist(R.G), hi2 = hist(R.I), mm = Math.max(Math.max(...hg) / NG, Math.max(...hi2) / NI);
    svgEl("line", { x1: HX, x2: HX + HW, y1: HY + HH, y2: HY + HH, stroke: line }, svg);
    [[hg, NG, good], [hi2, NI, bad]].forEach(([h, n, c]) => { let d = `M${HX},${HY + HH}`; h.forEach((v, k) => { const y = HY + HH - (v / n) / mm * HH; d += `L${sx(h0 + k * bw).toFixed(1)},${y.toFixed(1)}L${sx(h0 + (k + 1) * bw).toFixed(1)},${y.toFixed(1)}`; }); d += `L${HX + HW},${HY + HH}Z`; svgEl("path", { d, fill: c, "fill-opacity": 0.35, stroke: c }, svg); });
    svgEl("line", { x1: sx(tau), y1: HY - 4, x2: sx(tau), y2: HY + HH, stroke: ink, "stroke-width": 2 }, svg);
    txt(svg, { x: sx(tau), y: HY - 9, "text-anchor": "middle", "font-size": 12, fill: ink }, "accept ← τ → reject");
    [0, 0.8, 1.6, 2.4].forEach(v => txt(svg, { x: sx(v), y: HY + HH + 16, "text-anchor": v === 0 ? "start" : v === 2.4 ? "end" : "middle", "font-size": 11, fill: mu }, v.toFixed(1)));
    txt(svg, { x: HX, y: HY + HH + 34, "font-size": 12, fill: good }, "genuine"); txt(svg, { x: HX + 58, y: HY + HH + 34, "font-size": 12, fill: bad }, "impostor"); txt(svg, { x: HX + HW, y: HY + HH + 34, "text-anchor": "end", "font-size": 12, fill: mu }, "distance");
    const RX = 400, RW = 265, RY = 30, RH = 190; svgEl("rect", { x: RX, y: RY, width: RW, height: RH, fill: "none", stroke: line }, svg);
    if (view === 0) {
      const lx = f => RX + (Math.log10(Math.max(f, 1e-5)) + 5) / 5 * RW, ly = t => RY + RH - t * RH;
      for (let e = -5; e <= 0; e++) { svgEl("line", { x1: lx(10 ** e), y1: RY, x2: lx(10 ** e), y2: RY + RH, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: lx(10 ** e), y: RY + RH + 16, "text-anchor": e === 0 ? "end" : "middle", "font-size": 11, fill: mu }, e === 0 ? "1" : "10" + sup(e)); }
      [0, 0.5, 1].forEach(t => txt(svg, { x: RX - 5, y: ly(t) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, t.toFixed(1)));
      let d = ""; for (let k = 0; k <= 150; k++) { const f = Math.pow(10, -5 + 5 * k / 150), t = R.I[Math.min(NI - 1, Math.floor(f * NI))]; d += (k ? "L" : "M") + lx(f).toFixed(1) + "," + ly(1 - R.frr(t)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
      svgEl("circle", { cx: lx(far), cy: ly(tar), r: 5.5, fill: css("--hot") }, svg);
      txt(svg, { x: RX, y: 20, "font-size": 12, fill: mu }, "ROC: TAR against FAR (log scale)");
    } else {
      const PI = Pr.PhiInv, a0 = PI(1e-5), a1 = PI(0.6), cl = v => Math.min(a1, Math.max(a0, PI(Math.min(0.6, Math.max(1e-5, v))))), lx = f => RX + (cl(f) - a0) / (a1 - a0) * RW, ly = f => RY + RH - (cl(f) - a0) / (a1 - a0) * RH;
      [[1e-5, "10⁻⁵"], [1e-4, "10⁻⁴"], [1e-3, "10⁻³"], [0.01, "1%"], [0.05, "5%"], [0.2, "20%"], [0.5, "50%"]].forEach(([v, s]) => { svgEl("line", { x1: lx(v), x2: lx(v), y1: RY, y2: RY + RH, stroke: line, "stroke-width": 0.5 }, svg); svgEl("line", { x1: RX, x2: RX + RW, y1: ly(v), y2: ly(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: lx(v), y: RY + RH + 16, "text-anchor": "middle", "font-size": 10.5, fill: mu }, s); txt(svg, { x: RX - 5, y: ly(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, s); });
      svgEl("line", { x1: RX, y1: RY + RH, x2: RX + RW, y2: RY, stroke: mu, "stroke-dasharray": "3 4", "stroke-width": 0.8 }, svg);
      let d = "", first = true; for (let k = 0; k <= 200; k++) { const t = R.tarAt(1e-5).t + (R.I[Math.floor(0.6 * NI)] - R.tarAt(1e-5).t) * k / 200, f = R.far(t), r = R.frr(t); if (f < 1e-5 || r < 1e-4 || r > 0.6) continue; d += (first ? "M" : "L") + lx(f).toFixed(1) + "," + ly(r).toFixed(1); first = false; }
      if (d) svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
      svgEl("circle", { cx: lx(far), cy: ly(1 - tar), r: 5.5, fill: css("--hot") }, svg);
      txt(svg, { x: RX - 30, y: 20, "font-size": 12, fill: mu }, "DET: FRR against FAR, normal-deviate axes");
    }
    txt(svg, { x: RX + RW, y: RY + RH + 34, "text-anchor": "end", "font-size": 12, fill: mu }, "FAR · dot: current τ");
    const a4 = R.tarAt(1e-4), nfa = Math.round(far * NI);
    $("#rcRes").innerHTML = resCells([
      ["At τ = " + tau.toFixed(2), `TAR ${(100 * tar).toFixed(1)}%`, `FAR ${nfa === 0 ? "0 of 200,000 (below about 1.5 × 10⁻⁵)" : rate(far) + ` · ${comma(nfa)} of 200,000`}`],
      ["Equal error rate", (100 * R.eer).toFixed(2) + "%", `at τ = ${R.teer.toFixed(2)} · Gaussian theory Φ(−d′/2) = ${(100 * Pr.Phi(-dp / 2)).toFixed(2)}%`],
      ["TAR at FAR = 10⁻⁴", (100 * a4.tar).toFixed(1) + "%", `at τ = ${a4.t.toFixed(2)} · Gaussian theory ${(100 * Pr.Phi(dp + Pr.PhiInv(1e-4))).toFixed(1)}%`],
      ["Look-alikes", si === 0 ? "none" : (100 * SHARE[si]).toFixed(1) + "%", "impostors at half the separation, d′/2"]
    ]);
  }
  function init() {
    setup(); ["#rcS", "#rcT"].forEach(s => $(s).addEventListener("input", render));
    segInit("s81RcL", si, v => { si = +v; render(); }); segInit("s81RcV", view, v => { view = v; render(); }); render();
  }
  return { init, render, setup, compute };
})();

/* ================= how many impostor pairs ================= */
const Np = (function () {
  const T = 20; let al = 1e-4, seed = 1;
  /* one binomial(n, p) draw: inversion for small means, rounded normal above */
  function binom(n, p, u, g) {
    const mean = n * p; if (mean > 500) return Math.max(0, Math.round(mean + Math.sqrt(mean * (1 - p)) * g()));
    let k = 0, q = Math.exp(n * Math.log1p(-p)), F = q; const x = u(); while (x > F && k < n && k < mean + 200) { q *= (n - k) / (k + 1) * p / (1 - p); k++; F += q; } return k;
  }
  function draw(n, p, sd) { const u = mulberry32(sd * 1000 + 17), g = gaussFrom(u); return Array.from({ length: T }, () => { const k = binom(n, p, u, g), c = Pr.cp(k, n); return { k, f: k / n, lo: c[0], hi: c[1], ok: c[0] <= p && p <= c[1] }; }); }
  const NS = []; for (let e = 3; e < 9; e++) for (const k of [1, 2, 3, 5]) { NS.push(k * 10 ** e); if (e === 7 && k === 1) NS.push(15638932); } NS.push(1e9);
  const short = n => n >= 1e9 ? +(n / 1e9).toFixed(1) + " billion" : n >= 1e6 ? +(n / 1e6).toFixed(1) + " million" : comma(n);
  function render() {
    const svg = $("#s81NpSvg"); if (!svg) return;
    const n = NS[+$("#s81NpN").value], mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), bad = css("--bad"); $("#s81NpNo").textContent = short(n) + (n === 3000 ? " pairs (LFW)" : n === 15638932 ? " pairs (IJB-C)" : " pairs");
    const D = draw(n, al, seed), k0 = Math.round(n * al), c = Pr.cp(k0, n); svg.innerHTML = "";
    const X0 = 14, X1 = 666, e0 = Math.log10(al) - 2, e1 = Math.log10(al) + 2, X = v => X0 + (Math.min(e1, Math.max(e0, Math.log10(Math.max(v, 1e-300)))) - e0) / (e1 - e0) * (X1 - X0);
    for (let e = Math.round(e0); e <= Math.round(e1); e++) { const x = X(10 ** e); svgEl("line", { x1: x, x2: x, y1: 28, y2: 262, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x, y: 278, "text-anchor": e === Math.round(e0) ? "start" : e === Math.round(e1) ? "end" : "middle", "font-size": 12, fill: mu }, "10" + sup(e)); }
    svgEl("line", { x1: X(al), x2: X(al), y1: 24, y2: 262, stroke: ink, "stroke-width": 1.6, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: X(al), y: 17, "text-anchor": "middle", "font-size": 12, fill: ink }, `true FAR = 10${sup(Math.round(Math.log10(al)))}`);
    D.forEach((d, i) => {
      const y = 36 + i * 11.5, col = d.ok ? acc : bad;
      svgEl("line", { x1: X(d.lo), x2: X(d.hi), y1: y, y2: y, stroke: col, "stroke-width": 2.4, opacity: 0.65 }, svg);
      if (d.lo < 10 ** e0) svgEl("path", { d: `M${X0 - 6} ${y} L${X0 + 3} ${y - 4} L${X0 + 3} ${y + 4} Z`, fill: col }, svg);
      if (d.k > 0) svgEl("circle", { cx: X(d.f), cy: y, r: 3.6, fill: col }, svg);
    });
    txt(svg, { x: X1, y: 294, "text-anchor": "end", "font-size": 12, fill: mu }, "measured FAR with its 95% interval, 20 repeated tests (log scale)");
    const zero = Math.exp(n * Math.log1p(-al)), miss = D.filter(d => !d.ok).length;
    $("#s81NpRes").innerHTML = resCells([
      ["Expected false accepts", n * al >= 10 ? comma(n * al) : +(n * al).toFixed(2) + "", `n × FAR = ${short(n)} × 10${sup(Math.round(Math.log10(al)))}`],
      ["95% interval at that count", k0 === 0 ? `0 to ${rate(c[1])}` : `${(c[0] / (k0 / n)).toFixed(2)}× to ${(c[1] / (k0 / n)).toFixed(2)}×`, k0 === 0 ? "zero false accepts, two-sided" : `of the measured rate, when ${comma(k0)} are counted`],
      ["Chance of zero", zero > 0.9995 ? "> 99.9%" : zero < 0.0005 ? "< 0.1%" : (100 * zero).toFixed(1) + "%", zero > 0.05 ? "a test this small can look perfect" : "a test with no false accept at all"],
      ["Rule of three", rate(3 / n), "95% upper bound if zero are seen: 3/n"],
      ["Pairs for 30 errors", short(30 / al), "“rule of 30”: ±30% with 90% confidence"],
      ["Intervals that miss", `${miss} of ${T}`, "at most 1 in 20 on average"]
    ]);
  }
  function init() { segInit("s81NpA", al, v => { al = +v; render(); }); $("#s81NpN").addEventListener("input", render); $("#s81NpGo").addEventListener("click", () => { seed++; render(); }); render(); }
  return { init, render, draw };
})();

/* ================= threshold from cost and prior ================= */
const Tc = (function () {
  const MG = 0.5, SD = 0.18, PRI = [0.5, 0.1, 0.01, 0.001, 0.0001], RAT = [1, 10, 100, 1000, 10000];
  /* z = (τ − midpoint)/σ. Impostor mean at +d′/2, genuine mean at −d′/2 */
  function at(z, dp, pi, C) { const far = Pr.Phi(z - dp / 2), frr = Pr.Phi(-z - dp / 2), acc = pi * far + (1 - pi) * (1 - frr); return { z, far, frr, cost: pi * C * far + (1 - pi) * frr, post: acc > 0 ? pi * far / acc : 0 }; }
  const best = (dp, pi, C) => at(-Math.log(pi * C / (1 - pi)) / dp, dp, pi, C);
  const fixed = (dp, pi, C, a) => at(dp / 2 + Pr.PhiInv(a), dp, pi, C);
  function render() {
    const svg = $("#s81TcSvg"); if (!svg) return;
    const dp = +$("#s81TcD").value, pi = PRI[+$("#s81TcP").value], C = RAT[+$("#s81TcC").value];
    $("#s81TcDo").textContent = dp.toFixed(1); $("#s81TcPo").textContent = pi >= 0.01 ? 100 * pi + "% of attempts" : `1 in ${comma(1 / pi)} attempts`; $("#s81TcCo").textContent = C === 1 ? "equal costs" : comma(C) + " false rejects";
    const o = best(dp, pi, C), e = at(0, dp, pi, C), f = fixed(dp, pi, C, 1e-4), triv = Math.min(pi * C, 1 - pi);
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), bad = css("--bad"); svg.innerHTML = "";
    const X0 = 40, X1 = 664, zr = 4.6 + dp / 2 > 7.4 ? 7.4 : 4.6 + dp / 2, X = z => X0 + (z + zr) / (2 * zr) * (X1 - X0), tau = z => MG + dp * SD / 2 + z * SD, cl = z => Math.max(-zr, Math.min(zr, z));
    /* top: cost-weighted densities on a log scale */
    const LG = Math.log10, ph = (z, m) => Math.exp(-(z - m) * (z - m) / 2) / 2.50662827, wg = z => (1 - pi) * ph(z, -dp / 2), wi = z => pi * C * ph(z, dp / 2);
    const top = LG(Math.max((1 - pi), pi * C) * 0.4) + 0.3, bot = top - 7, Y0 = 26, Y1 = 142, Yt = v => Y1 - (Math.max(bot, LG(Math.max(v, 1e-300))) - bot) / (top - bot) * (Y1 - Y0);
    svgEl("line", { x1: X0, x2: X1, y1: Y1, y2: Y1, stroke: line }, svg);
    [[wg, good], [wi, bad]].forEach(([w, c]) => { let d = "", on = false; for (let k = 0; k <= 240; k++) { const z = -zr + 2 * zr * k / 240, v = w(z); if (LG(v) < bot) { on = false; continue; } d += (on ? "L" : "M") + X(z).toFixed(1) + " " + Yt(v).toFixed(1); on = true; } svgEl("path", { d, fill: "none", stroke: c, "stroke-width": 2 }, svg); });
    txt(svg, { x: X0, y: 14, "font-size": 12, fill: mu }, "cost-weighted densities (log scale)"); txt(svg, { x: 520, y: 14, "text-anchor": "end", "font-size": 12, fill: good }, "genuine"); txt(svg, { x: X1, y: 14, "text-anchor": "end", "font-size": 12, fill: bad }, "impostor");
    /* bottom: expected cost */
    const Z0 = 172, Z1 = 276, cs = z => at(z, dp, pi, C).cost, cm = Math.min(Math.max(triv * 1.25, 1e-9), Math.max(cs(-zr), cs(zr)) * 1.05), Yc = v => Z1 - Math.min(1, v / cm) * (Z1 - Z0);
    const defs = svgEl("defs", {}, svg), cp = svgEl("clipPath", { id: "s81TcClip" }, defs); svgEl("rect", { x: X0, y: Z0, width: X1 - X0, height: Z1 - Z0 + 1 }, cp);
    svgEl("line", { x1: X0, x2: X1, y1: Z1, y2: Z1, stroke: line }, svg);
    let d = ""; for (let k = 0; k <= 240; k++) { const z = -zr + 2 * zr * k / 240, v = cs(z); d += (k ? "L" : "M") + X(z).toFixed(1) + " " + (Z1 - Math.min(3, v / cm) * (Z1 - Z0)).toFixed(1); }
    svgEl("path", { d, fill: "none", stroke: acc, "stroke-width": 2.2, "clip-path": "url(#s81TcClip)" }, svg);
    txt(svg, { x: X0, y: 164, "font-size": 12, fill: acc }, "expected cost per attempt"); txt(svg, { x: X0 - 4, y: Z1 + 3, "text-anchor": "end", "font-size": 11, fill: mu }, "0");
    [[e, mu, "EER", "3 4", 0], [f, hot, "10⁻⁴", "6 3", 0], [o, ink, "best", "", 1]].forEach(([p, c, s, da, w]) => { const x = X(cl(p.z)), a = { x1: x, x2: x, y1: Y0, y2: Z1, stroke: c, "stroke-width": w ? 2 : 1.4 }; if (da) a["stroke-dasharray"] = da; svgEl("line", a, svg); svgEl("circle", { cx: x, cy: Yc(p.cost), r: w ? 5 : 4, fill: c }, svg); });
    for (let v = 0; v <= tau(zr); v += 0.4) { const x = X((v - tau(0)) / SD); if (x < X0) continue; svgEl("line", { x1: x, x2: x, y1: Z1, y2: Z1 + 4, stroke: mu }, svg); txt(svg, { x, y: Z1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, v.toFixed(1)); } txt(svg, { x: X1, y: Z1 + 32, "text-anchor": "end", "font-size": 12, fill: mu }, "distance threshold τ");
    txt(svg, { x: X0, y: Z1 + 32, "font-size": 12, fill: ink }, "— best"); txt(svg, { x: X0 + 74, y: Z1 + 32, "font-size": 12, fill: mu }, "··· EER threshold"); txt(svg, { x: X0 + 214, y: Z1 + 32, "font-size": 12, fill: hot }, "- - FAR = 10⁻⁴");
    const per = v => { const x = 1000 * v; return x >= 100 ? comma(x) : x >= 1 ? x.toFixed(1) : x >= 0.01 ? x.toFixed(3) : x.toExponential(1); };
    $("#s81TcRes").innerHTML = resCells([
      ["Best threshold", `τ = ${tau(o.z).toFixed(2)}`, `FAR ${rate(o.far)} · FRR ${rate(o.frr)}`],
      ["Cost at the best τ", per(o.cost), "per 1,000 attempts; unit: one false reject"],
      ["Cost at the EER threshold", per(e.cost), `${(e.cost / o.cost).toFixed(e.cost / o.cost < 10 ? 2 : 0)}× the best · FAR = FRR = ${rate(e.far)}`],
      ["Cost at FAR = 10⁻⁴", per(f.cost), `${(f.cost / o.cost).toFixed(f.cost / o.cost < 10 ? 2 : 0)}× the best · FRR ${rate(f.frr)}`],
      ["Without the model", per(triv), triv === pi * C ? "accept everyone" : "reject everyone"],
      ["Impostors among accepted", rate(o.post), `at the best τ; ${rate(pi)} of attempts are impostors`]
    ]);
  }
  function init() { ["#s81TcD", "#s81TcP", "#s81TcC"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, at, best, fixed };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Four tasks on one embedding", "Verification (1:1, same or not) · closed-set identification (1:N, someone in the gallery) · open-set identification (1:N, maybe nobody) · retrieval (rank a database). Verification and open-set need a threshold; the others only need the order."],
  ["Siamese network", "One network, shared weights, applied to both inputs. Gives one space, a symmetric distance, and a gallery you can embed once in advance."],
  ["Contrastive loss (DrLIM, 2006)", "y·½d² + (1 − y)·½max(0, m − d)², y = 1 for same. Forces: pull d on positives; push m − d on negatives inside the margin; nothing beyond."],
  ["What the margin does", "Lets negatives go once they are far enough: keeps effort on hard pairs and stops the embedding from inflating. In free space it is only a unit of length; on the unit sphere it is a real hyperparameter, useful below √2."],
  ["Collapse", "Positives only: the constant map gives loss 0. Shared weights make it easy: shrinking W shortens all positive distances at once. Negatives cost ½m² each at the collapsed point."],
  ["Pairs from a batch", "P identities × K images: P·K(K − 1)/2 positives, all other pairs negative. 16 × 4 → 96 positives and 1,920 negatives from 64 forward passes. Average the two groups separately."],
  ["Mahalanobis metric", "(x − y)ᵀM(x − y) with M = LᵀL equals ‖Lx − Ly‖²: learning M is learning a linear embedding. Xing 2002, LMNN 2005, ITML 2007."],
  ["Cosine and Euclidean", "Unit vectors: ‖a − b‖² = 2 − 2cos θ. Same ranking, and d < τ ⇔ cos > 1 − τ²/2. Random directions: cosine 0 ± 1/√D."],
  ["FAR, FRR, FMR, FNMR", "FMR/FNMR: errors per comparison. FAR/FRR: per transaction, including failures to capture. Vision papers write TAR@FAR for (1 − FNMR) at fixed FMR."],
  ["Gaussian scores", "EER = Φ(−d′/2); TAR = Φ(d′ + Φ⁻¹(FAR)). d′ = 4: EER 2.3%, TAR 61% at 10⁻⁴. The DET curve is a straight line; a bend means heavy tails."],
  ["How many impostor pairs?", "Zero errors in n: rate < 3/n (95%). ±30% with 90% confidence: 30 errors, so n = 30/FAR. Pairs share people, so bootstrap over identities."],
  ["Best threshold", "Accept while p_g/p_i > π·C_FA / ((1 − π)·C_FR). The EER threshold is best only when the right side is 1. In operation: fix the FAR and recompute τ after every model or camera change."]
];

/* ================= questions ================= */
const QS = [
  { id: "s81task", type: "single", diff: 1,
    stem: "<p>A camera at an office door must recognize 200 employees. Visitors and couriers also walk past it. Which task is this?</p>",
    options: [
      ["1:1 verification", "Nobody claims an identity here, for example with a badge. The system must find out who it is, so one probe is compared with many templates."],
      ["Closed-set identification", "Closed set means that the person is guaranteed to be one of the 200. A courier would then always be called an employee."],
      ["Open-set identification: 1:N with a rejection threshold", "Correct. Find the best match among 200, then decide whether it is good enough. It needs both a ranking and a threshold, and every gallery entry adds a chance of a false alarm."],
      ["Classification with 200 classes", "A softmax over 200 names has no output for a stranger, and hiring someone would mean retraining."]
    ], correct: [2], explain: "<p>Ask first whether \"nobody\" is a possible answer. If so, the problem is open-set, and the threshold matters as much as the embedding.</p>" },
  { id: "s81loss", type: "numeric", diff: 1,
    stem: "<p>Contrastive loss with margin m = 1.5. A <b>negative</b> pair is at distance d = 0.9. What is its loss, \\(\\tfrac12\\max(0, m-d)^2\\)?</p>",
    answer: 0.18, tol: 0.002, unit: "",
    mistakes: { "0.405": "That is ½d², the loss of a positive pair.", "0.36": "That is (m − d)² without the factor ½.", "0.6": "That is m − d, the size of the push, not the loss.", "0.005": "That uses m = 1. The margin here is 1.5." },
    explain: "<p>½ × (1.5 − 0.9)² = ½ × 0.36 = 0.18. The push on each of the two embeddings has size m − d = 0.6.</p>" },
  { id: "s81margin", type: "single", diff: 1,
    stem: "<p>A negative pair is already farther apart than the margin. What does the contrastive loss do with it?</p>",
    options: [
      ["It keeps pushing, but more weakly", "The hinge makes the loss exactly zero beyond the margin, so there is no push at all. (A softmax loss such as InfoNCE does fade gradually.)"],
      ["Nothing: loss and gradient are zero, and the training effort goes to closer pairs", "Correct. The spring lets go at d = m. That focuses training and stops the embedding from inflating."],
      ["It pulls the pair back to the margin", "That happens if you forget the max(0, ·). It is a common bug, not the design."],
      ["It removes the pair from the data set", "The pair stays. If later updates bring it back inside the margin, it is pushed again."]
    ], correct: [1], explain: "<p>\"At least m apart\" is an inequality, and the hinge is how a loss expresses an inequality.</p>" },
  { id: "s81collapse", type: "single", diff: 2,
    stem: "<p>In this lesson's widget, training without negative pairs leaves the four classes apart when each point is free, but shrinks everything to a single point when all embeddings come from one shared matrix. Why the difference?</p>",
    options: [
      ["The shared matrix has fewer parameters, so it cannot fit the positive pairs", "It fits them perfectly: the loss goes to 0. The trouble is <i>how</i> it does so."],
      ["Free points are normalized and the matrix output is not", "Neither is normalized unless you tick the box. Normalization is not the reason."],
      ["With shared weights, shrinking W shortens all positive distances at once, and it moves the different classes together as well; free points of different classes share nothing, so no force acts between them", "Correct. For f(x) = Wx the gradient is W·S, which shrinks every direction in which positives differ. Free points only move toward their own class mean."],
      ["The step size is too large for the free points", "Both runs converge smoothly to zero loss."]
    ], correct: [2], explain: "<p>Collapse is a property of the shared function. Real networks share all their weights, so they need negatives, a classifier or another mechanism (11.3).</p>" },
  { id: "s81cos", type: "numeric", diff: 1,
    stem: "<p>Your index returns the cosine similarity of L2-normalized embeddings, but the threshold in the specification is a Euclidean distance of 1.1. Which cosine threshold is equivalent? Three decimals.</p>",
    answer: 0.395, tol: 0.002, unit: "",
    mistakes: { "0.45": "That is 1 − τ/2. The distance must be squared: cos = 1 − τ²/2.", "-0.1": "That is 1 − τ. Use ‖a − b‖² = 2 − 2cos θ.", "0.605": "That is τ²/2; subtract it from 1.", "-0.21": "That is 1 − τ². The formula has a factor ½." },
    explain: "<p>1.1² = 1.21 = 2 − 2cos θ, so cos θ = 1 − 0.605 = 0.395. Accept when the cosine is <i>above</i> it.</p>" },
  { id: "s81code", type: "code", diff: 2,
    stem: "<p>This contrastive loss trains on L2-normalized embeddings. After a few hundred steps it sometimes becomes NaN; the data set contains duplicate images. What is the cause?</p><pre><code>sq  = ((z1 - z2) ** 2).sum(dim=1)\nd   = torch.sqrt(sq)\npos = y * 0.5 * d ** 2\nneg = (1 - y) * 0.5 * torch.clamp(m - d, min=0) ** 2\nloss = (pos + neg).mean()</code></pre>",
    options: [
      ["torch.clamp has no gradient, so the negatives produce NaN", "clamp has a well-defined gradient: 1 inside the range and 0 outside."],
      ["For an exact duplicate sq = 0, and the derivative of the square root there is infinite; multiplied by the zero derivative of sq it gives NaN. Use sqrt(sq + 1e-12)", "Correct. d sq/dz = 2(z1 − z2) = 0 and 1/(2√0) = ∞, and 0 · ∞ = NaN. It reaches all the weights in one step."],
      ["The margin must be smaller than 1 on the unit sphere", "Distances on the sphere go up to 2, and margins around 1 are fine. A poor margin gives poor results, not NaN."],
      ["The positive and the negative terms should be averaged separately", "That is better practice, but it does not produce NaN."]
    ], correct: [1], explain: "<p>For positives you can use sq directly and avoid the root. A related trap: a hinge on d² instead of d has no NaN, but its push vanishes when two impostors nearly coincide.</p>" },
  { id: "s81batch", type: "numeric", diff: 2,
    stem: "<p>A batch has P = 8 identities with K = 8 images each. How many <b>negative</b> pairs can you form from it?</p>",
    answer: 1792, tol: 0, unit: "pairs",
    mistakes: { "2016": "That is the number of all pairs, 64 × 63/2. Subtract the positive ones.", "224": "That is the number of positive pairs, 8 × (8 × 7/2).", "3584": "Each pair is counted twice. The order within a pair does not matter.", "32": "That would be loading separate pairs. Compare all images of the batch with each other." },
    explain: "<p>All pairs: 64 × 63/2 = 2,016. Positive pairs: 8 × 28 = 224. Negative: 1,792, eight times more. Average the two groups separately, or the negatives drown the positives.</p>" },
  { id: "s81eer", type: "single", diff: 2,
    stem: "<p>Model A has an EER of 1.0% and model B of 1.3%. The product must work at FAR = 10⁻⁵. Which one do you ship?</p>",
    options: [
      ["A, because its EER is lower", "The EER is the error where FAR = FRR, here at a FAR of about 1%, a thousand times higher than the product's."],
      ["B, because a higher EER means a safer model", "A higher EER is worse at that one point. It says nothing about the tail in either direction."],
      ["Undecided: compare the TAR at FAR = 10⁻⁵ on enough deployment-like impostor pairs, since the curves may cross", "Correct. The tail (look-alikes, bad crops) can order the models differently. To see 30 false accepts at 10⁻⁵ you need about 3 million independent pairs."],
      ["Neither: at FAR = 10⁻⁵ no model has a usable TAR", "Many do. With Gaussian scores, d′ = 6 gives a TAR of about 96% there."]
    ], correct: [2], explain: "<p>In the widget, 1% of look-alike impostors changed the EER from 2.17% to 2.39% but cut the TAR at 10⁻⁴ from 64.2% to 36.2%.</p>" },
  { id: "s81three", type: "numeric", diff: 2,
    stem: "<p>A supplier tested 60,000 independent impostor pairs and saw no false accept. What is the 95% upper bound on the FAR, as \"1 in N\"? Give N, using the rule of three.</p>",
    answer: 20000, tol: 200, unit: "",
    mistakes: { "60000": "Zero errors in 60,000 does not prove 1 in 60,000: a system with exactly that rate would show no error in 37% of such tests.", "180000": "The bound is 3/n, not 1/(3n).", "2000": "That is the rule of 30, which needs 30 observed errors." },
    explain: "<p>3/60,000 = 5 × 10⁻⁵ = 1 in 20,000. And that assumes independent pairs: if the 60,000 pairs come from only 350 people, the evidence is weaker.</p>" },
  { id: "s81dep", type: "single", diff: 3,
    stem: "<p>You photograph 1,000 people once, compare all 499,500 pairs, and compute a binomial 95% interval for the FAR. What is wrong, and what do you do?</p>",
    options: [
      ["Nothing: half a million pairs are plenty", "The number of pairs is large but the number of people is not. Pairs that share a person are correlated."],
      ["The interval is too narrow, because the pairs share people; resample identities (bootstrap) to get an honest interval", "Correct. In this lesson's simulation the binomial interval contained the truth in 36% of tests instead of 95%, and the bootstrap over identities in 97%."],
      ["The interval is too wide, because each person is used many times", "Reuse does not create information. Errors clump around a few \"typical\" people, which increases the variance."],
      ["All-against-all pairs are biased, so use 500 disjoint pairs instead", "They are unbiased and still tell you more than 500 disjoint pairs. Only the interval must account for the dependence."]
    ], correct: [1], explain: "<p>The unit of sampling is the person. To pin down a low FAR, collect more people, not more photos of the same ones.</p>" },
  { id: "s81thr", type: "single", diff: 3,
    stem: "<p>Verification is deployed at its EER threshold. Then the share of impostors falls from 10% to 0.1% of attempts, while the costs stay the same. How should the cost-optimal threshold on the <i>distance</i> move?</p>",
    options: [
      ["Down: fewer impostors are easier to reject", "A lower distance threshold rejects more genuine users, who are now 99.9% of attempts. That raises the expected cost."],
      ["Up: false accepts have become rarer, so false rejects weigh more, and accepting more pairs pays off", "Correct. ln[πC_FA/((1 − π)C_FR)] falls, so τ* rises. The error <i>rates</i> of the model are unchanged; their weights moved."],
      ["Not at all: FAR and FRR do not depend on the prior", "The rates at a fixed threshold indeed do not. The best threshold does, because the expected cost weighs each rate by how often it applies."],
      ["To the point where FAR = FRR again", "That point has not moved, and it is optimal only when prior odds × cost ratio = 1."]
    ], correct: [1], explain: "<p>Many products still keep a fixed FAR, because the prior is unknown and attackers react. Then you should at least know what that choice costs.</p>" },
  { id: "s81norm", type: "multi", diff: 3,
    stem: "<p>At one global threshold, FAR is 10 times higher for images from camera 7 than elsewhere. Which steps make sense? Select all that apply.</p>",
    options: [
      ["Compare the impostor score distribution of camera 7 with the others", "Correct. Random pairs of different people need no labels and show at once whether the mean or the spread has shifted."],
      ["Normalize scores with an impostor cohort recorded by the same camera, or calibrate a threshold for it", "Correct. Z-norm, T-norm and S-norm exist for exactly this: shifts by condition at a fixed model."],
      ["Move the global threshold until camera 7 is right", "This fixes one camera by rejecting many genuine users at all the others."],
      ["Check crops, exposure and firmware of camera 7", "Correct. A shift in one slice is often a configuration problem and cheaper to fix at the source."],
      ["Switch from cosine to Euclidean distance on the normalized embeddings", "On unit vectors the two are the same ranking and convert exactly. Nothing would change."]
    ], correct: [0, 1, 3], explain: "<p>Diagnose with the impostor distribution, fix the source if you can, and normalize what remains. Lesson 8.6 treats camera bias in detail.</p>" },
  { id: "s81proto", type: "single", diff: 3,
    stem: "<p>A prototypical network uses squared Euclidean distance. A product manager asks what it takes to add class 51 to a deployed 50-class system, given five photos. What is the best answer?</p>",
    options: [
      ["Retrain with 51 outputs, because the softmax layer has a fixed size", "There is no trained softmax layer. The class weights are computed from the prototypes."],
      ["Embed the five photos and store their mean: this is equivalent to adding a row 2c to a linear classifier, with bias −‖c‖²", "Correct. −‖z − c‖² = 2cᵀz − ‖c‖² − ‖z‖², and the last term cancels in the softmax."],
      ["Fine-tune the embedding on the five photos", "Five photos would overfit, and changing the network would invalidate the 50 stored prototypes."],
      ["Nothing: the network recognizes new classes by itself", "It needs at least one example to know what class 51 looks like."]
    ], correct: [1], explain: "<p>Then check on held-out photos whether class 51 is confused with a neighbour: the embedding was never trained to separate them.</p>" },
  { id: "s81order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Siamese network for signature verification (Bromley et al.)", "Learned Mahalanobis metric from side information (Xing et al.)", "DrLIM: the contrastive loss with a margin", "Siamese networks for one-shot character recognition (Koch et al.)", "Prototypical networks", "A Metric Learning Reality Check"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>1993, 2002, 2006, 2015, 2017, 2020. The Siamese architecture is older than the loss that made it famous.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "s81why", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how a Siamese network with the contrastive loss learns an embedding. Why does it need negative pairs, and why does the push stop at a margin?",
    model: "<p>One network embeds both images of a pair; the loss looks only at the distance d and at the label. Positive pairs pay ½d², a spring that always pulls. Negative pairs pay ½max(0, m − d)², a spring that pushes with force m − d and lets go at d = m. Gradients from both branches update the same weights.</p><p><b>Negatives:</b> with positives only, the constant map has zero loss. Shared weights make this solution easy to reach: shrinking the last layer shortens all positive distances at once. For a linear network, gradient descent multiplies each direction in which positives differ by (1 − ηλ) per step, so W goes to 0. Each negative pair costs ½m² at the collapsed point, which makes it a bad solution.</p><p><b>Margin:</b> a push without a limit would inflate the embedding forever and spend the effort on pairs that are already easy. The hinge says \"at least m apart\". Without it, (m − d)² grows again beyond m and pulls far negatives back.</p><p>At inference I embed once, normalize, compare, and apply a threshold chosen for a target FAR. The main weaknesses: most random pairs give no gradient, so sampling matters, and one absolute margin for all identities ignores that some vary more than others. Triplets relax the second, mining addresses the first.</p>",
    must: ["Shared weights and a loss on the distance", "The constant map as the trivial minimum without negatives", "The hinge: zero gradient beyond the margin"],
    nice: ["The spring picture with the forces d and m − d", "Most random negatives are easy"],
    senior: ["Explains that collapse comes from sharing weights, or that the margin only sets a unit of length in free space"],
    flags: ["Says the two branches have different weights", "Says the margin applies to positive pairs"],
    follow: ["What changes when you normalize the embeddings?", "Why might a hinge on d² behave differently near collapse?", "How do self-supervised methods avoid collapse without negatives?"] },
  { id: "s81derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Genuine and impostor distances are Gaussian with the same variance. Derive the EER, the TAR at a fixed FAR, and the threshold that minimizes expected cost. When does the EER threshold minimize the cost?",
    model: "<p>Accept if the distance is below τ. With d′ = (μ_i − μ_g)/σ: FAR = Φ((τ − μ_i)/σ) and FRR = Φ((μ_g − τ)/σ).</p><p><b>EER:</b> equal arguments give τ = (μ_g + μ_i)/2, and EER = Φ(−d′/2): 6.7% for d′ = 3, 2.3% for 4.</p><p><b>TAR at FAR = α:</b> τ = μ_i + σΦ⁻¹(α), so TAR = Φ((τ − μ_g)/σ) = Φ(d′ + Φ⁻¹(α)). At α = 10⁻⁴, Φ⁻¹ = −3.72: 24% for d′ = 3, 61% for 4, 90% for 5.</p><p><b>Cost:</b> C(τ) = π·C_FA·FAR + (1 − π)·C_FR·FRR. Set the derivative to zero: π·C_FA·p_i(τ) = (1 − π)·C_FR·p_g(τ). So accept while the likelihood ratio p_g/p_i exceeds π·C_FA/((1 − π)·C_FR). For equal-variance Gaussians the log likelihood ratio is linear, and τ* = midpoint − (σ/d′)·ln[π·C_FA/((1 − π)·C_FR)].</p><p>The EER threshold is the midpoint, so it is optimal exactly when prior odds times cost ratio equal 1, for example 1% impostors and a false accept about 100 times as expensive as a false reject.</p><p>Caveat: real impostor tails are heavier, because they contain look-alikes and bad images. The formulas show the trade-off; the low-FAR numbers have to be measured.</p>",
    must: ["FAR and FRR as normal probabilities", "EER = Φ(−d′/2)", "The optimality condition: weighted densities are equal"],
    nice: ["TAR = Φ(d′ + Φ⁻¹(α)) with a number", "Only the product of prior odds and cost ratio matters"],
    senior: ["Warns against extrapolating Gaussian tails, or connects to likelihood-ratio tests and calibrated scores"],
    flags: ["Treats the EER threshold as optimal in general", "Mixes up FAR with the share of accepted pairs that are impostors"],
    follow: ["What changes if the variances differ?", "What share of accepted attempts are impostors?", "What does the DET curve look like in this model?"] },
  { id: "s81audit", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A supplier claims \"FAR = 0% and TAR = 99.8%\" for a face verification SDK, tested on 5,000 impostor pairs. In your pilot, users report that strangers were let in. How do you investigate?",
    model: "<p><b>Read the claim.</b> Zero false accepts in 5,000 pairs supports only FAR &lt; 3/5,000 = 0.06%, about 1 in 1,700, and only for independent pairs from that population. With 20,000 stranger attempts, a dozen false accepts would be compatible with it. So the claim may be true and still not enough.</p><p><b>Then check my side, in this order.</b></p><ol><li><b>The threshold.</b> Is the deployed value the one from the test? Is it a distance or a similarity? Are the embeddings normalized, and is the metric the same as in the test?</li><li><b>The impostor distribution.</b> Compare random pairs of different pilot users. If the scores are shifted against the supplier's, look at camera, crop, lighting and model version.</li><li><b>The cases.</b> Who was let in as whom? Relatives and look-alikes; one enrolled template that matches many people (a blurred enrolment photo); two enrolments of one person; a presentation attack.</li><li><b>Slices.</b> FAR per camera and per demographic group.</li></ol><p><b>Fix.</b> Set the target FAR from the product's need, collect impostor pairs from pilot-like people (30/FAR pairs, and many <i>identities</i>), compute the interval with a bootstrap over people, and choose τ again. Add an enrolment quality check, score normalization if templates differ, and an attempt limit. Then report the TAR at that FAR: it will be lower than 99.8%.</p>",
    must: ["Rule of three: zero of 5,000 only bounds FAR below 0.06%", "Checks threshold, metric and preprocessing consistency", "Measures the impostor distribution on own data"],
    nice: ["Bad enrolment templates that match many people", "Slices by camera and group"],
    senior: ["Separates random impostors from look-alikes and presentation attacks, and re-specifies the requirement with an interval"],
    flags: ["Accepts \"0%\" as a measurement", "Raises the threshold blindly without looking at the cases"],
    follow: ["How many people would you recruit to verify FAR = 10⁻⁵?", "Why are all-against-all pairs not independent?", "What would you ask the supplier for?"] },
  { id: "s81cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "You must verify product photos against a catalogue whose items change weekly. Compare (a) a softmax classifier, (b) a Siamese network with the contrastive loss, (c) a linear metric on frozen pretrained features.",
    model: "<p><b>(a) Classifier.</b> Its output layer is useless for next week's items. But training it on many past items and keeping the features gives a strong embedding: every image is compared with all classes at once, there is no pair sampling, and training is stable. It needs enough images per item, and plain softmax leaves loose clusters, which is why margins were added (8.4).</p><p><b>(b) Contrastive.</b> Needs only same/different labels, which matches how merges of listings are recorded. It trains the distance I will threshold. It depends on sampling (random pairs are mostly easy: 30.1% against 49.4% Recall@1 on Stanford Online Products with semi-hard sampling), and it uses one absolute margin for all items.</p><p><b>(c) Linear metric.</b> d² = ‖Lx − Ly‖²: a linear layer on frozen features. Trains in minutes, is hard to overfit, is a good baseline and a cheap adaptation. It cannot recover details the backbone discarded, such as small print on a package.</p><p><b>My plan:</b> start with frozen features and (c), measure on hard negatives (same brand, different size). If that is not enough, fine-tune with a margin classifier if I have item IDs, or with a batch pair loss if I have only pair labels. In all cases the split must be by item, and the threshold comes from the cost of a wrong merge against a missed one.</p>",
    must: ["The classifier's features can be kept, its output layer cannot", "Sampling dependence of pair losses", "The linear metric is limited by the features"],
    nice: ["Starts with the cheapest baseline", "Uses the type of label available to choose"],
    senior: ["Evaluates on unseen items with hard negatives and a business threshold"],
    flags: ["Says classifiers cannot produce embeddings", "Splits train and test by image instead of by item"],
    follow: ["How do you create positives without manual labels?", "When would triplets be better than pairs?", "How would you detect that a new category is not covered?"] },
  { id: "s81sys", code: "S", label: "System design", diff: 3,
    prompt: "Design the decision layer for selfie-to-ID verification at a bank: one million checks a month, about 1% fraudulent. The embedding model is given. How do you choose, prove and maintain the threshold?",
    model: "<p><b>Requirement.</b> Get the costs with the business: loss per accepted fraud, cost of a manual review, loss from an abandoned application. With 1% fraud and a ratio of 1,000 to 1, the odds-times-cost factor is about 10, so the best point is stricter than the EER threshold. I would propose a band: accept automatically, reject, and a middle zone for human review sized to the review team's capacity. Compliance may add a hard cap on FMR (NIST's guideline for authentication is 1 in 10,000 for every demographic group), and then the cost formula chooses within the cap.</p><p><b>Evidence.</b> Test pairs from the real capture flow: selfie against ID photo, old ID photos included. For FMR 10⁻⁴ I want at least 30 false matches, so 300,000 or more impostor pairs from thousands of people, with a bootstrap over identities. Harder impostors as a separate test: same sex and age, relatives. Report the TAR per group and per phone type, with intervals. Presentation and injection attacks are tested separately: the FMR does not cover them.</p><p><b>Operation.</b> Store the scores and the model version. Every day, estimate the impostor distribution from random cross-customer pairs and recompute the threshold for the target FMR; alert on a change in its extreme quantiles. Follow confirmed fraud and overturned rejections for the genuine side. A new model goes through shadow mode with its own threshold; old embeddings are recomputed, not mixed.</p><p><b>Failure modes.</b> Fraudsters retry, so limit attempts and link attempts across accounts. The fraud share changes with attacks, so check the cost assumption monthly.</p>",
    must: ["Derives the operating point from costs, prior or a compliance cap", "Test size and confidence intervals", "Monitoring and recalibration after changes"],
    nice: ["A review band instead of one threshold", "Per-group and per-device reporting"],
    senior: ["Unlabelled impostor pairs for daily drift checks; adaptive attackers; separates matching errors from presentation attacks"],
    flags: ["Uses threshold 0.5 or the EER without a reason", "Ignores the genuine customers who are rejected"],
    follow: ["How would you shorten the review queue without more fraud?", "The bank enters a new country: what do you do first?", "What must you delete, and what does that mean for a model upgrade?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l01",
  setup() {
    Ce.init(); Rc.init(); Np.init(); Tc.init();
    Course.onTheme(() => { Ce.render(); Rc.render(); Np.render(); Tc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
