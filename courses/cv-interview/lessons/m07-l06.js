/* Lesson 7.6 · Unified mask classification (MaskFormer, Mask2Former) */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const clampP = (p) => Math.min(1 - 1e-6, Math.max(1e-6, p));
const f2 = (v) => v.toFixed(2), f3 = (v) => v.toFixed(3);

/* theme colour of a CSS variable as [r, g, b], for painting canvases (as in 3.7) */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const mix = (a, b, t) => [0, 1, 2].map(k => Math.round(a[k] * t + b[k] * (1 - t)));

/* seeded uniform random numbers (as in 3.7) */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* paint a W x H canvas pixel by pixel; fn returns [r, g, b] */
function paint(cv, W, H, fn) {
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), d = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = fn(x, y), o = 4 * (y * W + x); d.data[o] = c[0]; d.data[o + 1] = c[1]; d.data[o + 2] = c[2]; d.data[o + 3] = 255; }
  g.putImageData(d, 0, 0);
}
const rect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
/* soft mask: a 3x3 weighted blur of a binary region, scaled to [lo, hi] */
function softMask(W, H, f, lo, hi) {
  const a = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const u = x + dx, v = y + dy, w = (dx || dy) ? 1 : 4;
      if (u >= 0 && u < W && v >= 0 && v < H) { s += (f(u, v) ? 1 : 0) * w; n += w; }
    }
    a[y * W + x] = lo + (hi - lo) * s / n;
  }
  return a;
}

/* ================= matching masks to queries ================= */
const Hm = (function () {
  const W = 48, H = 30, P = W * H, CLS = ["person", "car"];
  const A = rect(8, 6, 10, 21), B = rect(16, 14, 30, 24), C = rect(34, 15, 44, 24);
  const bin = (f) => { const a = new Float64Array(P); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = f(x, y) ? 1 : 0; return a; };
  const sm = (f) => softMask(W, H, f, 0.02, 0.95);
  const GT = [{ n: "A", c: 0, m: bin(A) }, { n: "B", c: 1, m: bin(B) }, { n: "C", c: 1, m: bin(C) }];
  /* class probabilities: [person, car, no object] */
  const Q = [
    { p: [0.85, 0.03, 0.12], m: sm(rect(11, 8, 13, 23)) },   // confident person, misplaced mask
    { p: [0.35, 0.05, 0.60], m: sm(A) },                     // accurate person mask, top class is no-object
    { p: [0.02, 0.90, 0.08], m: sm(rect(16, 14, 44, 24)) },  // confident car covering both cars
    { p: [0.02, 0.55, 0.43], m: sm(B) },                     // accurate car B, less confident
    { p: [0.03, 0.75, 0.22], m: sm(rect(33, 14, 45, 25)) },  // car C, slightly too large
    { p: [0.05, 0.20, 0.75], m: sm(rect(2, 24, 12, 29)) }    // a stray blob
  ];
  const PRE = [[1, 0, 20, 1], [2, 1, 5, 5], [1, 0, 0, 0]];
  let term = 0, pre = 0, sel = [0, 0], terms = null;
  function focal(m, g) { let s = 0; for (let i = 0; i < P; i++) { const p = clampP(m[i]); s += g[i] ? 0.25 * (1 - p) ** 2 * -Math.log(p) : 0.75 * p ** 2 * -Math.log(1 - p); } return s / P; }
  function bce(m, g) { let s = 0; for (let i = 0; i < P; i++) { const p = clampP(m[i]); s += g[i] ? -Math.log(p) : -Math.log(1 - p); } return s / P; }
  function dice(m, g) { let num = 0, den = 0; for (let i = 0; i < P; i++) { num += m[i] * g[i]; den += m[i] + g[i]; } return 1 - (2 * num + 1) / (den + 1); }
  function precompute() { terms = GT.map(g => Q.map(q => ({ cls: q.p[g.c], foc: focal(q.m, g.m), bce: bce(q.m, g.m), dice: dice(q.m, g.m) }))); }
  /* exact optimum: try every one-to-one assignment of 3 segments to 6 queries (6 x 5 x 4 = 120) */
  function solve(C) {
    let best = null, bc = Infinity; const n = C[0].length;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
      if (a === b || b === c || a === c) continue;
      const t = C[0][a] + C[1][b] + C[2][c]; if (t < bc) { bc = t; best = [a, b, c]; }
    }
    return { a: best, cost: bc };
  }
  function weights() { return { lc: +$("#s76HmC").value, lf: +$("#s76HmF").value, ld: +$("#s76HmD").value }; }
  function cost(t, w) { return -w.lc * t.cls + w.lf * (term ? t.bce : t.foc) + w.ld * t.dice; }
  function build() {
    const box = $("#s76HmGrid");
    let h = `<div class="scroll-x"><table class="s76-hmt"><thead><tr><th scope="col" class="muted small">segment \\ query</th>`;
    Q.forEach((q, j) => { const top = q.p.indexOf(Math.max(...q.p)); h += `<th scope="col"><canvas class="s76-mc" id="s76HmQ${j}" role="img" aria-label="Mask of query ${j}"></canvas><span>q${j}</span><span class="muted">${top === 2 ? "∅" : CLS[top]} ${f2(q.p[top]).replace(/^0/, "")}</span></th>`; });
    h += `</tr></thead><tbody>`;
    GT.forEach((g, i) => {
      h += `<tr><th scope="row"><canvas class="s76-mc" id="s76HmG${i}" role="img" aria-label="Ground-truth mask ${g.n}"></canvas><span>${g.n} · ${CLS[g.c]}</span></th>`;
      Q.forEach((q, j) => { h += `<td><button type="button" class="s76-cell" data-i="${i}" data-j="${j}" aria-label="Cost of segment ${g.n} and query ${j}"></button></td>`; });
      h += `</tr>`;
    });
    box.innerHTML = h + `</tbody></table></div>`;
    box.querySelectorAll(".s76-cell").forEach(b => b.addEventListener("click", () => { sel = [+b.dataset.i, +b.dataset.j]; render(); }));
  }
  function paintAll() {
    const surf = rgbOf("--surface"), acc = rgbOf("--accent"), ink = rgbOf("--ink");
    Q.forEach((q, j) => paint($("#s76HmQ" + j), W, H, (x, y) => mix(acc, surf, q.m[y * W + x])));
    GT.forEach((g, i) => paint($("#s76HmG" + i), W, H, (x, y) => g.m[y * W + x] ? ink : mix(acc, surf, 0.08)));
  }
  function render() {
    const w = weights();
    $("#s76HmCOut").textContent = String(w.lc); $("#s76HmFOut").textContent = String(w.lf); $("#s76HmDOut").textContent = String(w.ld);
    const C = terms.map(r => r.map(t => cost(t, w)));
    const sol = solve(C);
    document.querySelectorAll("#s76HmGrid .s76-cell").forEach(b => {
      const i = +b.dataset.i, j = +b.dataset.j;
      b.textContent = f2(C[i][j]);
      b.classList.toggle("s76-on", sol.a[i] === j);
      b.setAttribute("aria-pressed", sel[0] === i && sel[1] === j ? "true" : "false");
    });
    const t = terms[sel[0]][sel[1]], g = GT[sel[0]], nm = term ? "BCE" : "focal";
    $("#s76HmInfo").innerHTML = `${g.n}–q${sel[1]}: class −${w.lc} × ${f2(t.cls)} = ${f2(-w.lc * t.cls)} · ${nm} ${w.lf} × ${(term ? t.bce : t.foc).toFixed(4)} = ${f2(w.lf * (term ? t.bce : t.foc))} · Dice ${w.ld} × ${f2(t.dice)} = ${f2(w.ld * t.dice)} · total ${f2(C[sel[0]][sel[1]])}`;
    const used = new Set(sol.a);
    $("#s76HmRes").innerHTML = resHTML([
      ["Assignment", sol.a.map((j, i) => `${GT[i].n}→q${j}`).join(" · "), "lowest total cost over all 120 assignments"],
      ["Total cost", f3(sol.cost), `λ = ${w.lc} · ${w.lf} (${nm}) · ${w.ld}`],
      ["Trained towards ∅", Q.map((q, j) => j).filter(j => !used.has(j)).map(j => "q" + j).join(" · "), "unmatched queries: class loss only, weight 0.1"],
      ["Right masks?", sol.a[0] === 1 && sol.a[1] === 3 && sol.a[2] === 4 ? "yes" : "no", "the accurate masks are q1, q3 and q4"]
    ]);
  }
  function setPreset(v) {
    pre = v; const p = PRE[v]; $("#s76HmC").value = p[0]; $("#s76HmF").value = p[2]; $("#s76HmD").value = p[3];
    term = p[1]; $$seg("s76HmT", term); render();
  }
  function $$seg(id, v) { document.querySelectorAll("#" + id + " button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.v === v))); }
  function init() {
    precompute(); build(); paintAll();
    segInit("s76HmPre", 0, setPreset);
    segInit("s76HmT", 0, v => { term = v; render(); });
    ["#s76HmC", "#s76HmF", "#s76HmD"].forEach(s => $(s).addEventListener("input", () => { $$seg("s76HmPre", -1); render(); }));
    render();
  }
  return { init, render: () => { paintAll(); render(); } };
})();

/* ================= queries to segmentation ================= */
const Qi = (function () {
  const W = 48, H = 32, P = W * H, K = 4, CLS = ["sky", "road", "car", "person"];
  const CLS_VAR = ["--accent", "--muted", "--w3", "--hot"];
  const SEG_VAR = ["--accent", "--muted", "--w3", "--good", "--hot", "--bad", "--ink", "--accent-soft"];
  const carA = rect(4, 17, 17, 25), carB = rect(22, 18, 35, 26), pers = rect(40, 8, 43, 27), far = rect(19, 11, 21, 16);
  const SEG_CLS = [0, 1, 2, 2, 3, 3], THING = [false, false, true, true, true, true];
  let gtSeg = null, Q = null, rule = 0;
  function build() {
    gtSeg = new Int8Array(P);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = y <= 13 ? 0 : 1;
      if (carA(x, y)) s = 2; else if (carB(x, y)) s = 3; else if (pers(x, y)) s = 4; else if (far(x, y)) s = 5;
      gtSeg[y * W + x] = s;
    }
    const seg = (k) => (x, y) => gtSeg[y * W + x] === k;
    const sm = (f) => softMask(W, H, f, 0.03, 0.97);
    /* class probabilities over [sky, road, car, person, no object] */
    Q = [
      { p: [0.92, 0.02, 0.01, 0.01, 0.04], m: sm(seg(0)) },
      { p: [0.02, 0.90, 0.03, 0.01, 0.04], m: sm(seg(1)) },
      { p: [0.01, 0.04, 0.85, 0.02, 0.08], m: sm(carA) },
      { p: [0.01, 0.05, 0.75, 0.02, 0.17], m: sm(carB) },
      { p: [0.05, 0.02, 0.03, 0.60, 0.30], m: sm(pers) },
      { p: [0.02, 0.05, 0.03, 0.35, 0.55], m: sm(far) },
      { p: [0.01, 0.04, 0.48, 0.02, 0.45], m: sm(rect(6, 16, 19, 24)), dup: true },
      { p: [0.03, 0.03, 0.03, 0.01, 0.90], m: sm((x, y) => (x - 34) ** 2 + (y - 6) ** 2 < 14) }
    ];
  }
  const top = (p) => p.indexOf(Math.max(...p));
  /* semantic: marginalize (argmax over classes of sum_i p_i(c) m_i) or hard assignment */
  function semantic(qs, thr) {
    const out = new Int8Array(P).fill(-1);
    if (rule === 0) {
      for (let i = 0; i < P; i++) { let best = 0, bv = -1; for (let c = 0; c < K; c++) { let s = 0; for (const q of qs) s += q.p[c] * q.m[i]; if (s > bv) { bv = s; best = c; } } out[i] = best; }
    } else {
      const keep = qs.filter(q => top(q.p) !== K && q.p[top(q.p)] > thr);
      for (let i = 0; i < P; i++) { let bv = -1, c = -1; for (const q of keep) { const v = q.p[top(q.p)] * q.m[i]; if (v > bv) { bv = v; c = top(q.p); } } out[i] = c; }
    }
    return out;
  }
  /* panoptic: Mask2Former's panoptic_inference */
  function panoptic(qs, thr, ovl) {
    const keep = qs.map((q, k) => ({ q, k: Q.indexOf(q), c: top(q.p) })).filter(o => o.c !== K && o.q.p[o.c] > thr);
    const ids = new Int8Array(P).fill(-1), out = new Int8Array(P).fill(-1);
    if (!keep.length) return { out, segs: [], keep, dropped: 0 };
    for (let i = 0; i < P; i++) { let bv = -1, b = -1; keep.forEach((o, j) => { const v = o.q.p[o.c] * o.q.m[i]; if (v > bv) { bv = v; b = j; } }); ids[i] = b; }
    const segs = [], stuffMem = {}; let dropped = 0;
    keep.forEach((o, j) => {
      let area = 0, orig = 0, got = 0;
      for (let i = 0; i < P; i++) { if (ids[i] === j) area++; if (o.q.m[i] >= 0.5) { orig++; if (ids[i] === j) got++; } }
      if (!(area > 0 && orig > 0 && got > 0)) return;
      if (area / orig < ovl) { dropped++; return; }
      let sid;
      if (o.c <= 1 && stuffMem[o.c] !== undefined) sid = stuffMem[o.c];
      else { sid = segs.length; segs.push({ c: o.c, k: o.k }); if (o.c <= 1) stuffMem[o.c] = sid; }
      for (let i = 0; i < P; i++) if (ids[i] === j && o.q.m[i] >= 0.5) out[i] = sid;
    });
    return { out, segs, keep, dropped };
  }
  function miou(sem) {
    return [0, 1, 2, 3].map(c => { let I = 0, U = 0; for (let i = 0; i < P; i++) { const a = SEG_CLS[gtSeg[i]] === c, b = sem[i] === c; if (a && b) I++; if (a || b) U++; } return U ? I / U : 1; });
  }
  function pq(pan) {
    const gts = [0, 1, 2, 3, 4, 5].map(s => ({ c: SEG_CLS[s], cells: [] }));
    for (let i = 0; i < P; i++) gts[gtSeg[i]].cells.push(i);
    const preds = pan.segs.map((s, sid) => ({ c: s.c, cells: [] }));
    for (let i = 0; i < P; i++) if (pan.out[i] >= 0) preds[pan.out[i]].cells.push(i);
    let TP = 0, FP = 0, FN = 0;
    const per = [0, 1, 2, 3].map(c => {
      const G = gts.filter(g => g.c === c), Pr = preds.filter(p => p.c === c && p.cells.length);
      let tp = 0, sum = 0; const gUsed = new Set(), pUsed = new Set();
      Pr.forEach((p, pi) => { const ps = new Set(p.cells); G.forEach((g, gi) => { let I = 0; g.cells.forEach(v => { if (ps.has(v)) I++; }); const u = I / (g.cells.length + p.cells.length - I); if (u > 0.5) { tp++; sum += u; gUsed.add(gi); pUsed.add(pi); } }); });
      const fp = Pr.length - pUsed.size, fn = G.length - gUsed.size; TP += tp; FP += fp; FN += fn;
      const den = tp + 0.5 * fp + 0.5 * fn;
      return den ? sum / den : 0;
    });
    return { pq: per.reduce((a, b) => a + b, 0) / 4, per, TP, FP, FN };
  }
  function build2() {
    $("#s76QiQ").innerHTML = Q.map((q, k) => `<figure id="s76QiF${k}"><canvas id="s76QiC${k}" role="img" aria-label="Soft mask of query ${k}"></canvas><figcaption>q${k} · ${top(q.p) === K ? "∅" : CLS[top(q.p)]} ${f2(q.p[top(q.p)]).replace(/^0/, "")}</figcaption></figure>`).join("");
    $("#s76QiOut").innerHTML = ["Semantic output", "Panoptic output", "Ground truth"].map((t, k) => `<figure><canvas id="s76QiO${k}" role="img" aria-label="${t}"></canvas><figcaption id="s76QiL${k}">${t}</figcaption></figure>`).join("");
  }
  function render() {
    const thr = +$("#s76QiT").value, ovl = +$("#s76QiO").value, dup = $("#s76QiD").checked;
    $("#s76QiTOut").textContent = thr.toFixed(2); $("#s76QiOOut").textContent = ovl.toFixed(2);
    const qs = Q.filter(q => dup || !q.dup);
    const surf = rgbOf("--surface"), acc = rgbOf("--accent"), sunk = rgbOf("--sunk");
    const cc = CLS_VAR.map(rgbOf), sc = SEG_VAR.map(rgbOf);
    Q.forEach((q, k) => { $("#s76QiF" + k).classList.toggle("s76-off", !dup && q.dup); paint($("#s76QiC" + k), W, H, (x, y) => mix(acc, surf, q.m[y * W + x])); });
    const sem = semantic(qs, thr), pan = panoptic(qs, thr, ovl);
    paint($("#s76QiO0"), W, H, (x, y) => { const v = sem[y * W + x]; return v < 0 ? sunk : cc[v]; });
    paint($("#s76QiO1"), W, H, (x, y) => { const v = pan.out[y * W + x]; return v < 0 ? sunk : sc[pan.segs[v].k]; });
    paint($("#s76QiO2"), W, H, (x, y) => sc[gtSeg[y * W + x]]);
    $("#s76QiL0").textContent = rule === 0 ? "Semantic: marginalize" : "Semantic: hard assign";
    $("#s76QiL1").textContent = "Panoptic (void: background)";
    const iou = miou(sem), mi = iou.reduce((a, b) => a + b, 0) / 4, p = pq(pan);
    let farPx = 0; for (let i = 0; i < P; i++) if (gtSeg[i] === 5 && sem[i] === 3) farPx++;
    $("#s76QiRes").innerHTML = resHTML([
      ["Semantic mIoU", (100 * mi).toFixed(1) + "%", "IoU: " + iou.map((v, c) => CLS[c] + " " + f2(v)).join(" · ")],
      ["Far person (semantic)", farPx + " of 18 px", "pixels labelled person"],
      ["Panoptic PQ", f3(p.pq), "per class: " + p.per.map((v, c) => CLS[c] + " " + f2(v)).join(" · ")],
      ["Segments", `TP ${p.TP} · FP ${p.FP} · FN ${p.FN}`, `${pan.keep.length} queries pass the threshold, ${pan.dropped} dropped by the overlap rule`]
    ]);
  }
  function init() {
    build(); build2();
    segInit("s76QiR", 0, v => { rule = v; render(); });
    ["#s76QiT", "#s76QiO"].forEach(s => $(s).addEventListener("input", render));
    $("#s76QiD").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= masked attention: attention share on the object ================= */
const Ma = (function () {
  const L = 4096;
  function render() {
    const a = 0.0005 * Math.pow(400, +$("#s76MaA").value / 100), D = +$("#s76MaG").value, r = +$("#s76MaR").value, pr = +$("#s76MaP").value;
    $("#s76MaAOut").textContent = a < 0.01 ? (100 * a).toFixed(2) + "%" : (100 * a).toFixed(1) + "%";
    $("#s76MaGOut").textContent = D.toFixed(1); $("#s76MaROut").textContent = Math.round(100 * r) + "%"; $("#s76MaPOut").textContent = Math.round(100 * pr) + "%";
    const e = Math.exp(D), sFull = a * e / (a * e + 1 - a), sMask = pr * e / (pr * e + 1 - pr), need = Math.log(9 * (1 - a) / a);
    const svg = $("#s76MaSvg"); svg.innerHTML = "";
    const X0 = 20, BW = 330;
    [["Standard cross-attention", sFull, "--muted", `normalized over all ${L.toLocaleString("en-US")} positions; object: ${Math.max(1, Math.round(a * L))} of them`],
     ["Masked attention", sMask, "--accent", `normalized over the previous mask only; it covers ${Math.round(100 * r)}% of the object`]].forEach(([l, v, c, sub], i) => {
      const y = 28 + i * 74;
      txt(svg, { x: X0, y: y - 8 }, l, "font-size:14px;font-weight:600");
      svgEl("rect", { x: X0, y, width: BW, height: 24, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: X0, y, width: Math.max(1, BW * v), height: 24, fill: css(c), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: X0 + BW + 8, y: y + 17 }, (100 * v).toFixed(0) + "%", "font-size:14px");
      txt(svg, { x: X0, y: y + 40 }, sub, "font-size:11.5px;fill:" + css("--muted"));
    });
    svgEl("line", { x1: X0 + 0.9 * BW, y1: 14, x2: X0 + 0.9 * BW, y2: 160, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: X0 + 0.9 * BW, y: 176, "text-anchor": "middle" }, "90%", "font-size:12px");
    $("#s76MaRes").innerHTML = resHTML([
      ["On the object, standard", (100 * sFull).toFixed(1) + "%", `Δ = ${D.toFixed(1)}, object ${(100 * a).toFixed(2)}% of the map`],
      ["On the object, masked", (100 * sMask).toFixed(1) + "%", `${Math.round(100 * pr)}% of the mask is object`],
      ["Δ for 90%, standard", need.toFixed(1), "ln(9(1 − a)/a): grows as the object shrinks"],
      ["Object positions read", Math.round(100 * r) + "%", "masked attention cannot read what the previous mask missed"]
    ]);
  }
  function init() { ["#s76MaA", "#s76MaG", "#s76MaR", "#s76MaP"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= point-sampled mask loss ================= */
const Pt = (function () {
  const F = 128, S = 32, N = F * F, KS = [16, 32, 49, 64, 98, 128, 196, 256, 392, 512, 784, 1024, 1568, 2048, 3136, 4096], OVER = 3;
  let gt = null, prob = null, bceMap = null, unc = null, band = null, full = null, mode = 1, draw = 1;
  function prepare() {
    gt = new Float64Array(N);
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
      const body = ((x - 58) / 34) ** 2 + ((y - 70) / 26) ** 2 <= 1, hole = ((x - 50) / 8) ** 2 + ((y - 74) / 6) ** 2 <= 1;
      const arm = x >= 88 && x <= 118 && Math.abs(y - 40 - (x - 88) * 0.25) <= 2.5;
      gt[y * F + x] = (body && !hole) || arm ? 1 : 0;
    }
    /* stride-4 logits: cell coverage mapped to a logit, plus fixed seeded noise */
    const r = rngU(7), lg = new Float64Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let s = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) s += gt[(4 * j + y) * F + 4 * i + x];
      lg[j * S + i] = 8 * (s / 16 - 0.5) + (r() - 0.5) * 1.0;
    }
    /* bilinear read of the stride-4 logits at each full-resolution pixel centre (align_corners = False) */
    const at = (u, v) => { const x = u * S - 0.5, y = v * S - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; const g = (i, j) => lg[Math.min(S - 1, Math.max(0, j)) * S + Math.min(S - 1, Math.max(0, i))]; return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy; };
    prob = new Float64Array(N); bceMap = new Float64Array(N); unc = new Float64Array(N);
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
      const z = at((x + 0.5) / F, (y + 0.5) / F), t = gt[y * F + x], i = y * F + x;
      prob[i] = 1 / (1 + Math.exp(-z)); bceMap[i] = Math.max(z, 0) - z * t + Math.log1p(Math.exp(-Math.abs(z))); unc[i] = -Math.abs(z);
    }
    band = new Uint8Array(N);
    for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
      let e = 0; for (let dy = -4; dy <= 4 && !e; dy++) for (let dx = -4; dx <= 4; dx++) { const u = x + dx, v = y + dy; if (u >= 0 && u < F && v >= 0 && v < F && gt[v * F + u] !== gt[y * F + x]) { e = 1; break; } }
      band[y * F + x] = e;
    }
    const all = new Int32Array(N); for (let i = 0; i < N; i++) all[i] = i;
    full = estimate(all);
    let bl = 0, tot = 0, bn = 0; for (let i = 0; i < N; i++) { tot += bceMap[i]; if (band[i]) { bl += bceMap[i]; bn++; } }
    full.bandShare = bl / tot; full.bandFrac = bn / N;
  }
  function estimate(idx) {
    let b = 0, num = 0, den = 0, nb = 0;
    for (let k = 0; k < idx.length; k++) { const i = idx[k], p = prob[i], t = gt[i]; b += bceMap[i]; num += p * t; den += p + t; nb += band[i]; }
    return { bce: b / idx.length, dice: 1 - (2 * num + 1) / (den + 1), band: nb / idx.length };
  }
  /* uniform: K random pixels; importance (PointRend, Mask2Former): 3K random candidates, keep the beta*K most uncertain, add (1 - beta)K random */
  function sample(K, imp, beta, r) {
    const idx = new Int32Array(K);
    if (!imp) { for (let k = 0; k < K; k++) idx[k] = Math.floor(r() * N); return { idx, nImp: 0 }; }
    const nC = OVER * K, cand = new Int32Array(nC); for (let k = 0; k < nC; k++) cand[k] = Math.floor(r() * N);
    const nI = Math.round(beta * K);
    const order = Array.from(cand).sort((a, b) => unc[b] - unc[a]);
    for (let k = 0; k < nI; k++) idx[k] = order[k];
    for (let k = nI; k < K; k++) idx[k] = Math.floor(r() * N);
    return { idx, nImp: nI };
  }
  function stats(K, imp, beta, seed) {
    const R = K > 1000 ? 100 : 200, r = rngU(seed), xs = [], ds = [], bs = [];
    for (let t = 0; t < R; t++) { const e = estimate(sample(K, imp, beta, r).idx); xs.push(e.bce); ds.push(e.dice); bs.push(e.band); }
    const m = (a) => a.reduce((s, v) => s + v, 0) / a.length, sd = (a) => { const u = m(a); return Math.sqrt(a.reduce((s, v) => s + (v - u) ** 2, 0) / (a.length - 1)); };
    return { xs, bm: m(xs), bs: sd(xs), dm: m(ds), dsd: sd(ds), band: m(bs), R };
  }
  function render() {
    const K = KS[+$("#s76PtK").value], beta = +$("#s76PtB").value;
    $("#s76PtKOut").textContent = K.toLocaleString("en-US"); $("#s76PtBOut").textContent = beta.toFixed(2);
    $("#s76PtB").disabled = mode === 0;
    const r = rngU(1000 + draw), s = sample(K, mode === 1, beta, r), e = estimate(s.idx);
    /* canvas: predicted probability, ground-truth boundary, sampled points */
    const cv = $("#s76PtCv"), Z = 2, g = cv.getContext("2d"); cv.width = F * Z; cv.height = F * Z;
    const surf = rgbOf("--surface"), acc = rgbOf("--accent"), ink = rgbOf("--ink"), hot = rgbOf("--hot"), good = rgbOf("--good");
    const d = g.createImageData(F * Z, F * Z);
    for (let y = 0; y < F * Z; y++) for (let x = 0; x < F * Z; x++) {
      const i = Math.floor(y / Z) * F + Math.floor(x / Z), xi = Math.floor(x / Z), yi = Math.floor(y / Z);
      const edge = gt[i] === 1 && ((xi > 0 && !gt[i - 1]) || (xi < F - 1 && !gt[i + 1]) || (yi > 0 && !gt[i - F]) || (yi < F - 1 && !gt[i + F]));
      const c = edge ? ink : mix(acc, surf, 0.65 * prob[i]); const o = 4 * (y * F * Z + x);
      d.data[o] = c[0]; d.data[o + 1] = c[1]; d.data[o + 2] = c[2]; d.data[o + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    const dot = (i, col) => { g.fillStyle = `rgb(${col.join(",")})`; g.fillRect((i % F) * Z - 1, Math.floor(i / F) * Z - 1, 3, 3); };
    for (let k = 0; k < K; k++) dot(s.idx[k], k < s.nImp ? hot : good);
    /* spread of the estimate over repeated draws */
    const su = stats(K, false, beta, 7), si = stats(K, true, beta, 11);
    const svg = $("#s76PtSvg"); svg.innerHTML = "";
    const lo = 0, hi = Math.max(0.16, ...su.xs, ...si.xs) * 1.05, X0 = 92, XW = 290, xp = (v) => X0 + XW * (v - lo) / (hi - lo);
    [["uniform", su, "--good"], ["importance", si, "--hot"]].forEach(([l, st, c], row) => {
      const y = 18 + row * 34;
      txt(svg, { x: 4, y: y + 14 }, l, "font-size:12.5px");
      st.xs.forEach(v => svgEl("line", { x1: xp(v), x2: xp(v), y1: y, y2: y + 20, stroke: css(c), "stroke-opacity": 0.35 }, svg));
      svgEl("line", { x1: xp(st.bm), x2: xp(st.bm), y1: y - 3, y2: y + 23, stroke: css(c), "stroke-width": 2.5 }, svg);
    });
    svgEl("line", { x1: xp(full.bce), x2: xp(full.bce), y1: 10, y2: 92, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    svgEl("line", { x1: X0, x2: X0 + XW, y1: 92, y2: 92, stroke: css("--line") }, svg);
    for (let v = 0; v <= hi + 1e-9; v += 0.04) { svgEl("line", { x1: xp(v), x2: xp(v), y1: 92, y2: 96, stroke: css("--line") }, svg); txt(svg, { x: xp(v), y: 108, "text-anchor": "middle" }, v.toFixed(2), "font-size:11px;fill:" + css("--muted")); }
    txt(svg, { x: xp(full.bce) + 4, y: 9 }, "full resolution " + f3(full.bce), "font-size:11px");
    const st = mode === 1 ? si : su;
    $("#s76PtRes").innerHTML = resHTML([
      ["Full-resolution loss", `BCE ${f3(full.bce)} · Dice ${f3(full.dice)}`, `all ${N.toLocaleString("en-US")} pixels`],
      ["This draw", `BCE ${f3(e.bce)} · Dice ${f3(e.dice)}`, `${K.toLocaleString("en-US")} points, ${mode ? s.nImp + " chosen by uncertainty" : "all uniform"}`],
      [`Over ${st.R} draws`, `BCE ${f3(st.bm)} ± ${f3(st.bs)}`, `Dice ${f3(st.dm)} ± ${f3(st.dsd)} (mean ± standard deviation)`],
      ["Points near the boundary", `${Math.round(100 * st.band)}%`, `the band holds ${Math.round(100 * full.bandFrac)}% of pixels and ${Math.round(100 * full.bandShare)}% of the full BCE`],
      ["Values kept per mask", `${K.toLocaleString("en-US")} of ${N.toLocaleString("en-US")}`, `${(N / K).toFixed(1)}× fewer than full resolution`],
      ["Mask2Former scale", "12,544 of 1,048,576", "per mask and supervised layer: 49 KiB instead of 4 MiB in float32 (84×)"]
    ]);
  }
  function init() {
    prepare();
    segInit("s76PtM", mode, v => { mode = v; render(); });
    ["#s76PtK", "#s76PtB"].forEach(s => $(s).addEventListener("input", render));
    $("#s76PtGo").addEventListener("click", () => { draw++; render(); });
    render();
  }
  return { init, render };
})();

/*@@DATA@@*/

/* ================= boot ================= */
Course.lesson({
  id: "m07-l06",
  setup() {
    Hm.init(); Qi.init(); Ma.init(); Pt.init();
    Course.onTheme(() => { Hm.render(); Qi.render(); Ma.render(); Pt.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
