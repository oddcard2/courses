/* Lesson 16.4 · Evaluation beyond mAP */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = color; return t; };
const num = (id, d) => { const v = parseFloat($(id).value); return isFinite(v) ? v : d; };
const pTxt = (p) => p < 0.0001 ? "p < 0.0001" : "p = " + p.toFixed(4);
const pHTML = (p) => p < 0.0001 ? "p &lt; 0.0001" : "p = " + p.toFixed(4);
const sgn = (x, d) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(d);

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
      if (sc === 0) { const p = mcnemarExact(r.b, r.c); s = `paired: ${r.b} images only the old model got right, ${r.c} only the new; McNemar ${pHTML(p)}`; }
      else s = "different images: no paired test possible";
      out.push([SITES[i], (d >= 0 ? "+" : "−") + Math.abs(100 * d).toFixed(1) + " points", s]);
    });
    const dOv = ov.n - ov.o;
    out.push([wt === 0 ? "Overall, as sampled" : "Overall, production mix 30/30/40", (dOv >= 0 ? "+" : "−") + Math.abs(100 * dOv).toFixed(2) + " points",
      pd ? `paired 95% interval ${sgn(100 * (pd.d - pd.h), 1)} to ${sgn(100 * (pd.d + pd.h), 1)} points` : (wt === 0 ? `old ${pct(ov.o)} on ${comma(ov.NO)} images, new ${pct(ov.n)} on ${comma(ov.NN)}` : "both audits weighted to the same site mix")]);
    $("#ev4SlRes").innerHTML = resHTML(out);
    let v;
    const pC = sc === 0 ? mcnemarExact(rows[2].b, rows[2].c) : 1;
    if (sc === 0 && wt === 0) v = pC < 0.05
      ? `Site C's 5-point loss is now resolved (McNemar ${pTxt(pC)}): the new model is worse at night. Note that the as-sampled overall moved too, only because you sampled more night images.`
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
    const ci = (se) => `${sgn(100 * (r.d - Z95 * se), 2)} to ${sgn(100 * (r.d + Z95 * se), 2)} points`;
    $("#ev4McRes").innerHTML = resHTML([
      ["Difference B − A", (r.d >= 0 ? "+" : "−") + Math.abs(100 * r.d).toFixed(2) + " points", `${comma(r.c)} images only B gets right, ${comma(r.b)} only A`],
      ["Two separate accuracies", pHTML(r.pU), "95% interval " + ci(r.seU)],
      ["McNemar (paired, exact)", pHTML(r.pP), "95% interval " + ci(r.seP)],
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
const CARDS = [
  ["Four properties of an evaluation set", "Sampled like production (a random set for rates, an enriched set for rare cases); split by the unit that will be new (site, patient, time); labelled better than training data (two annotators, adjudication); frozen and versioned."],
  ["Precision from recall, false-positive rate and prevalence", "\\(\\pi r / (\\pi r + (1-\\pi) f)\\). Recall 0.9, FPR 0.05: 94.7% on a balanced set, 26.9% at 2% prevalence."],
  ["Simpson's paradox in evaluation", "Better on every slice, worse overall, when the two evaluations have different slice mixes. Fix: score both models on the same images, or reweight both to the production mix."],
  ["Cost-optimal threshold", "On calibrated scores, flag when \\(s > c_{FP}/(c_{FP}+c_{FN})\\). A miss 20× a false alarm: 1/21 = 0.048. 0.5 only when the costs are equal."],
  ["Threshold after a prevalence change", "Odds threshold \\(\\times \\frac{\\pi_V/(1-\\pi_V)}{\\pi_P/(1-\\pi_P)}\\) on the old scores. 10% → 2% prevalence with costs 1 and 20: 0.048 → 0.214."],
  ["Rule of three", "Zero failures in \\(n\\) trials: one-sided 95% upper bound ≈ \\(3/n\\), since \\(-\\ln 0.05 = 3.0\\). 0 errors in 300 images means \"below 1%\"."],
  ["Wald, Wilson, Clopper–Pearson", "Wald collapses at k = 0 and covers 45% at small rates (n = 300). Wilson: score test, near 95% on average. Clopper–Pearson: exact, ≥ 95% everywhere; its one-sided bound for guarantees."],
  ["Design effect", "\\(1 + (m-1)\\rho\\) for \\(m\\) items per cluster. 20 frames per video, ρ = 0.1: 2.9, so 2,000 frames count as about 690 independent images. Bootstrap over clusters."],
  ["Images to detect a drop of Δ", "\\(n \\propto 1/\\Delta^2\\). 90% → 87%, two-sided 5%, 80% power: 1,774 per period (one-sided 1,397). Per slice, per period."],
  ["McNemar's test", "On the same images: \\(b\\) right for A only, \\(c\\) for B only. Under no difference \\(b \\sim \\text{Bin}(b+c, 1/2)\\). 20 against 40 of 1,000: p = 0.0135, where separate sets give 0.118."],
  ["Bonferroni against Benjamini–Hochberg", "Bonferroni: each test at α/m, controls any false flag. BH: largest k with \\(p_{(k)} \\le k\\alpha/m\\), controls the share of false flags. 20 slices at 5%: 64% chance of a false flag with no control."],
  ["False alarms per camera per day", "Count alarms on continuous footage with the alarm logic in the loop; Poisson interval. 12 in 500 camera-hours: 0.58 per camera-day (0.30–1.01)."]
];

/* ================= quiz ================= */
const QS = [
  { id: "prec", type: "numeric", diff: 2,
    stem: "<p>A detector has recall 0.90 and a false-positive rate of 0.05 per image. In production 2% of images contain the target. What precision should the team expect, in percent?</p>",
    answer: 26.9, tol: 0.5, unit: "%",
    mistakes: { "94.7": "That is the precision on a balanced (50% positive) test set. Prevalence enters precision directly.", "90": "That is the recall.", "95": "That is 1 − the false-positive rate, the specificity." },
    explain: "<p>\\(0.02 \\times 0.9 / (0.02 \\times 0.9 + 0.98 \\times 0.05) = 0.018/0.067 = 26.9\\%\\). Three alarms in four are false: quote precision only from a set with production prevalence.</p>" },
  { id: "split", type: "single", diff: 1,
    stem: "<p>A shelf-monitoring model will be rolled out to new stores of a chain. The labelled data has 40,000 images from 120 stores, many images per shelf. How should the test set be split off?</p>",
    options: [
      ["At random over images, 10% for test.", "Images of the same shelf on both sides make the test measure memory of seen stores; the number will be too high."],
      ["By store: hold out whole stores (and, if possible, the latest month).", "Correct. Deployment brings new stores, so the test must be stores the model never saw."],
      ["By product class, so each class appears only in training or only in test.", "Then the test classes are never trained; that measures zero-shot recognition, not the product."],
      ["Balanced: equal numbers of empty and full shelves.", "Balance is for an enriched recall set; it does not address leakage, and it distorts precision."]
    ], correct: [1],
    explain: "<p>Split by the unit that will be new at deployment. Near-duplicates across a random split inflate every metric.</p>" },
  { id: "tstar", type: "numeric", diff: 1,
    stem: "<p>A calibrated defect classifier. Shipping a defective part costs $90; discarding a good part costs $10. Above which predicted probability of \"defective\" should a part be discarded?</p>",
    answer: 0.1, tol: 0.002, unit: "",
    mistakes: { "0.5": "0.5 is optimal only when both errors cost the same.", "0.9": "You inverted the ratio: the threshold is \\(c_{FP}/(c_{FP}+c_{FN})\\), with the false alarm (discarding a good part) in the numerator.", "0.111": "That is \\(c_{FP}/c_{FN}\\), the threshold's odds, not the threshold itself." },
    explain: "<p>\\(t^* = 10/(10 + 90) = 0.1\\). Discard when the expected cost of shipping, \\(90 s\\), exceeds that of discarding, \\(10(1-s)\\).</p>" },
  { id: "shift", type: "numeric", diff: 3,
    stem: "<p>Scores were calibrated on validation data with 10% positives. Costs: false alarm 1, miss 20. Production has 2% positives (label shift: the class-conditional image distributions are unchanged). Which threshold on the <i>old</i> scores minimizes expected cost in production?</p>",
    answer: 0.214, tol: 0.004, unit: "",
    mistakes: { "0.048": "That is the threshold for 10% prevalence. Fewer positives mean every old score overstates the odds.", "0.01": "You moved the threshold in the wrong direction: lower prevalence calls for a higher threshold.", "0.272": "That is the threshold's odds; convert with \\(o/(1+o)\\)." },
    explain: "<p>Odds threshold \\(= (1/20) \\times (0.1/0.9) \\times (0.98/0.02) = 0.272\\), so \\(t = 0.272/1.272 = 0.214\\) (M1).</p>" },
  { id: "f1", type: "multi", diff: 2,
    stem: "<p>A team sets its alarm threshold at the F1 maximum on the validation set. Which statements are true? Select all.</p>",
    options: [
      ["F1 weighs a miss and a false alarm equally, whatever they cost.", "Correct. \\(F_1 = 2TP/(2TP+FP+FN)\\) has no costs."],
      ["F1 ignores true negatives, so it does not see the volume of negatives operators handle.", "Correct. A screening product is mostly negatives."],
      ["The F1-maximizing threshold minimizes expected cost if the scores are calibrated.", "No: calibration makes the cost rule \\(c_{FP}/(c_{FP}+c_{FN})\\) correct; it does not make F1 cost-aware."],
      ["The F1-optimal threshold changes with prevalence, even when the costs do not change.", "Correct, and for reasons unrelated to cost."],
      ["F1 is a reasonable summary to compare models when no costs are known.", "Correct. It is a summary for comparison, not a decision rule for a product with known costs."]
    ], correct: [0, 1, 3, 4],
    explain: "<p>Use F1 to compare, not to decide. For the decision, elicit the cost ratio and use M1's threshold.</p>" },
  { id: "rule3", type: "numeric", diff: 1,
    stem: "<p>A pill-counting camera made no errors on 600 trays. What is the approximate one-sided 95% upper bound on its error rate per tray, in percent?</p>",
    answer: 0.5, tol: 0.02, unit: "%",
    mistakes: { "0": "Zero observed errors does not mean a zero rate; the bound is about 3/n.", "0.17": "That is 1/600. The rule is 3/n, from \\(-\\ln 0.05 \\approx 3\\).", "0.33": "That is 2/n; the 95% bound uses 3/n." },
    explain: "<p>\\(3/600 = 0.5\\%\\); exactly, \\(1 - 0.05^{1/600} = 0.498\\%\\).</p>" },
  { id: "wald", type: "single", diff: 2,
    stem: "<p>A model made 0 errors on 300 audited images. A report states \"error rate 0.0% (95% CI 0.0–0.0%)\". What is wrong?</p>",
    options: [
      ["Nothing: no errors, no uncertainty.", "300 images cannot rule out a rate of, say, 0.5%: the chance of seeing no errors at 0.5% is \\(0.995^{300} = 22\\%\\)."],
      ["It used the Wald interval, which has zero width at zero errors; Wilson gives 0–1.26% and the exact one-sided bound is 0.99%.", "Correct. Wald uses \\(\\hat p\\) to compute its own width, so it collapses at \\(\\hat p = 0\\)."],
      ["The interval should be ±1.96 percentage points.", "There is no fixed width; it depends on \\(n\\) and the method."],
      ["It should report a bootstrap interval instead.", "A bootstrap of 300 correct images also returns 0–0%; it has the same flaw."]
    ], correct: [1],
    explain: "<p>For small rates use Wilson, or Clopper–Pearson's one-sided bound when you claim a guarantee (M2).</p>" },
  { id: "nbelow", type: "numeric", diff: 2,
    stem: "<p>How many consecutive correct images do you need to claim, at one-sided 95% confidence, that an error rate is below 1%? (Exact, not the rule of three.)</p>",
    answer: 299, tol: 0.5, unit: "images",
    mistakes: { "300": "That is the rule of three's approximation \\(3/0.01\\); the exact answer is one fewer.", "100": "That is \\(1/0.01\\). You need \\(0.99^n \\le 0.05\\).", "1941": "That is the size when the true rate is 0.5% and some errors will occur." },
    explain: "<p>\\(n \\ge \\ln 0.05 / \\ln 0.99 = 298.1\\), so 299.</p>" },
  { id: "mcn", type: "single", diff: 3,
    stem: "<p>Two models on the same 1,000 images: A is right on 900, B on 920. B alone is right on 40 images, A alone on 20. A colleague computes two separate 95% intervals, sees them overlap, and says the difference is not significant. What do you answer?</p>",
    options: [
      ["They are right: overlapping intervals mean no significant difference.", "Overlap of two separate intervals is a weak test even for independent samples, and here the samples are paired."],
      ["Use McNemar's test on the discordant images: 40 against 20 gives exact p ≈ 0.013; the paired 95% interval for the gain is about +0.5 to +3.5 points.", "Correct. Pairing removes the 940 images on which the models agree, and the paired standard error is 0.77 points instead of 1.28."],
      ["Use a two-sample t-test on per-image correctness.", "That treats the two columns as independent samples, which is the colleague's mistake in another form."],
      ["Collect a new test set for B so the samples are independent.", "Independence is the problem, not the cure: separate sets need almost three times as many images for the same power."]
    ], correct: [1],
    explain: "<p>McNemar (M4): under no difference \\(b \\sim \\text{Bin}(60, 1/2)\\); \\(P(X \\le 20) \\times 2 = 0.0135\\).</p>" },
  { id: "fdr", type: "multi", diff: 3,
    stem: "<p>A release report tests 20 slices for a regression at the 5% level each. Nothing has really changed. Select all true statements.</p>",
    options: [
      ["If the tests are independent, the chance of at least one flagged slice is about 64%.", "Correct. \\(1 - 0.95^{20} = 0.642\\)."],
      ["On average one slice will be flagged.", "Correct. \\(20 \\times 0.05 = 1\\)."],
      ["Bonferroni at 0.0025 per slice keeps the chance of any false flag at most 5%, whatever the dependence.", "Correct, by the union bound."],
      ["Benjamini–Hochberg flags fewer slices than Bonferroni.", "It flags at least as many: its thresholds \\(k\\alpha/m\\) start at Bonferroni's and grow."],
      ["Slices that block a release should be named in advance and tested on their own.", "Correct. Pre-registering them avoids picking the worst of many after the fact."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Screen the many with FDR (Benjamini–Hochberg), gate on the few named in advance (M5).</p>" },
  { id: "build", type: "order", diff: 1,
    stem: "<p>Put the steps of building an evaluation for a new product in order.</p>",
    items: ["Write the product metric and the error costs", "Sample images like production and split by the unit that will be new", "Label with two annotators and adjudication; add an enriched set for rare cases", "Size each slice from the claim it must support", "Freeze and version the set", "Report per slice with intervals and paired differences"],
    start: [4, 1, 5, 0, 3, 2],
    explain: "<p>Start from what the product must achieve, build and label the set to measure it, size it, freeze it, then report.</p>" },
  { id: "simpson", type: "single", diff: 2,
    stem: "<p>Last quarter's audit: old model 92.5% overall. This quarter's audit: new model 90.6% overall, but better than the old model on each of the three sites. What most likely explains it?</p>",
    options: [
      ["The new model overfits to the sites.", "It is better on every site; overfitting does not explain a lower overall number."],
      ["This quarter's audit holds a larger share of the hardest site, so the overall average is pulled down by the mix (Simpson's paradox).", "Correct. Compare with the same weights (the production mix), or better, score both models on the same images."],
      ["Label noise increased this quarter.", "Possible in general, but it would not make the model better on every site."],
      ["The intervals are too wide to say anything.", "Width is a separate question; the reversal itself comes from the mix."]
    ], correct: [1],
    explain: "<p>An overall accuracy is a weighted average of slice accuracies; different weights make overall numbers incomparable.</p>" },
  { id: "boot", type: "code", diff: 3,
    stem: "<p>A colleague computes a 95% interval for a detector's AP on 500 frames taken from 25 videos. What is the main problem?</p><pre><code>aps = []\nfor _ in range(1000):\n    idx = rng.integers(0, len(frames), len(frames))\n    aps.append(average_precision([frames[i] for i in idx]))\nlo, hi = np.percentile(aps, [2.5, 97.5])</code></pre>",
    options: [
      ["1,000 replicates are too few for a 95% interval.", "1,000 is enough for percentiles at 2.5 and 97.5; the problem is the unit."],
      ["It resamples frames, but frames of one video share difficulty; resample whole videos, or the interval is too narrow (in a simulation, by half).", "Correct. The independent unit is the video; a frame bootstrap treats correlated frames as independent draws."],
      ["AP cannot be bootstrapped because it is not an average.", "The bootstrap works for any statistic; that is why it is used for AP."],
      ["Sampling with replacement duplicates frames, which biases AP.", "Sampling with replacement is how the bootstrap works."]
    ], correct: [1],
    explain: "<p>Bootstrap over the unit that was sampled independently. In this lesson's simulation with a per-video difficulty term, the frame bootstrap gave a standard deviation of 0.96 points against a true 1.95.</p>" },
  { id: "alarms", type: "numeric", diff: 2,
    stem: "<p>On 500 camera-hours of continuous footage, with the alarm logic in the loop, the system raised 12 false alarms. The site has 200 cameras running 24 hours a day. How many false alarms per day should the operators expect?</p>",
    answer: 115.2, tol: 1, unit: "alarms/day",
    mistakes: { "0.576": "That is per camera per day; multiply by 200 cameras.", "4.8": "That is per hour for the whole site; multiply by 24.", "0.024": "That is per camera-hour." },
    explain: "<p>\\(12/500 = 0.024\\) per camera-hour, \\(\\times 24 \\times 200 = 115.2\\) a day. The exact Poisson 95% interval scales to about 60–201 a day.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "xray", code: "S", label: "System design", diff: 3,
    prompt: "A hospital network of six sites wants a chest X-ray triage model that moves suspected pneumothorax to the top of the reading list. Design the evaluation that decides whether it can go live, with numbers.",
    model: `<p><b>Product metric.</b> Sensitivity for untreated pneumothorax (the clinically important subtype; hidden stratification makes the class average misleading), at a false-positive rate the reading list can absorb, and time to read for true positives.</p>
<p><b>Set.</b> Random sample of all studies from held-out weeks at each site (rates, specificity), plus an enriched set of pneumothorax cases with subtype labels (with or without a drain), split by patient, one site fully held out. Reference: two radiologists and adjudication, or follow-up imaging.</p>
<p><b>Size.</b> To show sensitivity above 90% when it is really 95%, the miss rate must be shown below 10% when it is 5%: the calculator gives 179 untreated positives per claim (more per site if the claim must hold per site); with zero misses, 29 positives give only "misses below 10%". Specificity from thousands of normals.</p>
<p><b>Threshold.</b> From the ratio "false flags per extra case caught" set with the radiologists and the list capacity; calibrated on validation, moved with each site's prevalence.</p>
<p><b>Report.</b> Per site, scanner, age band and sex, with Clopper–Pearson intervals, release-blocking subgroups named in advance, FDR for the rest. Then shadow mode at one site, comparing flags with the radiologists' reads, before any reordering.</p>`,
    must: ["Targets the clinically important subtype, not the class average", "Splits by patient and holds out a site; reference labels from adjudication", "Sizes the positive set from the sensitivity claim with an interval"],
    nice: ["Sets the threshold from costs and reading-list capacity, adjusted per site prevalence", "Reports per subgroup with multiple-testing control"],
    senior: ["Plans shadow mode and a holdout because outcomes are delayed, and compares the assisted radiologist with the unassisted one"],
    flags: ["Quotes AUC on a public dataset as the go-live criterion", "Random split over images", "No subgroup or per-site report"],
    follow: ["One site has 3 times the prevalence of the others. What changes?", "Radiologists disagree on 8% of cases. How does that cap the measurable sensitivity?", "How would you run an online test with six sites?"] },
  { id: "drop", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A monthly audit of 400 images shows accuracy fell from 91% to 88%. The product manager wants to roll back the model released this month. What do you check and conclude?",
    model: `<p><b>Is the drop real?</b> Two periods of 400 images each: the standard error of the difference is about \\(\\sqrt{0.91\\cdot0.09/400 + 0.88\\cdot0.12/400} = 2.2\\) points, so a 3-point drop is 1.4 SE, p ≈ 0.17 two-sided. Not resolved.</p>
<p><b>Is it the model?</b> The audits use different images. Compare the mix of sites, devices and conditions (Simpson's paradox: a harder mix lowers the average). Run the old and new model on <i>this month's</i> 400 images: a paired comparison (McNemar) answers "is the new model worse" directly and with far fewer images.</p>
<p><b>Or the data?</b> Check drift signals (9.4): a new site, new cameras, a season. If both models dropped on this month's images, the data moved, not the model.</p>
<p><b>Conclude.</b> No rollback on this evidence alone; run the paired test now, and size future audits for the drop you need to detect: 1,774 per period for 90 → 87 at 80% power, or use paired re-scoring of the previous model.</p>`,
    must: ["Computes that a 3-point drop on 400 images per period is not significant", "Separates model change from data change by scoring both models on the same images", "Checks the slice mix of the two audits"],
    nice: ["Sizes the audit for the required detectable drop", "Uses drift signals to explain the change"],
    senior: ["Proposes re-scoring the previous model on each new audit as standard practice, making every comparison paired"],
    flags: ["Rolls back immediately", "Compares the two numbers without intervals", "Ignores that the images differ"],
    follow: ["The paired test shows the new model is 2 points worse at night only. What now?", "How many images per site to see a 3-point drop per site?", "The audit labels are from a new vendor this month. Does that matter?"] },
  { id: "thresh", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the threshold that minimizes expected cost for a binary detector, and show how it must change when the share of positives in production differs from validation. Give a numeric example.",
    model: `<p>With calibrated \\(s = P(y=1\\mid x)\\): flagging costs \\((1-s)c_{FP}\\), passing costs \\(s\\,c_{FN}\\). Flag when \\(s > c_{FP}/(c_{FP}+c_{FN})\\); with costs 1 and 20, 0.048.</p>
<p>Calibrated at prevalence \\(\\pi_V\\), the score's odds are \\(\\text{LR}(x)\\,\\pi_V/(1-\\pi_V)\\). In production the prior odds are \\(\\pi_P/(1-\\pi_P)\\); if \\(p(x\\mid y)\\) is unchanged (label shift), the production odds are the old odds times \\(\\frac{\\pi_P/(1-\\pi_P)}{\\pi_V/(1-\\pi_V)}\\). So the threshold's odds on the old score become \\(\\frac{c_{FP}}{c_{FN}}\\cdot\\frac{\\pi_V}{1-\\pi_V}\\cdot\\frac{1-\\pi_P}{\\pi_P}\\).</p>
<p>Example: 10% to 2%: odds 0.272, threshold 0.214. In a binormal model with d′ = 2.5, keeping 0.048 costs 54% more per 1,000 items than moving it.</p>
<p>The production prevalence can be estimated without labels (9.4's EM or BBSE), and capacity may cap the threshold from below.</p>`,
    must: ["Derives \\(c_{FP}/(c_{FP}+c_{FN})\\) from expected costs", "States that the rule needs calibrated scores", "Derives the prior-odds correction under label shift"],
    nice: ["Gives a numeric example in the right direction (fewer positives → higher threshold)", "Mentions estimating the new prevalence without labels"],
    senior: ["Adds the review-capacity constraint and per-version recalibration"],
    flags: ["Uses 0.5 or the F1 maximum as 'optimal'", "Moves the threshold the wrong way", "Forgets calibration"],
    follow: ["What if the shift is covariate shift, not label shift?", "How does a per-class threshold generalize this?", "Costs are known only as a range 10–50. What do you report?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare three ways to decide whether a new detector is better than the current one: separate test sets, the same test set with separate intervals, and a paired test. When would you use a paired bootstrap instead of McNemar?",
    model: `<p><b>Separate sets</b> mix model differences with set differences (composition, difficulty, Simpson's paradox) and have the largest variance; only acceptable after reweighting to a common mix.</p>
<p><b>Same set, separate intervals</b> removes the set difference but still treats the two accuracies as independent; overlapping intervals hide real gains. At 90% against 92% on 1,000 images with mostly shared errors, separate intervals give p = 0.12.</p>
<p><b>Paired test</b> uses the discordant images: McNemar on 40 against 20 gives p = 0.013, and 80% power needs 1,175 images rather than 3,213 per model.</p>
<p><b>Paired bootstrap</b> for statistics that are not per-image sums (AP, mean count error, FROC): resample the independent unit (images, or videos) once per replicate and compute both models on it. McNemar for per-image binary outcomes at the deployed threshold.</p>`,
    must: ["Explains why the same images reduce variance (shared difficulty cancels)", "Describes McNemar from discordant pairs", "Uses a paired bootstrap for AP"],
    nice: ["Gives numbers for power or sample size", "Mentions Simpson's paradox for separate sets"],
    senior: ["Bootstraps over videos or patients when items cluster, and makes re-scoring the old model part of every release"],
    flags: ["Treats overlapping intervals as proof of no difference", "Bootstraps frames from few videos", "Compares with a number from last quarter's set"],
    follow: ["What if the models fail on completely different images?", "How do you handle 20 slices in the same report?", "How many images for a 1-point difference?"] },
  { id: "abcam", code: "S", label: "System design", diff: 3,
    prompt: "A security company wants to know whether a new intrusion model reduces the guards' workload without missing intrusions, across 50 customer sites with 20 to 200 cameras each. Design the offline and online evaluation.",
    model: `<p><b>Offline.</b> Event-labelled continuous footage per site (day, night, rain), the full alarm pipeline in the loop: per-event recall, time to alert (median and p95), false alarms per camera per day with Poisson intervals. Staged intrusions as an enriched set for recall. Bootstrap over videos; per-site report; paired comparison with the current model on the same footage.</p>
<p><b>Shadow.</b> Run the new model beside the current one on live streams; label the disagreements first (they are the discordant pairs), check latency under load.</p>
<p><b>Online.</b> Randomize by site (guards watch all cameras of a site, so per-camera randomization interferes), or by time block per site. Outcome: false alarms per camera-day and guard response time; misses from staged tests and incident reports, which arrive late. With 50 unequal sites, match sites on size and baseline alarm rate.</p>
<p><b>Gate.</b> Recall non-inferior on the enriched set (named in advance), false-alarm reduction with an interval; the statistics of the online test from the Experimentation course.</p>`,
    must: ["Event-level metrics on continuous footage with the alarm logic", "False alarms per camera per day with an interval, multiplied to operator load", "Randomizes by site or operator, not by camera, and says why"],
    nice: ["Shadow mode with labelling of disagreements", "Handles delayed outcomes and few unequal units"],
    senior: ["Defines release-blocking criteria in advance (non-inferior recall) and separates offline gating from the online product metric"],
    flags: ["Per-frame AP as the decision metric", "Randomizes cameras within a site", "No plan for misses, which are rare and delayed"],
    follow: ["Guards start ignoring alarms in week one. How does that bias the test?", "How many sites per arm would you need?", "A site has no intrusions in a month. What do you conclude about recall there?"] }
];

Course.lesson({
  id: "m16-l04",
  setup() {
    Sl.init(); Th.init(); Iv.init(); Mc.init();
    Course.onTheme(() => { Sl.render(); Th.render(); Iv.render(); Mc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
