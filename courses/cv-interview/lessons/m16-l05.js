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
      ["Best fixed interval", best.T + " weeks", money(best.v) + " per week, " + f1(best.y) + " retrains a year"],
      ["Drift trigger", money(trig.perWeek) + " per week", f1(trig.perYear) + " retrains a year (L = " + p.L + ", w = " + p.w + ")"]]);
  }
};

/* CARDS-QS-OES */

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
