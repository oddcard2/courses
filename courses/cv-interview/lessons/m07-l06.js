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
    let h = `<div class="scroll-x"><table class="s76-hmt"><thead><tr><th scope="col" class="muted small">q \\ GT</th>`;
    GT.forEach((g, i) => { h += `<th scope="col"><canvas class="s76-mc" id="s76HmG${i}" role="img" aria-label="Ground-truth mask ${g.n}"></canvas><span>${g.n} · ${CLS[g.c]}</span></th>`; });
    h += `</tr></thead><tbody>`;
    Q.forEach((q, j) => {
      const top = q.p.indexOf(Math.max(...q.p));
      h += `<tr><th scope="row"><canvas class="s76-mc" id="s76HmQ${j}" role="img" aria-label="Mask of query ${j}"></canvas><span>q${j}</span><span class="muted">${top === 2 ? "∅" : CLS[top]} ${f2(q.p[top]).replace(/^0/, "")}</span></th>`;
      GT.forEach((g, i) => { h += `<td><button type="button" class="s76-cell" data-i="${i}" data-j="${j}" aria-label="Cost of segment ${g.n} and query ${j}"></button></td>`; });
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
      { p: [0.01, 0.04, 0.85, 0.02, 0.08], m: sm(rect(7, 17, 17, 25)) },   // car A, mask misses its left end
      { p: [0.01, 0.05, 0.75, 0.02, 0.17], m: sm(carB) },
      { p: [0.05, 0.02, 0.03, 0.60, 0.30], m: sm(pers) },
      { p: [0.02, 0.05, 0.03, 0.35, 0.55], m: sm(far) },
      { p: [0.01, 0.04, 0.48, 0.02, 0.45], m: sm(rect(3, 16, 11, 25)), dup: true },   // weak second query on car A's left end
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
    const X0 = 10, BW = 320;
    [["Standard cross-attention", sFull, "--muted", `over all ${L.toLocaleString("en-US")} positions; ${Math.max(1, Math.round(a * L))} are object`],
     ["Masked attention", sMask, "--accent", `over the mask only; it holds ${Math.round(100 * r)}% of the object`]].forEach(([l, v, c, sub], i) => {
      const y = 34 + i * 70;
      txt(svg, { x: X0, y: y - 8 }, l, "font-size:14px;font-weight:600");
      svgEl("rect", { x: X0, y, width: BW, height: 24, fill: "none", stroke: css("--line") }, svg);
      svgEl("rect", { x: X0, y, width: Math.max(1, BW * v), height: 24, fill: css(c), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: X0 + BW + 6, y: y + 17 }, (100 * v).toFixed(1) + "%", "font-size:13px");
      svgEl("line", { x1: X0 + 0.9 * BW, y1: y - 4, x2: X0 + 0.9 * BW, y2: y + 28, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
      txt(svg, { x: X0, y: y + 40 }, sub, "font-size:11.5px;fill:" + css("--muted"));
    });
    txt(svg, { x: X0 + 0.9 * BW, y: 12, "text-anchor": "middle" }, "90%", "font-size:12px");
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
      [`Over ${st.R} draws`, `BCE ${f3(st.bm)} ± ${st.bs.toFixed(4)}`, `Dice ${f3(st.dm)} ± ${st.dsd.toFixed(4)} (mean ± standard deviation)`],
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

/* ================= cheat sheet ================= */
const CARDS = [
  ["Mask classification", "Output N pairs (class distribution over K + ∅, binary mask). Semantic, instance and panoptic differ only in targets and post-processing. Per-pixel = special case N = K, fixed classes, softmax masks."],
  ["MaskFormer architecture", "Backbone → pixel decoder (FPN-style, 256-d per-pixel embeddings at stride 4) + 6-layer transformer decoder, N = 100 queries on stride-32 features → class (K + 1) and 256-d mask embedding; mᵢ = σ(eᵢᵀ E_pixel)."],
  ["Matching cost", "−p̂ᵢ(cⱼ) + mask cost, no boxes. MaskFormer: focal × 20 + Dice × 1. Mask2Former: class 2, BCE 5, Dice 5. ∅ weight 0.1 in the loss. Deep supervision on every layer."],
  ["Why focal/BCE and Dice", "Per-pixel term: averages over pixels, calibrates each one, barely sees small objects. Dice: relative overlap per mask, size-invariant. Drop Dice and small objects get matched by class alone."],
  ["Semantic inference", "argmax over c of Σᵢ p̂ᵢ(c) mᵢ[h, w] (marginalize). Beat hard assignment by 0.9–2.1 mIoU; hard assignment slightly better on PQ."],
  ["Panoptic inference", "Keep non-∅ queries above a confidence threshold (0.8 COCO); pixel → argmaxᵢ p̂ᵢ mᵢ, kept where mᵢ ≥ 0.5; drop segments whose won area is < 80% of their own mask; merge stuff of one class; rest void."],
  ["Many classes", "MaskFormer vs same-module per-pixel model: Cityscapes (19) +0.0 mIoU, ADE20K (150) +2.6, COCO-Stuff (171) +2.9, ADE20K-Full (847) +3.5. 100 queries best; 1000 collapse."],
  ["Masked attention", "Cross-attention only inside the previous layer's mask (σ > 0.5, resized, detached); −∞ elsewhere; empty rows unblocked. Removing it: −5.9 AP, −4.8 PQ, −1.7 mIoU (R50)."],
  ["Mask2Former decoder", "Round robin over stride 32, 16, 8 features, 3 rounds = 9 layers (+ M₀ from learnable query features); cross-attn → self-attn → FFN; no dropout; MSDeformAttn pixel decoder."],
  ["Point-sampled loss", "K = 112² = 12,544 points. Matching: shared uniform points. Loss: importance sampling (3K candidates, 75% most uncertain by −|logit|, 25% uniform). Memory 18 → 6 GB per image."],
  ["Mask2Former results", "R50, 50 epochs: 51.9 PQ, 43.7 AP, 47.2 mIoU. Swin-L: 57.8 PQ, 50.1 AP (200 queries, 100 epochs), 56.1 / 57.3 mIoU. 226 GFLOPs, 8.6 fps (R50 panoptic)."],
  ["After Mask2Former", "OneFormer: one model, task token, trained once. Mask DINO: DINO + mask branch (41.4 AP at 12 epochs, R50). Video: 3D masks, shared queries, 60.4 AP YTVIS-19. Open vocabulary: classifier → text similarity."],
  ["Attention share", "s = a e^Δ / (a e^Δ + 1 − a); 90% needs Δ ≥ ln(9(1 − a)/a): 4.4, 6.8, 9.1 for a = 10%, 1%, 0.1%. Masked: a → mask precision π."]
];

/* ================= questions ================= */
const QS = [
  { id: "idea", type: "single", diff: 1,
    stem: "<p>What is the core idea of MaskFormer?</p>",
    options: [
      ["Classify every pixel with a transformer instead of a CNN", "That is still per-pixel classification; MaskFormer changes the output, not only the network."],
      ["Predict a fixed-size set of (class, binary mask) pairs, trained with one-to-one matching, so semantic, instance and panoptic segmentation share one model and loss", "Correct. Only the targets and a few lines of post-processing differ between tasks."],
      ["Detect boxes first, then predict a mask inside each box", "That is Mask R-CNN (lesson 7.5); MaskFormer uses no boxes."],
      ["Refine per-pixel predictions with a CRF on transformer features", "CRFs belong to early DeepLab (lesson 7.4)."]
    ], correct: [1],
    explain: "<p>Per-pixel classification is the special case N = K with fixed classes and softmax masks.</p>" },
  { id: "manycls", type: "single", diff: 1,
    stem: "<p>MaskFormer was compared with a per-pixel model built from the same modules. Where was its mIoU gain largest?</p>",
    options: [
      ["Cityscapes, 19 classes", "No mIoU gain there (78.5 against 78.5), although PQ on stuff rose by 2.9."],
      ["ADE20K-Full, 847 classes", "Correct: +3.5 mIoU (13.9 → 17.4). The gain grows with the number of classes: +2.6 on ADE20K (150), +2.9 on COCO-Stuff (171)."],
      ["PASCAL VOC, 21 classes", "Not in the comparison; with few classes, the paper's trend predicts a small gain."],
      ["The gain was the same everywhere", "It grew with the class count, from 0 to 3.5 mIoU."]
    ], correct: [1],
    explain: "<p>A class decided once per segment, from a query that has seen the whole region, handles fine-grained classes better than independent per-pixel decisions; the paper states this as a hypothesis.</p>" },
  { id: "tasks", type: "multi", diff: 1,
    stem: "<p>With MaskFormer or Mask2Former, what changes between semantic, instance and panoptic segmentation? Select all that apply.</p>",
    options: [
      ["The training targets (one mask per class, per thing instance, or per thing instance and stuff class)", "Correct."],
      ["The post-processing (marginalization, top-k pairs with mask scores, or hard assignment with overlap filtering)", "Correct."],
      ["The loss function", "Same loss for all three: class cross-entropy plus mask terms on matched queries."],
      ["The architecture of the decoder", "Same architecture; that is the point of a unified model."],
      ["In Mask2Former, the trained weights", "Correct: Mask2Former is trained once per task; only OneFormer trains one model for all three."]
    ], correct: [0, 1, 4],
    explain: "<p>\"Universal\" in Mask2Former means one architecture and recipe; the weights are still task-specific (the paper's limitations section).</p>" },
  { id: "maskcomp", type: "single", diff: 2,
    stem: "<p>How does MaskFormer compute the mask of query i?</p>",
    options: [
      ["A separate small decoder per query upsamples its own features", "That would cost N times more; masks share one dense map."],
      ["σ of the dot product between the query's 256-d mask embedding and the 256-d per-pixel embedding at each stride-4 position", "Correct. All N masks come from one matrix product."],
      ["RoIAlign on the query's predicted box, then a 28 × 28 mask head", "There are no boxes in MaskFormer."],
      ["Thresholding the query's cross-attention map", "That is closer to DETR's panoptic head, which upsampled attention maps; MaskFormer uses mask embeddings."]
    ], correct: [1],
    explain: "<p>The same \"shared map times per-instance vector\" structure as YOLACT and SOLOv2 (lesson 7.5), but the vector comes from a query that attended to the whole image.</p>" },
  { id: "marg", type: "numeric", diff: 2,
    stem: "<p>Three queries cover a pixel. q1: car 0.5, truck 0.3, ∅ 0.2, mask 0.9. q2: car 0.1, truck 0.6, ∅ 0.3, mask 0.7. q3: car 0.4, truck 0.1, ∅ 0.5, mask 0.5. What is the marginalized score of \"car\" at this pixel, Σᵢ p̂ᵢ(car) mᵢ? Two decimals.</p>",
    answer: 0.72, tol: 0.005, unit: "",
    mistakes: { 0.52: "That leaves out q3. Marginalization uses every query, even one whose top class is ∅.", 0.45: "That is only q1's contribution; the sum runs over all queries.", 1.0: "That adds the class probabilities without the masks." },
    explain: "<p>0.5 × 0.9 + 0.1 × 0.7 + 0.4 × 0.5 = 0.45 + 0.07 + 0.20 = 0.72. Truck gets 0.27 + 0.42 + 0.05 = 0.74, so marginalization labels the pixel truck. Hard assignment drops q3 (top class ∅) and compares 0.5 × 0.9 = 0.45 (q1, car) with 0.6 × 0.7 = 0.42 (q2, truck): car. The two rules disagree.</p>" },
  { id: "nq", type: "single", diff: 2,
    stem: "<p>In MaskFormer's ablation on ADE20K-Full (847 classes), which number of queries gave the best mIoU?</p>",
    options: [
      ["847, one per class", "Queries are not class slots; 1000 queries collapsed to 8.0 mIoU."],
      ["100", "Correct (16.0 mIoU); 100 was also best on ADE20K and COCO-Stuff."],
      ["20", "20 reached 14.1, lower but not far behind."],
      ["1000", "The worst: 8.0 mIoU."]
    ], correct: [1],
    explain: "<p>N should exceed the number of segments per image, not the number of classes. With one-to-one matching, many more queries means far fewer positives per query.</p>" },
  { id: "share", type: "numeric", diff: 3,
    stem: "<p>Under standard softmax cross-attention, an object covers 1% of the positions and its attention logits exceed the background's by Δ. What Δ is needed for 90% of the attention to land on the object? One decimal.</p>",
    answer: 6.8, tol: 0.06, unit: "",
    mistakes: { 4.6: "That is ln 99, the Δ for a 50% share. The 90% target adds a factor 9: ln(9 × 99).", 2.2: "That is ln 9, which ignores the object's small area.", 4.4: "That is the answer for an object covering 10% of the positions." },
    explain: "<p>s = a e^Δ / (a e^Δ + 1 − a) ≥ 0.9 → e^Δ ≥ 9(1 − a)/a = 891 → Δ ≥ 6.79. Masked attention replaces a by the mask's precision, so the object dominates even at Δ = 0.</p>" },
  { id: "nan", type: "code", diff: 3,
    stem: "<p>A masked-attention re-implementation produces NaNs for some queries early in training. Why, and what is the fix?</p><pre><code>attn_mask = (mask_logits.sigmoid() &lt; 0.5)   # True = blocked\nscores = q @ k.transpose(-1, -2)\nscores = scores.masked_fill(attn_mask, float(\"-inf\"))\nattn = scores.softmax(-1)</code></pre>",
    options: [
      ["The threshold should be 0.9", "A higher threshold blocks more positions and makes empty rows more frequent."],
      ["A query whose mask has no value above 0.5 at this resolution has every score at −inf, and softmax of an all −inf row is 0/0. Unblock such rows: attn_mask[attn_mask.all(-1)] = False, as the official code does.", "Correct. The query then falls back to standard cross-attention for this layer."],
      ["Use log_softmax instead of softmax", "log_softmax of an all −inf row is also undefined."],
      ["Resize the mask with nearest-neighbour interpolation instead of bilinear", "The resizing method does not prevent masks that are empty at stride 32, for example for small objects."]
    ], correct: [1],
    explain: "<p>Official code: <code>attn_mask[torch.where(attn_mask.sum(-1) == attn_mask.shape[-1])] = False</code>. The mask is also detached.</p>" },
  { id: "pool", type: "single", diff: 2,
    stem: "<p>In Mask2Former's table 4c (ResNet-50), standard cross-attention gives 37.8 AP, mask pooling (averaging features inside the predicted mask, no attention) 43.1, and masked attention 43.7. What does this suggest?</p>",
    options: [
      ["Attention weights are the main source of the gain", "Pooling with no attention weights already recovers 5.3 of the 5.9 AP."],
      ["Restricting where a query reads, to its own mask, is most of the gain; attention weights within the mask add the rest", "Correct."],
      ["Masked attention mainly saves computation", "As implemented it computes the same scores; the benefit is where the weight goes."],
      ["Global context is essential for instance segmentation", "The global variant is the worst row."]
    ], correct: [1],
    explain: "<p>A soft spatial prior (SMCA, 37.9 AP) did almost nothing on COCO; a hard restriction to the mask did almost everything.</p>" },
  { id: "points", type: "multi", diff: 2,
    stem: "<p>Which statements about Mask2Former's point-sampled mask loss are true? Select all that apply.</p>",
    options: [
      ["It uses K = 112 × 112 = 12,544 points per mask", "Correct."],
      ["The matching cost uses one set of uniformly sampled points shared by all prediction–target pairs", "Correct: shared points make the costs comparable."],
      ["The loss uses importance sampling: 3K candidates, the 0.75K most uncertain plus 0.25K uniform", "Correct, PointRend's k = 3 and β = 0.75."],
      ["Predictions are first upsampled to full resolution, then sampled", "No: stride-4 predictions are read at the points by bilinear interpolation; avoiding the upsampling is the point."],
      ["It cut training memory per image from 18 GB to 6 GB without hurting accuracy", "Correct (table 5)."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Sampling points in the matching also improved accuracy in table 5 (43.1 against 41.0 AP with a full-mask loss).</p>" },
  { id: "mem", type: "numeric", diff: 3,
    stem: "<p>For one matched mask and one supervised decoder output, how many times fewer float32 values does a loss on 12,544 points store than a loss on the full 1024 × 1024 crop? Round to the nearest integer.</p>",
    answer: 84, tol: 1, unit: "×",
    mistakes: { 5.2: "That compares the points with the stride-4 map (65,536 values), the matching's resolution in MaskFormer. The loss was computed at full resolution.", 16: "That compares the full crop with the stride-4 map, not with the points.", 3: "That is the paper's whole-model memory saving (18 GB → 6 GB), which includes the backbone and decoder." },
    explain: "<p>1,048,576 / 12,544 = 83.6: 4 MiB against 49 KiB per tensor. The whole-model saving is 3× because the rest of the network's memory is unchanged.</p>" },
  { id: "bias", type: "single", diff: 3,
    stem: "<p>A colleague checks a Mask2Former re-implementation and finds that the importance-sampled BCE is about twice the BCE computed on the full-resolution mask, on every image. What do you tell them?</p>",
    options: [
      ["There is a bug: a sampled loss must match the full loss on average", "That holds for uniform sampling only."],
      ["Expected: without re-weighting, importance sampling estimates Σ q(x) ℓ(x), a boundary-weighted loss that is larger than the uniform mean, because uncertain pixels have larger losses", "Correct. Mask2Former optimizes this biased loss on purpose; the matching uses uniform points."],
      ["Increase K until the two agree", "More points reduce the spread, not the bias."],
      ["Switch the loss to uniform sampling to fix it", "Uniform points would remove the bias but also the focus on boundaries the method wants."]
    ], correct: [1],
    explain: "<p>In this lesson's widget the importance estimate is about 0.09 against 0.039 for the full-resolution BCE. PointRend's ablation shows that mild bias helps (+0.4 AP over uniform) and heavy bias hurts (−1.5).</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["FCN: per-pixel classification", "Mask R-CNN", "DETR", "MaskFormer", "Mask2Former", "OneFormer"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>2015 → 2017 → 2020 → 2021 → 2022 (CVPR; arXiv December 2021) → 2023.</p>" },
  { id: "nodice", type: "single", diff: 3,
    stem: "<p>You remove the Dice term from Mask2Former's matching cost (keeping class 2 and BCE 5). Which failure do you expect first?</p>",
    options: [
      ["Large stuff regions get split between queries", "Large regions dominate a per-pixel average, so BCE still matches them well."],
      ["Small objects get matched to confident queries with badly placed masks, because their mask errors are a tiny part of a per-pixel average and the class term decides", "Correct. In the lesson's matching widget the thin person flips from the accurate mask (q1) to the confident misplaced one (q0)."],
      ["Training produces NaNs", "Nothing in the cost becomes undefined."],
      ["Duplicate predictions appear at inference", "One-to-one matching still assigns one query per segment."]
    ], correct: [1],
    explain: "<p>BCE averages over all pixels, so a few dozen wrong pixels barely move it (0.035 against 0.186 in the widget, ×5); the class term differs by 0.5 × 2 = 1.0. Dice measures relative overlap per mask and sees the error as 0.39 against 0.92.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "mf", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain mask classification and the MaskFormer / Mask2Former architecture. Why can one model handle semantic, instance and panoptic segmentation, and what still differs between the tasks?",
    model: `<ul>
<li><b>Formulation:</b> the network outputs N (class distribution over K + ∅, binary mask) pairs. Semantic targets: one mask per class; instance: one per thing; panoptic: one per thing and per stuff class. Per-pixel classification is the special case N = K with fixed classes.</li>
<li><b>Architecture:</b> backbone → pixel decoder (FPN in MaskFormer, MSDeformAttn in Mask2Former) giving 256-d per-pixel embeddings at stride 4; transformer decoder with N = 100 queries; per query a linear class head and an MLP mask embedding; mask = σ(eᵀ E_pixel).</li>
<li><b>Training:</b> Hungarian matching with cost −p̂(c) + mask terms (focal 20 + Dice 1 in MaskFormer; class 2, BCE 5, Dice 5 on sampled points in Mask2Former); class cross-entropy with ∅ weight 0.1; deep supervision on every layer.</li>
<li><b>Inference:</b> semantic by marginalization argmax_c Σ p̂ᵢ(c) mᵢ; panoptic by confidence filter, per-pixel argmax of p̂·m, overlap filter and stuff merging; instance by top-k (query, class) pairs scored by class probability × mask score.</li>
<li><b>Mask2Former:</b> masked attention, round-robin stride 32/16/8 features, cross-attention first, learnable supervised queries, no dropout, point-sampled loss; 50 epochs instead of 300; best on all three tasks with Swin-L (57.8 PQ, 50.1 AP, 56.1 mIoU).</li>
<li><b>What still differs:</b> targets, post-processing and, in Mask2Former, the trained weights (OneFormer trains once with a task token).</li>
</ul>`,
    must: ["Set of (class, mask) pairs with ∅", "Pixel decoder, queries and dot-product masks", "Task-specific targets and inference"],
    nice: ["Matching cost and loss terms with weights", "Mask2Former's changes with ablation numbers"],
    senior: ["Per-pixel as a special case; when mask classification helps (many classes)", "Universal architecture is not one model; thresholds and query budget remain"],
    flags: ["Says MaskFormer predicts boxes", "Claims there is no post-processing at all", "Says one query per class"],
    follow: ["How does semantic inference treat two queries of the same class?", "Why does the class head have K + 1 outputs?", "How would you make the model open-vocabulary?"] },
  { id: "attn", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the share of cross-attention a query puts on an object that covers a fraction a of the positions, with a logit advantage Δ. Use it to argue why masked attention speeds up training and helps small objects, and state its caveats.",
    model: `<p>With n positions, a·n object positions with score ℓ + Δ and (1 − a)n background with score ℓ, the object's share is s = a e^Δ / (a e^Δ + 1 − a). For s ≥ 0.9: Δ ≥ ln(9(1 − a)/a) = 4.4 (a = 10%), 6.8 (1%), 9.1 (0.1%). A 32 × 32 object at stride 8 of a 512 image is 16 of 4,096 positions (0.39%): Δ ≥ 7.7.</p>
<p>At initialization Δ ≈ 0, so s ≈ a: the query reads almost only background, and the gradient that would raise Δ flows through the object's tiny weight, so learning is slow, worst for small objects.</p>
<p>Masked attention normalizes over the previous mask. With precision π, the object fraction inside the mask is π whatever a is: s = π e^Δ / (π e^Δ + 1 − π), 0.70 at Δ = 0 for π = 0.7. Queries read their object from the first layer (M₀ comes from the learnable query features).</p>
<p>Caveats: the mask's recall limits what can be read, so masks are re-predicted after every layer; empty masks fall back to global attention; compute is unchanged. Evidence: removing masked attention costs 5.9 AP, 4.8 PQ and 1.7 mIoU; Mask2Former trains in 50 epochs instead of 300 and gains 7.0 AP_S over MaskFormer.</p>`,
    must: ["Correct share formula", "Required Δ and its dependence on a", "Masked version depends on precision, not area"],
    nice: ["Numeric examples", "Recall caveat and re-prediction per layer"],
    senior: ["Link to convergence (300 → 50 epochs) and AP_S", "Empty-mask fallback; no compute saving"],
    flags: ["Claims masked attention mainly reduces FLOPs", "Wrong formula, for example forgetting the (1 − a) term"],
    follow: ["What happens if the first mask is badly wrong?", "How does this compare with deformable attention's local start?", "Why might mask pooling do almost as well?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A Mask2Former panoptic model fine-tuned on your factory images misses small parts (screws, about 10 pixels across) and sometimes outputs two segments for one long conveyor belt. Training loss looks normal. What do you check, in what order?",
    model: `<ul>
<li><b>Labels first:</b> are screws labelled as things, consistently, and is the belt a stuff class (or a thing with one instance)? A class that is stuff in some images and things in others produces exactly the split-belt symptom.</li>
<li><b>Resolution:</b> a 10-pixel screw is 2.5 cells at stride 4 and about 1 cell at stride 8: masks are coarse and at stride 32 the attention mask is empty, so those queries attend globally. Raise the input resolution or tile, and check the training crop and the jitter range.</li>
<li><b>Inference thresholds:</b> the confidence threshold (0.8 by default) may drop low-scored small segments, and the overlap rule may drop a belt piece or keep two. Tune both on validation data, per class if needed; check the stuff-merging step for the belt.</li>
<li><b>Query budget:</b> if an image holds 150 screws, 100 queries cannot represent them; raise N (with longer training) or tile.</li>
<li><b>Matching and loss:</b> keep Dice in the cost (small masks); check that point sampling is on and that K is not reduced so far that tiny masks get almost no points.</li>
<li><b>Measure:</b> PQ per class and by object size, PQ^Th against PQ^St.</li>
</ul>`,
    must: ["Label consistency (stuff against thing)", "Resolution and feature stride for small parts", "Inference thresholds and stuff merging"],
    nice: ["Query budget for crowded images", "Per-class and per-size evaluation"],
    senior: ["Empty attention masks at coarse strides for tiny objects", "Matching cost terms and point counts for small masks"],
    flags: ["Adds box NMS", "Only trains longer", "Changes the backbone first without looking at the data"],
    follow: ["How many queries for 300 screws, and what else changes?", "Would tiling break panoptic consistency? How do you merge?", "How do you decide whether the belt is stuff or a thing?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare a per-pixel model (DeepLabv3+), a top-down instance model (Mask R-CNN) and a query-based mask classifier (Mask2Former) on tasks covered, accuracy, cost, and deployment. When would you pick each?",
    model: `<ul>
<li><b>DeepLabv3+:</b> semantic only; no instances. Simple convolutions, exports everywhere; dilated backbones are not cheap (177 GFLOPs at 512 × 512 with R50 in MaskFormer's table). Equal to MaskFormer on Cityscapes mIoU; weaker with many classes.</li>
<li><b>Mask R-CNN:</b> instances with boxes, easy to extend (keypoints); 28 × 28 masks per box limit boundaries; NMS; panoptic needs an extra semantic branch and merging. R50: 37.2 AP at 36 epochs, 42.5 at 400; mature tooling, small data friendly.</li>
<li><b>Mask2Former:</b> all three tasks with one architecture; best accuracy (R50: 51.9 PQ, 43.7 AP, 47.2 mIoU); stride-4 masks for the whole image; no NMS but thresholds; 226 GFLOPs and 8.6 fps for R50 panoptic on a V100; custom deformable-attention ops complicate export; weaker on small objects; query budget.</li>
</ul>
<p><b>Choice:</b> real-time semantic segmentation on edge devices or few classes → per-pixel; instances with boxes, keypoints, small data or limited runtime support → Mask R-CNN or a YOLO segmentation head; many classes, panoptic output or best accuracy across tasks → Mask2Former; changing classes → an open-vocabulary mask classifier.</p>`,
    must: ["Task coverage of each", "Accuracy and cost trade-offs with numbers", "Deployment considerations"],
    nice: ["Many-class advantage", "Panoptic without merging heuristics"],
    senior: ["Operator support and export", "Small objects and query budget as Mask2Former's weak spots"],
    flags: ["Says Mask2Former needs NMS", "Says DeepLab separates instances", "Says Mask2Former is always cheaper or always more expensive"],
    follow: ["What would you ship on a phone?", "How would you add a new class later?", "How would you compare these models fairly on your data?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Mask2Former claims to be a universal segmentation architecture. Critically discuss the evidence: which ablations support which claims, what is not shown, and what you would ask the authors.",
    model: `<ul>
<li><b>Supported:</b> one architecture and recipe is best on panoptic, instance and semantic benchmarks (tables 1–3). Masked attention is the largest single factor (−5.9 AP, −4.8 PQ, −1.7 mIoU without it), and mask pooling recovers most of it, so restricting where queries read is the key. Round robin keeps stride-8 accuracy for fewer FLOPs. Point-sampled loss saves 3× memory at equal accuracy; point matching adds accuracy.</li>
<li><b>Caveats in the paper itself:</b> "universal" is one architecture, not one model: each task is trained separately, and a panoptic-trained model is slightly worse on the other tasks; small objects remain weak (AP_S 23.4 for R50).</li>
<li><b>Not shown or worth asking:</b> why point matching improves accuracy (not analysed); how much of the 300 → 50 epoch reduction comes from each change, given different augmentation (the paper notes about 25 epochs with standard augmentation); latency and memory on deployment hardware rather than V100 FLOPs; sensitivity to inference thresholds; behaviour with many more segments than queries; whether the gains hold on small datasets.</li>
<li><b>Follow-ups that answered some of this:</b> OneFormer (one model, task token); Mask DINO (boxes and denoising help convergence and accuracy).</li>
</ul>`,
    must: ["Maps each claim to an ablation with numbers", "States the per-task training caveat", "Names at least two unanswered questions"],
    nice: ["Mask pooling interpretation", "Augmentation confound in the epoch comparison"],
    senior: ["Proposes concrete experiments (threshold sensitivity, crowded scenes, deployment latency)", "Connects to OneFormer and Mask DINO as answers"],
    flags: ["Accepts \"universal\" as one model for all tasks", "Quotes results without the backbone or schedule"],
    follow: ["Design an ablation that separates masked attention from the round-robin features.", "How would you test whether the method holds with 1,000 training images?", "What would convince you to replace a per-pixel model in production?"] }
];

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
