/* Lesson 16.5 · Deployment and monitoring */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const f3 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3, minimumFractionDigits: 3 });
const money = (n) => "$" + comma(n);
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.setAttribute("style", style); t.textContent = s; return t; };
const num = (id, def, lo, hi) => { const v = parseFloat($(id).value); if (!isFinite(v)) return def; return Math.min(hi === undefined ? Infinity : hi, Math.max(lo === undefined ? -Infinity : lo, v)); };

/* ================= pure computations (M1–M5); the Node checks run this block ================= */
/* CORE-START */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } let x = 0; while (x === 0) x = u(); const r = Math.sqrt(-2 * Math.log(x)), th = 2 * Math.PI * u(); spare = r * Math.sin(th); return r * Math.cos(th); }; }
function binom(n, p, u, g) {
  if (n <= 0 || p <= 0) return 0; if (p >= 1) return n;
  if (n < 60) { let k = 0; for (let i = 0; i < n; i++) if (u() < p) k++; return k; }
  const lam = n * p;
  if (lam < 30) { let k = 0, pr = Math.exp(-lam), c = pr; const x = u(); while (x > c && k < n) { k++; pr *= lam / k; c += pr; } return k; }
  const v = Math.round(lam + Math.sqrt(lam * (1 - p)) * g());
  return Math.max(0, Math.min(n, v));
}
const Z95 = 1.6448536, Z80 = 0.8416212;

/* M3: labelled images from the new model needed to detect a rise d over a known baseline error p0 (one-sided 5%, power 80%) */
function canaryN(p0, d) { const p1 = Math.min(0.999, p0 + d); return Math.pow(Z95 * Math.sqrt(p0 * (1 - p0)) + Z80 * Math.sqrt(p1 * (1 - p1)), 2) / (d * d); }
/* Rollout plans: [share of traffic on the new model, hours]; share 0 is shadow mode; the last stage never ends. */
function plan(kind, D, f) {
  if (kind === 0) return [[1, Infinity]];
  if (kind === 1) return [[f, D], [1, Infinity]];
  if (kind === 2) return [[0.01, D], [0.05, D], [0.25, D], [0.5, D], [1, Infinity]];
  return [[0, D], [0.01, D], [0.05, D], [0.25, D], [0.5, D], [1, Infinity]];
}
/* o: T images/hour, p0, d, r labelled share at 100%, rc labelled share in shadow or while the new model has part of traffic, kind, D hours per stage, f canary share */
function rollout(o) {
  const n = canaryN(o.p0, o.d), st = plan(o.kind, o.D, o.f);
  let t = 0, lab = 0, served = 0; const seg = [];
  for (let i = 0; i < st.length; i++) {
    const f = st[i][0], dur = st[i][1];
    const rate = f === 0 ? o.T * o.rc : o.T * f * (f < 1 ? o.rc : o.r);
    const tt = rate > 0 ? (n - lab) / rate : Infinity;
    if (tt <= dur) { seg.push([f, t, t + tt, lab, n]); served += o.T * f * tt; t += tt; return { n, alarm: t, share: f, stage: i, served, extra: served * o.d, seg, st }; }
    seg.push([f, t, t + dur, lab, lab + rate * dur]); lab += rate * dur; served += o.T * f * dur; t += dur;
  }
  return { n, alarm: null, seg, st };
}

/* M1, M2: a scalar monitoring statistic per image (standardized), windows of m images, a mean shift of delta SD from window tShift */
const NB = 200, NREF = 20000;
function driftStream(seed, m, delta, nWin, tShift) {
  const u = rngU(seed), g = gaussOf(u);
  const ref = new Float64Array(NREF); for (let i = 0; i < NREF; i++) ref[i] = g();
  const sorted = Array.from(ref).sort((a, b) => a - b);
  const edges = []; for (let b = 1; b < NB; b++) edges.push(sorted[Math.floor(b * NREF / NB)]);
  const bin = (x) => { let lo = 0, hi = edges.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (x < edges[mid]) hi = mid; else lo = mid + 1; } return lo; };
  const refH = new Float64Array(NB); let rs = 0, rs2 = 0;
  for (let i = 0; i < NREF; i++) { refH[bin(ref[i])]++; rs += ref[i]; rs2 += ref[i] * ref[i]; }
  const mu0 = rs / NREF, sd0 = Math.sqrt(rs2 / NREF - mu0 * mu0);
  const wins = [];
  for (let w = 0; w < nWin; w++) {
    const h = new Float64Array(NB); let s = 0; const sh = w >= tShift ? delta : 0;
    for (let i = 0; i < m; i++) { const x = g() + sh; h[bin(x)]++; s += x; }
    wins.push({ h, mean: s / m });
  }
  return { refH, wins, mu0, sd0, m };
}
/* PSI over 10 equal-mass bins of the reference (20 fine bins each) */
function psiOf(h, refH, m) { let psi = 0;
  for (let b = 0; b < 10; b++) { let a = 0, e = 0; for (let j = b * 20; j < (b + 1) * 20; j++) { a += h[j]; e += refH[j]; }
    a = Math.max(a / m, 1e-4); e = Math.max(e / NREF, 1e-4); psi += (a - e) * Math.log(a / e); }
  return psi; }
function ksOf(h, refH, m) { let ca = 0, ce = 0, D = 0; for (let b = 0; b < NB; b++) { ca += h[b] / m; ce += refH[b] / NREF; D = Math.max(D, Math.abs(ca - ce)); } return D; }
function ksCrit(m, alpha) { return Math.sqrt(-0.5 * Math.log(alpha / 2)) * Math.sqrt((m + NREF) / (m * NREF)); }
/* kind 0 PSI, 1 KS, 2 standardized window mean (for CUSUM); the reference's own noise is in the variance */
function driftStats(S, kind) {
  if (kind === 0) return S.wins.map(w => psiOf(w.h, S.refH, S.m));
  if (kind === 1) return S.wins.map(w => ksOf(w.h, S.refH, S.m));
  const se = S.sd0 * Math.sqrt(1 / S.m + 1 / NREF);
  return S.wins.map(w => (w.mean - S.mu0) / se);
}
/* alarms: a threshold on PSI or KS, or a one-sided CUSUM S = max(0, S + z - k) with reset after each alarm */
function alarms(kind, vals, thr, k, tShift) {
  const at = [], plotted = []; let S = 0;
  for (let t = 0; t < vals.length; t++) {
    if (kind === 2) { S = Math.max(0, S + vals[t] - k); plotted.push(S); if (S > thr) { at.push(t); S = 0; } }
    else { plotted.push(vals[t]); if (vals[t] > thr) at.push(t); }
  }
  const first = at.find(t => t >= tShift);
  return { fa: at.filter(t => t < tShift).length, delay: first === undefined ? null : first - tShift + 1, plotted, at };
}
/* CUSUM run length: Monte Carlo and the approximation used in M2 */
function cusumARL(mu, k, h, reps, seed) { const u = rngU(seed), g = gaussOf(u); let tot = 0;
  for (let r = 0; r < reps; r++) { let S = 0, t = 0; do { t++; S = Math.max(0, S + mu + g() - k); } while (S <= h && t < 1e6); tot += t; }
  return tot / reps; }
function arlApprox(mu, k, h) { const D = mu - k, b = h + 1.166; if (Math.abs(D) < 1e-9) return b * b; return (Math.exp(-2 * D * b) + 2 * D * b - 1) / (2 * D * D); }

/* M4: labels only for flagged items, a stratified random audit of the unflagged ones, inverse-propensity estimate of recall */
function feedback(o) {
  const u = rngU(o.seed), g = gaussOf(u), ua = rngU(o.seed + 1000), ga = gaussOf(ua); /* the audit has its own random stream, so changing it leaves the world unchanged */
  const rows = [], hist = [];
  for (let w = 0; w < o.weeks; w++) {
    const pB = o.gB * w / (o.weeks - 1);
    const nA = binom(o.N, o.pA, u, g), nB = binom(o.N, pB, u, g), nNeg = o.N - nA - nB;
    const tpA = binom(nA, o.recA, u, g), tpB = binom(nB, o.recB, u, g), fp = binom(nNeg, o.fpr, u, g);
    const fnA = nA - tpA, fnB = nB - tpB, TP = tpA + tpB, FN = fnA + fnB;
    const flagged = TP + fp, unflagged = o.N - flagged;
    const comp = binom(FN, o.comp, u, g);
    const bandFN = binom(fnA, o.bandA, u, g) + binom(fnB, o.bandB, u, g), restFN = FN - bandFN;
    const bandN = Math.round(unflagged * o.band), restN = unflagged - bandN;
    const xBand = binom(bandFN, o.aBand, ua, ga), xRest = binom(restFN, o.aRest, ua, ga);
    hist.push({ TP, xBand, xRest }); if (hist.length > o.pool) hist.shift();
    const sTP = hist.reduce((a, x) => a + x.TP, 0), sb = hist.reduce((a, x) => a + x.xBand, 0), sr = hist.reduce((a, x) => a + x.xRest, 0);
    let est = null, lo = null, hi = null;
    if (o.aBand > 0 || o.aRest > 0) {
      const fnHat = (o.aBand > 0 ? sb / o.aBand : 0) + (o.aRest > 0 ? sr / o.aRest : 0);
      const v = (o.aBand > 0 ? Math.max(sb, 1) * (1 - o.aBand) / (o.aBand * o.aBand) : 0) + (o.aRest > 0 ? Math.max(sr, 1) * (1 - o.aRest) / (o.aRest * o.aRest) : 0);
      const sd = Math.sqrt(v);
      est = sTP / (sTP + fnHat); lo = sTP / (sTP + fnHat + 1.96 * sd); hi = sTP / (sTP + Math.max(0, fnHat - 1.96 * sd));
    }
    rows.push({ w: w + 1, trueRec: TP / (TP + FN), naive: TP / (TP + comp), prec: TP / flagged, est, lo, hi, audited: Math.round(bandN * o.aBand + restN * o.aRest), flagged });
  }
  return rows;
}

/* M5: loss in points grows by d a week plus jumps of J at lam per year; retraining costs K and resets it; c per point-week */
function retrainSim(o) {
  const u = rngU(o.seed), g = gaussOf(u);
  let loss = 0, cost = 0, retrains = 0, since = 0, pendingAt = -1;
  const pJ = o.lam / 52;
  for (let t = 0; t < o.weeks; t++) {
    loss += o.d; if (u() < pJ) loss += o.J;
    since++;
    let go = false;
    if (o.policy.type === "fixed") go = since >= o.policy.T;
    else {
      const seen = loss + o.sigma * g();
      if (pendingAt < 0 && seen >= o.policy.L) pendingAt = t + o.policy.w;
      if (pendingAt >= 0 && t >= pendingAt) go = true;
    }
    cost += o.c * loss;
    if (go) { cost += o.K; retrains++; loss = 0; since = 0; pendingAt = -1; }
  }
  return { perWeek: cost / o.weeks, perYear: retrains / o.weeks * 52 };
}
function retrainAvg(o, policy, seeds) { let s = 0, r = 0; for (let i = 1; i <= seeds; i++) { const x = retrainSim({ ...o, seed: i, policy }); s += x.perWeek; r += x.perYear; } return { perWeek: s / seeds, perYear: r / seeds }; }
function sqrtRule(K, c, d) { return Math.sqrt(2 * K / (c * d)); }
/* CORE-END */

/* ================= a small line-chart helper ================= */
function chart(svg, o) {
  clear(svg);
  const W = o.W, H = o.H, L = o.L || 52, R = o.R || 14, T = o.T || 14, B = o.B || 38;
  const ink = css("--ink"), mut = css("--muted"), line = css("--line");
  const X = (x) => L + (x - o.x0) / (o.x1 - o.x0) * (W - L - R);
  const Y = (y) => H - B - (y - o.y0) / (o.y1 - o.y0) * (H - T - B);
  svgEl("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "none", stroke: line }, svg);
  (o.xt || []).forEach(v => { svgEl("line", { x1: X(v), x2: X(v), y1: H - B, y2: H - B + 4, stroke: mut }, svg); txt(svg, { x: X(v), y: H - B + 17, "text-anchor": "middle" }, o.xf ? o.xf(v) : String(v), `fill:${mut};font-size:12px`); });
  (o.yt || []).forEach(v => { svgEl("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: L - 6, y: Y(v) + 4, "text-anchor": "end" }, o.yf ? o.yf(v) : String(v), `fill:${mut};font-size:12px`); });
  if (o.xl) txt(svg, { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle" }, o.xl, `fill:${ink};font-size:12.5px`);
  if (o.yl) txt(svg, { x: 12, y: (T + H - B) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(T + H - B) / 2})` }, o.yl, `fill:${ink};font-size:12.5px`);
  const clip = (y) => Math.max(o.y0, Math.min(o.y1, y));
  (o.bands || []).forEach(b => {
    const pts = b.hi.map(p => `${X(p[0])},${Y(clip(p[1]))}`).concat(b.lo.slice().reverse().map(p => `${X(p[0])},${Y(clip(p[1]))}`)).join(" ");
    svgEl("polygon", { points: pts, fill: b.color, "fill-opacity": 0.35, stroke: "none" }, svg);
  });
  (o.series || []).forEach(s => {
    if (!s.pts.length) return;
    const d = s.pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(clip(p[1])).toFixed(1)}`).join("");
    const a = { d, fill: "none", stroke: s.color, "stroke-width": s.w || 2 };
    if (s.dash) a["stroke-dasharray"] = s.dash;
    svgEl("path", a, svg);
  });
  (o.vlines || []).forEach(v => { if (v.x < o.x0 || v.x > o.x1) return; const a = { x1: X(v.x), x2: X(v.x), y1: T, y2: H - B, stroke: v.color, "stroke-width": v.w || 1.5 }; if (v.dash) a["stroke-dasharray"] = v.dash; svgEl("line", a, svg); if (v.label) txt(svg, { x: X(v.x) + (v.right ? -4 : 4), y: T + 13 + (v.dy || 0), "text-anchor": v.right ? "end" : "start" }, v.label, `fill:${v.color};font-size:12px`); });
  (o.hlines || []).forEach(v => { if (v.y < o.y0 || v.y > o.y1) return; const a = { x1: L, x2: W - R, y1: Y(v.y), y2: Y(v.y), stroke: v.color, "stroke-width": v.w || 1.5 }; if (v.dash) a["stroke-dasharray"] = v.dash; svgEl("line", a, svg); if (v.label) txt(svg, { x: W - R - 4, y: Y(v.y) - 5, "text-anchor": "end" }, v.label, `fill:${v.color};font-size:12px`); });
  (o.dots || []).forEach(d => { if (d.x < o.x0 || d.x > o.x1) return; svgEl("circle", { cx: X(d.x), cy: Y(clip(d.y)), r: d.r || 3.5, fill: d.color }, svg); });
  if (o.legend) {
    let x = L + 6;
    o.legend.forEach(l => {
      svgEl("line", { x1: x, x2: x + 18, y1: T + 12, y2: T + 12, stroke: l.color, "stroke-width": 2.5, "stroke-dasharray": l.dash || "" }, svg);
      const t = txt(svg, { x: x + 22, y: T + 16 }, l.label, `fill:${ink};font-size:12px`);
      x += 30 + l.label.length * 6.4;
    });
  }
  return { X, Y };
}

/* ================= widget 1: rollout simulator ================= */
const Roll = {
  kind: 0,
  init() {
    segInit("dm5RoPlan", 0, (v) => { this.kind = v; this.render(); });
    ["dm5RoT", "dm5RoP0", "dm5RoD", "dm5RoR", "dm5RoRc", "dm5RoH", "dm5RoF"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  read() {
    return { kind: this.kind, T: num("#dm5RoT", 10000, 1), p0: num("#dm5RoP0", 5, 0.1, 90) / 100, d: num("#dm5RoD", 1, 0.1, 50) / 100,
      r: num("#dm5RoR", 1, 0.01, 100) / 100, rc: num("#dm5RoRc", 1, 0, 100) / 100, D: num("#dm5RoH", 24, 0.5), f: num("#dm5RoF", 5, 0.1, 99) / 100 };
  },
  render() {
    const o = this.read(), x = rollout(o), svg = $("#dm5RoSvg");
    const acc = css("--accent"), hot = css("--hot"), bad = css("--bad");
    const lastStart = x.st.slice(0, -1).reduce((a, s) => a + s[1], 0);
    const tMax = Math.max(x.alarm ? x.alarm * 1.15 : 0, lastStart + o.D, 1);
    const share = [], evid = [];
    let t = 0;
    for (const s of x.st) { const end = Math.min(tMax, t + s[1]); share.push([t, s[0] * 100], [end, s[0] * 100]); t = end; if (t >= tMax) break; }
    x.seg.forEach(s => { evid.push([s[1], Math.min(100, s[3] / x.n * 100)], [s[2], Math.min(100, s[4] / x.n * 100)]); });
    const step = tMax > 400 ? 100 : tMax > 160 ? 48 : tMax > 60 ? 24 : tMax > 20 ? 6 : tMax > 6 ? 2 : 0.5;
    const xt = []; for (let v = 0; v <= tMax; v += step) xt.push(v);
    chart(svg, { W: 480, H: 240, x0: 0, x1: tMax, y0: 0, y1: 105, xt, yt: [0, 25, 50, 75, 100], yf: v => v + "%", xl: "hours since release", yl: "percent",
      series: [{ pts: share, color: acc, w: 2.5 }, { pts: evid, color: hot, w: 2, dash: "5 3" }],
      vlines: x.alarm ? [{ x: x.alarm, color: bad, label: "alarm " + f1(x.alarm) + " h", right: x.alarm > tMax * 0.6 }] : [],
      legend: [{ label: "traffic on new model", color: acc }, { label: "labels / needed", color: hot, dash: "5 3" }] });
    const rows = [["Labelled images needed", comma(x.n), "M3: one-sided 5%, power 80%"]];
    if (x.alarm) {
      rows.push(["Alarm after", f1(x.alarm) + " h", x.share === 0 ? "while in shadow mode" : "with " + (x.share * 100).toLocaleString("en-US") + "% of traffic on the new model"]);
      rows.push(["Bad-model predictions served", comma(x.served), "before the alarm"]);
      rows.push(["Extra errors", comma(x.extra), "served × regression"]);
    } else rows.push(["Alarm", "never", "no labels reach the new model"]);
    $("#dm5RoRes").innerHTML = resHTML(rows);
  }
};

/* ================= widget 2: drift monitor ================= */
const DRIFT_M = [100, 1000, 10000], DRIFT_D = [0, 0.05, 0.1, 0.3, 1], NWIN = 240, TSHIFT = 160, CUSUM_K = 0.5;
const Drift = {
  kind: 2, mi: 1, di: 2, seed: 1, cache: {},
  init() {
    segInit("dm5DrKind", 2, (v) => { this.kind = v; this.syncThr(); this.render(); });
    segInit("dm5DrM", 1, (v) => { this.mi = v; this.render(); });
    segInit("dm5DrD", 2, (v) => { this.di = v; this.render(); });
    segInit("dm5DrSeed", 1, (v) => { this.seed = v; this.render(); });
    $("#dm5DrThr").addEventListener("input", () => this.render());
    this.syncThr(); this.render();
  },
  syncThr() {
    const s = $("#dm5DrThr");
    if (this.kind === 0) { s.min = 0.02; s.max = 0.5; s.step = 0.01; s.value = 0.1; $("#dm5DrThrL").textContent = "PSI threshold"; }
    else if (this.kind === 1) { s.min = -4; s.max = -0.7; s.step = 0.1; s.value = -1.3; $("#dm5DrThrL").textContent = "KS test level (log10 α)"; }
    else { s.min = 1; s.max = 15; s.step = 0.5; s.value = 5; $("#dm5DrThrL").textContent = "CUSUM threshold h"; }
  },
  stream() { const key = [this.seed, this.mi, this.di].join(","); if (!this.cache[key]) this.cache[key] = driftStream(this.seed, DRIFT_M[this.mi], DRIFT_D[this.di], NWIN, TSHIFT); return this.cache[key]; },
  thr(m) { const v = parseFloat($("#dm5DrThr").value); return this.kind === 1 ? ksCrit(m, Math.pow(10, v)) : v; },
  render() {
    const S = this.stream(), m = S.m, vals = driftStats(S, this.kind), th = this.thr(m);
    const a = alarms(this.kind, vals, th, CUSUM_K, TSHIFT);
    const sv = parseFloat($("#dm5DrThr").value);
    $("#dm5DrThrO").textContent = this.kind === 1 ? "α = " + (Math.pow(10, sv) < 0.01 ? Math.pow(10, sv).toExponential(1) : f3(Math.pow(10, sv))) + ", D > " + f3(th) : this.kind === 0 ? f2(sv) : f1(sv);
    const pl = a.plotted, ymax = Math.max(th * 1.6, ...pl.slice(0, NWIN)) * 1.05;
    const acc = css("--accent"), bad = css("--bad"), mut = css("--muted"), good = css("--good"), hot = css("--hot");
    const yt = []; const ystep = niceStep(ymax / 4); for (let v = 0; v <= ymax; v += ystep) yt.push(+v.toFixed(6));
    chart($("#dm5DrSvg"), { W: 480, H: 240, x0: 0, x1: NWIN, y0: 0, y1: ymax, xt: [0, 40, 80, 120, 160, 200, 240], yt, yf: v => (ystep < 0.01 ? v.toFixed(3) : ystep < 0.1 ? v.toFixed(2) : ystep < 1 ? v.toFixed(1) : String(Math.round(v))),
      xl: "window", yl: ["PSI", "KS statistic D", "CUSUM S"][this.kind],
      series: [{ pts: pl.map((v, i) => [i + 1, v]), color: acc, w: 1.6 }],
      hlines: [{ y: th, color: hot, dash: "6 4", label: "threshold" }],
      vlines: [{ x: TSHIFT, color: mut, dash: "3 3", label: DRIFT_D[this.di] ? "shift starts" : "no shift", right: true }],
      dots: a.at.map(t => ({ x: t + 1, y: pl[t], color: t < TSHIFT ? bad : good })) });
    const pre = pl.slice(0, TSHIFT), post = vals.slice(TSHIFT);
    const mean = (x) => x.reduce((p, q) => p + q, 0) / x.length;
    const rows = [["False alarms", String(a.fa), "in the 160 windows before the shift"],
      ["Detection delay", DRIFT_D[this.di] === 0 ? "—" : a.delay === null ? "not detected" : a.delay + (a.delay === 1 ? " window" : " windows"), DRIFT_D[this.di] === 0 ? "no shift injected" : "after the shift"],
      [this.kind === 2 ? "Mean z per window" : "Mean statistic", (this.kind === 2 ? f2(mean(vals.slice(0, TSHIFT))) : f3(mean(vals.slice(0, TSHIFT)))) + " → " + (this.kind === 2 ? f2(mean(post)) : f3(mean(post))), "before → after the shift"]];
    if (this.kind === 0) rows.push(["Noise floor (B − 1)/m", f3(9 * (1 / m + 1 / NREF)), "expected PSI with no shift (M1)"]);
    $("#dm5DrRes").innerHTML = resHTML(rows);
  }
};
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); const r = x / p; return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p; }

/* ================= widget 3: feedback loop and the random audit ================= */
const FB_BASE = { N: 200000, weeks: 26, pA: 0.01, gB: 0.005, recA: 0.85, recB: 0.15, fpr: 0.002, comp: 0.1, band: 0.02, bandA: 0.5, bandB: 0.05, pool: 4 };
const Fb = {
  seed: 1,
  init() {
    segInit("dm5FbSeed", 1, (v) => { this.seed = v; this.render(); });
    ["dm5FbBand", "dm5FbRest"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    ["dm5FbNaive", "dm5FbPrec"].forEach(id => $("#" + id).addEventListener("change", () => this.render()));
    this.render();
  },
  render() {
    const aBand = parseFloat($("#dm5FbBand").value) / 100, aRest = parseFloat($("#dm5FbRest").value) / 100;
    $("#dm5FbBandO").textContent = f1(aBand * 100) + "%"; $("#dm5FbRestO").textContent = f2(aRest * 100) + "%";
    const rows = feedback({ ...FB_BASE, aBand, aRest, seed: this.seed });
    const ink = css("--ink"), acc = css("--accent"), mut = css("--muted"), hot = css("--hot"), soft = css("--accent");
    const series = [{ pts: rows.map(r => [r.w, r.trueRec]), color: ink, w: 2.5 }];
    const legend = [{ label: "true recall", color: ink }];
    if ($("#dm5FbNaive").checked) { series.push({ pts: rows.map(r => [r.w, r.naive]), color: mut, w: 2, dash: "4 3" }); legend.push({ label: "from complaints", color: mut, dash: "4 3" }); }
    if ($("#dm5FbPrec").checked) { series.push({ pts: rows.map(r => [r.w, r.prec]), color: hot, w: 2, dash: "1 3" }); legend.push({ label: "precision", color: hot, dash: "1 3" }); }
    const bands = [];
    if (rows[0].est !== null) { series.push({ pts: rows.map(r => [r.w, r.est]), color: acc, w: 2 }); legend.push({ label: "audit estimate", color: acc }); bands.push({ hi: rows.map(r => [r.w, r.hi]), lo: rows.map(r => [r.w, r.lo]), color: soft }); }
    chart($("#dm5FbSvg"), { W: 480, H: 250, T: 30, x0: 1, x1: 26, y0: 0.4, y1: 1, xt: [1, 5, 10, 15, 20, 26], yt: [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], yf: v => v.toFixed(1), xl: "week", yl: "recall / precision", series, bands, legend });
    const l = rows[rows.length - 1];
    const out = [["True recall, week 26", f3(l.trueRec), "week 1: " + f3(rows[0].trueRec)],
      ["Recall from complaints", f3(l.naive), "what the team sees without an audit"],
      ["Precision (reviewed flags)", f3(l.prec), "week 1: " + f3(rows[0].prec)],
      ["Audit estimate", l.est === null ? "none" : f3(l.est), l.est === null ? "no audit" : "95% interval " + f3(l.lo) + "–" + f3(l.hi)],
      ["Audited items per week", comma(l.audited), "flagged and reviewed: " + comma(l.flagged)]];
    $("#dm5FbRes").innerHTML = resHTML(out);
  }
};

/* ================= widget 4: retraining cadence ================= */
const RT_SEEDS = 20, RT_WEEKS = 520;
const RT_PRE = [{ d: 0.25, J: 0, lam: 0 }, { d: 0.1, J: 3, lam: 3 }];
const Rt = {
  pre: 1,
  init() {
    segInit("dm5RtPre", 1, (v) => { this.pre = v; const p = RT_PRE[v]; $("#dm5RtD").value = p.d; $("#dm5RtJ").value = p.J; $("#dm5RtLam").value = p.lam; this.render(); });
    ["dm5RtD", "dm5RtJ", "dm5RtLam", "dm5RtGpuH", "dm5RtGpuP", "dm5RtLab", "dm5RtLabP", "dm5RtEng", "dm5RtEngP", "dm5RtBad", "dm5RtBadC", "dm5RtPos", "dm5RtMiss", "dm5RtSig", "dm5RtL", "dm5RtW"].forEach(id => $("#" + id).addEventListener("input", () => this.render()));
    this.render();
  },
  read() {
    const K = num("#dm5RtGpuH", 50, 0) * num("#dm5RtGpuP", 4.59, 0) + num("#dm5RtLab", 5000, 0) * num("#dm5RtLabP", 0.5, 0) + num("#dm5RtEng", 5, 0) * num("#dm5RtEngP", 800, 0) + num("#dm5RtBad", 5, 0, 100) / 100 * num("#dm5RtBadC", 50000, 0);
    const c = num("#dm5RtPos", 3000, 0) * num("#dm5RtMiss", 20, 0) / 100;
    return { K: Math.max(K, 1), c: Math.max(c, 1e-6), d: num("#dm5RtD", 0.1, 0), J: num("#dm5RtJ", 3, 0), lam: num("#dm5RtLam", 3, 0), sigma: num("#dm5RtSig", 0.5, 0), L: num("#dm5RtL", 2.5, 0.05), w: Math.round(num("#dm5RtW", 1, 0, 26)) };
  },
  render() {
    const p = this.read(), o = { weeks: RT_WEEKS, d: p.d, J: p.J, lam: p.lam, c: p.c, K: p.K, sigma: p.sigma };
    const curve = []; let best = null;
    for (let T = 1; T <= 52; T++) { const r = retrainAvg(o, { type: "fixed", T }, RT_SEEDS); curve.push([T, r.perWeek]); if (!best || r.perWeek < best.v) best = { T, v: r.perWeek, y: r.perYear }; }
    const trig = retrainAvg(o, { type: "trig", L: p.L, w: p.w }, RT_SEEDS);
    const dEff = p.d + p.J * p.lam / 52, Ts = dEff > 0 ? sqrtRule(p.K, p.c, dEff) : Infinity;
    const ymax = Math.min(Math.max(...curve.map(q => q[1])), best.v * 3.2);
    const acc = css("--accent"), hot = css("--hot"), mut = css("--muted"), good = css("--good");
    const ystep = niceStep(ymax / 4); const yt = []; for (let v = 0; v <= ymax; v += ystep) yt.push(v);
    chart($("#dm5RtSvg"), { W: 480, H: 240, L: 62, x0: 1, x1: 52, y0: 0, y1: ymax, xt: [1, 4, 8, 13, 26, 39, 52], yt, yf: v => "$" + comma(v), xl: "fixed retraining interval T (weeks)", yl: "cost per week",
      series: [{ pts: curve, color: acc, w: 2.5 }],
      hlines: [{ y: trig.perWeek, color: hot, dash: "6 4", label: "drift trigger" }],
      vlines: isFinite(Ts) ? [{ x: Ts, color: mut, dash: "3 3", label: "√ rule " + f1(Ts), right: Ts > 30 }] : [],
      dots: [{ x: best.T, y: best.v, color: good, r: 4.5 }] });
    $("#dm5RtRes").innerHTML = resHTML([
      ["Cost of one retrain K", money(p.K), "compute + labels + people + release risk"],
      ["Cost of 1 point for 1 week c", money(p.c), "positives × cost per miss / 100"],
      ["Square-root rule T*", isFinite(Ts) ? f1(Ts) + " weeks" : "—", "√(2K / (c·d_eff)), d_eff = " + f2(dEff) + " pt/week"],
      ["Best fixed interval", dEff > 0 ? best.T + " weeks" : "none", dEff > 0 ? money(best.v) + " per week, " + f1(best.y) + " retrains a year" : "no decay: retraining never pays"],
      ["Drift trigger", money(trig.perWeek) + " per week", f1(trig.perYear) + " retrains a year (L = " + p.L + ", w = " + p.w + ")"]]);
  }
};

/* ================= flashcards ================= */
const CARDS = [
  ["Four kinds of training–serving skew?", "Preprocessing (decode, orientation, colour, resize, normalize: lesson 0.1), features (computed differently or missing at serving: TFX's Google Play case), artefact (a different model file or export), decision (thresholds, class map, NMS tuned for another model)."],
  ["The first experiment for an offline–online gap?", "Run the frozen offline test set through the production serving path. Same number → serving is fine, production data differs (drift). Different number → skew: compare input tensors on fixed files, bisect the pipeline, check the artefact and what changed on the date."],
  ["What is in a release manifest?", "Weights and export, preprocessing code and library versions, thresholds and class map, training and evaluation data versions, the evaluation report, dependent artefacts such as a retrieval index. Gated together, rolled back together."],
  ["Release steps and what each catches?", "Offline gates (metric, per-slice non-inferiority, negative flips, regression and attack suites, latency): most regressions, free. Shadow: crashes, load, skew, disagreement, zero user risk. Canary vs concurrent control: effects of the outputs. Staged rollout gated on evidence. One-command rollback."],
  ["Labels to see a regression Δ (M3), and the harm before the alarm?", "n = (z₀.₉₅√(p₀q₀) + z₀.₈√(p₁q₁))² / Δ². p₀ = 5%, Δ = 1 point: 3,118 (Δ = 0.5: 12,116). Bad predictions served before the alarm = n / r for labelled share r, whatever the canary size: 311,768 at 1%. Label the canary more, or detect in shadow."],
  ["Negative flip rate?", "Share of images the old model got right and the new one gets wrong (Yan et al., CVPR 2021). ResNet-18 → ResNet-50 on ImageNet: error 30.24% → 25.85%, yet 4.89% flipped; retraining the same ResNet-18: 6.44%. Gate on it, per slice."],
  ["PSI: noise floor and signal (M1)?", "PSI = KL(a‖e) + KL(e‖a) ≈ χ²/m. No shift: E[PSI] ≈ (B − 1)(1/m + 1/n_ref): 0.090 for 10 bins and 100 images, so it fires on noise. A δ-SD Gaussian shift gives ≈ δ², independent of m: 0.3 SD ≈ 0.09. The 0.1/0.25 rule has no error rates behind it."],
  ["KS: what shift can it see?", "D → 2Φ(δ/2) − 1 ≈ 0.399δ; critical value 1.358·√((m + n)/(mn)). Smallest detectable shift ≈ 3.4/√m SD: 0.11 at 1,000 images, 0.034 at 10,000. Large windows make every change significant, harmful or not."],
  ["CUSUM trade-off and the alert budget (M2)?", "S = max(0, S + z − k), alarm at S > h. k = 0.5, h = 5: ARL₀ ≈ 938 windows, 1-SD delay ≈ 10.3. Delay ≈ ln(ARL₀/2)/(μ − k): ×10 between false alarms costs +4.6 windows. False alarms/day = monitors × windows per day / ARL₀: 600 hourly monitors at h = 5 → 15 a day; h ≈ 7.7 for one."],
  ["Feedback loop: what can you measure, and how do you fix it?", "Labels exist only for flagged items: precision is exact, recall is invisible (complaints say 0.94 when the truth is 0.62). Random audit of unflagged items with known rates a_s: FN̂ = Σ X_s/a_s, Var = Σ FN_s(1 − a_s)/a_s. Heavier near the threshold, a floor everywhere."],
  ["The square-root rule for retraining (M5)?", "Cost per week K/T + c·d·T/2 ⇒ T* = √(2K/(c·d)), cost √(2Kcd). K = $9,230, c = $600 per point-week, d = 0.25: 11.1 weeks. Flat: 2× off costs 25%. Jumps favour a drift trigger (20% cheaper in the planner); pure decay does not."],
  ["Law at awareness level for vision (EU)?", "GDPR: minimisation 5(1)(c), storage limitation 5(1)(e), by design Art. 25, DPIA for large-scale monitoring of public areas 35(3)(c); biometric data only when processed for unique identification (EDPB 3/2019; most footage deleted within days, >72 h needs justification). AI Act: prohibitions from 2 Feb 2025 (scraped face databases, emotion recognition at work and school, sensitive biometric categorisation, real-time RBI by police); Annex III high-risk from 2 Dec 2027, Annex I from 2 Aug 2028 (Regulation 2026/1744)."]
];

/* ================= quiz ================= */
const QS = [
  { id: "skewsplit", type: "single", diff: 1,
    stem: "<p>A detector scores 0.71 mAP offline. Two weeks after launch, a labelled sample of production images gives 0.62. What is the most informative first experiment?</p>",
    options: [
      ["Retrain on the production sample", "Too early: if serving is broken, a retrained model goes through the same broken path and the gap stays."],
      ["Run the frozen offline test set through the production serving path", "Correct. If it scores 0.71 there, serving is fine and production data differs (drift); if not, it is skew, with its own checklist."],
      ["Lower the confidence threshold", "That changes the operating point, not the cause; it may hide the gap in one metric while worsening another."],
      ["Compute PSI on the input brightness", "Useful later, but it cannot separate skew from drift: both can move input statistics, and geometry bugs move none."]
    ], correct: [1],
    explain: "<p>Holding the data fixed and changing only the path is the experiment that splits the two causes. Then compare tensors on fixed files and bisect the pipeline (lesson 0.1), or look for drift by slice.</p>" },
  { id: "manifest", type: "multi", diff: 2,
    stem: "<p>Which of these must be versioned in the same release as the model weights, and rolled back with them? Select all that apply.</p>",
    options: [
      ["The preprocessing code and the image-library versions", "Correct. A library upgrade can change resizing (torchvision's antialiasing default changed in 0.17): skew without any model change."],
      ["The per-class thresholds and the class map", "Correct. A new model has a new score scale; old thresholds give a different precision and flagged volume."],
      ["The retrieval index built with the embedding model", "Correct. Old and new embeddings are not comparable; the index must be rebuilt and released with the model (lesson 8.5)."],
      ["The on-call rota for the monitoring team", "Not part of what produces a prediction; it changes on its own schedule."],
      ["The FP16 or INT8 export used by the server", "Correct. A conversion can change predictions, so the gate must have tested this exact artefact."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Everything that changes a prediction belongs to the release manifest: weights and export, preprocessing and libraries, thresholds and class map, data versions, the evaluation report, and dependent artefacts such as indexes.</p>" },
  { id: "canaryn", type: "numeric", diff: 2,
    stem: "<p>The current model's error rate is 5%, known from months of labels. You want to detect a rise to 7% with a one-sided test at 5% and 80% power. About how many labelled images from the new model do you need? (\\(z_{0.95} = 1.645\\), \\(z_{0.80} = 0.842\\).)</p>",
    answer: 821, tol: 15, unit: "labelled images",
    mistakes: { "3118": "That is for a 1-point rise. The count falls with the square of Δ: doubling Δ divides it by about four.", "734": "That uses the 5% variance for both terms; the power term uses p₁ = 7%, so √(0.07 × 0.93).", "1030": "That uses the two-sided 1.96; the test here is one-sided, 1.645." },
    explain: "<p>\\(n = (1.645\\sqrt{0.05 \\cdot 0.95} + 0.842\\sqrt{0.07 \\cdot 0.93})^2 / 0.02^2 = (0.3585 + 0.2148)^2 / 0.0004 \\approx 821\\).</p>" },
  { id: "served", type: "numeric", diff: 2,
    stem: "<p>Detection needs 3,118 labelled images from the new model. The canary serves 5% of traffic, and 2% of canary traffic is labelled. How many predictions will the new model have served when the alarm can fire (assuming it is still on the canary)?</p>",
    answer: 155900, tol: 200, unit: "predictions",
    mistakes: { "7795": "That multiplies by the canary share. The share sets how fast the labels arrive, not how many predictions each label costs.", "3118": "That is the number of labelled images. Each comes with 1/r = 50 served predictions.", "3118000": "That divides by the product of the canary share and the labelled share; the canary share does not enter." },
    explain: "<p>Served predictions before the alarm \\(= n / r = 3{,}118 / 0.02 = 155{,}900\\), whatever the canary share. The share changes only the time: at 10,000 images an hour, \\(3{,}118 / (10{,}000 \\times 0.05 \\times 0.02) = 312\\) hours.</p>" },
  { id: "smallcanary", type: "single", diff: 1,
    stem: "<p>A colleague proposes a 1% canary instead of 5% \"so that fewer users see a bad model before we notice\". For a silent accuracy regression detected from labels, what happens?</p>",
    options: [
      ["Five times fewer bad predictions are served before detection", "Only if detection time stayed the same. It does not: labels arrive five times more slowly."],
      ["The same number of bad predictions are served, over five times as long", "Correct. Detection needs n labels; at a fixed labelled share r, that is n/r served predictions at any canary size."],
      ["The regression can no longer be detected", "It can, just later; the labels still accumulate."],
      ["Detection becomes faster because the canary is cleaner", "No such effect: the canary's traffic is a random sample like the rest."]
    ], correct: [1],
    explain: "<p>A small canary limits exposure to loud failures (crashes, latency, an obviously wrong output mix). For silent regressions, label the canary more heavily or find the regression in shadow mode.</p>" },
  { id: "psinoise", type: "single", diff: 2,
    stem: "<p>A team computes PSI with 10 equal-mass bins on hourly windows of about 100 images per camera and alarms at 0.1. The alarm fires about a third of the hours, also on cameras where nothing changed. Why?</p>",
    options: [
      ["PSI is biased for Gaussian data", "PSI makes no Gaussian assumption; the problem is sample size."],
      ["With 100 images, PSI's expected value with no shift is about (B − 1)/m = 0.09, right under the threshold", "Correct. Noise alone lands near 0.1; the widget measures 53 to 65 false alarms in 160 windows at this setting."],
      ["The cameras really drift every hour", "Possible in principle, but alarms on unchanged cameras at that rate point to noise."],
      ["PSI should use 100 bins to be more precise", "More bins raise the noise floor further: (B − 1)/m grows with B."]
    ], correct: [1],
    explain: "<p>PSI ≈ χ²/m, and with no shift the χ² has mean B − 1. Use larger windows (pool cameras or hours), a higher threshold set from a false-alarm budget, or a CUSUM.</p>" },
  { id: "alertbudget", type: "numeric", diff: 3,
    stem: "<p>You run 400 monitors on hourly windows. Each has an average run length of 960 windows between false alarms. How many false alarms per day should the on-call person expect?</p>",
    answer: 10, tol: 0.3, unit: "per day",
    mistakes: { "0.025": "That is one monitor's rate (24/960). The budget is for the whole system: multiply by 400.", "400": "That assumes each monitor fires once a day; it fires once every 960 hours, 40 days." },
    explain: "<p>\\(400 \\times 24 / 960 = 10\\) a day. For one a day, each monitor needs an ARL₀ of 9,600 windows; for a CUSUM with \\(k = 0.5\\) that raises \\(h\\) from about 5 to about 7.3, and the delay for a 1-SD change from about 10 to about 15 windows.</p>" },
  { id: "cusumtrade", type: "single", diff: 3,
    stem: "<p>A CUSUM with \\(k = 0.5\\) monitors standardized window means. You raise \\(h\\) so that the average time between false alarms grows from about 1,000 to about 10,000 windows. Roughly how much longer does it take to detect a 1-SD change?</p>",
    options: [
      ["About ten times longer", "That would be a linear trade-off. CUSUM's is logarithmic: ARL₀ grows like e^h, the delay like h."],
      ["About 4.6 windows longer", "Correct. Delay ≈ ln(ARL₀/2)/(μ − k), so ×10 adds ln 10 / 0.5 ≈ 4.6 windows (from about 10 to about 15)."],
      ["About half a window longer", "Too small: each unit of h adds 1/(μ − k) = 2 windows of delay, and ×10 needs about 2.3 more units of h."],
      ["No change: the delay depends only on k", "The delay grows with h; k sets which change size the chart is tuned to."]
    ], correct: [1],
    explain: "<p>That is why CUSUMs suit alert budgets: cutting false alarms tenfold costs only a few windows of delay for the change size the chart is tuned for. Changes smaller than 2k are much slower to detect.</p>" },
  { id: "precisionup", type: "multi", diff: 2,
    stem: "<p>A defect detector flags parts for human inspection. Over three months, precision on the inspected flags rose from 0.81 to 0.83, inspector workload is flat, and customer returns are slowly rising. Which statements are right? Select all that apply.</p>",
    options: [
      ["A new defect type the model misses would produce exactly this pattern", "Correct. Misses add no flags; the flags left are purer, so precision rises while recall falls."],
      ["Recall cannot be computed from the inspected flags", "Correct. The misses are by definition not in the flagged set."],
      ["Rising precision shows that the model improved", "Precision ignores misses; it can rise while the system gets worse."],
      ["A random audit of passed parts, with known sampling rates, is needed to measure recall", "Correct. Weight audited misses by 1/(sampling rate) to estimate the number of misses (M4)."],
      ["Auditing only parts with scores just under the threshold is enough", "That stratum holds the known failure mode; a new type may sit at low scores, where such an audit is blind."]
    ], correct: [0, 1, 3],
    explain: "<p>Labels that exist only for flagged items give exact precision and no recall. The fix is a random audit with a floor everywhere, analysed with inverse-propensity weights.</p>" },
  { id: "ipw", type: "code", diff: 3,
    stem: "<p>What is wrong with this recall estimate?</p><pre><code>band = [x for x in unflagged if score(x) &gt; t - 0.1]\naudited = random.sample(band, int(0.05 * len(band)))\nfn_hat = sum(is_positive(x) for x in audited) / 0.05\nrecall_hat = tp / (tp + fn_hat)</code></pre>",
    options: [
      ["Nothing: dividing by the sampling rate makes it unbiased", "Only for the band. Items outside it have sampling probability 0, so their misses are never counted."],
      ["It ignores every miss with a score below t − 0.1, so recall is overestimated", "Correct. Inverse-propensity weighting needs a positive sampling probability for every unflagged item; add a floor stratum with its own rate."],
      ["It should divide by len(band) instead of 0.05", "That would give the miss rate within the band, not the number of misses."],
      ["The sample is too small to be useful", "Size matters, but the problem here is bias, which no sample size removes."]
    ], correct: [1],
    explain: "<p>Use strata covering all unflagged items: \\(\\widehat{FN} = \\sum_s X_s/a_s\\) with every \\(a_s \\gt 0\\). In the simulator, an audit with no floor reports recall 0.912 when the truth is 0.608.</p>" },
  { id: "sqrtT", type: "numeric", diff: 1,
    stem: "<p>One retrain costs $8,000 (compute, labels, people and release risk). Each point of accuracy lost costs $500 a week, and accuracy falls by 0.2 points a week. What is the cost-optimal fixed retraining interval, in weeks?</p>",
    answer: 12.65, tol: 0.2, unit: "weeks",
    mistakes: { "160": "That is 2K/(cd) before the square root.", "8.94": "That drops the factor 2: √(K/(cd)) instead of √(2K/(cd)).", "80": "That is K/(cd) without the 2 and without the square root." },
    explain: "<p>\\(T^* = \\sqrt{2K/(c\\,d)} = \\sqrt{2 \\times 8{,}000 / (500 \\times 0.2)} = \\sqrt{160} \\approx 12.6\\) weeks, at \\(\\sqrt{2Kcd} = \\$1{,}265\\) a week.</p>" },
  { id: "trigger", type: "single", diff: 1,
    stem: "<p>When does retraining on a drift trigger clearly beat a fixed cadence?</p>",
    options: [
      ["When accuracy decays slowly and steadily", "Then a fixed cadence near the square-root interval is as good, and simpler to staff (the planner: $1,731 against $1,746 a week)."],
      ["When accuracy drops in sudden jumps and the audit can measure the loss precisely", "Correct. The trigger removes a jump after its lead time; a calendar waits on average half an interval. The planner's default: 20% cheaper."],
      ["When retraining is very expensive", "A high K lengthens the optimal interval for either policy; it does not favour the trigger by itself."],
      ["When the audit is very noisy", "A noisy audit makes the trigger fire on noise; it weakens the trigger."]
    ], correct: [1],
    explain: "<p>A trigger pays off for sudden changes measured well. With pure decay, the square-root rule's calendar is as good; in regulated products, retraining follows an agreed plan in any case.</p>" },
  { id: "release", type: "order", diff: 1,
    stem: "<p>Put the release steps for a new model in order.</p>",
    items: ["Offline gates on the frozen evaluation set, slices and regression suites", "Shadow mode on a copy of production traffic", "Canary against a concurrent control", "Staged rollout, each stage gated on its evidence", "All traffic, with one-command rollback kept ready"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>Each step catches problems the previous one cannot, at a higher cost: offline gates for free, shadow mode with no user risk, the canary for effects of the outputs, stages for rare problems at scale.</p>" },
  { id: "biometric", type: "single", diff: 3,
    stem: "<p>A retailer wants cameras in EU stores to count visitors per hour. Which statement is accurate at awareness level?</p>",
    options: [
      ["All camera footage of people is special-category biometric data under Article 9 GDPR", "The EDPB's video guidelines say footage becomes biometric data only when technically processed to identify a person uniquely."],
      ["Counting without identifying anyone is not processing biometric data for unique identification, but the footage is still personal data, and large-scale monitoring of public areas needs a DPIA", "Correct. Minimisation, short retention, on-device processing and blurring still apply; Article 35(3)(c) names large-scale monitoring of publicly accessible areas."],
      ["The EU AI Act prohibits any face detection in shops", "Its prohibitions target specific practices, such as scraped facial recognition databases, emotion recognition at work and school, and real-time remote identification by police; detecting a person to count them is none of these."],
      ["The GDPR does not apply if frames are deleted within 72 hours", "Retention limits reduce risk; they do not take processing out of the GDPR. The EDPB says longer than 72 hours needs more justification."]
    ], correct: [1],
    explain: "<p>Design questions to ask: will we identify people, may pixels leave the store, how long do we keep frames. Legal sign-off belongs to the company's lawyers and data protection officer.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "linesrollout", code: "S", label: "System design", diff: 3,
    prompt: "Your defect detector works on one production line. Design its deployment to 40 lines in 6 factories and the monitoring that keeps it working for the next two years.",
    model: `<p><b>Placement.</b> Inference on an edge box per line (line speed, no dependence on the network, images stay in the plant). Telemetry to the cloud: per-line histograms of image statistics and scores, flagged rates, reject rates, model release; a small image sample for audits.</p>
<p><b>Skew.</b> One preprocessing implementation inside the exported model; a parity test on golden images from every camera model; pinned library versions; the release manifest includes the export for the edge hardware and per-line thresholds.</p>
<p><b>Release.</b> Offline gates on a frozen set with every line as a slice (non-inferiority per line, negative flips, latency on the edge box). Then shadow mode on a new line or factory for a few weeks: the old process (inspectors) decides, the model's outputs are compared with theirs, and the disagreements are labelled. Then lines switch in stages, each gated on its own audit.</p>
<p><b>Monitoring.</b> Per-line monitors with a fleet aggregate; thresholds from a false-alarm budget (for example 240 monitors × 24 windows a day, one page a day). False rejects are visible (operators complain); misses ship, so a random audit of passed parts with a floor everywhere, heavier just under the threshold, sized from the recall drop that matters, per factory.</p>
<p><b>Retraining.</b> Expect jumps (new supplier, lens change, new variant): a trigger on the audit with a lead time for labelling, plus a slow calendar retrain. Every retrain is a release through the same gates.</p>`,
    must: ["Edge inference with telemetry and an audit sample, justified by line speed or network", "A staged or shadow rollout by line, gated on per-line evidence", "A random audit of passed parts to measure misses, not only inspector feedback on flags"],
    nice: ["Parity test and one preprocessing implementation", "Alert thresholds from a false-alarm budget"],
    senior: ["Points out that precision from the inspection queue can improve while recall falls, and designs the audit with a floor because new defect types sit at low scores"],
    flags: ["Monitors only accuracy on flagged parts", "Rolls out to all lines on a date without per-line evidence"],
    follow: ["A factory changes its camera model: what fires, and what do you do?", "How many audited parts per week per factory?", "The plant forbids images leaving the site: what changes?"] },
  { id: "precisionrise", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your image-moderation model's precision on the human review queue rose from 0.80 to 0.84 over two months, review workload is flat, and the trust and safety team reports more user complaints about harmful images that were not removed. What is going on, and what do you do?",
    model: `<p><b>Hypothesis.</b> A feedback loop hides falling recall. Only flagged items are reviewed, so precision is exact but misses are invisible; a new kind of harmful image (new format, new evasion, text overlay) is not flagged, which leaves the flagged set purer (precision up) while recall falls. Complaints are a small, biased sample of misses.</p>
<p><b>Check.</b> Start a random audit of unflagged items now: a floor rate everywhere plus a heavier rate just under the threshold; estimate misses with inverse-propensity weights and give recall with an interval. Read the complaint items: cluster them, check scores (are they far below the threshold?), check input monitors by client and format.</p>
<p><b>Fix.</b> Label the new mode (from the audit and complaints, tagged by source), retrain, and gate the new model on a test set that includes it. Keep the audit permanent; compute recall only from it, never from complaints.</p>
<p><b>Also rule out.</b> A threshold or class-map change shipped with a release; a client app that changed preprocessing (skew); attackers probing with near-duplicates (rate limits, abuse monitoring).</p>`,
    must: ["Explains that precision from the review queue cannot see misses", "Proposes a random audit of unflagged items with inverse-propensity weighting", "Uses the complaints to find the new failure mode, not to measure recall"],
    nice: ["Audit with a floor, not only near the threshold", "Checks for release or preprocessing changes on the date"],
    senior: ["Mentions adversarial adaptation and that new evasions sit at low scores, so the audit design and rate limits are part of the fix"],
    flags: ["Concludes the model improved because precision rose", "Lowers the threshold without measuring recall"],
    follow: ["How large an audit for ±3 points of recall?", "Which labels go into training, and which into evaluation?", "How would you notice this within a week next time?"] },
  { id: "cppskew", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You moved serving from a Python service to a C++ service for latency. A week later, the labelled audit shows recall down 4 points, mostly on photos uploaded from one phone app, and the predicted-class mix shifted for that app. Offline numbers are unchanged. Debug it.",
    model: `<p><b>First split skew from drift.</b> Run the frozen offline test set through the new C++ path. If its score drops, it is skew. Also run that app's recent images through the old Python path (if still available): a gap between paths on the same files confirms it.</p>
<p><b>Compare tensors, then bisect.</b> Dump input tensors from both paths on fixed files, including photos from that app in all orientations. Per-channel means swapped: channel order. Means fine but large pixel differences: resize or decode. Statistics equal but predictions differ on some files: geometry (EXIF orientation not applied by the new decoder, crop or letterbox policy).</p>
<p><b>Why one app.</b> That app may upload HEIC or rotated JPEGs with an orientation tag, or larger images that the C++ resize treats differently (no antialiasing when shrinking). Lesson 0.1's catalogue: an EXIF bug leaves channel statistics unchanged, which is why input monitors did not fire.</p>
<p><b>Fix and prevent.</b> Put resize and normalization inside the exported model; one decoder with orientation applied; add the app's files to the golden parity test in CI; roll back the manifest while fixing; add per-client input statistics and an orientation-dependent check to monitoring.</p>`,
    must: ["Runs the offline set through the new path to separate skew from drift", "Compares input tensors on fixed files and bisects the pipeline", "Names plausible causes tied to one client (orientation, format, resize)"],
    nice: ["Rolls back while debugging", "Adds the client's files to a parity test in CI"],
    senior: ["Explains why input statistics did not fire (geometry bugs leave them unchanged) and adds a monitor that would"],
    flags: ["Retrains on the app's images without finding the bug", "Blames drift because the offline number is unchanged"],
    follow: ["How do you make sure the next library upgrade cannot do this?", "What goes into the release manifest for the C++ service?", "The C++ path must stay: how do you keep parity with training?"] },
  { id: "canaryderive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the number of labelled images needed to detect an error-rate increase Δ over a known baseline p₀, then the number of bad predictions served before the alarm and the time to it, for a canary at share f with labelled share r. Use these to plan a rollout with at most 300 extra errors before the decision, at 10,000 images an hour, p₀ = 5% and Δ = 1 point.",
    model: `<p><b>Test.</b> Alarm when \\(\\hat p \\gt p_0 + z_{1-\\alpha}\\sqrt{p_0 q_0/n}\\). Power \\(1-\\beta\\) at \\(p_1 = p_0 + \\Delta\\) requires \\(\\sqrt{n}\\,\\Delta = z_{1-\\alpha}\\sqrt{p_0 q_0} + z_{1-\\beta}\\sqrt{p_1 q_1}\\), so \\(n = (z_{1-\\alpha}\\sqrt{p_0 q_0} + z_{1-\\beta}\\sqrt{p_1 q_1})^2/\\Delta^2\\). With 5%, 80%: \\(n = (1.645 \\times 0.2179 + 0.842 \\times 0.2385)^2 / 10^{-4} \\approx 3{,}118\\).</p>
<p><b>Harm and time.</b> Each label comes with \\(1/r\\) served predictions, so \\(n/r\\) are served before the alarm and \\(E = \\Delta n / r\\) extra errors, independent of f. Labels arrive at \\(T f r\\) per hour, so \\(t = n/(T f r)\\).</p>
<p><b>Plan.</b> \\(E \\le 300\\) needs \\(r \\ge \\Delta n / E = 0.01 \\times 3{,}118 / 300 = 10.4\\%\\) of canary traffic labelled. At \\(f = 5\\%\\): \\(t = 3{,}118/(10{,}000 \\times 0.05 \\times 0.104) = 60\\) hours. Or run shadow mode first and label 10% of shadow predictions: the same 3,118 labels in about 3 hours with no user exposed, then a small canary for effects shadow cannot see.</p>`,
    must: ["Derives n from the one-sided test and power condition", "Shows that served predictions before the alarm are n/r, independent of the canary share", "Computes the labelled share needed for a harm budget"],
    nice: ["Gives the time n/(Tfr)", "Uses shadow mode to collect labels with no exposure"],
    senior: ["Notes that repeated looks need sequential boundaries, a concurrent control roughly doubles n, and paired labelling of disagreements needs fewer labels"],
    flags: ["Claims a smaller canary means fewer bad predictions before detection", "Ignores that labels, not requests, are the bottleneck"],
    follow: ["How does n change for Δ = 0.5 points?", "What if labels arrive with a 3-day delay?", "Which proxy signals would fire before the labels?"] },
  { id: "detectors", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare PSI, the KS test, MMD or a domain classifier on embeddings, a CUSUM, and a labelled audit as production monitors for a vision model. When would you use each, and what can none of the first four tell you?",
    model: `<p><b>PSI.</b> An effect size on one binned statistic: \\(\\approx \\delta^2\\) for a Gaussian shift, independent of sample size, but with a noise floor \\((B-1)/m\\) that makes it fire on small windows (0.09 at 100 images and 10 bins). Good for dashboards on large windows; its 0.1/0.25 rule has no error rates.</p>
<p><b>KS test.</b> A significance test on one statistic; with large windows it flags any change (smallest detectable ≈ 3.4/√m SD). Useful with a false-alarm budget and modest windows.</p>
<p><b>MMD or a domain classifier.</b> Multivariate, on embeddings or a projection; a domain classifier's AUROC and its most "recent-looking" images also show what changed. More expensive; run on sampled embeddings.</p>
<p><b>CUSUM.</b> Accumulates small persistent changes; tunable trade-off where ×10 time between false alarms costs a few windows of delay; needs a reference much larger than a window.</p>
<p><b>Labelled audit.</b> The only one that measures accuracy, and the only one that sees concept shift and changes that leave inputs unchanged (geometry bugs, a new class that looks like an old one). Expensive and slow; sized from the drop to detect.</p>
<p><b>What the first four cannot tell you.</b> Whether the model got worse. They decide when to audit early; the audit decides whether to act.</p>`,
    must: ["Distinguishes an effect size (PSI) from a significance test (KS) and their behaviour with sample size", "States that only labelled audits measure accuracy", "Places CUSUM as an accumulator with a delay versus false-alarm trade-off"],
    nice: ["Gives PSI's noise floor or KS's detectable shift as formulas", "Mentions multivariate tests on embeddings"],
    senior: ["Designs thresholds from an alert budget across many monitors and slices before aggregating"],
    flags: ["Treats a drift alarm as proof of an accuracy drop", "Uses confidence alone as a drift detector"],
    follow: ["How many monitors can one on-call person handle?", "Which reference window would you use, and how often would you refresh it?", "A shift fires at 40 sites after a white-balance change: what next?"] }
];

Course.lesson({
  id: "m16-l05",
  setup() {
    if ($("#dm5Roll")) Roll.init();
    if ($("#dm5Drift")) Drift.init();
    if ($("#dm5Fb")) Fb.init();
    if ($("#dm5Rt")) Rt.init();
    Course.onTheme(() => { if ($("#dm5Roll")) Roll.render(); if ($("#dm5Drift")) Drift.render(); if ($("#dm5Fb")) Fb.render(); if ($("#dm5Rt")) Rt.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
