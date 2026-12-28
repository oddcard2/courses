/* Lesson 16.4 · Evaluation beyond mAP */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = color; return t; };
const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) ? v : d; };
const fmtP = (p) => p < 0.0001 ? "&lt; 0.0001" : p.toFixed(4);

/* ---- pure: statistics used by every widget (checked in Node) ---- */
function erf(x) {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? y : -y;
}
const Phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
function PhiInv(p) {
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  let q, r;
  if (p < 0.02425) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgam(z) {
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgam(1 - z);
  z -= 1; let x = LG[0]; for (let i = 1; i < 9; i++) x += LG[i] / (z + i);
  const t = z + 7.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
function binPmf(n, k, p) {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(lgam(n + 1) - lgam(k + 1) - lgam(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}
function binCdf(n, k, p) { let s = 0; for (let i = 0; i <= k; i++) s += binPmf(n, i, p); return Math.min(1, s); }
// regularized incomplete beta I_x(a, b) (continued fraction, Numerical Recipes style)
function betacf(a, b, x) {
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break;
  }
  return h;
}
function ibeta(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
function betaInv(q, a, b) { let lo = 0, hi = 1; for (let i = 0; i < 64; i++) { const m = (lo + hi) / 2; if (ibeta(m, a, b) < q) lo = m; else hi = m; } return (lo + hi) / 2; }
const Z95 = 1.959964;
function wald(k, n, z = Z95) { const p = k / n, h = z * Math.sqrt(p * (1 - p) / n); return [Math.max(0, p - h), Math.min(1, p + h)]; }
function wilson(k, n, z = Z95) {
  const p = k / n, z2 = z * z, den = 1 + z2 / n, c = (p + z2 / (2 * n)) / den, h = z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / den;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
function cp(k, n, alpha = 0.05) { return [k === 0 ? 0 : betaInv(alpha / 2, k, n - k + 1), k === n ? 1 : betaInv(1 - alpha / 2, k + 1, n - k)]; }
function cpUpper1(k, n, alpha = 0.05) { return k === n ? 1 : betaInv(1 - alpha, k + 1, n - k); }
function coverage(intervals, n, p) { let c = 0; for (let k = 0; k <= n; k++) { const iv = intervals[k]; if (iv[0] <= p && p <= iv[1]) c += binPmf(n, k, p); } return c; }
// smallest n for which a one-sided 95% Clopper–Pearson bound shows rate < rMax with probability >= power, if the true rate is r
function kStar(n, rMax, alpha) { let k = -1; for (let j = 0; j <= n; j++) { if (cpUpper1(j, n, alpha) < rMax) k = j; else break; } return k; }
function powerBelow(n, r, rMax, alpha) { const k = kStar(n, rMax, alpha); return k < 0 ? 0 : binCdf(n, k, r); }
function nBelow(r, rMax, alpha = 0.05, power = 0.8) {
  if (r >= rMax) return null;
  let n = Math.max(2, Math.floor(-Math.log(alpha) / rMax * 0.9));
  for (let it = 0; it < 4000; it++) {
    if (powerBelow(n, r, rMax, alpha) >= power) {
      for (let m = Math.max(2, Math.floor(n / 1.02) - 2); m <= n; m++) if (powerBelow(m, r, rMax, alpha) >= power) return m;
      return n;
    }
    n = Math.ceil(n * 1.02) + 1; if (n > 5e6) return null;
  }
  return null;
}
function mcnemarExact(b, c) { const n = b + c; if (n === 0) return 1; return Math.min(1, 2 * binCdf(n, Math.min(b, c), 0.5)); }
function nUnpaired(p1, p2, alpha = 0.05, power = 0.8) {
  const za = PhiInv(1 - alpha / 2), zb = PhiInv(power), pb = (p1 + p2) / 2;
  return Math.pow(za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2) / Math.pow(p1 - p2, 2);
}
function nPaired(delta, psi, alpha = 0.05, power = 0.8) {
  const za = PhiInv(1 - alpha / 2), zb = PhiInv(power);
  return Math.pow(za * Math.sqrt(psi) + zb * Math.sqrt(Math.max(0, psi - delta * delta)), 2) / (delta * delta);
}
// expected-cost thresholds on a binormal score model (M1)
function thrModel(d, piV) {
  const score = (x) => { const o = Math.exp(d * x - d * d / 2) * piV / (1 - piV); return o / (1 + o); };
  const xOf = (s) => (Math.log(s / (1 - s) * (1 - piV) / piV) + d * d / 2) / d;
  return { score, xOf };
}
const rates = (d, x) => ({ fpr: 1 - Phi(x), tpr: 1 - Phi(x - d) });
function costPer1000(d, pi, cfp, cfn, x) { const r = rates(d, x); return 1000 * ((1 - pi) * r.fpr * cfp + pi * (1 - r.tpr) * cfn); }
function f1At(d, pi, x) { const r = rates(d, x), tp = pi * r.tpr, fp = (1 - pi) * r.fpr, fn = pi * (1 - r.tpr); return 2 * tp / (2 * tp + fp + fn); }
function bayesThr(cfp, cfn, piV, piP) { const o = (cfp / cfn) * (piV / (1 - piV)) * ((1 - piP) / piP); return o / (1 + o); }
function f1Best(d, pi) { let best = -1, bx = 0; for (let x = -4; x <= d + 6; x += 0.002) { const v = f1At(d, pi, x); if (v > best) { best = v; bx = x; } } return bx; }
/* ---- end pure ---- */

/* ================= slice explorer (part 1) ================= */
const Sl = (function () {
  const SITES = ["A · daylight store", "B · warehouse", "C · night, infrared"];
  // scenario 0: both models on the same images. b = old right & new wrong; c = old wrong & new right.
  const S0 = [{ n: 1200, ro: 1140, rn: 1170, b: 18 }, { n: 600, ro: 540, rn: 552, b: 18 }, { n: 200, ro: 170, rn: 160, b: 25 }];
  // scenario 1: old model on last quarter's audit, new model on this quarter's audit (different images, different site mix)
  const S1o = [{ n: 1200, r: 1140 }, { n: 600, r: 540 }, { n: 200, r: 170 }], S1n = [{ n: 400, r: 390 }, { n: 600, r: 552 }, { n: 1000, r: 870 }];
  const MIX = [0.3, 0.3, 0.4];
  const FAC = [1, 2, 4, 8, 16];
  let sc = 0, wt = 0;
  function data(f) {
    if (sc === 0) return S0.map((s, i) => { const m = i === 2 ? f : 1; const c = s.rn - s.ro + s.b; return { n: s.n * m, ro: s.ro * m, rn: s.rn * m, nO: s.n * m, nN: s.n * m, b: s.b * m, c: c * m }; });
    return S1o.map((o, i) => ({ nO: o.n, ro: o.r, nN: S1n[i].n, rn: S1n[i].r }));
  }
  function overall(rows) {
    if (wt === 0) {
      const NO = rows.reduce((s, r) => s + r.nO, 0), NN = rows.reduce((s, r) => s + r.nN, 0);
      const RO = rows.reduce((s, r) => s + r.ro, 0), RN = rows.reduce((s, r) => s + r.rn, 0);
      return { o: RO / NO, n: RN / NN, oi: wilson(RO, NO), ni: wilson(RN, NN), NO, NN, RO, RN };
    }
    let o = 0, n = 0, vo = 0, vn = 0;
    rows.forEach((r, i) => { const po = r.ro / r.nO, pn = r.rn / r.nN; o += MIX[i] * po; n += MIX[i] * pn; vo += MIX[i] * MIX[i] * po * (1 - po) / r.nO; vn += MIX[i] * MIX[i] * pn * (1 - pn) / r.nN; });
    return { o, n, oi: [o - Z95 * Math.sqrt(vo), o + Z95 * Math.sqrt(vo)], ni: [n - Z95 * Math.sqrt(vn), n + Z95 * Math.sqrt(vn)] };
  }
  function pairedDiff(rows) { // weighted paired difference new − old and its 95% half-width
    const w = wt === 0 ? rows.map(r => r.n / rows.reduce((s, x) => s + x.n, 0)) : MIX;
    let d = 0, v = 0;
    rows.forEach((r, i) => { const di = (r.c - r.b) / r.n, psi = (r.b + r.c) / r.n; d += w[i] * di; v += w[i] * w[i] * (psi - di * di) / r.n; });
    return { d, h: Z95 * Math.sqrt(v) };
  }
  function compute() {
    const f = FAC[+$("#ev4SlN").value];
    const rows = data(f);
    return { f, rows, ov: overall(rows), pd: sc === 0 ? pairedDiff(rows) : null };
  }
  function render() {
    const { f, rows, ov, pd } = compute();
    $("#ev4SlN").disabled = sc !== 0;
    $("#ev4SlNo").textContent = sc === 0 ? comma(200 * f) : "fixed";
    const svg = $("#ev4SlSvg"); svg.innerHTML = "";
    const L = 150, R = 470, T = 26, rowH = 52, lo = 0.70, hi = 1.0;
    const X = (a) => L + (Math.max(lo, Math.min(hi, a)) - lo) / (hi - lo) * (R - L);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line"), cO = css("--accent"), cN = css("--hot");
    const names = SITES.concat([wt === 0 ? "Overall, as sampled" : "Overall, production mix"]);
    const B = T + rowH * 4;
    for (let a = 0.70; a <= 1.0001; a += 0.05) {
      svgEl("line", { x1: X(a), y1: T - 6, x2: X(a), y2: B, stroke: line, "stroke-width": 0.6 }, svg);
      txt(svg, { x: X(a), y: B + 14, "text-anchor": "middle", "font-size": 11 }, Math.round(a * 100) + "%", mut);
    }
    txt(svg, { x: (L + R) / 2, y: B + 30, "text-anchor": "middle", "font-size": 11 }, "accuracy with 95% interval (Wilson; overall in production mix: normal)", mut);
    svgEl("rect", { x: L, y: 6, width: 12, height: 4, fill: cO }, svg); txt(svg, { x: L + 16, y: 12, "font-size": 11 }, sc === 0 ? "old model" : "old model, last quarter's audit", ink);
    svgEl("rect", { x: L + 190, y: 6, width: 12, height: 4, fill: cN }, svg); txt(svg, { x: L + 206, y: 12, "font-size": 11 }, sc === 0 ? "new model" : "new model, this quarter's", ink);
    names.forEach((nm, i) => {
      const y = T + i * rowH + 14;
      let po, pn, io, inn, label;
      if (i < 3) { const r = rows[i]; po = r.ro / r.nO; pn = r.rn / r.nN; io = wilson(r.ro, r.nO); inn = wilson(r.rn, r.nN); label = sc === 0 ? `n = ${comma(r.n)}` : `n = ${comma(r.nO)} / ${comma(r.nN)}`; }
      else { po = ov.o; pn = ov.n; io = ov.oi; inn = ov.ni; label = ""; svgEl("line", { x1: 4, y1: y - 18, x2: R + 2, y2: y - 18, stroke: mut, "stroke-width": 0.8 }, svg); }
      txt(svg, { x: 4, y: y + 4, "font-size": 12, "font-weight": i === 3 ? 700 : 400 }, nm, ink);
      if (label) txt(svg, { x: 4, y: y + 19, "font-size": 10.5 }, label, mut);
      [[po, io, cO, -7], [pn, inn, cN, 7]].forEach(([p, iv, col, dy]) => {
        svgEl("line", { x1: X(iv[0]), y1: y + dy, x2: X(iv[1]), y2: y + dy, stroke: col, "stroke-width": 3, "stroke-linecap": "round" }, svg);
        svgEl("circle", { cx: X(p), cy: y + dy, r: 4.5, fill: col, stroke: css("--surface"), "stroke-width": 1.5 }, svg);
      });
    });
    // per-site verdicts
    const out = [];
    rows.forEach((r, i) => {
      const d = r.rn / r.nN - r.ro / r.nO;
      let s;
      if (sc === 0) { const p = mcnemarExact(r.b, r.c); s = `paired: ${r.b} images only the old model got right, ${r.c} only the new; McNemar p = ${fmtP(p)}`; }
      else s = "different images: no paired test possible";
      out.push([SITES[i], (d >= 0 ? "+" : "−") + Math.abs(100 * d).toFixed(1) + " points", s]);
    });
    const dOv = ov.n - ov.o;
    out.push([wt === 0 ? "Overall, as sampled" : "Overall, production mix 30/30/40", (dOv >= 0 ? "+" : "−") + Math.abs(100 * dOv).toFixed(2) + " points",
      pd ? `paired 95% interval ${(100 * (pd.d - pd.h)).toFixed(1)} to ${(100 * (pd.d + pd.h)).toFixed(1)} points` : (wt === 0 ? `old ${pct(ov.o)} on ${comma(ov.NO)} images, new ${pct(ov.n)} on ${comma(ov.NN)}` : "both audits weighted to the same site mix")]);
    $("#ev4SlRes").innerHTML = resHTML(out);
    let v;
    const pC = sc === 0 ? mcnemarExact(rows[2].b, rows[2].c) : 1;
    if (sc === 0 && wt === 0) v = pC < 0.05
      ? `Site C's 5-point loss is now resolved (McNemar p = ${fmtP(pC)}): the new model is worse at night. Note that the as-sampled overall moved too, only because you sampled more night images.`
      : "The new model wins overall and on sites A and B, and loses 5 points on site C. At this site C sample size the loss is not resolved (p > 0.05): grow the sample before deciding.";
    else if (sc === 0) v = "Weighted to the production mix, where the night site is 40% of traffic, the overall win disappears: the site C loss outweighs the gains on A and B.";
    else if (wt === 0) v = "Simpson's paradox: the new model is better on every site, yet its overall accuracy is lower, because this quarter's audit holds five times as many night images.";
    else v = "Weighted to the same mix, the comparison is fair again and the new model is ahead. Comparisons across audits must standardize the mix.";
    $("#ev4SlVerdict").textContent = v;
  }
  function init() {
    segInit("ev4SlS", sc, x => { sc = x; render(); });
    segInit("ev4SlW", wt, x => { wt = x; render(); });
    $("#ev4SlN").addEventListener("input", render);
    render();
  }
  return { init, render, compute };
})();

/* ================= expected-cost threshold explorer (part 2) ================= */
const Th = (function () {
  const PIS = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5];
  function state() {
    return { d: +$("#ev4ThD").value, piV: PIS[+$("#ev4ThV").value], piP: PIS[+$("#ev4ThP").value], cfp: Math.max(0.001, num("#ev4ThCfp", 1)), cfn: Math.max(0.001, num("#ev4ThCfn", 20)) };
  }
  function compute(s) {
    const m = thrModel(s.d, s.piV);
    const cands = [
      ["Cost-optimal for production", bayesThr(s.cfp, s.cfn, s.piV, s.piP), "--good", ""],
      ["Cost-optimal for validation, kept", bayesThr(s.cfp, s.cfn, s.piV, s.piV), "--hot", "6 3"],
      ["F1-optimal (production)", m.score(f1Best(s.d, s.piP)), "--bad", "2 3"],
      ["Default 0.5", 0.5, "--muted", "1 3"]
    ];
    const best = costPer1000(s.d, s.piP, s.cfp, s.cfn, m.xOf(cands[0][1]));
    return { m, best, rows: cands.map(c => { const x = m.xOf(c[1]), r = rates(s.d, x); return { name: c[0], s: c[1], col: c[2], dash: c[3], tpr: r.tpr, fpr: r.fpr, cost: costPer1000(s.d, s.piP, s.cfp, s.cfn, x) }; }) };
  }
  function render() {
    const s = state();
    $("#ev4ThDo").textContent = s.d.toFixed(1);
    $("#ev4ThVo").textContent = pct(s.piV, s.piV < 0.01 ? 1 : 0);
    $("#ev4ThPo").textContent = pct(s.piP, s.piP < 0.01 ? 1 : 0);
    const { m, best, rows } = compute(s);
    const svg = $("#ev4ThSvg"); svg.innerHTML = "";
    const L = 54, R = 470, T = 12, B = 230;
    const lg = (p) => Math.log(p / (1 - p)), x0 = lg(0.003), x1 = lg(0.997);
    const X = (p) => L + (lg(p) - x0) / (x1 - x0) * (R - L);
    const pts = []; for (let i = 0; i <= 240; i++) { const l = x0 + (x1 - x0) * i / 240, p = 1 / (1 + Math.exp(-l)), x = m.xOf(p); pts.push([p, costPer1000(s.d, s.piP, s.cfp, s.cfn, x), costPer1000(s.d, s.piV, s.cfp, s.cfn, x)]); }
    const ymax = Math.max(...pts.map(r => r[1])) * 1.05;
    const Y = (c) => B - Math.min(c, ymax) / ymax * (B - T);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line");
    [0.01, 0.05, 0.2, 0.5, 0.8, 0.95].forEach(p => { svgEl("line", { x1: X(p), y1: T, x2: X(p), y2: B, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X(p), y: B + 14, "text-anchor": "middle", "font-size": 11 }, String(p), mut); });
    const step = Math.pow(10, Math.floor(Math.log10(ymax / 4))); const st = ymax / step > 20 ? step * 5 : ymax / step > 8 ? step * 2 : step;
    for (let c = 0; c <= ymax; c += st) { svgEl("line", { x1: L, y1: Y(c), x2: R, y2: Y(c), stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: L - 4, y: Y(c) + 4, "text-anchor": "end", "font-size": 11 }, comma(c), mut); }
    txt(svg, { x: (L + R) / 2, y: B + 30, "text-anchor": "middle", "font-size": 11 }, "threshold on the validation-calibrated score (logit scale)", mut);
    txt(svg, { x: 12, y: (T + B) / 2, "text-anchor": "middle", "font-size": 11, transform: `rotate(-90 12 ${(T + B) / 2})` }, "expected cost per 1,000 items", mut);
    const path = (k) => pts.map((r, i) => (i ? "L" : "M") + X(r[0]).toFixed(1) + " " + Y(r[k]).toFixed(1)).join(" ");
    if (s.piV !== s.piP) svgEl("path", { d: path(2), fill: "none", stroke: mut, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    svgEl("path", { d: path(1), fill: "none", stroke: css("--accent"), "stroke-width": 2.4 }, svg);
    rows.slice().reverse().forEach(r => {
      const xx = X(Math.min(0.997, Math.max(0.003, r.s)));
      svgEl("line", { x1: xx, y1: T, x2: xx, y2: B, stroke: css(r.col), "stroke-width": 2, "stroke-dasharray": r.dash }, svg);
      svgEl("circle", { cx: xx, cy: Y(r.cost), r: 4, fill: css(r.col) }, svg);
    });
    $("#ev4ThRes").innerHTML = `<div class="scroll-x"><table class="ev4-tab"><thead><tr><th>Threshold</th><th class="num">Score</th><th class="num">Recall</th><th class="num">False-positive rate</th><th class="num">Cost per 1,000</th><th class="num">Extra vs best</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td><span class="ev4-sw" style="background:${css(r.col)}"></span>${r.name}</td><td class="num">${r.s.toFixed(3)}</td><td class="num">${pct(r.tpr)}</td><td class="num">${pct(r.fpr, 2)}</td><td class="num">${r.cost.toFixed(1)}</td><td class="num">${best > 0 ? "+" + (100 * (r.cost / best - 1)).toFixed(0) + "%" : "–"}</td></tr>`).join("") +
      `</tbody></table></div>`;
  }
  function init() {
    ["#ev4ThD", "#ev4ThV", "#ev4ThP", "#ev4ThCfp", "#ev4ThCfn"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render, compute, state, PIS };
})();

/* ================= interval and sample-size calculator (part 2) ================= */
const Iv = (function () {
  let covCache = { n: -1 };
  function covIntervals(n) {
    if (covCache.n === n) return covCache;
    const W = [], Wi = [], C = [];
    for (let k = 0; k <= n; k++) { W.push(wald(k, n)); Wi.push(wilson(k, n)); C.push(cp(k, n)); }
    covCache = { n, W, Wi, C };
    return covCache;
  }
  function state() {
    const n = Math.max(1, Math.round(num("#ev4IvN", 300)));
    const k = Math.min(n, Math.max(0, Math.round(num("#ev4IvK", 0))));
    const m = Math.max(1, num("#ev4IvM", 1)), rho = Math.min(1, Math.max(0, num("#ev4IvR", 0.1)));
    return { n, k, m, rho, rMax: Math.max(1e-6, num("#ev4IvT", 1) / 100), r: Math.max(0, num("#ev4IvE", 0.5) / 100) };
  }
  function compute(s) {
    const deff = 1 + (s.m - 1) * s.rho, ne = s.n / deff, ke = s.k / deff;
    return {
      deff, ne, wald: wald(s.k, s.n), wilson: wilson(s.k, s.n), cp: cp(s.k, s.n), up1: cpUpper1(s.k, s.n),
      wilsonEff: wilson(ke, ne),
      nNeed: s.r === 0 ? Math.ceil(Math.log(0.05) / Math.log(1 - s.rMax)) : nBelow(s.r, s.rMax),
      rule3: Math.ceil(3 / s.rMax)
    };
  }
  function drawCoverage(n) {
    const svg = $("#ev4IvSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), line = css("--line");
    const L = 46, R = 470, T = 26, B = 200, lo = 0.80, hi = 1.0;
    const lp0 = Math.log10(0.002), lp1 = Math.log10(0.5);
    const X = (p) => L + (Math.log10(p) - lp0) / (lp1 - lp0) * (R - L);
    const Y = (c) => B - (Math.max(lo, Math.min(hi, c)) - lo) / (hi - lo) * (B - T);
    [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5].forEach(p => { svgEl("line", { x1: X(p), y1: T, x2: X(p), y2: B, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X(p), y: B + 14, "text-anchor": "middle", "font-size": 11 }, String(p), mut); });
    [0.8, 0.85, 0.9, 0.95, 1.0].forEach(c => { svgEl("line", { x1: L, y1: Y(c), x2: R, y2: Y(c), stroke: c === 0.95 ? mut : line, "stroke-width": c === 0.95 ? 1.2 : 0.6 }, svg); txt(svg, { x: L - 4, y: Y(c) + 4, "text-anchor": "end", "font-size": 11 }, Math.round(c * 100) + "%", mut); });
    txt(svg, { x: (L + R) / 2, y: B + 30, "text-anchor": "middle", "font-size": 11 }, `true error rate p (log scale), n = ${comma(n)}`, mut);
    if (n > 2000) { txt(svg, { x: (L + R) / 2, y: (T + B) / 2, "text-anchor": "middle", "font-size": 12 }, "coverage is drawn for n up to 2,000", ink); return null; }
    const ci = covIntervals(n), series = [["Wald", ci.W, css("--bad")], ["Wilson", ci.Wi, css("--accent")], ["Clopper–Pearson", ci.C, css("--good")]];
    const stats = {};
    series.forEach(([name, ivs, col], j) => {
      const pts = []; let mn = 1;
      for (let i = 0; i <= 160; i++) { const p = Math.pow(10, lp0 + (lp1 - lp0) * i / 160), c = coverage(ivs, n, p); pts.push([p, c]); mn = Math.min(mn, c); }
      stats[name] = mn;
      svgEl("path", { d: pts.map((r, i) => (i ? "L" : "M") + X(r[0]).toFixed(1) + " " + Y(r[1]).toFixed(1)).join(" "), fill: "none", stroke: col, "stroke-width": 1.8 }, svg);
      svgEl("rect", { x: L + 6 + j * 130, y: 8, width: 12, height: 4, fill: col }, svg); txt(svg, { x: L + 22 + j * 130, y: 14, "font-size": 11 }, name, ink);
    });
    return stats;
  }
  function render() {
    const s = state(), c = compute(s);
    const f = (iv) => `${pct(iv[0], 2)} – ${pct(iv[1], 2)}`;
    $("#ev4IvRes").innerHTML = resHTML([
      ["Observed", `${comma(s.k)} / ${comma(s.n)} = ${pct(s.k / s.n, 2)}`, "errors over images"],
      ["Wald (normal)", f(c.wald), s.k === 0 ? "zero width at k = 0: useless" : "p̂ ± 1.96·√(p̂(1−p̂)/n)"],
      ["Wilson", f(c.wilson), "inverts the score test (M2)"],
      ["Clopper–Pearson", f(c.cp), `exact; one-sided 95% upper bound ${pct(c.up1, 2)}`],
      ["Clustered: Wilson on effective n", f(c.wilsonEff), `design effect ${c.deff.toFixed(2)}, effective n ≈ ${comma(c.ne)}`],
      ["Images to show rate < " + pct(s.rMax, 2), c.nNeed ? comma(c.nNeed) : "not possible", s.r === 0 ? `zero errors expected: exact rule of three (3/r gives ${comma(c.rule3)})` : `80% chance that the one-sided 95% bound lands below the target, if the true rate is ${pct(s.r, 2)}`]
    ]);
    const st = drawCoverage(s.n);
    $("#ev4IvCov").textContent = st ? `Lowest coverage over the plotted range at n = ${comma(s.n)}: Wald ${pct(st.Wald)}, Wilson ${pct(st.Wilson)}, Clopper–Pearson ${pct(st["Clopper–Pearson"])}.` : "";
  }
  function init() {
    ["#ev4IvN", "#ev4IvK", "#ev4IvM", "#ev4IvR", "#ev4IvT", "#ev4IvE"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render, compute, state };
})();

/* ================= paired comparison (part 2) ================= */
const Mc = (function () {
  function state() {
    const n = Math.max(10, Math.round(num("#ev4McN", 1000)));
    return { n, aA: Math.min(1, Math.max(0, num("#ev4McA", 90) / 100)), aB: Math.min(1, Math.max(0, num("#ev4McB", 92) / 100)), o: +$("#ev4McO").value / 100 };
  }
  function compute(s) {
    const eA = Math.round(s.n * (1 - s.aA)), eB = Math.round(s.n * (1 - s.aB));
    const w = Math.round(s.o * Math.min(eA, eB));
    const b = eB - w, c = eA - w, both = s.n - eA - eB + w; // b: A right, B wrong; c: A wrong, B right
    const pA = 1 - eA / s.n, pB = 1 - eB / s.n, d = pB - pA;
    const seU = Math.sqrt(pA * (1 - pA) / s.n + pB * (1 - pB) / s.n);
    const pU = 2 * (1 - Phi(Math.abs(d) / Math.max(1e-12, seU)));
    const seP = Math.sqrt(Math.max(0, (b + c) / s.n - d * d) / s.n);
    const pP = mcnemarExact(b, c);
    const psi = (b + c) / s.n;
    return { eA, eB, w, b, c, both, d, seU, pU, seP, pP, psi,
      nU: d !== 0 ? nUnpaired(pA, pB) : null, nP: d !== 0 && psi > 0 ? nPaired(d, psi) : null };
  }
  function render() {
    const s = state(); $("#ev4McOo").textContent = Math.round(s.o * 100) + "%";
    const r = compute(s);
    $("#ev4McTab").innerHTML = `<table class="ev4-tab ev4-2x2"><thead><tr><th></th><th class="num">B right</th><th class="num">B wrong</th></tr></thead><tbody>
      <tr><th>A right</th><td class="num">${comma(r.both)}</td><td class="num ev4-disc">${comma(r.b)}</td></tr>
      <tr><th>A wrong</th><td class="num ev4-disc">${comma(r.c)}</td><td class="num">${comma(r.w)}</td></tr></tbody></table>`;
    const svg = $("#ev4McSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), line = css("--line");
    const L = 150, R = 470, span = Math.max(0.01, Math.abs(r.d) + 2.2 * r.seU * Z95);
    const X = (v) => L + (v + span) / (2 * span) * (R - L);
    svgEl("line", { x1: X(0), y1: 4, x2: X(0), y2: 76, stroke: mut, "stroke-width": 1.2, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(0), y: 92, "text-anchor": "middle", "font-size": 11 }, "0", mut);
    txt(svg, { x: L, y: 92, "text-anchor": "start", "font-size": 11 }, (-100 * span).toFixed(1), mut);
    txt(svg, { x: R, y: 92, "text-anchor": "end", "font-size": 11 }, "+" + (100 * span).toFixed(1) + " points (B − A)", mut);
    [["separate intervals", r.seU, css("--hot"), 24], ["paired (same images)", r.seP, css("--accent"), 56]].forEach(([nm, se, col, y]) => {
      txt(svg, { x: 4, y: y + 4, "font-size": 12 }, nm, ink);
      svgEl("line", { x1: X(r.d - Z95 * se), y1: y, x2: X(r.d + Z95 * se), y2: y, stroke: col, "stroke-width": 4, "stroke-linecap": "round" }, svg);
      svgEl("circle", { cx: X(r.d), cy: y, r: 5, fill: col, stroke: css("--surface"), "stroke-width": 1.5 }, svg);
    });
    const ci = (se) => `${(100 * (r.d - Z95 * se)).toFixed(2)} to ${(100 * (r.d + Z95 * se)).toFixed(2)} points`;
    $("#ev4McRes").innerHTML = resHTML([
      ["Difference B − A", (r.d >= 0 ? "+" : "−") + Math.abs(100 * r.d).toFixed(2) + " points", `${comma(r.c)} images only B gets right, ${comma(r.b)} only A`],
      ["Two separate accuracies", "p = " + fmtP(r.pU), "95% interval " + ci(r.seU)],
      ["McNemar (paired, exact)", "p = " + fmtP(r.pP), "95% interval " + ci(r.seP)],
      ["Images for 80% power", r.nP ? comma(Math.ceil(r.nP)) + " paired" : "–", r.nU ? comma(Math.ceil(r.nU)) + " per model on separate sets, for the same difference" : "no difference to detect"]
    ]);
  }
  function init() {
    ["#ev4McN", "#ev4McA", "#ev4McB", "#ev4McO"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render, compute, state };
})();

/* ================= practice data ================= */
const CARDS = [];
const QS = [];
const OES = [];

Course.lesson({
  id: "m16-l04",
  setup() {
    Sl.init(); Th.init(); Iv.init(); Mc.init();
    Course.onTheme(() => { Sl.render(); Th.render(); Iv.render(); Mc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
