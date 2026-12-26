/* Lesson 8.6 · Person and vehicle re-identification */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const pct = (v, d = 0) => (100 * v).toFixed(d) + "%";
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { return () => { let s = -6; for (let i = 0; i < 12; i++) s += u(); return s; }; }
const meanOf = a => a.reduce((x, y) => x + y, 0) / a.length;

/* ================= CMC, AP and INP on one ranked list ================= */
const Cm = (function () {
  const L = 12, NAME = ["other", "match", "same cam"], PRE = [{ 1: 1, 7: 1, 11: 1 }, { 2: 1, 3: 1, 4: 1 }, { 1: 2, 2: 2, 3: 2, 5: 1, 8: 1, 11: 1 }];
  let st = {}, preset = 0, setPreset;
  function metrics(ranks, miss) {
    const G = ranks.length + miss; if (!G) return null;
    let ap = 0, tr = 0; ranks.forEach((r, i) => { ap += (i + 1) / r; tr += ((r > 1 ? i / (r - 1) : 1) + (i + 1) / r) / 2; });
    return { G, ap: ap / G, tr: tr / G, first: ranks.length ? ranks[0] : Infinity, inp: miss || !ranks.length ? 0 : G / ranks[ranks.length - 1] };
  }
  function calc() {
    const miss = +$("#s86CmMiss").value, count = $("#s86CmAll").checked, list = [];
    for (let k = 1; k <= L; k++) { const s = st[k] || 0; if (s === 2 && !count) continue; list.push({ k, hit: s > 0 }); }
    const ranks = []; list.forEach((r, i) => { if (r.hit) ranks.push(i + 1); });
    return { miss, count, list, ranks, M: metrics(ranks, miss) };
  }
  function render() {
    const o = calc(), { M, list, ranks, miss } = o; $("#s86CmMissO").textContent = miss;
    $$("#s86CmRow button").forEach((b, i) => { const s = st[i + 1] || 0; b.className = "s86-rk" + (s === 1 ? " hit" : s === 2 ? " junk" : ""); b.querySelector("span").textContent = NAME[s]; b.setAttribute("aria-label", `Position ${i + 1}: ${["another person", "correct match from another camera", "same person, same camera"][s]}. Press to change.`); });
    const svg = $("#s86CmSvg"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), X0 = 30, W = 25.5, Y0 = 26, Y1 = 142, sy = v => Y1 - (Y1 - Y0) * v, cx = k => X0 + (k - 0.5) * W;
    txt(svg, { x: 4, y: 12, "font-size": 11.5, fill: mu }, "precision after each scored rank; dots enter AP");
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: X0, x2: X0 + L * W, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "0" }, svg); txt(svg, { x: X0 - 4, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v.toFixed(1)); });
    let d = "", c = 0; const dots = [];
    list.forEach((r, i) => { if (r.hit) c++; const p = c / (i + 1); d += (i ? "L" : "M") + cx(i + 1).toFixed(1) + "," + sy(p).toFixed(1); if (r.hit) dots.push([i + 1, p]); txt(svg, { x: cx(i + 1), y: Y1 + 15, "text-anchor": "middle", "font-size": 11, fill: r.hit ? css("--good") : mu, "font-weight": r.hit ? 700 : 400 }, String(i + 1)); });
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    dots.forEach(([k, p]) => { svgEl("circle", { cx: cx(k), cy: sy(p), r: 4.5, fill: css("--good") }, svg); txt(svg, { x: cx(k), y: sy(p) - 8, "text-anchor": "middle", "font-size": 11, fill: css("--ink") }, p.toFixed(2)); });
    $("#s86CmRes").innerHTML = !M ? resCells([["Correct matches", "0", "no match left: the query is skipped"]]) : resCells([
      ["Rank-1", M.first === 1 ? "1" : "0", M.first < Infinity ? `first match at scored rank ${M.first}` : "no match in the list"],
      ["AP", M.ap.toFixed(3), `${ranks.length} of G = ${M.G} matches found; trapezoid version ${M.tr.toFixed(3)}`],
      ["INP", M.inp.toFixed(3), miss ? "a match lies beyond the list; scored as 0 here" : `G / rank of the last match = ${M.G}/${ranks[ranks.length - 1]}`],
      ["Same-camera images", o.count ? "counted" : "ignored", o.count ? "wrong protocol: easy hits are scored" : `${Object.values(st).filter(v => v === 2).length} removed before ranks are counted`]
    ]);
  }
  function init() {
    st = Object.assign({}, PRE[0]);
    const row = $("#s86CmRow");
    for (let k = 1; k <= L; k++) { const b = document.createElement("button"); b.type = "button"; b.innerHTML = `<b>${k}</b><span></span>`; b.addEventListener("click", () => { st[k] = ((st[k] || 0) + 1) % 3; if (preset !== 3) setPreset(3); preset = 3; render(); }); row.appendChild(b); }
    setPreset = segInit("s86CmP", 0, v => { preset = +v; if (preset < 3) { st = Object.assign({}, PRE[preset]); $("#s86CmMiss").value = 0; $("#s86CmAll").checked = false; } render(); });
    $("#s86CmMiss").addEventListener("input", render); $("#s86CmAll").addEventListener("change", render); render();
  }
  return { init, render };
})();

/* ================= camera bias: simulated embeddings scored under two protocols ================= */
const Cam = (function () {
  const D = 32, C = 6, P = 80, K = 2, SES = 0.6, EPS = 0.4, NS = [2, 5, 10, 25, 50, 100, 200], COL = ["--accent", "--hot", "--good", "--bad", "--w3", "--muted"];
  let S, on = 0, crowd = false;
  /* feature = person + camera offset + shooting session + image noise; every part Gaussian */
  function make(seed) {
    const u = rngU(seed), g = gaussOf(u), v = s => Float64Array.from({ length: D }, () => s * g());
    const ids = Array.from({ length: P }, () => v(1)), cams = Array.from({ length: C }, () => v(1)), crowds = Array.from({ length: C }, () => v(0.6)), G = [], Q = [], Cal = [];
    for (let p = 0; p < P; p++) for (let c = 0; c < C; c++) { const s = v(SES); for (let k = 0; k < K + (c === p % C ? 1 : 0); k++) { const e = v(EPS); (k === K ? Q : G).push({ p, c, x: Float64Array.from({ length: D }, (_, i) => ids[p][i] + s[i] + e[i]) }); } }
    for (let c = 0; c < C; c++) Cal.push(Array.from({ length: 200 }, () => { const a = v(1), s = v(SES), e = v(EPS); return Float64Array.from({ length: D }, (_, i) => a[i] + s[i] + e[i]); }));
    return { G, Q, cams, crowds, Cal };
  }
  function calc(sb, n) { /* n = 0: no centering */
    const shift = S.cams.map((b, c) => { const m = new Float64Array(D); for (let i = 0; i < D; i++) { m[i] = sb * b[i]; if (n > 0) { let s = 0; for (let k = 0; k < n; k++) s += S.Cal[c][k][i]; m[i] -= s / n + sb * b[i] + (crowd ? S.crowds[c][i] : 0); } } return m; });
    const f = r => Float64Array.from({ length: D }, (_, i) => r.x[i] + shift[r.c][i]), GF = S.G.map(f), o = { naive: { r1: 0, map: 0 }, std: { r1: 0, map: 0 }, same: 0, h: { g: [], is: [], ic: [], gs: [] }, GF }, nq = S.Q.length;
    for (const q of S.Q) {
      const qf = f(q), d = GF.map(x => { let s = 0; for (let i = 0; i < D; i++) { const t = x[i] - qf[i]; s += t * t; } return Math.sqrt(s); });
      S.G.forEach((r, j) => o.h[r.p === q.p ? (r.c === q.c ? "gs" : "g") : (r.c === q.c ? "is" : "ic")].push(d[j]));
      const ord = d.map((_, j) => j).sort((a, b) => d[a] - d[b]);
      [["naive", ord], ["std", ord.filter(j => !(S.G[j].p === q.p && S.G[j].c === q.c))]].forEach(([k, L]) => { let c = 0, ap = 0; L.forEach((j, r) => { if (S.G[j].p === q.p) { c++; ap += c / (r + 1); } }); if (S.G[L[0]].p === q.p) o[k].r1 += 1 / nq; o[k].map += ap / c / nq; if (k === "std" && S.G[L[0]].c === q.c) o.same += 1 / nq; });
    }
    const imp = o.h.is.concat(o.h.ic).sort((a, b) => a - b); o.th = imp[Math.floor(0.01 * imp.length)];
    const fr = a => a.filter(v => v < o.th).length / a.length; o.farS = fr(o.h.is); o.farC = fr(o.h.ic); o.tpr = fr(o.h.g);
    return o;
  }
  /* first two principal components, by power iteration */
  function pca(X) {
    const n = X.length, m = new Float64Array(D); X.forEach(x => x.forEach((v, i) => { m[i] += v / n; })); const Y = X.map(x => x.map((v, i) => v - m[i])), W = [];
    for (let c = 0; c < 2; c++) { let w = Float64Array.from({ length: D }, (_, i) => Math.sin(1 + i * (c + 1.3))); for (let t = 0; t < 120; t++) { const z = new Float64Array(D); Y.forEach(y => { let s = 0; for (let i = 0; i < D; i++) s += y[i] * w[i]; for (let i = 0; i < D; i++) z[i] += s * y[i]; }); W.forEach(a => { let s = 0; for (let i = 0; i < D; i++) s += z[i] * a[i]; for (let i = 0; i < D; i++) z[i] -= s * a[i]; }); const l = Math.sqrt(z.reduce((s, v) => s + v * v, 0)); w = z.map(v => v / l); } W.push(w); }
    return Y.map(y => W.map(w => y.reduce((s, v, i) => s + v * w[i], 0)));
  }
  function render() {
    const sb = +$("#s86CbB").value, ni = NS[+$("#s86CbN").value], o = calc(sb, on ? ni : 0), mu = css("--muted");
    $("#s86CbBo").textContent = sb.toFixed(1); $("#s86CbNo").textContent = ni; $("#s86CbN").disabled = !on; $("#s86CbC").disabled = !on;
    const a = $("#s86CbMap"); a.innerHTML = "";
    const pick = [], seen = {}; S.G.forEach((r, j) => { const key = r.p + "|" + r.c; if (r.p < 8 && !seen[key]) { seen[key] = 1; pick.push(j); } });
    const Z = pca(pick.map(j => o.GF[j])), mx = Math.max(...Z.map(z => Math.max(Math.abs(z[0]), Math.abs(z[1]) * 1.25))), X = v => 165 + v / mx * 150, Y = v => 128 + v / mx * 125;
    txt(a, { x: 4, y: 13, "font-size": 11.5, fill: mu }, "8 people (A–H), colour = camera");
    for (let p = 0; p < 8; p++) { const m = pick.map((j, k) => k).filter(k => S.G[pick[k]].p === p), cxy = [0, 1].map(t => meanOf(m.map(k => Z[k][t]))); m.forEach(k => svgEl("line", { x1: X(cxy[0]), y1: Y(cxy[1]), x2: X(Z[k][0]), y2: Y(Z[k][1]), stroke: css("--line"), "stroke-width": 1 }, a)); }
    pick.forEach((j, k) => txt(a, { x: X(Z[k][0]), y: Y(Z[k][1]) + 4, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: css(COL[S.G[j].c]) }, "ABCDEFGH"[S.G[j].p]));
    COL.forEach((c, i) => { svgEl("rect", { x: 8 + i * 54, y: 263, width: 10, height: 10, rx: 2, fill: css(c) }, a); txt(a, { x: 22 + i * 54, y: 272, "font-size": 11, fill: mu }, "cam " + (i + 1)); });
    const s = $("#s86CbHist"); s.innerHTML = "";
    const rows = [["same person, same camera", o.h.gs, "--muted"], ["same person, other camera", o.h.g, "--good"], ["other person, same camera", o.h.is, "--bad"], ["other person, other camera", o.h.ic, "--accent"]], HX = 18, x0 = 10, x1 = 322, H = 46, B = 72, SX = v => x0 + Math.min(v, HX) / HX * (x1 - x0);
    rows.forEach(([lab, v, c], k) => { const y1 = 22 + H + k * (H + 13), h = new Float64Array(B); v.forEach(d => { h[Math.min(B - 1, Math.floor(d / HX * B))]++; }); const m = Math.max(...h), w = (x1 - x0) / B;
      h.forEach((q, i) => { if (q) svgEl("rect", { x: x0 + i * w, y: y1 - q / m * (H - 14), width: w - 0.4, height: q / m * (H - 14), fill: css(c), "fill-opacity": 0.8 }, s); });
      svgEl("line", { x1: x0, x2: x1, y1, y2: y1, stroke: css("--line") }, s); txt(s, { x: x0, y: y1 - H + 11, "font-size": 11.5, "font-weight": 600, fill: css(c) }, `${lab}: mean ${meanOf(v).toFixed(1)}`); });
    const yb = 22 + 4 * (H + 13); svgEl("line", { x1: SX(o.th), x2: SX(o.th), y1: 24, y2: yb - 12, stroke: css("--ink"), "stroke-dasharray": "4 3" }, s);
    [0, 5, 10, 15].forEach(v => txt(s, { x: SX(v), y: yb + 2, "text-anchor": v ? "middle" : "start", "font-size": 11, fill: mu }, String(v))); txt(s, { x: 166, y: yb + 17, "text-anchor": "middle", "font-size": 11.5, fill: mu }, "distance to the query (dashed: threshold)");
    $("#s86CbRes").innerHTML = resCells([
      ["Same camera counted", pct(o.naive.r1), `rank-1; mAP ${pct(o.naive.map)}`],
      ["Standard protocol", pct(o.std.r1), `rank-1; mAP ${pct(o.std.map)}`],
      ["Top result from the query's camera", pct(o.same), "of queries, standard protocol: always a wrong person"],
      ["One threshold, 1% false matches", `${pct(o.farS, 1)} / ${pct(o.farC, 1)}`, `strangers accepted: same camera / other camera; accepts ${pct(o.tpr)} of true cross-camera pairs`]
    ]);
    return o;
  }
  function init() {
    S = make(1); segInit("s86CbOn", 0, v => { on = +v; render(); });
    $("#s86CbB").addEventListener("input", render); $("#s86CbN").addEventListener("input", render); $("#s86CbC").addEventListener("change", () => { crowd = $("#s86CbC").checked; render(); }); render();
  }
  return { init, render };
})();

/* ================= k-reciprocal re-ranking, the real algorithm on toy points ================= */
const Kr = (function () {
  const SETS = [
    { P: [[0.9, 0.3], [-0.27, -0.75], [-0.41, -0.12], [-1.34, 0.11], [0.07, -0.02], [-0.44, 0.32], [-1.36, 0.81], [2.13, 0.3], [2.3, 0.68], [2.71, 0.91], [3.07, 0.68], [1.82, -0.3], [2.51, 1.39], [-2.56, -1.83], [-0.94, -2.99], [0.06, -2.56], [-1.57, -2.08], [-0.48, -3.1], [-3.81, 1.8], [-3.73, 0.8], [-4.46, 1.92], [-4.45, 2.59], [-3.52, 1.41]], n: [6, 6, 5, 5] },
    { P: [[0.9, 0.3], [-0.61, 0.19], [3.41, 0.74], [3.08, 0.12], [2.05, -0.12], [2.54, 0.9], [2.7, 0.37], [3.06, 1.04], [0.65, -2.08], [-2.13, -1.3], [-0.85, -1.52], [-1.89, -2.36], [-2.33, -2.43], [-0.83, -2.42], [-0.4, -2.11], [-2.46, 0.42], [-2.51, 0.85], [-3.15, 2.42], [-3.74, 0.56], [-2.86, 1.88], [-3.37, 1.33], [-3.81, 3.15]], n: [1, 6, 7, 7] }];
  const COL = ["--good", "--bad", "--muted", "--w3"], X = v => 14 + (v + 4.9) / 8.8 * 332, Y = v => 258 - (v + 3.5) / 6.6 * 236;
  let cur = 0, step = 1, sel = 1, grp = [], lab = [], setSel;
  const half = k => { const f = Math.floor(k / 2); return k % 2 ? (f % 2 ? f + 1 : f) : f; }; /* numpy rounds .5 to the even number, as the usual implementation does */
  /* index 0 is the query. Same conventions as the common Python implementation: squared distances divided by each
     point's largest one, k + 1 neighbours including the point itself, weights exp(-distance) scaled to sum 1 */
  function run(P, k1, k2, lam) {
    const n = P.length, O = P.map(a => { const r = P.map(b => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2), m = Math.max(...r); return r.map(v => v / m); });
    const rank = O.map((r, i) => r.map((_, j) => j).sort((a, b) => (a === i ? -1 : b === i ? 1 : r[a] - r[b] || a - b)));
    const nn = (i, k) => rank[i].slice(0, k + 1), rec = (i, k) => nn(i, k).filter(j => nn(j, k).includes(i)), R = [], RS = [], add = [];
    for (let i = 0; i < n; i++) { const r = rec(i, k1), s = new Set(r), ad = []; for (const c of r) { const h = rec(c, half(k1)); if (h.filter(x => r.includes(x)).length > 2 / 3 * h.length) h.forEach(x => { if (!s.has(x)) { s.add(x); ad.push([c, x]); } }); } R.push(r); RS.push([...s]); add.push(ad); }
    const V0 = O.map((r, i) => { const v = new Float64Array(n); let t = 0; for (const j of RS[i]) { v[j] = Math.exp(-r[j]); t += v[j]; } return v.map(x => x / t); });
    const V = k2 < 2 ? V0 : V0.map((_, i) => { const v = new Float64Array(n); for (const j of rank[i].slice(0, k2)) for (let t = 0; t < n; t++) v[t] += V0[j][t] / k2; return v; });
    const J = P.map((_, g) => { let m = 0; for (let t = 0; t < n; t++) m += Math.min(V[0][t], V[g][t]); return 1 - m / (2 - m); }), F = J.map((j, g) => (1 - lam) * j + lam * O[0][g]);
    const by = a => a.map((_, j) => j).slice(1).sort((x, y) => a[x] - a[y] || O[0][x] - O[0][y]);
    return { O, rank, R, RS, add, V, J, F, first: by(O[0]), last: by(F) };
  }
  const score = L => { let c = 0, s = 0; L.forEach((j, r) => { if (grp[j] === 0) { c++; s += c / (r + 1); } }); return { ap: s / c, first: L.findIndex(j => grp[j] === 0) + 1 }; };
  function load(v) { cur = v; grp = [0]; lab = ["q"]; SETS[v].n.forEach((m, g) => { for (let i = 0; i < m; i++) { grp.push(g); lab.push("abcd"[g] + (i + 1)); } }); sel = 1; $("#s86KrSel").innerHTML = lab.slice(1).map((l, i) => `<option value="${i + 1}">${l}</option>`).join(""); }
  function render() {
    const P = SETS[cur].P, k1 = +$("#s86KrK1").value, k2 = +$("#s86KrK2").value, lam = +$("#s86KrL").value, o = run(P, k1, k2, lam), mu = css("--muted"), ink = css("--ink"), N = o.rank[0].slice(1, k1 + 1), Rq = new Set(o.R[0]), Rs = new Set(o.RS[0]);
    $("#s86KrK1o").textContent = k1; $("#s86KrK2o").textContent = k2; $("#s86KrLo").textContent = lam.toFixed(1); $("#s86KrSel").value = sel; $("#s86KrSelBox").style.display = step === 4 ? "" : "none";
    const s = $("#s86KrMap"); s.innerHTML = "";
    const ln = (i, j, c, da, w) => svgEl("line", { x1: X(P[i][0]), y1: Y(P[i][1]), x2: X(P[j][0]), y2: Y(P[j][1]), stroke: css(c), "stroke-width": w || 1.6, "stroke-dasharray": da || "0" }, s);
    if (step === 1) N.forEach(j => ln(0, j, "--accent"));
    if (step === 2 || step === 3) N.forEach(j => Rq.has(j) ? ln(0, j, "--accent", "0", 2.2) : ln(0, j, "--bad", "3 3", 1.2));
    if (step === 3) o.add[0].forEach(([c, x]) => ln(c, x, "--hot", "0", 2.2));
    const Sg = new Set(o.RS[sel]); if (step === 4) { Rs.forEach(j => j && ln(0, j, "--accent")); Sg.forEach(j => j !== sel && ln(sel, j, "--hot", "4 3")); }
    P.forEach((p, i) => { const inA = step === 1 ? N.includes(i) : step === 2 ? Rq.has(i) : step === 5 ? o.last.slice(0, SETS[cur].n[0]).includes(i) : Rs.has(i), q = i === 0;
      svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: q ? 9 : 7.5, fill: css(q ? "--surface" : COL[grp[i]]), stroke: q ? css("--good") : inA ? ink : css("--surface"), "stroke-width": q ? 3 : inA ? 2 : 1, style: "cursor:pointer" }, s);
      if (step === 4 && i === sel) svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 12, fill: "none", stroke: css("--hot"), "stroke-width": 2 }, s);
      txt(s, { x: X(p[0]), y: Y(p[1]) - (q ? 13 : 11), "text-anchor": "middle", "font-size": q ? 13 : 11, "font-weight": 600, fill: q ? css("--good") : css(COL[grp[i]]) }, lab[i]); });
    txt(s, { x: 4, y: 274, "font-size": 11, fill: mu }, "q: query · green a: same person · others: look-alikes");
    const box = $("#s86KrSide"), a = score(o.first), b = score(o.last), T = ["", `The ${k1} nearest neighbours of q`, "Keep only the mutual ones", "Expand through close friends", `Compare the lists of q and ${lab[sel]}`, "The new ranking"];
    $("#s86KrT").textContent = `Step ${step}. ${T[step]}`;
    const nm = j => `<span style="color:var(${COL[grp[j]]});font-weight:600">${lab[j]}</span>`;
    if (step <= 2) box.innerHTML = `<table class="s86-tab"><thead><tr><th>Neighbour</th><th class="num">its rank for q</th>${step === 2 ? '<th class="num">q\'s rank for it</th><th>mutual?</th>' : ""}</tr></thead><tbody>${N.map((j, r) => { const back = o.rank[j].indexOf(0); return `<tr><td>${nm(j)}</td><td class="num">${r + 1}</td>${step === 2 ? `<td class="num">${back}</td><td>${back <= k1 ? "yes" : "no"}</td>` : ""}</tr>`; }).join("")}</tbody></table>`;
    else if (step === 3) { const h = half(k1); box.innerHTML = `<p>For each mutual neighbour, take its own mutual list with k = ${h}. If more than two thirds of that list is already in q's list, add the rest.</p><p>Added: ${o.add[0].length ? o.add[0].map(([c, x]) => `${nm(x)} (through ${nm(c)})`).join(", ") : "nothing with these settings"}.</p><p>q's list now: ${o.RS[0].filter(j => j).map(nm).join(", ") || "empty"}.</p>`; }
    else if (step === 4) {
      const ix = P.map((_, j) => j).filter(j => o.V[0][j] > 0 || o.V[sel][j] > 0), m = Math.max(...ix.map(j => Math.max(o.V[0][j], o.V[sel][j]))); let mn = 0; ix.forEach(j => { mn += Math.min(o.V[0][j], o.V[sel][j]); });
      box.innerHTML = `<svg class="diag" viewBox="0 0 330 ${ix.length * 19 + 26}" role="img" aria-label="Weights of the two neighbour lists"></svg><p>Shared weight ${mn.toFixed(2)}, so the Jaccard distance is 1 − ${mn.toFixed(2)}/(2 − ${mn.toFixed(2)}) = <b>${o.J[sel].toFixed(2)}</b>.</p>`;
      const v = box.querySelector("svg"); txt(v, { x: 30, y: 12, "font-size": 11.5, fill: css("--accent") }, "weight in q's list"); txt(v, { x: 180, y: 12, "font-size": 11.5, fill: css("--hot") }, `in ${lab[sel]}'s list`);
      ix.forEach((j, r) => { const y = 20 + r * 19; txt(v, { x: 2, y: y + 12, "font-size": 11.5, "font-weight": 600, fill: css(COL[grp[j]]) }, lab[j]); [[30, o.V[0][j], "--accent"], [180, o.V[sel][j], "--hot"]].forEach(([x, w, c]) => { svgEl("rect", { x, y, width: Math.max(0.5, w / m * 105), height: 14, fill: css(c), "fill-opacity": 0.8 }, v); txt(v, { x: x + w / m * 105 + 4, y: y + 12, "font-size": 11, fill: mu }, w ? w.toFixed(2) : "0"); }); });
    } else {
      const n = o.first.length, top = Math.min(n, 12); box.innerHTML = `<svg class="diag" viewBox="0 0 330 ${top * 19 + 24}" role="img" aria-label="Ranking before and after re-ranking"></svg>`; const v = box.querySelector("svg");
      txt(v, { x: 60, y: 12, "text-anchor": "middle", "font-size": 11.5, fill: mu }, "by distance"); txt(v, { x: 250, y: 12, "text-anchor": "middle", "font-size": 11.5, fill: mu }, "re-ranked");
      o.first.forEach((j, r) => { const e = o.last.indexOf(j), y = k => 30 + k * 19; if (r >= top && e >= top) return; const c = css(COL[grp[j]]), hit = grp[j] === 0; svgEl("line", { x1: 84, x2: 226, y1: y(Math.min(r, top)) - 4, y2: y(Math.min(e, top)) - 4, stroke: c, "stroke-width": hit ? 2.2 : 0.8, "stroke-opacity": hit ? 1 : 0.5 }, v);
        if (r < top) txt(v, { x: 80, y: y(r), "text-anchor": "end", "font-size": 12, "font-weight": hit ? 700 : 400, fill: c }, `${r + 1}  ${lab[j]}`); if (e < top) txt(v, { x: 230, y: y(e), "font-size": 12, "font-weight": hit ? 700 : 400, fill: c }, `${lab[j]}  ${o.F[j].toFixed(2)}`); });
    }
    const act = N.filter(j => grp[j] === 0).length, rr = o.R[0].filter(j => j), er = o.RS[0].filter(j => j);
    $("#s86KrRes").innerHTML = resCells([
      ["Right people in the list", step === 1 ? `${act} of ${N.length}` : step === 2 ? `${rr.filter(j => grp[j] === 0).length} of ${rr.length}` : `${er.filter(j => grp[j] === 0).length} of ${er.length}`, step === 1 ? "plain nearest neighbours" : step === 2 ? "after the mutual test" : "after the expansion"],
      ["AP by distance", a.ap.toFixed(2), `first match at rank ${a.first}`],
      ["AP re-ranked", b.ap.toFixed(2), `first match at rank ${b.first}`],
      [`${lab[sel]}: distances`, `${o.O[0][sel].toFixed(2)} → ${o.F[sel].toFixed(2)}`, `original → final; Jaccard ${o.J[sel].toFixed(2)}`]
    ]);
    $("#s86KrPrev").disabled = step === 1; $("#s86KrNext").disabled = step === 5;
  }
  function init() {
    load(0); segInit("s86KrS", 0, v => { load(+v); render(); });
    ["#s86KrK1", "#s86KrK2", "#s86KrL"].forEach(q => $(q).addEventListener("input", render));
    $("#s86KrPrev").addEventListener("click", () => { step = Math.max(1, step - 1); render(); }); $("#s86KrNext").addEventListener("click", () => { step = Math.min(5, step + 1); render(); });
    $("#s86KrSel").addEventListener("change", e => { sel = +e.target.value; render(); });
    $("#s86KrMap").addEventListener("click", e => { const s = $("#s86KrMap"), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const m = p.matrixTransform(s.getScreenCTM().inverse()); let b = -1, bd = 18; SETS[cur].P.forEach((q, i) => { const d = Math.hypot(X(q[0]) - m.x, Y(q[1]) - m.y); if (i && d < bd) { bd = d; b = i; } }); if (b > 0) { sel = b; if (step < 4) step = 4; render(); } });
    render();
  }
  return { init, render, run };
})();

/* ================= appearance plus travel time, for near-identical vehicles ================= */
const Tr = (function () {
  const W = 600, PI = 0.8, CAND = [["A", 0.83, 104], ["B", 0.86, 18], ["C", 0.85, 410], ["D", 0.80, 118], ["E", 0.84, 265], ["F", 0.76, 92]], GEN = [0.80, 0.06], IMP = [0.70, 0.08], BW = 8;
  const N = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  let spread = 0.15, floor = 0.05; const cache = {};
  const trips = sp => cache[sp] || (cache[sp] = (() => { const g = gaussOf(rngU(6)); return Array.from({ length: 150 }, () => 100 * Math.exp(sp * g())); })());
  const dens = (T, dt) => T.reduce((s, t) => s + N(dt, t, BW), 0) / T.length;
  function calc() {
    const T = trips(spread), skew = +$("#s86TrK").value, stop = $("#s86TrF").checked, K = CAND.length;
    const r = CAND.map(([n, s, t], k) => { const dt = (k === 0 && stop ? 330 : t) + skew, la = N(s, ...GEN) / N(s, ...IMP), lt = (dt < 0 ? 0 : (1 - floor) * dens(T, dt) + floor / W) * W; return { n, s, dt, la, lt, wa: PI / K * la, w: PI / K * la * lt }; });
    const za = 1 - PI + r.reduce((a, b) => a + b.wa, 0), z = 1 - PI + r.reduce((a, b) => a + b.w, 0); r.forEach(x => { x.pa = x.wa / za; x.p = x.w / z; });
    return { T, skew, stop, r, na: (1 - PI) / za, no: (1 - PI) / z };
  }
  function render() {
    const o = calc(), mu = css("--muted"), s = $("#s86TrSvg"), X = v => 12 + v / W * 316, mx = Math.max(...Array.from({ length: 121 }, (_, i) => dens(o.T, i * 5))); s.innerHTML = "";
    $("#s86TrKo").textContent = (o.skew > 0 ? "+" : "") + o.skew + " s";
    txt(s, { x: 4, y: 13, "font-size": 11.5, fill: mu }, "learned travel time, camera 1 → camera 2");
    let d = `M${X(0)},118`; for (let v = 0; v <= W; v += 5) d += `L${X(v).toFixed(1)},${(118 - ((1 - floor) * dens(o.T, v) + floor / W) / mx * 84).toFixed(1)}`; svgEl("path", { d: d + `L${X(W)},118Z`, fill: css("--accent"), "fill-opacity": 0.25, stroke: css("--accent") }, s);
    [0, 150, 300, 450, 600].forEach(v => txt(s, { x: X(v), y: 164, "text-anchor": v === 0 ? "start" : v === W ? "end" : "middle", "font-size": 11, fill: mu }, v + " s"));
    const pl = []; o.r.slice().sort((a, b) => a.dt - b.dt).forEach(c => { if (c.dt < 0 || c.dt > W) return; let row = 0; while (pl.some(q => q[1] === row && Math.abs(q[0] - X(c.dt)) < 11)) row++; pl.push([X(c.dt), row]); const col = css(c.n === "A" ? "--good" : "--bad"); svgEl("line", { x1: X(c.dt), x2: X(c.dt), y1: 118, y2: 126 + row * 11, stroke: col, "stroke-width": 1.6 }, s); txt(s, { x: X(c.dt), y: 137 + row * 11, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: col }, c.n); });
    const bar = (v, c) => `<span class="s86-bar"><i style="width:${(100 * v).toFixed(1)}%;background:var(${c})"></i></span>${v >= 0.995 ? "100%" : v < 0.005 ? "0%" : pct(v)}`;
    const f = v => v >= 10 ? v.toFixed(0) : v >= 0.095 ? v.toFixed(1) : v >= 0.005 ? v.toFixed(2) : "0.00";
    $("#s86TrTab").innerHTML = `<thead><tr><th>Van</th><th class="num">similarity</th><th class="num">× appearance</th><th class="num">seconds</th><th class="num">× time</th><th>P, appearance</th><th>P, both</th></tr></thead><tbody>${o.r.map(c => `<tr${c.n === "A" ? ' class="s86-true"' : ""}><td>${c.n}${c.n === "A" ? " (true)" : ""}</td><td class="num">${c.s.toFixed(2)}</td><td class="num">${f(c.la)}</td><td class="num">${c.dt}</td><td class="num">${f(c.lt)}</td><td>${bar(c.pa, "--muted")}</td><td>${bar(c.p, "--accent")}</td></tr>`).join("")}<tr><td>none</td><td></td><td></td><td></td><td></td><td>${bar(o.na, "--muted")}</td><td>${bar(o.no, "--accent")}</td></tr></tbody>`;
    const best = o.r.slice().sort((a, b) => b.p - a.p)[0], ba = o.r.slice().sort((a, b) => b.pa - a.pa)[0], link = best.p > 0.5;
    $("#s86TrRes").innerHTML = resCells([
      ["Appearance alone", `${ba.n}, ${pct(ba.pa)}`, "best candidate and its probability"],
      ["Appearance and time", `${best.n}, ${pct(best.p)}`, best.n === "A" ? "the right van leads" : "a wrong van leads"],
      ["Decision at P above 50%", link ? `link to ${best.n}` : "no link", link ? (best.n === "A" ? "correct" : "a confident wrong link") : "leave it open, or ask a person"]
    ]);
  }
  function init() {
    segInit("s86TrS", 0.15, v => { spread = +v; render(); }); segInit("s86TrE", 0.05, v => { floor = +v; render(); });
    $("#s86TrK").addEventListener("input", render); $("#s86TrF").addEventListener("change", render); render();
  }
  return { init, render };
})();
