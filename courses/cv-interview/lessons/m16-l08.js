/* Lesson 16.8 · Senior judgment */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const f2 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const f3 = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 3, minimumFractionDigits: 3 });
const money = (n) => (n < 0 ? "−$" : "$") + comma(Math.abs(n));
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const numv = (id, def, min) => { const v = parseFloat($(id).value); return isFinite(v) && v >= (min == null ? 0 : min) ? v : def; };

/* ================= shared formulas (M1–M5) ================= */
const HOURS_MONTH = 730, DAYS_MONTH = 365 / 12;
const ENG_YEAR = 135980 / 0.70;            /* BLS median wage, software developers, May 2025 ÷ wage share 70.0% (ECEC, Sep 2026) */
const CV_TIERS = [[1000, 0], [5e6, 1.5], [Infinity, 1.0]];  /* Cloud Vision label detection, $ per 1,000 units, monthly tiers, read Dec 2026 */
const L4_PRICE = 0.7068;                  /* Google Cloud g2-standard-4 on demand, read Dec 2026 */
const PEAK = 3, UTIL = 0.7;               /* 16.1's assumptions */

function apiMonth(imgs, tiers) {
  let cost = 0, prev = 0;
  for (const [up, p] of tiers) { const n = Math.max(0, Math.min(imgs, up) - prev); cost += n * p / 1000; prev = up; if (imgs <= up) break; }
  return cost;
}
function tco(p) {
  const eng = p.eng / 12;
  let cb = p.upB * eng, cs = p.upS * eng + p.data, be = null;
  const rows = [{ m: 0, cb, cs }];
  for (let m = 1; m <= p.months; m++) {
    const perDay = p.v0 * Math.pow(1 + p.g, m - 1), imgs = perDay * DAYS_MONTH;
    let api = p.flat != null ? imgs * p.flat / 1000 : apiMonth(imgs, CV_TIERS);
    if (m >= 13) api *= 1 + p.hike;
    const gpus = Math.max(p.gmin, Math.ceil(perDay / 86400 * PEAK / (p.X * UTIL)));
    const mb = api + p.mntB * eng, ms = gpus * p.gpuPrice * HOURS_MONTH + p.mntS * eng;
    cb += mb; cs += ms;
    if (be === null && cs <= cb) be = m;
    rows.push({ m, perDay, api, gpus, mb, ms, cb, cs });
  }
  return { rows, be, upB: rows[0].cb, upS: rows[0].cs };
}
function reviewCost(p) {
  const q = p.pi * p.s + (1 - p.pi) * p.f;
  return { q, auto: (1 - p.pi) * p.f * p.cr + p.pi * (1 - p.s) * p.ce, rev: q * p.ch + p.pi * (1 - p.s * p.h) * p.ce };
}
function voi(p) {
  const ev = (x) => Math.max(0, x * p.G - (1 - x) * p.L);
  const v0 = ev(p.p), pg = p.p * p.a + (1 - p.p) * (1 - p.b);
  const pGo = p.p * p.a / pg, pNo = p.p * (1 - p.a) / (1 - pg);
  const v1 = pg * ev(pGo) + (1 - pg) * ev(pNo);
  return { v0, evpi: p.p * p.G - v0, pg, pGo, pNo, v1, evsi: v1 - v0 };
}
/* normal and t distributions */
function erf(x) {
  const t = 1 / (1 + 0.5 * Math.abs(x));
  const y = 1 - t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? y : -y;
}
const Phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
function PhiInv(a) { let lo = -12, hi = 12; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (Phi(m) < a) lo = m; else hi = m; } return (lo + hi) / 2; }
function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}
function betacf(a, b, x) {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
const tTwoSided = (t, df) => ibeta(df / 2, 0.5, df / (df + t * t));
function welch(a, b) {
  const n1 = a.length, n2 = b.length;
  const m1 = a.reduce((s, v) => s + v, 0) / n1, m2 = b.reduce((s, v) => s + v, 0) / n2;
  const v1 = a.reduce((s, v) => s + (v - m1) ** 2, 0) / (n1 - 1), v2 = b.reduce((s, v) => s + (v - m2) ** 2, 0) / (n2 - 1);
  const se = Math.sqrt(v1 / n1 + v2 / n2), t = (m2 - m1) / se;
  const df = (v1 / n1 + v2 / n2) ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1));
  return { m1, m2, t, df, p: tTwoSided(t, df) };
}
function seedsNeeded(sigma, delta) { const z = PhiInv(0.975) + PhiInv(0.8); return 2 * z * z * sigma * sigma / (delta * delta); }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(rng) { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }
function drawRuns(seed, k, mu, delta, sigma) {
  const rng = mulberry32(seed * 7919 + 17), A = [], B = [];
  for (let i = 0; i < k; i++) { A.push(mu + sigma * gauss(rng)); B.push(mu + delta + sigma * gauss(rng)); }
  return { A, B };
}
function power(k, delta, sigma, reps) {
  if (k < 2) return null;
  const rng = mulberry32(12345); let hit = 0;
  for (let r = 0; r < reps; r++) {
    const A = [], B = [];
    for (let i = 0; i < k; i++) { A.push(sigma * gauss(rng)); B.push(delta + sigma * gauss(rng)); }
    const w = welch(A, B); if (w.p < 0.05 && w.m2 > w.m1) hit++;
  }
  return hit / reps;
}
function rpnStats() {
  const set = new Set(); for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) for (let c = 1; c <= 10; c++) set.add(a * b * c);
  return set.size;
}

/* ================= W1: build against buy ================= */
const BB_PRE = [
  { v: 200000, g: 8, api: "cv", hike: 0, ub: 1, mb: 0.1, us: 4, d: 15000, ms: 0.5 },
  { v: 200000, g: 0, api: "cv", hike: 0, ub: 1, mb: 0.1, us: 4, d: 15000, ms: 0.5 },
  { v: 1000000, g: 0, api: "cv", hike: 0, ub: 1, mb: 0.1, us: 4, d: 15000, ms: 0.5 },
  { v: 200000, g: 8, api: "cv", hike: 0, ub: 1, mb: 0.1, us: 9, d: 15000, ms: 1.0 }
];
const Bb = {
  ids: ["#sj8BbV", "#sj8BbG", "#sj8BbApi", "#sj8BbFlat", "#sj8BbHike", "#sj8BbUb", "#sj8BbMb", "#sj8BbUs", "#sj8BbD", "#sj8BbMs", "#sj8BbX", "#sj8BbGp", "#sj8BbGm", "#sj8BbE"],
  init() {
    this.setPre = segInit("sj8BbPre", 0, (v) => { this.apply(v); this.render(); });
    this.ids.forEach(id => $(id).addEventListener("input", () => { this.setPre(-1); this.render(); }));
    this.apply(0); this.render();
  },
  apply(i) {
    const p = BB_PRE[i];
    $("#sj8BbV").value = p.v; $("#sj8BbG").value = p.g; $("#sj8BbApi").value = p.api; $("#sj8BbHike").value = p.hike;
    $("#sj8BbUb").value = p.ub; $("#sj8BbMb").value = p.mb; $("#sj8BbUs").value = p.us; $("#sj8BbD").value = p.d; $("#sj8BbMs").value = p.ms;
    $("#sj8BbX").value = 1031; $("#sj8BbGp").value = L4_PRICE; $("#sj8BbGm").value = 2; $("#sj8BbE").value = Math.round(ENG_YEAR);
  },
  params() {
    const flatMode = $("#sj8BbApi").value === "flat";
    $("#sj8BbFlat").closest(".ctl").hidden = !flatMode;
    return {
      v0: numv("#sj8BbV", 200000, 1), g: numv("#sj8BbG", 8) / 100, months: 36,
      flat: flatMode ? numv("#sj8BbFlat", 1) : null, hike: parseFloat($("#sj8BbHike").value) / 100,
      upB: numv("#sj8BbUb", 1), mntB: numv("#sj8BbMb", 0.1), upS: numv("#sj8BbUs", 4), data: numv("#sj8BbD", 15000), mntS: numv("#sj8BbMs", 0.5),
      X: numv("#sj8BbX", 1031, 1), gpuPrice: numv("#sj8BbGp", L4_PRICE), gmin: Math.max(1, Math.round(numv("#sj8BbGm", 2, 1))), eng: numv("#sj8BbE", ENG_YEAR)
    };
  },
  render() {
    const p = this.params();
    $("#sj8BbGo").textContent = f1(p.g * 100) + "%";
    $("#sj8BbHikeo").textContent = (p.hike > 0 ? "+" : "") + Math.round(p.hike * 100) + "%";
    const r = tco(p), last = r.rows[r.rows.length - 1], first = r.rows[1];
    this.draw(r, p);
    $("#sj8BbRes").innerHTML = resHTML([
      ["Break-even month", r.be ? "month " + r.be : "none in 36", r.be ? "owning is cheaper from then on" : "buying stays cheaper"],
      ["3-year cost: buy", money(last.cb), "upfront " + money(r.upB)],
      ["3-year cost: own", money(last.cs), "upfront " + money(r.upS)],
      ["Month 1 per month", money(first.mb) + " / " + money(first.ms), "buy / own"],
      ["Month 36 per month", money(last.mb) + " / " + money(last.ms), "buy / own"],
      ["Volume in month 36", comma(last.perDay) + "/day", last.gpus + " GPU" + (last.gpus > 1 ? "s" : "") + " needed"]
    ]);
    const upkeep = p.mntS * p.eng / 12, fleet = last.gpus * p.gpuPrice * HOURS_MONTH;
    $("#sj8BbOut").textContent = `Own model in month 36: ${money(fleet)} of GPUs and ${money(upkeep)} of upkeep a month, so people are ${f1(upkeep / Math.max(1, fleet))}× the fleet. ` +
      (r.be ? `Cumulative cost of owning falls below buying in month ${r.be}; after 3 years owning saves ${money(last.cb - last.cs)}.` : `Owning does not repay its extra upfront ${money(r.upS - r.upB)} within 36 months; buying is ${money(last.cs - last.cb)} cheaper.`);
  },
  draw(r, p) {
    const svg = $("#sj8BbSvg"); clear(svg);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot"), good = css("--good");
    const W = 400, H = 250, L = 58, R = 12, T = 14, B = 34;
    const maxY = Math.max(...r.rows.map(x => Math.max(x.cb, x.cs))) * 1.05;
    const X = (m) => L + (W - L - R) * m / 36, Y = (v) => H - B - (H - T - B) * v / maxY;
    const step = niceStep(maxY / 4);
    for (let v = 0; v <= maxY; v += step) {
      svgEl("line", { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 1 }, svg);
      txt(svg, { x: L - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5 }, shortMoney(v), `fill:${mut}`);
    }
    for (let m = 0; m <= 36; m += 6) txt(svg, { x: X(m), y: H - B + 15, "text-anchor": "middle", "font-size": 10.5 }, String(m), `fill:${mut}`);
    txt(svg, { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle", "font-size": 11 }, "month", `fill:${mut}`);
    const path = (key) => r.rows.map((x, i) => (i ? "L" : "M") + X(x.m).toFixed(1) + "," + Y(x[key]).toFixed(1)).join(" ");
    svgEl("path", { d: path("cb"), fill: "none", stroke: acc, "stroke-width": 2.2 }, svg);
    svgEl("path", { d: path("cs"), fill: "none", stroke: hot, "stroke-width": 2.2, "stroke-dasharray": "6 4" }, svg);
    const lb = r.rows[36];
    txt(svg, { x: X(36) - 4, y: Y(lb.cb) - 6, "text-anchor": "end", "font-size": 11.5 }, "buy", `fill:${acc};font-weight:600`);
    txt(svg, { x: X(36) - 4, y: Y(lb.cs) + (lb.cs > lb.cb ? -6 : 14), "text-anchor": "end", "font-size": 11.5 }, "own", `fill:${hot};font-weight:600`);
    if (r.be) {
      const x = X(r.be), y = Y(r.rows[r.be].cs);
      svgEl("line", { x1: x, x2: x, y1: T, y2: H - B, stroke: good, "stroke-width": 1.2, "stroke-dasharray": "3 3" }, svg);
      svgEl("circle", { cx: x, cy: y, r: 4, fill: good }, svg);
      txt(svg, { x: Math.min(x + 5, W - 80), y: T + 10, "font-size": 11 }, "break-even: month " + r.be, `fill:${ink}`);
    }
  }
};
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x))); const m = x / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
function shortMoney(v) { return v >= 1e6 ? "$" + f1(v / 1e6) + "M" : v >= 1e3 ? "$" + Math.round(v / 1e3) + "k" : "$" + Math.round(v); }

/* ================= W2: FMEA risk matrix ================= */
const FM_ROWS = [
  { id: "crack", mode: "Crack on a safety-critical part missed", effect: "a dangerous part reaches a customer", s: 10, o: 2, d: 3,
    mit: [["A better model (more crack images)", { o: 1 }], ["Human review of low-confidence parts", { d: 2 }], ["End-of-line dye-penetrant test on safety-critical parts", { d: 1 }]] },
  { id: "light", mode: "Good parts rejected after a lighting change", effect: "scrap and line stops", s: 3, o: 5, d: 4,
    mit: [["A better model (lighting augmentation)", { o: 3 }], ["Lighting enclosure and a daily golden-sample check", { o: 2, d: 2 }], ["Review rejected parts before scrapping", { s: 2 }]] },
  { id: "blur", mode: "Blurred images after lens fouling or focus drift", effect: "misses rise silently", s: 8, o: 4, d: 7,
    mit: [["A better model (blur augmentation)", { o: 3 }], ["Image-quality gate (sharpness, exposure) stops the line", { d: 2 }], ["Lens cleaning every shift", { o: 2 }]] },
  { id: "novel", mode: "New defect type not in the training data", effect: "defective parts pass", s: 8, o: 3, d: 8,
    mit: [["A better model (retrained on the known defects)", {}], ["Anomaly score beside the classifier, anomalies reviewed", { d: 4 }], ["Weekly random audit of 200 passed parts", { d: 5 }]] },
  { id: "thr", mode: "Old threshold kept after a model update", effect: "reject rate jumps or misses rise", s: 7, o: 3, d: 5,
    mit: [["A better model", {}], ["Model and threshold versioned together; release gate checks the operating point", { o: 1 }], ["Canary on one line with a reject-rate alarm", { d: 2 }]] },
  { id: "speed", mode: "Line speed raised; frames dropped", effect: "parts pass uninspected", s: 9, o: 3, d: 4,
    mit: [["A bigger, more accurate model", { o: 4 }], ["Fail-safe: a part without a valid frame goes to the review bin", { s: 4 }], ["p99 latency alarm with a line interlock", { d: 2 }]] }
];
const rpn = (r) => r.s * r.o * r.d;
const after = (r, m) => m < 0 ? { s: r.s, o: r.o, d: r.d } : Object.assign({ s: r.s, o: r.o, d: r.d }, FM_ROWS[r.i].mit[m][1]);
function rankKeys(list, by) {
  const key = by === 0 ? (x) => [rpn(x), x.s] : (x) => [x.s, x.o, x.d];
  const cmp = (a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i]; return 0; };
  return list.map(x => 1 + list.filter(y => by === 0 ? rpn(y) > rpn(x) : cmp(y, x) < 0).length);
}
function bestMit(r) {
  let best = -1, val = rpn(r);
  FM_ROWS[r.i].mit.forEach((_, j) => { const a = after(r, j); if (rpn(a) < val) { val = rpn(a); best = j; } });
  return best;
}
const Fm = {
  init() {
    this.by = 0; this.reset();
    segInit("sj8FmBy", 0, (v) => { this.by = v; this.render(); });
    $("#sj8FmBest").addEventListener("click", () => { this.state.forEach(r => { r.m = bestMit(r); }); this.render(); });
    $("#sj8FmReset").addEventListener("click", () => { this.reset(); this.render(); });
    this.render();
  },
  reset() { this.state = FM_ROWS.map((r, i) => ({ i, s: r.s, o: r.o, d: r.d, m: -1 })); },
  render() {
    const tab = $("#sj8FmTab"); const cur = this.state.map(r => after(r, r.m)); const ranks = rankKeys(cur, this.by);
    const opt = (v) => Array.from({ length: 10 }, (_, k) => `<option value="${k + 1}"${k + 1 === v ? " selected" : ""}>${k + 1}</option>`).join("");
    let h = `<thead><tr><th>Failure mode and effect</th><th class="num">S</th><th class="num">O</th><th class="num">D</th><th class="num">RPN</th><th>Mitigation</th><th class="num">After</th><th class="num">Rank</th></tr></thead><tbody>`;
    this.state.forEach((r, i) => {
      const a = cur[i], row = FM_ROWS[i];
      const mits = `<option value="-1"${r.m < 0 ? " selected" : ""}>None yet</option>` + row.mit.map((m, j) => `<option value="${j}"${r.m === j ? " selected" : ""}>${m[0]} (→ ${rpn(after(r, j))})</option>`).join("");
      h += `<tr><td><b>${row.mode}</b><br><span class="small muted">Effect: ${row.effect}</span></td>` +
        ["s", "o", "d"].map(k => `<td class="num"><select aria-label="${k === "s" ? "Severity" : k === "o" ? "Occurrence" : "Detection"} of: ${row.mode}" data-r="${i}" data-k="${k}">${opt(r[k])}</select></td>`).join("") +
        `<td class="num">${rpn(r)}</td><td><select class="sj8-mit" aria-label="Mitigation for: ${row.mode}" data-r="${i}" data-k="m">${mits}</select></td>` +
        `<td class="num">${r.m < 0 ? "—" : a.s + "·" + a.o + "·" + a.d + " = " + rpn(a)}</td><td class="num${ranks[i] === 1 ? " sj8-top" : ""}">${ranks[i]}</td></tr>`;
    });
    tab.innerHTML = h + "</tbody>";
    tab.querySelectorAll("select").forEach(sel => sel.addEventListener("change", () => {
      const r = this.state[+sel.dataset.r]; r[sel.dataset.k] = parseInt(sel.value, 10); this.render();
    }));
    const before = this.state.reduce((s, r) => s + rpn(r), 0), now = cur.reduce((s, r) => s + rpn(r), 0);
    const modelBest = this.state.filter(r => bestMit(r) === 0).length;
    const top = this.state[ranks.indexOf(1)];
    const tied = ranks.filter(x => x === Math.max(...ranks)).length;
    $("#sj8FmOut").textContent = `Total RPN ${before} before mitigations, ${now} with the chosen ones. Ranked first (${this.by === 0 ? "by RPN" : "severity first"}): ${FM_ROWS[top.i].mode.toLowerCase()}. ` +
      `"A better model" is the largest reduction in ${modelBest} of 6 rows at these ratings.` + (this.by === 0 && tied > 1 ? ` ${tied} rows share the last place.` : "");
  }
};

/* ================= W3: junior-model review ================= */
const RV = [
  { t: "Data: 12,400 photos of circuit boards from three factories. Each board is photographed four times, under four lighting angles. Split at random by photo: 80% training, 10% validation, 10% test.", bad: 2,
    e: "Leakage. The four photos of a board are spread over the splits, so almost every test board has other photos in training (the chance that a test photo's three siblings are all outside training is tiny). The model can recognize boards instead of defects. Kapoor and Narayanan's L3.2, non-independence between training and test. Split by board, and better by factory or by date if a new factory or a new batch is what production will see." },
  { t: "Preprocessing: photos resized to 512 × 512; mean and standard deviation for normalization computed over all 12,400 photos.", bad: 1,
    e: "Minor leakage (L1.2, preprocessing on training and test together). Real, and worth fixing by computing the statistics on the training split, but three numbers per channel rarely move a result. Mention it, do not lead with it." },
  { t: "Labels: two annotators per photo; disagreements resolved by a senior inspector; agreement κ = 0.81.", bad: 0,
    e: "Fine. Two annotators, adjudication and a reported agreement are what a careful labelling process looks like (lesson 16.2)." },
  { t: "Model A (baseline): ResNet-50 from last year's report; its 97.1% is copied from that report (old recipe, 30 epochs, data version v5).", bad: 2,
    e: "A baseline that was never run. A copied number comes from another recipe, other epochs and another data version, so the gap mixes the architecture with everything else. Retrain A with B's recipe on data v7 and evaluate both on the same test photos (lesson 4.6: recipes alone moved ResNet-50 by about 4 points)." },
  { t: "Model B: ConvNeXt-T, new augmentation recipe, 90 epochs, AdamW.", bad: 0,
    e: "Fine as a description. The problem is not B's recipe but that A did not get it." },
  { t: "We tried 40 hyperparameter settings for B and report the one with the best test accuracy.", bad: 2,
    e: "The test set was tuned on. The best of 40 noisy numbers is biased upward, by about 2.2 standard deviations of the noise if the settings were independent. Choose on the validation split, then evaluate the chosen setting once on the test set (Musgrave et al. 2020 found this flaw in most papers they re-ran)." },
  { t: "Result: B reaches 97.8% test accuracy against 97.1% for A (one training run each).", bad: 2,
    e: "No estimate of noise. On 1,240 test photos, the standard error of 97.8% is 0.42 points from test sampling alone, and seed studies put one run's spread at 0.1 to 0.23 points (Picard 2021; lesson 4.6). One run each, no interval and no paired test (16.4): the 0.7 points are not yet a result." },
  { t: "Defects appear on 2.1% of photos. Accuracy is computed over all photos.", bad: 2,
    e: "The metric does not match the product. A model that always answers \"no defect\" scores 97.9%, above both A and B. The product needs recall of defects at an agreed false-reject rate, with an interval; on about 26 defective test photos, that interval will be wide, which is a finding in itself (16.4)." },
  { t: "Latency: 14 ms per photo on the line's T4 GPU, batch 1, median of 1,000 runs after warm-up.", bad: 0,
    e: "Fine. Measured on the target hardware, at the batch size the line uses, after warm-up (lesson 5.5). A p99 would be a useful addition." },
  { t: "Code, configuration and data version are committed (commit 3f2c9e1, data v7).", bad: 0,
    e: "Fine, and a good habit: it makes the re-runs this review asks for possible." }
];
const Rv = {
  init() {
    this.flags = RV.map(() => false); this.checked = false; this.showAll = false;
    $("#sj8RvCheck").addEventListener("click", () => { this.checked = true; this.render(); });
    $("#sj8RvShow").addEventListener("click", () => { this.checked = true; this.showAll = true; this.render(); });
    $("#sj8RvReset").addEventListener("click", () => { this.flags = RV.map(() => false); this.checked = false; this.showAll = false; this.render(); });
    this.render();
  },
  score() {
    let hit = 0, miss = 0, fp = 0;
    RV.forEach((r, i) => { if (r.bad && this.flags[i]) hit++; else if (r.bad) miss++; else if (this.flags[i]) fp++; });
    return { hit, miss, fp, total: RV.filter(r => r.bad).length };
  },
  render() {
    const ol = $("#sj8RvList"); clear(ol);
    RV.forEach((r, i) => {
      const li = document.createElement("li"); li.className = "sj8-rvi";
      const b = document.createElement("button"); b.type = "button"; b.className = "btn sm sj8-flag";
      b.setAttribute("aria-pressed", String(this.flags[i])); b.textContent = this.flags[i] ? "Flagged" : "Flag";
      b.setAttribute("aria-label", (this.flags[i] ? "Unflag" : "Flag") + " line " + (i + 1));
      b.addEventListener("click", () => { this.flags[i] = !this.flags[i]; this.render(); });
      const p = document.createElement("p"); p.textContent = r.t;
      li.appendChild(b); li.appendChild(p);
      if (this.checked) {
        const right = (r.bad > 0) === this.flags[i];
        li.classList.add(right ? "sj8-ok" : "sj8-no");
        if (this.showAll || this.flags[i] || r.bad) {
          const e = document.createElement("p"); e.className = "small sj8-ex";
          e.textContent = (r.bad === 2 ? "Problem. " : r.bad === 1 ? "Minor problem. " : "No problem. ") + r.e;
          li.appendChild(e);
        }
      }
      ol.appendChild(li);
    });
    const s = this.score();
    $("#sj8RvOut").textContent = this.checked
      ? `You found ${s.hit} of ${s.total} problems, missed ${s.miss}, and flagged ${s.fp} fine line${s.fp === 1 ? "" : "s"}. Score: ${Math.max(0, s.hit - s.fp)} of ${s.total}.`
      : `${this.flags.filter(Boolean).length} line(s) flagged. Press "Check my review" when you are done.`;
  }
};

/* ================= W4: seed-variance check ================= */
const SD_PRE = [0.20, 0.23, 0.10];
const MU_A = 90.70;
const Sd = {
  init() {
    this.draw = 1;
    this.setPre = segInit("sj8SdPre", 0, (v) => { if (v < 3) $("#sj8SdS").value = SD_PRE[v].toFixed(2); this.render(); });
    $("#sj8SdS").addEventListener("input", () => { this.setPre(3); this.render(); });
    ["#sj8SdD", "#sj8SdK"].forEach(id => $(id).addEventListener("input", () => this.render()));
    $("#sj8SdNew").addEventListener("click", () => { this.draw++; this.render(); });
    this.render();
  },
  render() {
    const sigma = numv("#sj8SdS", 0.2, 0.01), delta = parseFloat($("#sj8SdD").value), k = parseInt($("#sj8SdK").value, 10);
    $("#sj8SdDo").textContent = f2(delta); $("#sj8SdKo").textContent = String(k);
    const runs = drawRuns(this.draw, k, MU_A, delta, sigma);
    this.plot(runs, sigma);
    const se = sigma * Math.sqrt(2 / k), pw = power(k, delta, sigma, 4000), pOne = Phi(delta / (sigma * Math.SQRT2));
    const need = delta > 0 ? Math.ceil(seedsNeeded(sigma, delta)) : Infinity;
    const mA = runs.A.reduce((s, v) => s + v, 0) / k, mB = runs.B.reduce((s, v) => s + v, 0) / k;
    let pTxt = "needs 2 seeds", w = null;
    if (k >= 2) { w = welch(runs.A, runs.B); pTxt = w.p < 0.0001 ? "&lt; 0.0001" : f3(w.p); }
    $("#sj8SdRes").innerHTML = resHTML([
      ["Observed difference", (mB - mA >= 0 ? "+" : "−") + f2(Math.abs(mB - mA)), "draw " + this.draw + "; true gain " + f2(delta)],
      ["SE of the difference", f3(se), "σ·√(2/k)"],
      ["Welch t-test p", pTxt, k >= 2 ? "this draw, two-sided" : "one run each: no spread"],
      ["Power at 5%", pw == null ? "—" : Math.round(pw * 100) + "%", "4,000 simulated repeats"],
      ["Seeds needed (80%)", isFinite(need) ? String(need) + " per model" : "—", "M4, normal formula"],
      ["One run of B beats A", Math.round(pOne * 1000) / 10 + "%", pOne >= 0.75 ? "meets γ = 0.75" : "below γ = 0.75"]
    ]);
    const wrong = Phi(-delta / se);
    $("#sj8SdOut").textContent = `With ${k} seed${k > 1 ? "s" : ""} per model, the observed difference has a ${f1(wrong * 100)}% chance of pointing the wrong way. ` +
      (pOne >= 0.75 ? "The gain is at least about one seed standard deviation, so it would also pass Bouthillier et al.'s size criterion once enough runs confirm it." : "Even with many seeds, a gain this small relative to the seed spread fails Bouthillier et al.'s size criterion: one run of B often loses to one run of A.");
  },
  plot(runs, sigma) {
    const svg = $("#sj8SdSvg"); clear(svg);
    const ink = css("--ink"), mut = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const all = runs.A.concat(runs.B), lo = Math.min(...all, MU_A - 3 * sigma), hi = Math.max(...all, MU_A + 3 * sigma + 0.3);
    const L = 40, R = 14, W = 400; const X = (v) => L + (W - L - R) * (v - lo) / (hi - lo);
    const rows = [["A", runs.A, 55, acc], ["B", runs.B, 115, hot]];
    const step = niceStep((hi - lo) / 5);
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      svgEl("line", { x1: X(v), x2: X(v), y1: 20, y2: 140, stroke: line, "stroke-width": 1 }, svg);
      txt(svg, { x: X(v), y: 156, "text-anchor": "middle", "font-size": 10.5 }, f1(v), `fill:${mut}`);
    }
    txt(svg, { x: W - R, y: 168, "text-anchor": "end", "font-size": 10.5 }, "accuracy (%)", `fill:${mut}`);
    rows.forEach(([name, xs, y, col]) => {
      txt(svg, { x: 8, y: y + 4, "font-size": 13 }, name, `fill:${ink};font-weight:600`);
      xs.forEach((v, i) => svgEl("circle", { cx: X(v), cy: y + ((i % 3) - 1) * 7, r: 4.2, fill: col, "fill-opacity": 0.8 }, svg));
      const m = xs.reduce((s, v) => s + v, 0) / xs.length;
      svgEl("line", { x1: X(m), x2: X(m), y1: y - 18, y2: y + 18, stroke: ink, "stroke-width": 2 }, svg);
    });
    txt(svg, { x: L, y: 14, "font-size": 10.5 }, "dots: one training run each; bar: mean", `fill:${mut}`);
  }
};

/* ================= practice data ================= */
const CARDS = [
  ["What goes into the total cost of ownership of a self-hosted vision model?", "Upfront: engineering time, data and labels. Monthly: the fleet (GPUs × price × hours) and upkeep: retraining, monitoring, on-call, audits, updates. At moderate volume the people dominate; GPUs are often a rounding error."],
  ["Break-even month with constant monthly costs?", "T* = (U_own − U_buy) ÷ (m_buy − m_own), if owning is cheaper per month. With growing volume, sum month by month: the API bill grows, the fleet stays near its minimum."],
  ["Why does volume growth decide build against buy?", "The API bill grows with volume while self-hosting is nearly flat until the minimum fleet fills. In the lesson's example, 8% growth a month moves break-even from never (flat volume) to month 13."],
  ["How do you price lock-in?", "Price the exit (re-integration, re-evaluation, threshold re-tuning, a shadow period) and the shocks (a price rise, a deprecated model version) and see whether the decision flips. Lower it cheaply: log every image and answer, wrap the vendor behind your interface."],
  ["The three FMEA ratings and the RPN?", "Severity of the effect, occurrence of the cause, detection by current controls (1 to 10; 10 = undetectable). RPN = S × O × D, 1 to 1,000, only 120 distinct values."],
  ["Why does the RPN mislead?", "It multiplies ordinal ranks: equal products hide unequal risks (10·2·3 = 3·5·4 = 60), an order-preserving relabelling changes the ranking, sensitivity depends on where you start. IEC 60812 (2018) adds a criticality matrix; AIAG–VDA (2019) replaced the RPN with Action Priority, severity first."],
  ["Mitigations that are not a better model?", "Detection: quality gates, golden samples, random audits, alarms. Abstention and human review. Severity: fail-safe defaults, a physical second test, suggest instead of decide. Causes outside the model: lighting, cleaning, a release process for model plus threshold."],
  ["What is a kill criterion, and why write it first?", "The result at a decision gate that stops or re-scopes the project, agreed before the stage starts. Afterwards sunk costs and moving goalposts bias everyone; a pre-agreed rule makes stopping a success."],
  ["When is a pilot worth nothing?", "When every possible result leads to the same decision. Value of sample information = expected value deciding after the pilot − expected value deciding now; it is zero if you would build after a 'no' anyway."],
  ["The five review checks, in order?", "Leakage between splits (groups, duplicates, time, preprocessing on all data); a test set tuned on; noise (seeds, test size, intervals); a metric that does not match the product; a baseline that was never re-run with the same recipe and data."],
  ["Seeds needed to detect a gain Δ?", "k = 2(z₀.₉₇₅ + z₀.₈)² σ² / Δ² ≈ 15.7 σ²/Δ² per model for 80% power at 5%. σ = 0.2, Δ = 0.3: 7 seeds. Halving Δ quadruples k."],
  ["Bouthillier et al.'s recommendations?", "Randomize as many sources of variance as possible (data splits too, the largest source); call B better only if one run of B beats one run of A with probability ≥ γ = 0.75, i.e. a gain of about one seed standard deviation; at least 29 trainings for that test."],
  ["Facts, assumptions, preferences under pushback?", "Facts are settled by checking, assumptions by showing the sensitivity, preferences by saying who decides. Say in advance what evidence would change your mind, and update out loud when it comes."]
];
const QS = [
  { id: "rpndef", type: "single", diff: 1,
    stem: "<p>In a traditional FMEA, what does the risk priority number multiply?</p>",
    options: [
      ["Severity of the effect × occurrence of the cause × detection by current controls, each rated 1 to 10", "Correct. RPN = S × O × D, from 1 to 1,000. A high detection rating means the failure is hard to detect."],
      ["Probability of failure × cost of failure", "That is an expected cost, a quantity with units. The RPN multiplies three ordinal ratings, which is exactly its weakness (M5)."],
      ["Severity × occurrence only", "That is a two-axis risk matrix. FMEA adds detection, which matters most for silent ML failures."],
      ["Precision × recall × prevalence", "These are model metrics, not FMEA ratings."]
    ], correct: [0], explain: "<p>The three ratings are judgments on ordinal scales. Lesson section \"Risk and failure modes\" and M5 explain why their product should not be used alone to rank risks.</p>" },
  { id: "breakeven", type: "numeric", diff: 2,
    stem: "<p>Owning a model costs $70,000 upfront and $6,000 a month. Buying costs $10,000 upfront and $8,500 a month. Costs are constant. In which month does owning break even (the first month whose cumulative cost of owning is at most that of buying)?</p>",
    answer: 24, tol: 0, unit: "month",
    mistakes: { "10": "That divides the upfront difference by owning's monthly cost. Divide by the monthly saving, $2,500.", "8": "That divides $70,000 by $8,500. Use the difference in upfront costs, $60,000.", "28": "That divides owning's full upfront cost by the saving. Subtract buying's upfront cost first." },
    explain: "<p>T* = (70,000 − 10,000) ÷ (8,500 − 6,000) = 60,000 ÷ 2,500 = 24. After 24 months both have cost $214,000; from month 25 owning is cheaper.</p>" },
  { id: "leaktypes", type: "multi", diff: 2,
    stem: "<p>Which of these are leakage between training and test data, in the sense of Kapoor and Narayanan's taxonomy? Select all that apply.</p>",
    options: [
      ["Frames of the same video are split at random between training and test", "Correct. Non-independence between training and test samples (L3.2): neighbouring frames are near-duplicates."],
      ["Normalization statistics are computed on the whole dataset before the split", "Correct. Preprocessing on training and test together (L1.2). Usually minor, but real."],
      ["A model trained on 2024 photos is tested on photos from 2023 to predict 2025 performance", "Correct. Temporal leakage (L3.1): the test set is from the wrong time, here before the training data."],
      ["The test set is labelled by two annotators with adjudication", "Not leakage. That is good labelling practice."],
      ["The model uses 512-pixel inputs while production uses 640", "A mismatch between evaluation and production, but not leakage of test information into training."]
    ], correct: [0, 1, 2], explain: "<p>Kapoor and Narayanan (2023) list eight types in three groups: no clean separation of training and test (no test set, preprocessing or feature selection on both, duplicates), illegitimate features, and a test set not drawn from the distribution of interest (temporal leakage, non-independence, sampling bias).</p>" },
  { id: "prev", type: "single", diff: 1,
    stem: "<p>A report says: \"Defects are on 2.1% of images. Model B reaches 97.8% accuracy against 97.1% for A.\" What is the first thing to point out?</p>",
    options: [
      ["A model that always predicts \"no defect\" scores 97.9%, so accuracy says nothing useful here; report recall at an agreed false-reject rate", "Correct. Both models are below the trivial baseline on this metric. The product cares about defects caught and good parts rejected."],
      ["B is 0.7 points better, so ship B", "The comparison is on a metric that a constant prediction beats. It cannot justify shipping."],
      ["Use a larger test set", "A larger test set would narrow the interval, but on the wrong metric."],
      ["Train B for more epochs", "Nothing in the report suggests under-training; the problem is the metric."]
    ], correct: [0], explain: "<p>With prevalence π, the all-negative classifier has accuracy 1 − π = 97.9%. Lesson 16.4 turns model metrics into product metrics; on a rare class, recall at a fixed false-positive rate, with an interval, is the minimum.</p>" },
  { id: "seedsk", type: "numeric", diff: 3,
    stem: "<p>Seed standard deviation σ = 0.25 points. How many seeds per model do you need to detect a true gain of 0.25 points with 80% power in a two-sided test at the 5% level (normal approximation, round up)?</p>",
    answer: 16, tol: 0, unit: "seeds per model",
    mistakes: { "8": "That forgets the factor 2 from comparing two means, each with its own noise.", "4": "That uses only z = 1.96 without the power term and without the factor 2.", "1": "That is σ²/Δ² alone. Multiply by 2(1.960 + 0.842)² = 15.7." },
    explain: "<p>k = 2 × (1.960 + 0.842)² × 0.25² ÷ 0.25² = 2 × 7.85 = 15.7, so 16 seeds per model. With so few runs, the t distribution's heavier tails suggest one or two more.</p>" },
  { id: "pilot", type: "single", diff: 2,
    stem: "<p>Your prior chance that a project works is 70%. If it works you gain $900k, if not you lose $400k. A cheap pilot says \"go\" for 80% of projects that work and for 30% of those that do not. Should you pay for the pilot?</p>",
    options: [
      ["No: even after a \"no\" the chance of success is 40%, building is still worth +$120k, so the pilot cannot change the decision", "Correct. P(no) = 0.7 × 0.2 + 0.3 × 0.7 = 0.35; P(works | no) = 0.14 / 0.35 = 0.40; 0.4 × 900 − 0.6 × 400 = 120 > 0. You build either way, so the value of the pilot is zero."],
      ["Yes: any information reduces risk", "Information has value only if it can change what you do. Here it cannot."],
      ["Yes: the expected value of perfect information is $120k, so any pilot under $120k pays", "EVPI (here 0.3 × 400 = $120k) bounds what information could be worth, but this imperfect pilot is worth $0 because both results lead to building."],
      ["No: the project has negative expected value", "It has positive expected value: 0.7 × 900 − 0.3 × 400 = $510k."]
    ], correct: [0], explain: "<p>M3: EVSI = V₁ − V₀, and it is zero whenever every pilot result leads to the same action. With a 40% prior instead, the pilot is worth $96k.</p>" },
  { id: "stages", type: "order", diff: 2,
    stem: "<p>Put the stages of a staged roadmap for a new vision product in order.</p>",
    items: ["Frame: the decision, error costs, metric and launch gate; a small production evaluation set", "Baseline: an API, zero-shot model or frozen backbone scored on that set", "Pilot: a fine-tuned model in shadow mode on one site, with monitoring", "Rollout: canary and staged rollout, audits, the data loop", "Scale: more sites, the data engine, cost reduction"],
    start: [2, 0, 4, 1, 3],
    explain: "<p>Each stage ends in a gate with a go criterion and a kill criterion written before it starts. The evaluation set comes first because every later gate is measured on it.</p>" },
  { id: "tie60", type: "single", diff: 3,
    stem: "<p>Two failure modes both have RPN 60: (S 10, O 2, D 3) a cracked safety-critical part reaches a customer; (S 3, O 5, D 4) good parts are scrapped after a lighting change. Budget allows one mitigation this month. Which and why?</p>",
    options: [
      ["The crack: severity 10 is a priority whatever the product, and severity-first methods (criticality matrices, Action Priority) rank it first", "Correct. Equal RPNs hide very different risks; any mode that can hurt someone outranks one that costs scrap."],
      ["Either: equal RPNs mean equal risk", "That is exactly the RPN's flaw. The ratings are ordinal and the product discards the information that matters most."],
      ["The lighting one: it happens more often (O 5)", "Frequency matters among comparable severities. A rare but dangerous escape outranks frequent scrap."],
      ["Neither: retrain the model, which helps both", "A better model is rarely the best mitigation for either mode (the risk matrix): an end-of-line test or a lighting enclosure moves them more."]
    ], correct: [0], explain: "<p>M5: 24 combinations give RPN 60. IEC 60812 (2018) adds a criticality matrix, and the AIAG–VDA handbook (2019) replaced the RPN with Action Priority, which weighs severity first.</p>" },
  { id: "codesplit", type: "code", diff: 2,
    stem: "<p>What is the main problem with this split for a model that will be used on new patients?</p><pre><code>slices = load_ct_slices()        # 200 patients, ~300 slices each\nX = [s.pixels for s in slices]\ny = [s.label for s in slices]\nX_tr, X_te, y_tr, y_te = train_test_split(\n    X, y, test_size=0.2, random_state=0)</code></pre>",
    options: [
      ["Slices of the same patient land in both training and test, so the test score measures memory of patients; split by patient instead", "Correct. Neighbouring slices are nearly identical. Use a group split (for example GroupShuffleSplit with patient ids)."],
      ["random_state=0 makes the result not reproducible", "A fixed random state makes it reproducible. The problem is what is split, not how randomly."],
      ["test_size=0.2 is too small", "20% of 60,000 slices is plenty of slices; the problem is that they are not independent of training."],
      ["The labels should be one-hot encoded first", "Encoding has nothing to do with leakage."]
    ], correct: [0], explain: "<p>Kapoor and Narayanan's L3.2. The unit that is new in production (the patient) must be the unit of the split (lessons 16.2, 16.4).</p>" },
  { id: "notmodel", type: "multi", diff: 1,
    stem: "<p>Which of these lower the risk of a vision system without changing the model? Select all that apply.</p>",
    options: [
      ["An image-quality gate that stops the line when frames are blurred", "Correct. It raises detection of a failure the model cannot see."],
      ["Sending low-confidence items to a human reviewer", "Correct. Abstention plus review catches errors near the threshold, at a computable cost (M2)."],
      ["A fail-safe default: an item without a valid frame goes to the review bin", "Correct. It lowers the severity of a dropped frame."],
      ["Retraining with twice the data", "That changes the model. It can help, but slowly, and not for failures outside its training data."]
    ], correct: [0, 1, 2], explain: "<p>Detection, severity and causes in the environment are usually faster levers than model quality (the risk matrix and M2).</p>" },
  { id: "gamma", type: "single", diff: 3,
    stem: "<p>Bouthillier et al. propose calling B better only if a single run of B beats a single run of A with probability at least γ = 0.75. With seed standard deviation σ and normal noise, what gain does that require?</p>",
    options: [
      ["About 0.95 σ, since Φ(Δ/(σ√2)) ≥ 0.75 gives Δ ≥ √2 × 0.674 σ", "Correct. The criterion asks for a gain of roughly one seed standard deviation, regardless of how many runs you have."],
      ["About 0.67 σ", "That forgets that the difference of two runs has standard deviation σ√2."],
      ["About 1.96 σ", "That is a significance threshold for one run, not the γ criterion."],
      ["Any gain, given enough runs", "That describes significance. The γ criterion is about size: with many runs a tiny gain becomes significant but still fails γ."]
    ], correct: [0], explain: "<p>M4. With σ = 0.2, a 0.1-point gain gives Φ(0.354) = 0.64, below 0.75, even when 63 seeds make it significant.</p>" },
  { id: "semean", type: "numeric", diff: 1,
    stem: "<p>A model's accuracy has a seed standard deviation of 0.2 points. What is the standard error of the mean over 4 seeds, in points?</p>",
    answer: 0.1, tol: 0.001, unit: "points",
    mistakes: { "0.05": "That divides by 4. Divide by √4 = 2.", "0.2": "That is the spread of a single run, not of the mean.", "0.141": "That is the standard error of the difference of two 4-seed means, σ√(2/k). The mean alone has σ/√k." },
    explain: "<p>σ/√k = 0.2/2 = 0.1. The difference of two such means has 0.2 × √(2/4) = 0.141.</p>" },
  { id: "explain", type: "single", diff: 1,
    stem: "<p>A plant manager asks how good the new inspection model is. Which answer follows this lesson's advice?</p>",
    options: [
      ["\"Of every 1,000 defective parts it catches between 970 and 990 on our test; on this line, which sees about 100 defective parts a day, that leaves about 1 to 3 missed a day, and we audit 200 parts a week to check it holds.\"", "Correct. A range, in counts, in the listener's units, with what would change it."],
      ["\"Recall is 98.1% with p = 0.02.\"", "A point estimate and a p-value: precise-sounding and hard to act on."],
      ["\"It is very likely to be better than the old one.\"", "\"Very likely\" means different things to different people, as Kent's 1951 story shows. Add the number."],
      ["\"mAP went from 0.71 to 0.74.\"", "A model metric the manager cannot translate into parts or costs."]
    ], correct: [0], explain: "<p>Natural frequencies (Gigerenzer and Hoffrage 1995), ranges instead of points, the product's units and the condition under which the estimate holds.</p>" },
  { id: "emotion", type: "single", diff: 3,
    stem: "<p>An EU client asks for a feature that infers employees' emotions from office webcams to measure engagement. What is the senior response?</p>",
    options: [
      ["Decline the feature, explain that emotion recognition in workplaces is a prohibited practice in the EU since February 2025 (with medical and safety exceptions), and offer tools that measure what managers want, such as anonymous aggregate surveys", "Correct. Name the concrete risk with its source, say who decides, and meet the goal another way (lesson 16.5 for the legal text)."],
      ["Build it, since the client accepts the legal risk", "A prohibited practice is not a risk the client can accept on your company's behalf, and you would be building it."],
      ["Build it with a 'beta' label and opt-in", "Opt-in does not remove the prohibition in workplaces, and the inference is weakly grounded anyway."],
      ["Refuse without explanation", "Saying no without the reason or an alternative leaves the client's need unmet and the decision unexplained."]
    ], correct: [0], explain: "<p>Lesson 16.5 lists the AI Act's prohibited practices that concern vision, with dates. Not legal advice: involve the legal team, but do not build first and ask later.</p>" }
];
const OES = [
  { id: "roadmapdamage", code: "S", label: "System design", diff: 3,
    prompt: "An insurer wants a system that reads photos of car damage and approves small claims automatically. Plan the project: stages, gates, kill criteria, the main failure modes and how you would mitigate them.",
    model: `<p><b>Frame (2 weeks).</b> The decision is approve, refer or reject; an error costs a wrongly paid claim (money, fraud) or a delayed honest one (customer). Agree the metric (share auto-approved at an agreed wrong-payment rate) and the launch gate with the claims team; label 500 recent claims carefully, split by month.</p>
<p><b>Baseline (3 weeks).</b> A vision–language API or frozen features with a linear head, scored on that set with intervals. Kill if the zero-shot floor is far below the gate and 2,000 labels do not lift it.</p>
<p><b>Pilot (6 weeks).</b> Fine-tuned model in shadow mode in one region; adjusters see nothing. Gate: auto-approval share and wrong-payment rate on live claims meet the targets; kill or re-scope if adjusters' decisions and the model disagree on the cases that matter most.</p>
<p><b>Failure modes.</b> Edited or reused photos (fraud): severity high, detection low; mitigation: image provenance checks, duplicate search across claims, a value cap for auto-approval. Unseen vehicle types or lighting: anomaly score, refer. Threshold drift after a model update: version model and threshold together, canary by region. Mitigations are mostly around the model: caps, referral, random audits of approved claims.</p>
<p><b>Rollout.</b> Canary in one region with a random audit of auto-approved claims, staged expansion, retraining from referred cases.</p>`,
    must: ["Stages with an explicit go and kill criterion each, written before the stage", "Frames the decision as approve, refer or reject with the cost of each error", "Names fraud with edited or reused photos and mitigates it outside the model"],
    nice: ["Shadow mode before any automatic decision", "A value cap and a random audit of approved claims"],
    senior: ["Uses the value of information to decide whether the pilot is worth it, or says when they would skip it"],
    flags: ["Plans only the model architecture", "No stopping rule", "Lets the model reject claims without human review"],
    follow: ["The pilot's agreement with adjusters is 85%: go or stop?", "How would you size the audit of approved claims?", "The vendor API you used for the baseline raises its price by 40%: what changes?"] },
  { id: "juniorgain", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A junior engineer reports that a new augmentation raises your shelf-detection model from 0.712 to 0.719 mAP. They trained each model once, chose the best epoch by test mAP, and the test set is 800 images from the same 20 stores as training. What do you check, and what do you ask them to do?",
    model: `<p><b>Leakage.</b> Same 20 stores in training and test: the test set shares shelves, fixtures and lighting with training. Ask for a split by store (or by date) so the test measures new stores.</p>
<p><b>Test-set tuning.</b> The best epoch chosen by test mAP biases both numbers upward. Choose epochs on a validation split.</p>
<p><b>Noise.</b> One run each; seed spreads of 0.1 to 0.2 points are typical on large benchmarks and larger on 800 images. Ask for 3–5 seeds per model, the spread, and a paired bootstrap of the mAP difference over images (16.4).</p>
<p><b>Metric.</b> mAP averages thresholds the product does not use; report recall of empty-shelf spots at the deployed threshold and false alerts per store per day.</p>
<p><b>Baseline.</b> Both models share the recipe here, which is good; confirm the data version is the same.</p>
<p><b>How to say it.</b> As questions with reasons, and a plan the junior can run in two days; most of the value is that next time they run these checks themselves.</p>`,
    must: ["Points out the store overlap and asks for a split by store or time", "Points out epoch selection on the test set", "Asks for several seeds and an interval or paired test before believing 0.007 mAP"],
    nice: ["Asks for the product metric at the deployed threshold", "Uses a paired bootstrap for mAP"],
    senior: ["Frames the review as teaching: questions with reasons and a concrete re-run plan"],
    flags: ["Accepts the gain because it is positive", "Dismisses the work without saying what would convince them"],
    follow: ["After re-running, the gain is 0.004 ± 0.006: what do you tell the team?", "How many seeds would show a 0.004 gain with σ = 0.003?", "The junior disagrees with the store split: how do you settle it?"] },
  { id: "buybuild", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Your product tags 300,000 user photos a day with a hosted vision API. A manager proposes moving to a fine-tuned open model on your own GPUs to save money. Compare the options and say what you would recommend and on what evidence.",
    model: `<p><b>Costs.</b> At Cloud Vision's label-detection tiers ($1.50 per 1,000 up to 5 million a month, $1.00 above), 300,000 a day is about 9.1 million images a month, roughly $11,600 a month, plus a tenth of an engineer to look after the integration: about $13,200. Self-hosting: two GPUs for redundancy at about $0.71 an hour, about $1,030 a month, plus upkeep: half an engineer at a fully paid ~$194,000 a year is about $8,100, so about $9,100 a month. Upfront: four engineer-months and $15,000 of labels, about $79,800, against about $16,200 to integrate the API.</p>
<p><b>Break-even.</b> The monthly saving is about $4,100, so the $63,600 upfront difference pays back in month 16 with flat volume (the lesson's calculator with these inputs); sooner if volume grows. Run it with the real volume history and your own upkeep estimate, which is the most uncertain number.</p>
<p><b>Beyond cost.</b> Accuracy on our own frozen evaluation set (do not assume equal); latency; data terms and privacy; the vendor's price and version changes (lock-in); whether the team can maintain a model (on-call, retraining).</p>
<p><b>Recommendation.</b> Benchmark both on our evaluation set first. If the open model is at least as accurate and volume is growing, move; keep logging images and API answers in any case, which gives labels and lowers the exit cost.</p>`,
    must: ["Counts people time, not only GPUs", "Computes or estimates the break-even month", "Requires an accuracy comparison on the team's own evaluation set"],
    nice: ["Discusses lock-in and price changes", "Considers growth"],
    senior: ["Proposes logging API outputs now to make either path cheaper later"],
    flags: ["Compares API price with GPU price only", "Assumes the two options are equally accurate"],
    follow: ["Volume will triple next year: what changes?", "The vendor deprecates the model version you tuned thresholds on: what do you do?", "Legal says user photos cannot leave the EU: what changes?"] },
  { id: "seedmath", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the number of seeds per model needed to detect a gain Δ with power 1 − β at level α, given seed standard deviation σ. Apply it to σ = 0.2, Δ = 0.3, and explain why Bouthillier et al.'s γ = 0.75 criterion is a different kind of requirement.",
    model: `<p>The mean of k runs has standard error σ/√k; the difference of two such means has SE = σ√(2/k). A two-sided test at level α detects a true gain Δ with power 1 − β when Δ = (z₁₋α/₂ + z₁₋β)·SE, so k = 2(z₁₋α/₂ + z₁₋β)²σ²/Δ².</p>
<p>With α = 0.05 and 80% power, (1.960 + 0.842)² = 7.85, k = 15.7σ²/Δ² = 15.7 × 0.04/0.09 = 6.98, so 7 seeds per model (one or two more for the t distribution).</p>
<p>γ = 0.75 asks that one run of B beat one run of A with probability 0.75: Φ(Δ/(σ√2)) ≥ 0.75, Δ ≥ 0.954σ. That is a size criterion, independent of k: with enough runs any gain becomes significant, but a gain below about one seed standard deviation still fails γ.</p>`,
    must: ["SE of a difference of means σ√(2/k)", "k = 2(z₁₋α/₂ + z₁₋β)²σ²/Δ² with correct numbers (7)", "Distinguishes significance from the γ size criterion"],
    nice: ["Mentions the t distribution for small k", "Notes that test-set sampling noise does not shrink with seeds"],
    senior: ["Says which sources of variance to randomize (data splits too) and why a paired comparison on the same images helps"],
    flags: ["Uses σ/√k for the difference", "Treats p < 0.05 as proof the gain matters"],
    follow: ["How does the answer change with σ = 0.1?", "Seeds cost a GPU-day each: when is the gain not worth confirming?", "How would you include test-set noise in the comparison?"] },
  { id: "pushbackl", code: "L", label: "Leadership and judgment", diff: 3,
    prompt: "In a design round you proposed splitting a medical dataset by patient. The interviewer says: \"That throws away data and a random split is standard; our last team got 4 points higher with a random split. Change it.\" How do you respond?",
    model: `<p><b>Separate the claims.</b> Fact: the random split scored 4 points higher. Assumption: that score predicts performance on new patients. Preference: "standard practice".</p>
<p><b>Explain the reason with the mechanism.</b> Slices of one patient are near-duplicates; a random split puts them on both sides, so the test measures memory of patients. The 4 points are likely the size of that leakage, which is a finding, not a gain (Kapoor and Narayanan's non-independence).</p>
<p><b>Offer the test that settles it.</b> "We can run both splits on the same data and also score both models on patients from a later month; whichever predicts that score is the one to trust."</p>
<p><b>Say what would change your mind.</b> "If the slices were independent samples (different patients per slice), I would accept the random split." And no data is thrown away: every patient is used, in exactly one split; grouped cross-validation uses all of them for testing in turn.</p>
<p><b>Hold the decision politely if no new evidence comes.</b> Restate once, then move on: "I'd keep the patient split for the launch gate; happy to report both."</p>`,
    must: ["Separates the fact (4 points) from the assumption (it predicts new patients)", "Explains leakage between slices of the same patient", "Offers a concrete test that would settle the disagreement"],
    nice: ["States what evidence would change their mind", "Notes grouped cross-validation uses all data"],
    senior: ["Stays calm and holds the decision without new evidence, without becoming adversarial"],
    flags: ["Gives in immediately", "Argues from authority (\"everyone knows\") without the mechanism", "Becomes defensive or dismissive"],
    follow: ["The interviewer then says the patients are all from one hospital: does anything change?", "How would you explain the 4-point drop to a clinical lead?", "When would a random split be acceptable in medical imaging?"] }
];

Course.lesson({
  id: "m16-l08",
  setup() {
    if ($("#sj8Bb")) Bb.init();
    if ($("#sj8Fm")) Fm.init();
    if ($("#sj8Rv")) Rv.init();
    if ($("#sj8Sd")) Sd.init();
    Course.onTheme(() => { if ($("#sj8Bb")) Bb.render(); if ($("#sj8Sd")) Sd.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});

})();
