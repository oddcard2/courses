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
    const mu = css("--muted"), line = css("--line"), X0 = 30, W = 25.5, Y0 = 38, Y1 = 142, sy = v => Y1 - (Y1 - Y0) * v, cx = k => X0 + (k - 0.5) * W;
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
    /* one image per person and camera; the axes are the first two principal components of all of them */
    const pick = S.G.map((_, j) => j).filter(j => !j || S.G[j].c !== S.G[j - 1].c || S.G[j].p !== S.G[j - 1].p), Z = pca(pick.map(j => o.GF[j])), mx = Math.max(...Z.map(z => Math.max(Math.abs(z[0]), Math.abs(z[1]) * 1.3))), X = v => 165 + v / mx * 156, Y = v => 136 + v / mx * 144, SHOW = [0, 5, 10];
    txt(a, { x: 4, y: 13, "font-size": 11.5, fill: mu }, "each dot: one image, colour = camera");
    pick.forEach((j, k) => svgEl("circle", { cx: X(Z[k][0]), cy: Y(Z[k][1]), r: 2.6, fill: css(COL[S.G[j].c]), "fill-opacity": 0.55 }, a));
    SHOW.forEach((p, n) => { const m = pick.map((_, k) => k).filter(k => S.G[pick[k]].p === p), cxy = [0, 1].map(t => meanOf(m.map(k => Z[k][t])));
      m.forEach(k => svgEl("line", { x1: X(cxy[0]), y1: Y(cxy[1]), x2: X(Z[k][0]), y2: Y(Z[k][1]), stroke: css("--ink"), "stroke-width": 0.9 }, a));
      m.forEach(k => { svgEl("circle", { cx: X(Z[k][0]), cy: Y(Z[k][1]), r: 7.5, fill: css(COL[S.G[pick[k]].c]), stroke: css("--surface") }, a); txt(a, { x: X(Z[k][0]), y: Y(Z[k][1]) + 3.8, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: css("--surface") }, "ABC"[n]); }); });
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
    { P: [[1, 0.3], [-0.05, 1.22], [-0.54, 0.49], [1.92, 1.9], [-1.21, 1.29], [-1.41, 0.77], [-2.24, 0.69], [2.48, 1.07], [3.88, 0.69], [3.31, -0.11], [2.97, 0.32], [2.98, 1.38], [3.13, 0.88], [-3.02, -2.38], [-1.58, -2.97], [-2.51, -2.56], [-3.64, -2.32], [-1.21, -2.43], [-3.62, 2.53], [-3.98, -0.17], [-3.05, 1.02], [-3.39, 2.03], [-3.34, 0.33]], n: [6, 6, 5, 5] },
    { P: [[1, 0.3], [-0.57, 0.2], [3.03, 0.67], [1.42, -1.26], [2.37, -0.3], [3.05, -0.56], [2.51, 1.51], [4.02, 0.69], [-1.37, -1.37], [0.14, -1.53], [-2.95, -2.77], [-0.48, -2.02], [-1.28, -2.79], [0.34, -2.4], [-1.69, -0.78], [-3.33, 1.81], [-3.06, 0.79], [-2.63, 1.85], [-4.07, 2.51], [-2.8, 2.9], [-3.82, 3.28], [-2.35, 1.29]], n: [1, 6, 7, 7] }];
  const COL = ["--good", "--bad", "--muted", "--w3"], X = v => 14 + (v + 4.3) / 8.6 * 332, Y = v => 258 - (v + 3.1) / 6.5 * 246;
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
      if (step === 4 && i === sel) svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 14, fill: "none", stroke: css("--hot"), "stroke-width": 2.5 }, s);
      svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 9.5, fill: css(q ? "--surface" : COL[grp[i]]), "fill-opacity": q || inA ? 1 : 0.72, stroke: q ? css("--good") : inA ? ink : css("--surface"), "stroke-width": q ? 3 : inA ? 2.4 : 1, style: "cursor:pointer" }, s);
      const t = txt(s, { x: X(p[0]), y: Y(p[1]) + 3.7, "text-anchor": "middle", "font-size": q ? 13 : 10.5, "font-weight": 700, fill: q ? css("--good") : css("--surface") }, lab[i]); t.style.pointerEvents = "none"; });
    txt(s, { x: 4, y: 274, "font-size": 11, fill: mu }, "q: query · green a: same person · others: look-alikes");
    const box = $("#s86KrSide"), a = score(o.first), b = score(o.last), T = ["", `The ${k1} nearest neighbours of q`, "Keep only the mutual ones", "Expand through close friends", `Compare the lists of q and ${lab[sel]}`, "The new ranking"];
    $("#s86KrT").textContent = `Step ${step}. ${T[step]}`;
    const nm = j => `<span style="color:var(${COL[grp[j]]});font-weight:600">${lab[j]}</span>`;
    if (step <= 2) box.innerHTML = `<table class="s86-tab"><thead><tr><th>Neighbour</th><th class="num">its rank for q</th>${step === 2 ? '<th class="num">q\'s rank for it</th><th>mutual?</th>' : ""}</tr></thead><tbody>${N.map((j, r) => { const back = o.rank[j].indexOf(0); return `<tr><td>${nm(j)}</td><td class="num">${r + 1}</td>${step === 2 ? `<td class="num">${back}</td><td>${back <= k1 ? "yes" : "no"}</td>` : ""}</tr>`; }).join("")}</tbody></table>`;
    else if (step === 3) { const h = half(k1); box.innerHTML = `<p>For each mutual neighbour, take its own mutual list with k = ${h}. If more than two thirds of that list is already in q's list, add the rest.</p><p>Added: ${o.add[0].length ? o.add[0].map(([c, x]) => `${nm(x)} (through ${nm(c)})`).join(", ") : "nothing with these settings"}.</p><p>q's list now: ${o.RS[0].filter(j => j).map(nm).join(", ") || "empty"}.</p>`; }
    else if (step === 4) {
      const ix = P.map((_, j) => j).filter(j => o.V[0][j] > 0 || o.V[sel][j] > 0), m = Math.max(...ix.map(j => Math.max(o.V[0][j], o.V[sel][j]))); let mn = 0; ix.forEach(j => { mn += Math.min(o.V[0][j], o.V[sel][j]); });
      box.innerHTML = `<svg class="diag" viewBox="0 0 330 ${ix.length * 19 + 26}" role="img" aria-label="Weights of the two neighbour lists"></svg><p>${k2 > 1 ? `Each list is averaged over its ${k2} nearest points, itself included. ` : ""}Shared weight ${mn.toFixed(2)}, so the Jaccard distance is 1 − ${mn.toFixed(2)}/(2 − ${mn.toFixed(2)}) = <b>${o.J[sel].toFixed(2)}</b>.</p>`;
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

/* ================= cheat sheet ================= */
const CARDS = [
  ["Re-ID protocol", "Test people are never seen in training. For each query, remove gallery images with the same person <i>and</i> the same camera. Junk is ignored, distractors stay. Report rank-1 and mAP."],
  ["CMC, AP, INP", "Ranks r₁ < … < r_G of the correct images. CMC(k): is r₁ ≤ k? AP = (1/G) Σ i/rᵢ. INP = G/r_G. With G = 1, AP = INP = 1/r₁."],
  ["AP 0.90, INP 0.01", "Ten correct images, nine first, one at rank 1,000. AP ≤ 1 − (1 − INP)/G: with many matches, AP hardly notices a lost one."],
  ["Strong baseline (2019)", "ResNet-50, 256 × 128, P = 16, K = 4, ID loss + batch-hard triplet (margin 0.3), warm-up, random erasing, label smoothing, last stride 1, BNNeck, center loss. Market-1501: 74.0 → 85.9 mAP."],
  ["BNNeck", "Triplet loss on f_t before a batch-norm layer, ID loss on f_i after it (no shift, no classifier bias). Search with f_i and cosine. BN hides position and scale of f_t from the ID loss. +4.0 mAP on Market-1501."],
  ["Last stride 1", "Final map 16 × 8 instead of 8 × 4. No new parameters, but 4.05 instead of 2.67 billion multiply-adds (+52%). +1.4 mAP."],
  ["k-reciprocal re-ranking", "Keep neighbours that have the query among their own k₁ = 20 nearest, expand (2/3 rule), compare lists with the Jaccard distance, mix with λ = 0.3. No training. Needs several images per person and N² distances."],
  ["Camera bias", "Same person, other camera: 2D(σ_b² + σ_e²). Stranger, same camera: 2D(σ_u² + σ_e²). If σ_b ≥ σ_u, the camera wins. More pixels do not help."],
  ["Camera mean subtraction", "Unlabelled images, no training: +7 to +9 mAP on unseen sites, nothing on the training site. Needs n > (σ_u² + σ_e²)/σ_b² different people, and cameras with a similar public."],
  ["Domain gap", "One model, Bag of Tricks: 85.9 mAP trained and tested on Market-1501, 21.4 when trained on DukeMTMC. Random erasing helps at home and hurts abroad."],
  ["Time and place", "Multiply likelihood ratios: appearance × travel time, with a floor ε for odd trips. st-ReID: PCB from 75.8 to 86.7 mAP on Market-1501. Clock errors create confident wrong links."],
  ["Open set", "A benchmark always contains the answer, a shop does not. 300 candidates at FMR 10⁻³: 26% false links. 15 after gating by topology and time: 1.5%."],
  ["Privacy by design", "Ask whether identity is needed. Embed on the camera, random ids, short lifetimes, no search by example, logged access. Face blurring costs about 1 mAP point, so it is cheap, and it is not anonymization. DukeMTMC was withdrawn in 2019."]
];

/* ================= questions ================= */
const QS = [
  { id: "samecam", type: "single", diff: 1,
    stem: "<p>Why does the re-ID protocol remove gallery images of the query person taken by the query's own camera?</p>",
    options: [
      ["To make the gallery smaller, so evaluation is faster", "Only a handful of images per query are removed. Speed is not the reason."],
      ["Because the query itself would otherwise be found", "The query is not in the gallery. The problem is the neighbouring frames of the same walk."],
      ["They are almost copies of the query, so finding them says nothing about matching across cameras", "Correct. In the simulation, counting them gives 100% rank-1 even when real cross-camera rank-1 is 1%."],
      ["Because each camera has a different set of people", "People appear at several cameras; that is what makes the task possible."]
    ], correct: [2], explain: "<p>They are treated as if they did not exist: not right, not wrong, and not counted in the ranks.</p>" },
  { id: "ap", type: "numeric", diff: 1,
    stem: "<p>A query has G = 3 correct images in the gallery, at ranks 1, 4 and 10 (after removing same-camera images). What is its AP?</p>",
    answer: 0.6, tol: 0.003, unit: "",
    mistakes: { "0.3": "That is INP: 3/10.", "1": "That is rank-1.", "0.2": "The mean of i/rᵢ, not of 1/G … check the numerators: they count the correct images so far, 1, 2 and 3." },
    explain: "<p>(1/1 + 2/4 + 3/10)/3 = 1.8/3 = 0.60.</p>" },
  { id: "disagree", type: "single", diff: 2,
    stem: "<p>Model A has higher rank-1 than model B, but clearly lower mAP. What is the most likely reading?</p>",
    options: [
      ["A finds one easy match for more people; B ranks the remaining, harder matches higher", "Correct. Rank-1 looks at the first match only, AP at all of them."],
      ["One of the two numbers was computed wrongly, since mAP contains rank-1", "They measure different things and can move in opposite directions, as presets A and B in the widget do."],
      ["B has more distractors in its gallery", "Both models are tested on the same gallery."],
      ["A was tested with re-ranking", "Re-ranking usually raises mAP much more than rank-1, the opposite pattern."]
    ], correct: [0], explain: "<p>Then ask what the product does: link to the best candidate (rank-1, with a threshold) or collect all appearances (mAP, mINP).</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This evaluation reports 99.8% rank-1 for a new model. What is wrong?</p><pre><code>for q in queries:\n    d = 1 - gallery.feat @ q.feat          # unit vectors\n    order = np.argsort(d)\n    keep = gallery.pid[order] != -1        # drop junk\n    order = order[keep]\n    hit = gallery.pid[order] == q.pid\n    rank1.append(hit[0])</code></pre>",
    options: [
      ["argsort sorts in the wrong direction for a distance", "Smallest distance first is right."],
      ["Junk must be kept and counted as wrong", "Junk (−1) is correctly ignored. Distractors are the ones that stay."],
      ["The cosine distance must be computed on features before the BNNeck", "Features after the neck with cosine are the recommended choice."],
      ["It never removes images with the same person and the same camera as the query", "Correct. It needs <code>keep &amp;= ~((pid == q.pid) &amp; (cam == q.cam))</code>. Neighbouring frames are counted as hits."]
    ], correct: [3], explain: "<p>A number near 100% on a new dataset is a reason to read the evaluation code first.</p>" },
  { id: "neck", type: "single", diff: 2,
    stem: "<p>What does the BNNeck change for the two losses?</p>",
    options: [
      ["It averages the two losses so that neither dominates", "The losses are still added. The neck changes which feature each one sees."],
      ["The triplet loss acts on the feature before the batch norm, the ID loss on the feature after it, so position and scale of the first are invisible to the second", "Correct. BN(s·f + b) = BN(f) for s > 0. The triplet loss can set distances without disturbing the classifier."],
      ["It normalizes every image to unit length, so both losses use angles", "Batch norm standardizes each dimension over the batch. It does not normalize single vectors; cosine does that at test time."],
      ["It replaces the triplet loss by a classifier", "Both losses are kept."]
    ], correct: [1], explain: "<p>In the ablation it added 4.0 points of mAP on Market-1501 and 5.3 on DukeMTMC.</p>" },
  { id: "stride", type: "single", diff: 2,
    stem: "<p>You set the last stride of a ResNet-50 to 1 for 256 × 128 crops. What happens?</p>",
    options: [
      ["The number of weights in the last stage grows by four", "Convolution weights do not depend on the input size. The pretrained weights load unchanged."],
      ["Nothing changes, because global pooling averages everything anyway", "The features are computed at finer positions before pooling; mAP rose by 1.4 points."],
      ["The final map grows from 8 × 4 to 16 × 8, with the same weights and about half as much computation again", "Correct. The last stage does 1.91 instead of 0.53 billion multiply-adds, the network 4.05 instead of 2.67."],
      ["The receptive field becomes four times smaller, so the network sees only patches", "The receptive field shrinks somewhat, but still covers most of a crop."]
    ], correct: [2], explain: "<p>Cheap in parameters, not in compute. Count both before you put it on a camera.</p>" },
  { id: "kr", type: "single", diff: 2,
    stem: "<p>A gallery image \\(g\\) is the query's 3rd nearest neighbour. The query is \\(g\\)'s 40th nearest. With \\(k_1 = 20\\), what does k-reciprocal re-ranking conclude?</p>",
    options: [
      ["\\(g\\) is probably a look-alike from a denser group: it is not in the reciprocal set", "Correct. The image has 39 closer friends of its own, so the closeness is not mutual."],
      ["\\(g\\) is a strong match because rank 3 is well inside 20", "Only one direction is satisfied. The mutual test needs both."],
      ["The distance matrix must be wrong, since distances are symmetric", "Distances are symmetric, ranks are not. A dense region gives many closer neighbours."],
      ["\\(g\\) is removed from the ranking", "Nothing is removed. Its Jaccard distance will be large, and it may still enter through the expansion step."]
    ], correct: [0], explain: "<p>Reciprocity adapts to local density, which a fixed distance threshold cannot do.</p>" },
  { id: "krwhen", type: "multi", diff: 3,
    stem: "<p>In which situations would you expect k-reciprocal re-ranking to give little or do harm? Select all that apply.</p>",
    options: [
      ["VehicleID's protocol: one gallery image per vehicle", "Correct. No neighbourhood of the same vehicle exists to support the match."],
      ["Market-1501: about 15 correct images per query", "This is where it works best: mAP rose from 46.0 to 59.9 for a 2017 baseline."],
      ["Embeddings that cluster by camera", "Correct. The neighbours then vouch for the camera, not for the person."],
      ["A fixed threshold on the final distance while the gallery changes every hour", "Correct. The Jaccard distance depends on the rest of the gallery, so the threshold loses its meaning."],
      ["A baseline whose rank-1 is already 95% but whose mAP is 86%", "There is room in mAP, and re-ranking typically fills it: MGN went from 86.9 to 94.2."]
    ], correct: [0, 2, 3], explain: "<p>It needs several images per identity, unbiased neighbourhoods and a gallery that stands still.</p>" },
  { id: "jac", type: "numeric", diff: 3,
    stem: "<p>Two neighbour vectors, each summing to 1: \\(V_p = (0.4, 0.4, 0.2, 0)\\) and \\(V_g = (0.4, 0.2, 0, 0.4)\\). What is the Jaccard distance?</p>",
    answer: 0.5714, tol: 0.006, unit: "",
    mistakes: { "0.4": "That is 1 minus the shared weight. Divide the shared weight by the total 2 − 0.6 = 1.4 first.", "0.6": "That is the sum of the minima, not yet a distance.", "0.4286": "That is the similarity 0.6/1.4. The distance is 1 minus it.", "0.5": "That counts entries (2 shared of 4). The weighted version uses minima and maxima." },
    explain: "<p>Minima: 0.4 + 0.2 = 0.6. Maxima: 2 − 0.6 = 1.4. \\(d_J = 1 - 0.6/1.4 = 0.571\\).</p>" },
  { id: "bias", type: "single", diff: 3,
    stem: "<p>In the model \\(f = u + b_{cam} + e\\), the camera variance is larger than the person variance. Which measure addresses the problem?</p>",
    options: [
      ["Higher image resolution, which reduces \\(\\sigma_e\\)", "The noise adds equally to both distances. The comparison between \\(\\sigma_b\\) and \\(\\sigma_u\\) is unchanged."],
      ["Subtracting each camera's mean, estimated from many different people", "Correct. It removes b and leaves an error of variance (σ_u² + σ_e²)/n."],
      ["A larger gallery", "More strangers from the query's camera only make it worse."],
      ["Averaging 50 frames of the query's tracklet", "All 50 share the same camera offset. Averaging reduces e, not b."]
    ], correct: [1], explain: "<p>The rule from M4: worth it when n is larger than (σ_u² + σ_e²)/σ_b², counted in people, and only if the cameras see a similar public.</p>" },
  { id: "gate", type: "numeric", diff: 2,
    stem: "<p>A new visitor is compared with 200 active tracklets at a false match rate of 0.0005 per comparison. None of them is the visitor. With independent comparisons, what is the chance of a false link, in percent?</p>",
    answer: 9.5, tol: 0.6, unit: "%",
    mistakes: { "0.05": "That is one comparison. There are 200 chances to be wrong.", "90.5": "That is the chance that no comparison passes.", "1": "200 × 0.0005 is 0.1, that is 10%, not 1%." },
    explain: "<p>\\(1 - 0.9995^{200} = 9.5\\%\\). If camera topology and time leave 10 candidates, it is 0.5%.</p>" },
  { id: "time", type: "single", diff: 3,
    stem: "<p>Your vehicle system multiplies appearance by a travel-time probability. After a camera is replaced, confident links rise, but manual checks show many are wrong. What is the first thing to check?</p>",
    options: [
      ["The clock of the new camera", "Correct. An offset moves wrong vehicles into the likely time range and the right ones out of it. The result is confident and wrong, as in the widget at +60 s (93%)."],
      ["Whether the new camera's resolution is too high", "Higher resolution might shift the embeddings, but it would lower confidence rather than raise it."],
      ["The value of k₁ in re-ranking", "Re-ranking does not depend on time and was not changed."],
      ["Whether the floor ε is too large", "A larger floor makes the clock matter less. It would soften this failure."]
    ], correct: [0], explain: "<p>Monitor the median transit time per camera pair. A sudden shift by a constant points to a clock.</p>" },
  { id: "privacy", type: "multi", diff: 1,
    stem: "<p>A shop wants to know the average waiting time at the checkout. Which design choices fit the purpose? Select all that apply.</p>",
    options: [
      ["Compute embeddings on the camera and send only vectors with random ids", "Correct. Images never leave the device, and an id has no meaning outside the visit."],
      ["Delete each vector a few minutes after the person leaves the queue", "Correct. The link is needed only between joining and leaving."],
      ["Blur faces and then keep the video for a year, since it is anonymous", "Re-ID works almost as well with blurred faces, so people can still be singled out. It is not anonymous."],
      ["Store the mean and percentiles of the waiting times", "Correct. The aggregate is the product; keep that."],
      ["Add a search function so that the manager can find any visitor by photo", "The purpose does not need it, and it turns the system into a tracking tool."]
    ], correct: [0, 1, 3], explain: "<p>Start with the question. If a number of minutes is the answer, nobody needs to be identifiable afterwards.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put the steps of a cross-camera system in order for one new track.</p>",
    items: ["Detect and track the person within one camera", "Pick a few sharp crops, embed them and average", "Subtract the camera's mean embedding", "Keep only candidates from connected cameras at plausible times", "Link if the best score passes the threshold, otherwise open a new id", "Delete the vector when the id expires"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>Gating comes before the decision because it shrinks the number of chances to be wrong. Expiry is part of the pipeline, not a clean-up job for later.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "oeneck", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the strong baseline for person re-ID. Why does it use an ID loss and a triplet loss together, and why is there a batch-norm layer between them?",
    model: "<p><b>Recipe.</b> A pretrained ResNet-50 with last stride 1 on 256 × 128 crops. Batches of 16 people with 4 images. ID loss (softmax over the training people, label smoothing) plus batch-hard triplet loss with margin 0.3. Warm-up, random erasing, BNNeck, optionally a small center loss. On Market-1501 this takes the same network from 74.0 to 85.9 mAP.</p><p><b>Why two losses.</b> The classifier compares each image with all identities and is stable under label noise, but it asks only for separation of training people, not for small distances within a person. The triplet loss asks for exactly the order that retrieval uses, but it sees only the batch and it chases outliers.</p><p><b>Why they conflict.</b> The softmax separates by hyperplanes and rewards features far out along a direction: rays. The triplet loss measures Euclidean distance and wants compact groups. With weights (1,0) and (0,1), the points (2,1) and (6,1) are both right for the classifier, but 4 apart, while a stranger at (1,2) is 1.4 away.</p><p><b>What the neck does.</b> Triplet on f_t before BN, ID loss on f_i after it. BN removes the mean and the scale of each dimension, so the triplet loss can choose them without the classifier noticing. No classifier bias, so boundaries go through the origin and angles decide: use f_i with cosine at test time. Ablation: +4.0 mAP on Market-1501.</p>",
    must: ["Names both losses and what each contributes", "Explains the conflict: directions or hyperplanes against Euclidean distances", "Says which feature each loss sees, and which one is used at test time"],
    nice: ["Gives a number for the gain", "Mentions last stride 1 and its compute cost"],
    senior: ["Notes that the neck reduces the conflict rather than proving it away: the evidence is an ablation"],
    flags: ["Says that BNNeck normalizes each vector to unit length", "Uses the classifier's output for test people"],
    follow: ["Would you still need the triplet loss with an ArcFace head?", "Why does random erasing hurt on a new domain?", "What changes if K = 2 images per person are available?"] },
  { id: "oemetric", code: "M", label: "Derivation", diff: 2,
    prompt: "Define CMC, AP and INP for one query. Compute them for correct images at ranks 2, 3 and 9. Then show how AP can be high while INP is almost zero, and say when you would care.",
    model: "<p><b>First clean the list:</b> remove junk and images with the same person and camera. Ranks r₁ < … < r_G.</p><p><b>Definitions.</b> CMC(k) = 1 if r₁ ≤ k. AP = (1/G) Σ i/rᵢ. INP = G/r_G. Averages over queries give rank-k, mAP and mINP.</p><p><b>Example, ranks 2, 3, 9:</b> rank-1 = 0, CMC(5) = 1. AP = (1/2 + 2/3 + 3/9)/3 = 1.5/3 = 0.50. INP = 3/9 = 0.33.</p><p><b>Disagreement.</b> The last term of the AP sum is INP itself, the others are at most 1, so AP ≤ 1 − (1 − INP)/G. With G = 10, nine matches first and one at rank 1,000: AP = 0.901, INP = 0.01.</p><p><b>When it matters.</b> Linking a track to its predecessor needs the best candidate: rank-1 and a threshold. Collecting every appearance needs the hardest one: INP is proportional to the reading effort. For G = 1 all three carry the same information, 1/r₁.</p>",
    must: ["Correct definitions, including the removal of same-camera images", "AP = 0.50 and INP = 0.33 for the example", "An example or bound for high AP with low INP"],
    nice: ["States that AP = 1/rank for a single match", "Mentions that two AP implementations exist"],
    senior: ["Connects each metric to a product action", "Adds uncertainty: resample people, not queries"],
    flags: ["Counts all ranks in the denominator of AP", "Thinks mAP here needs an IoU threshold"],
    follow: ["How do distractors change each metric?", "Would you report rank-1 for a system with a threshold?", "What does the trapezoid version of AP change?"] },
  { id: "oedebug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your re-ID model has 95% rank-1 on Market-1501. In a customer's warehouse with 20 new cameras, links between cameras are mostly wrong, and often two different workers at the same camera are merged. You have unlabelled video and one day. What do you do?",
    model: "<p><b>Expect a gap.</b> 95% was measured on six training cameras, a closed gallery, with street clothes. Here there are new cameras, uniforms and an open set. Published models lose most of their mAP in a new place (85.9 against 21.4 for one baseline).</p><p><b>Read the symptom.</b> Strangers merged at one camera and people split across cameras is the signature of camera bias: the camera offset is larger than the difference between people.</p><p><b>Confirm in an hour.</b> Embed a few thousand crops, project to 2-D and colour by camera, or cluster and count cameras per cluster. Label 100 to 200 cross-camera pairs by hand, including workers in the same vest.</p><p><b>Fix cheaply first.</b> (1) Subtract the mean per camera, from at least dozens of <i>different</i> people, and check with the labelled pairs that it helps. If one camera sees only one team, it may not. (2) Check the inputs: crop shape, colour order, sizes, detector boxes. (3) Gate with the floor plan and times, after checking the clocks. (4) Set the threshold for this site from free negatives: people visible at the same moment at two places.</p><p><b>Then adapt.</b> Pseudo-label training on camera-normalized features, without single-camera clusters. And say what cannot be fixed: if everybody wears the same vest, appearance carries little, and overlap between cameras or positions must do the work.</p>",
    must: ["Recognizes camera bias from the symptom and proposes a way to confirm it", "Per-camera normalization with unlabelled data", "Builds a small labelled test set from the site"],
    nice: ["Uses topology and time, and checks the clocks", "Sets a new open-set threshold for the site"],
    senior: ["Names the assumption behind mean subtraction and tests it", "Tells the customer what uniforms make impossible"],
    flags: ["Starts with a larger backbone", "Proposes identifying workers by face to fix the links"],
    follow: ["How many images per camera do you need, and why?", "How would you find out that a clock is wrong?", "When is pseudo-label training dangerous here?"] },
  { id: "oerank", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare three ways to improve a finished re-ID model without new labels: k-reciprocal re-ranking, per-camera normalization, and time-and-place constraints. For each: what evidence it adds, what it needs, how it fails.",
    model: "<ul><li><b>k-reciprocal re-ranking</b> uses the structure of the gallery: mutual neighbours and shared lists. Needs several images per person, neighbour lists of the whole gallery (N² distances), and a gallery that stands still. Raises mAP far more than rank-1 (46.0 to 59.9 against 72.5 to 74.9). Fails with one image per identity and with neighbourhoods formed by cameras.</li><li><b>Per-camera normalization</b> removes a known nuisance: the camera's mean. Needs camera ids and unlabelled images of enough different people. 7 to 9 points of mAP on unseen sites, none on the training site. Fails when cameras see different publics.</li><li><b>Time and place</b> add independent evidence. Need synchronized clocks, a camera map and past confirmed links. Very strong for vehicles and corridors (PCB from 75.8 to 86.7 mAP on Market-1501). Fail with clock errors and with odd trips if there is no floor.</li></ul><p><b>Order in practice.</b> Normalize first, because the other two build on its distances. Then gate by time and place, which is cheap and works online. Re-rank last, only on a shortlist and only if there are several images per identity.</p><p>All three can be combined, but report each separately, and check that the evidence is really independent.</p>",
    must: ["States the source of evidence for each", "Names one requirement and one failure for each", "Gives a sensible order with a reason"],
    nice: ["Knows that re-ranking helps mAP more than rank-1", "Mentions online against offline use"],
    senior: ["Explains why normalization must come before re-ranking", "Separates benchmark gains from deployment gains"],
    flags: ["Calls re-ranking free", "Multiplies by a time probability that can be zero"],
    follow: ["Which would you keep for 5 million vectors a day?", "How do you set λ without labels?", "What if two cameras overlap?"] },
  { id: "oesys", code: "S", label: "System design", diff: 3,
    prompt: "Design a system that measures how visitors move between the zones of a large furniture store with 60 ceiling cameras: typical paths, time per zone, queue times. The store must not be able to identify visitors.",
    model: "<p><b>Clarify.</b> The output is statistics: transitions between zones, dwell times, queue times. No single path is needed, no repeat visits. What accuracy must the numbers have, and how long may an identity live? Proposal: until 30 minutes after the last sighting.</p><p><b>On the camera.</b> Detect, track, choose 5 to 10 sharp crops, blur faces, embed with a small network (OSNet class: 2.2 million weights, about 1 billion multiply-adds per crop), average. Send vector, zone, times. No video leaves the device.</p><p><b>Linking service.</b> Subtract the running camera mean. Candidates only from adjacent cameras at plausible times, about 10 to 20. Combine appearance and transit time as likelihood ratios with a floor. Open-set threshold: false link rate below, say, 1%; otherwise a new random id. Vectors live in memory only.</p><p><b>Aggregation.</b> Write only counts and histograms per zone and hour, suppress cells with very few people. Delete vectors at expiry. Staff: detect the uniform and exclude.</p><p><b>Evaluation.</b> A few dozen volunteers walk scripted paths with consent. Measure link precision and recall per camera pair and the error of the <i>final statistics</i>. Missed links make paths look shorter, so estimate and correct that bias. Links at 0.97 give a complete ten-step path in only 74% of cases, so report transitions, not whole paths.</p><p><b>Operations.</b> Alerts on clock offset (median transit time), camera means, share of new ids. Re-tune after a camera moves.</p><p><b>Not possible by design.</b> No search by photo, no export of vectors, no join with payment or loyalty data, access logged. Signs at the entrance, a data protection review before launch.</p>",
    must: ["Starts from the statistics needed and questions the need for identity", "Topology and time gating with an open-set threshold", "Expiry, minimization and no search by example"],
    nice: ["Embedding on the device", "Excludes staff", "Per-camera normalization"],
    senior: ["Evaluates the error of the final statistics, including the bias from missed links", "Monitors clocks and camera drift"],
    flags: ["Stores embeddings for later use", "Uses face recognition because it is more accurate", "Reports Market-1501 rank-1 as the expected accuracy"],
    follow: ["How would you answer a visitor's request for deletion?", "Marketing asks for repeat visits. What do you say?", "How do you handle families that walk close together?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l06",
  setup() {
    Cam.init(); Cm.init(); Kr.init(); Tr.init();
    Course.onTheme(() => { Cam.render(); Cm.render(); Kr.render(); Tr.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
