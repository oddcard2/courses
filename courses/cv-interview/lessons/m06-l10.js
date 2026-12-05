/* Lesson 6.10 · Detection as set prediction */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const keyHTML = (items) => items.map(([l, c, dash]) => `<span class="rs-key"><i style="border-top:2px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/* The lab's training code sits between the two markers below. The lesson's numbers were measured by running
   exactly this code in Node over seeds 1 to 5 (the script extracts the text between the markers). */
/* LAB-CORE-BEGIN */
/* Toy set prediction: a small network sees an 8×8 "image" of K blobs and outputs N query points with scores.
   Two copies train on the same batches: one with a Hungarian one-to-one loss, one with a nearest-target one-to-many loss. */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* Hungarian algorithm (Kuhn–Munkres with potentials), n rows ≤ m columns, minimises the total cost.
   cost[i][j]; returns asg[i] = column given to row i. O(n²m). */
function hungarian(cost) {
  const n = cost.length, m = cost[0].length, INF = 1e18;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0;
    const minv = new Float64Array(m + 1).fill(INF), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) { if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta; }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const asg = new Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) asg[p[j] - 1] = j - 1;
  return asg;
}

const LAB = { G: 8, N: 8, KMAX: 4, H: 64, BS: 16, STEPS: 2400, LR: 0.006, L1W: 5, NOOBJ: 0.1, TOPK: 2, QSIG: 0.04, SIG: 0.09, NTEST: 300, DMATCH: 0.08, RNMS: 0.06 };

/* one image: K points in [0.1, 0.9]², rendered as Gaussian blobs on a G×G grid */
function makeImage(r) {
  const K = 1 + Math.floor(r() * LAB.KMAX), pts = [];
  for (let k = 0; k < K; k++) pts.push([0.1 + 0.8 * r(), 0.1 + 0.8 * r()]);
  const G = LAB.G, x = new Float64Array(G * G);
  for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) {
    const cx = (b + 0.5) / G, cy = (a + 0.5) / G; let s = 0;
    for (const p of pts) s += Math.exp(-((cx - p[0]) ** 2 + (cy - p[1]) ** 2) / (2 * LAB.SIG * LAB.SIG));
    x[a * G + b] = s;
  }
  return { pts, x };
}

/* two-hidden-layer MLP, tanh, output N × (x, y, score logit) */
function makeNet(g, nh) {
  const I = LAB.G * LAB.G, H = LAB.H, O = LAB.N * 3 * (nh || 1);
  const mk = (r, c) => { const w = new Float64Array(r * c), s = Math.sqrt(1 / c); for (let i = 0; i < w.length; i++) w[i] = g() * s; return w; };
  const P = { W1: mk(H, I), b1: new Float64Array(H), W2: mk(H, H), b2: new Float64Array(H), W3: mk(O, H), b3: new Float64Array(O) };
  for (let i = 0; i < P.W3.length; i++) P.W3[i] *= 0.5;
  const M = {}, V = {}; for (const k in P) { M[k] = new Float64Array(P[k].length); V[k] = new Float64Array(P[k].length); }
  return { P, M, V, t: 0, nh: nh || 1 };
}
function lin(W, b, x, nOut, nIn) { const y = new Float64Array(nOut); for (let o = 0; o < nOut; o++) { let s = b[o]; const r = o * nIn; for (let i = 0; i < nIn; i++) s += W[r + i] * x[i]; y[o] = s; } return y; }
function forward(net, x) {
  const I = LAB.G * LAB.G, H = LAB.H, O = LAB.N * 3 * net.nh, P = net.P;
  const h1 = lin(P.W1, P.b1, x, H, I).map(Math.tanh), h2 = lin(P.W2, P.b2, h1, H, H).map(Math.tanh), z = lin(P.W3, P.b3, h2, O, H);
  const out = [];
  for (let q = 0; q < LAB.N * net.nh; q++) out.push({ x: 1 / (1 + Math.exp(-z[3 * q])), y: 1 / (1 + Math.exp(-z[3 * q + 1])), s: 1 / (1 + Math.exp(-z[3 * q + 2])) });
  return { h1, h2, out: out.slice(0, LAB.N), all: out };
}
const sgn = v => v > 0 ? 1 : v < 0 ? -1 : 0;

/* targets for one image: per query, [target index or -1, score target, score weight] */
function assignO2O(out, pts) {
  const cost = pts.map(p => out.map(o => -o.s + LAB.L1W * (Math.abs(o.x - p[0]) + Math.abs(o.y - p[1]))));
  const asg = hungarian(cost), tg = out.map(() => [-1, 0, LAB.NOOBJ]);
  asg.forEach((q, i) => { tg[q] = [i, 1, 1]; });
  return tg;
}
/* one-to-many: every target takes its TOPK nearest queries (by the same cost as the matching);
   a query wanted by two targets goes to the cheaper one; all other queries are negatives */
function assignO2M(out, pts) {
  const cost = pts.map(p => out.map(o => -o.s + LAB.L1W * (Math.abs(o.x - p[0]) + Math.abs(o.y - p[1]))));
  const tg = out.map(() => [-1, 0, 1]), best = out.map(() => Infinity);
  cost.forEach((row, i) => {
    const ord = row.map((c, q) => q).sort((a, b) => row[a] - row[b]).slice(0, LAB.TOPK);
    ord.forEach(q => { if (row[q] < best[q]) { best[q] = row[q]; const d = Math.hypot(out[q].x - pts[i][0], out[q].y - pts[i][1]); tg[q] = [i, LAB.QSIG ? Math.exp(-d * d / (2 * LAB.QSIG * LAB.QSIG)) : 1, 1]; } });
  });
  return tg;
}

/* loss and gradients for a batch; Adam step */
function trainStep(net, batch, mode, lr) {
  const I = LAB.G * LAB.G, H = LAB.H, O = LAB.N * 3 * net.nh, P = net.P;
  const gr = {}; for (const k in P) gr[k] = new Float64Array(P[k].length);
  let loss = 0;
  for (const im of batch) {
    const f = forward(net, im.x), heads = mode === "hyb" ? ["o2o", "o2m"] : [mode];
    let tg = [];
    heads.forEach((h, k) => { const o = f.all.slice(k * LAB.N, (k + 1) * LAB.N); tg = tg.concat(h === "o2o" ? assignO2O(o, im.pts) : assignO2M(o, im.pts)); });
    const dz = new Float64Array(O);
    f.all.forEach((o, q) => {
      const [ti, st, sw] = tg[q];
      loss += sw * -(st * Math.log(o.s + 1e-9) + (1 - st) * Math.log(1 - o.s + 1e-9));
      dz[3 * q + 2] = sw * (o.s - st);
      if (ti >= 0) {
        const p = im.pts[ti]; loss += LAB.L1W * (Math.abs(o.x - p[0]) + Math.abs(o.y - p[1]));
        dz[3 * q] = LAB.L1W * sgn(o.x - p[0]) * o.x * (1 - o.x);
        dz[3 * q + 1] = LAB.L1W * sgn(o.y - p[1]) * o.y * (1 - o.y);
      }
    });
    const d2 = new Float64Array(H), d1 = new Float64Array(H);
    for (let o = 0; o < O; o++) { if (!dz[o]) continue; gr.b3[o] += dz[o]; const r = o * H; for (let i = 0; i < H; i++) { gr.W3[r + i] += dz[o] * f.h2[i]; d2[i] += dz[o] * P.W3[r + i]; } }
    for (let i = 0; i < H; i++) d2[i] *= 1 - f.h2[i] * f.h2[i];
    for (let o = 0; o < H; o++) { gr.b2[o] += d2[o]; const r = o * H; for (let i = 0; i < H; i++) { gr.W2[r + i] += d2[o] * f.h1[i]; d1[i] += d2[o] * P.W2[r + i]; } }
    for (let i = 0; i < H; i++) d1[i] *= 1 - f.h1[i] * f.h1[i];
    for (let o = 0; o < H; o++) { gr.b1[o] += d1[o]; const r = o * I; for (let i = 0; i < I; i++) gr.W1[r + i] += d1[o] * im.x[i]; }
  }
  net.t++;
  const B1 = 0.9, B2 = 0.999, c1 = 1 - B1 ** net.t, c2 = 1 - B2 ** net.t, n = batch.length;
  for (const k in P) { const w = P[k], g = gr[k], m = net.M[k], v = net.V[k]; for (let i = 0; i < w.length; i++) { const gi = g[i] / n; m[i] = B1 * m[i] + (1 - B1) * gi; v[i] = B2 * v[i] + (1 - B2) * gi * gi; w[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); } }
  return loss / n;
}

/* point NMS: keep the highest score, drop others within RNMS of a kept point */
function pointNMS(dets) {
  const s = dets.slice().sort((a, b) => b.s - a.s), keep = [];
  for (const d of s) if (keep.every(k => Math.hypot(k.x - d.x, k.y - d.y) >= LAB.RNMS)) keep.push(d);
  return keep;
}
/* AP over a test set: predictions sorted by score, a prediction is a true positive if it lies within DMATCH of a target not yet taken */
function evaluate(net, test, nms) {
  const all = []; let nGT = 0, dup = 0, fpEmpty = 0, kept = 0;
  test.forEach((im, k) => {
    let dets = forward(net, im.x).out.map(o => ({ x: o.x, y: o.y, s: o.s, im: k }));
    if (nms) dets = pointNMS(dets);
    nGT += im.pts.length; all.push(...dets);
    /* duplicates and false alarms at score 0.5 */
    const conf = dets.filter(d => d.s >= 0.5).sort((a, b) => b.s - a.s), taken = new Set();
    kept += conf.length;
    conf.forEach(d => {
      let bi = -1, bd = Infinity; im.pts.forEach((p, i) => { const dd = Math.hypot(d.x - p[0], d.y - p[1]); if (dd < bd) { bd = dd; bi = i; } });
      if (bd < LAB.DMATCH) { if (taken.has(bi)) dup++; else taken.add(bi); } else fpEmpty++;
    });
  });
  all.sort((a, b) => b.s - a.s);
  const taken = test.map(im => new Array(im.pts.length).fill(false));
  let tp = 0, fp = 0, ap = 0, prevR = 0; const prec = [], rec = [];
  for (const d of all) {
    const im = test[d.im]; let bi = -1, bd = LAB.DMATCH;
    im.pts.forEach((p, i) => { const dd = Math.hypot(d.x - p[0], d.y - p[1]); if (!taken[d.im][i] && dd < bd) { bd = dd; bi = i; } });
    if (bi >= 0) { taken[d.im][bi] = true; tp++; } else fp++;
    prec.push(tp / (tp + fp)); rec.push(tp / nGT);
  }
  for (let i = prec.length - 2; i >= 0; i--) prec[i] = Math.max(prec[i], prec[i + 1]);
  for (let i = 0; i < prec.length; i++) { ap += (rec[i] - prevR) * prec[i]; prevR = rec[i]; }
  return { ap, dup: dup / test.length, fp: fpEmpty / test.length, kept: kept / test.length, gt: nGT / test.length };
}

/* a full run: two nets from the same initial weights, trained on the same batches */
function makeRun(seed) {
  const g = gauss(rngU(seed * 7919 + 11)), init = makeNet(g);
  const g2 = gauss(rngU(seed * 7919 + 12)), extra = makeNet(g2);
  const clone = (nh) => { const n = makeNet(() => 0, nh); for (const k in init.P) { if (nh === 2 && (k === "W3" || k === "b3")) { n.P[k].set(init.P[k]); n.P[k].set(extra.P[k], init.P[k].length); } else n.P[k].set(init.P[k]); } return n; };
  const dr = rngU(seed * 104729 + 3), tr = rngU(424242), test = [];
  for (let i = 0; i < LAB.NTEST; i++) test.push(makeImage(tr));
  return { seed, s: 0, nets: { o2o: clone(1), o2m: clone(1), hyb: clone(2) }, data: dr, test, hist: [] };
}
function runStep(run) {
  const batch = []; for (let b = 0; b < LAB.BS; b++) batch.push(makeImage(run.data));
  const lr = LAB.LR * 0.5 * (1 + Math.cos(Math.PI * run.s / LAB.STEPS));
  const l = ["o2o", "o2m", "hyb"].map(k => trainStep(run.nets[k], batch, k, lr));
  run.s++;
  return l;
}
/* LAB-CORE-END */

/* ================= 1. Bipartite matching ================= */
const Hm = (function () {
  const CLS = ["person", "car", "dog"];
  const GT = [
    { c: 0, b: [0.30, 0.55, 0.12, 0.50], n: "A" }, { c: 0, b: [0.43, 0.56, 0.12, 0.48], n: "B" },
    { c: 1, b: [0.73, 0.66, 0.30, 0.26], n: "C" }, { c: 2, b: [0.14, 0.86, 0.10, 0.10], n: "D" }
  ];
  const Q = [
    { p: [0.90, 0.02, 0.01], b: [0.345, 0.555, 0.125, 0.49] },
    { p: [0.55, 0.02, 0.01], b: [0.47, 0.60, 0.10, 0.40] },
    { p: [0.60, 0.02, 0.02], b: [0.28, 0.53, 0.11, 0.45] },
    { p: [0.03, 0.88, 0.01], b: [0.72, 0.65, 0.31, 0.27] },
    { p: [0.02, 0.55, 0.02], b: [0.76, 0.67, 0.25, 0.22] },
    { p: [0.03, 0.04, 0.72], b: [0.15, 0.85, 0.10, 0.11] },
    { p: [0.08, 0.03, 0.02], b: [0.60, 0.22, 0.18, 0.20] },
    { p: [0.30, 0.02, 0.02], b: [0.37, 0.55, 0.22, 0.50] }
  ];
  const GCV = ["--accent", "--hot", "--good", "--w3"];
  const xyxy = b => [b[0] - b[2] / 2, b[1] - b[3] / 2, b[0] + b[2] / 2, b[1] + b[3] / 2];
  function giou(a, b) {
    a = xyxy(a); b = xyxy(b);
    const iw = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), ih = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const I = iw * ih, U = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - I;
    const C = (Math.max(a[2], b[2]) - Math.min(a[0], b[0])) * (Math.max(a[3], b[3]) - Math.min(a[1], b[1]));
    return I / U - (C - U) / C;
  }
  let method = 0;
  function render() {
    const lC = +$("#d610HmC").value, lL = +$("#d610HmL").value, lG = +$("#d610HmG").value;
    $("#d610HmCOut").textContent = lC; $("#d610HmLOut").textContent = lL; $("#d610HmGOut").textContent = lG;
    const GC = GCV.map(v => css(v));
    const M = GT.map(g => Q.map(q => -lC * q.p[g.c] + lL * g.b.reduce((s, v, i) => s + Math.abs(v - q.b[i]), 0) + lG * (1 - giou(g.b, q.b))));
    const opt = hungarian(M), oc = opt.reduce((s, q, i) => s + M[i][q], 0);
    const pairs = []; M.forEach((r, i) => r.forEach((v, j) => pairs.push([v, i, j]))); pairs.sort((a, b) => a[0] - b[0]);
    const gr = [], usedG = new Set(), usedQ = new Set(); let gc = 0;
    pairs.forEach(([v, i, j]) => { if (usedG.has(i) || usedQ.has(j)) return; usedG.add(i); usedQ.add(j); gr[i] = j; gc += v; });
    const asg = method === 0 ? opt : gr;
    const svg = $("#d610HmSvg"); svg.innerHTML = "";
    const W = 400, H = 260, R = b => { const x = xyxy(b); return { x: x[0] * W, y: x[1] * H, width: (x[2] - x[0]) * W, height: (x[3] - x[1]) * H }; };
    svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: css("--sunk") }, svg);
    GT.forEach((g, i) => { svgEl("rect", Object.assign(R(g.b), { fill: GC[i], "fill-opacity": 0.1, stroke: GC[i], "stroke-width": 2.4 }), svg); });
    Q.forEach((q, j) => {
      const m = asg.indexOf(j), r = R(q.b);
      svgEl("rect", Object.assign(r, { fill: "none", stroke: m >= 0 ? GC[m] : css("--muted"), "stroke-width": m >= 0 ? 1.6 : 1, "stroke-dasharray": "4 3" }), svg);
      const t = txt(svg, { x: r.x + r.width - 2, y: r.y + r.height - 4, "text-anchor": "end" }, `q${j}`);
      t.style.fill = m >= 0 ? GC[m] : css("--muted"); t.style.fontSize = "10px";
      if (m >= 0) {
        const g = GT[m]; svgEl("line", { x1: g.b[0] * W, y1: g.b[1] * H, x2: q.b[0] * W, y2: q.b[1] * H, stroke: GC[m], "stroke-width": 2.2 }, svg);
        svgEl("circle", { cx: q.b[0] * W, cy: q.b[1] * H, r: 3, fill: GC[m] }, svg);
      }
    });
    GT.forEach((g, i) => { const r = R(g.b); const t = txt(svg, { x: r.x + 3, y: r.y - 4 }, `${g.n} ${CLS[g.c]}`); t.style.fill = GC[i]; t.style.fontSize = "11px"; });
    let h = `<table class="d610-hmt"><thead><tr><th></th>${Q.map((q, j) => { const top = q.p.indexOf(Math.max(...q.p)); return `<th>q${j}<br><span class="muted">${CLS[top].slice(0, 3)} ${q.p[top].toFixed(2)}</span></th>`; }).join("")}</tr></thead><tbody>`;
    GT.forEach((g, i) => {
      h += `<tr><th style="color:${GC[i]}">${g.n}</th>` + M[i].map((v, j) => {
        const on = asg[i] === j, alt = method === 0 ? gr[i] === j : opt[i] === j;
        return `<td style="${on ? `background:${GC[i]};color:var(--surface);font-weight:700;` : alt ? `outline:1.5px dashed ${GC[i]};outline-offset:-2px;` : ""}">${v.toFixed(2)}</td>`;
      }).join("") + "</tr>";
    });
    h += `</tbody></table><p class="muted small" style="margin:6px 0 0">Filled: the ${method === 0 ? "optimal" : "greedy"} assignment. Dashed outline: the ${method === 0 ? "greedy" : "optimal"} one, where it differs.</p>`;
    $("#d610HmTab").innerHTML = h;
    const unmatched = Q.map((_, j) => j).filter(j => !asg.includes(j));
    $("#d610HmRes").innerHTML = resHTML([
      ["Hungarian total", oc.toFixed(3), opt.map((q, i) => `${GT[i].n}→q${q}`).join(" ")],
      ["Greedy total", gc.toFixed(3), gr.map((q, i) => `${GT[i].n}→q${q}`).join(" ")],
      ["Greedy gap", (gc - oc).toFixed(3), gc - oc > 1e-9 ? "greedy is worse" : "the same assignment here"],
      ["Trained as ∅", unmatched.map(j => "q" + j).join(" "), `${unmatched.length} of 8 queries (in DETR about 93 of 100)`]
    ]);
  }
  function init() {
    segInit("d610HmM", method, v => { method = +v; render(); });
    ["#d610HmC", "#d610HmL", "#d610HmG"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= 2. Set prediction lab ================= */
const Lab = (function () {
  const NAMES = [["o2o", "One-to-one (Hungarian)"], ["o2m", "One-to-many (2 nearest)"], ["hyb", "Hybrid: one-to-one head"]];
  const EVAL = 200;
  let seed = 1, run = null, raf = 0, running = false, nmsR = 0, img = 0, curve = [];
  function evalAll() {
    const keep = LAB.RNMS; LAB.RNMS = 0.06;
    const e = { s: run.s, o2o: evaluate(run.nets.o2o, run.test, false).ap, o2m: evaluate(run.nets.o2m, run.test, false).ap,
      o2mN: evaluate(run.nets.o2m, run.test, true).ap, hyb: evaluate(run.nets.hyb, run.test, false).ap };
    LAB.RNMS = keep; curve.push(e);
  }
  function reset() { stop(); run = makeRun(seed); curve = []; evalAll(); render(); }
  function frame() {
    const t0 = performance.now();
    while (run.s < LAB.STEPS && performance.now() - t0 < 30) { runStep(run); if (run.s % EVAL === 0) evalAll(); }
    render();
    if (run.s < LAB.STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#d610Run").textContent = "Train again"; }
  }
  function start() { if (run.s >= LAB.STEPS) { run = makeRun(seed); curve = []; evalAll(); } running = true; $("#d610Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#d610Run"); if (b) b.textContent = "Train"; }
  function scene(svg, key, title) {
    svg.innerHTML = "";
    const im = run.test[img], S = 196, X0 = 2, Y0 = 20, G = LAB.G, cell = S / G;
    const t = txt(svg, { x: 100, y: 13, "text-anchor": "middle", class: "rs-t" }, title); t.style.fontSize = "11.5px";
    const mx = Math.max(...im.x);
    for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) svgEl("rect", { x: X0 + b * cell, y: Y0 + a * cell, width: cell + 0.3, height: cell + 0.3, fill: css("--accent"), "fill-opacity": (0.05 + 0.4 * im.x[a * G + b] / mx).toFixed(3) }, svg);
    svgEl("rect", { x: X0, y: Y0, width: S, height: S, fill: "none", stroke: css("--line") }, svg);
    let dets = forward(run.nets[key], im.x).out.map((o, q) => ({ x: o.x, y: o.y, s: o.s, q }));
    const kept = nmsR ? (LAB.RNMS = nmsR, pointNMS(dets)) : dets; LAB.RNMS = 0.06;
    const keptSet = new Set(kept.map(d => d.q));
    im.pts.forEach(p => { const x = X0 + p[0] * S, y = Y0 + p[1] * S; svgEl("path", { d: `M${x - 6} ${y}H${x + 6}M${x} ${y - 6}V${y + 6}`, stroke: css("--ink"), "stroke-width": 2 }, svg); });
    const hot = css("--hot"), mut = css("--muted");
    dets.sort((a, b) => a.s - b.s).forEach(d => {
      const x = X0 + d.x * S, y = Y0 + d.y * S, on = keptSet.has(d.q);
      if (on) svgEl("circle", { cx: x, cy: y, r: 3 + 6 * d.s, fill: hot, "fill-opacity": (0.15 + 0.75 * d.s).toFixed(2), stroke: hot, "stroke-width": 1 }, svg);
      else svgEl("circle", { cx: x, cy: y, r: 3 + 6 * d.s, fill: "none", stroke: mut, "stroke-width": 1, "stroke-dasharray": "2 2" }, svg);
      if (on && d.s >= 0.3) { const l = txt(svg, { x: x + 8, y: y - 6, class: "rs-n" }, d.s.toFixed(2)); l.style.fill = css("--ink"); }
    });
    const conf = kept.filter(d => d.s >= 0.5).length;
    const f = txt(svg, { x: 100, y: Y0 + S + 14, "text-anchor": "middle", class: "rs-n" }, `${conf} above 0.5 · ${im.pts.length} object${im.pts.length > 1 ? "s" : ""}${nmsR ? ` · NMS ${nmsR}` : ""}`); f.style.fontSize = "11px";
  }
  function chart() {
    const svg = $("#d610Chart"); svg.innerHTML = "";
    const x0 = 34, x1 = 390, y0 = 12, y1 = 176, X = s => x0 + s / LAB.STEPS * (x1 - x0), Y = v => y1 - v * (y1 - y0);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(1)); });
    [0, 600, 1200, 1800, 2400].forEach(s => txt(svg, { x: X(s), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, s));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "training steps (batch 16)");
    txt(svg, { x: x0, y: y1 + 28, class: "rs-n" }, "AP on 300 test images");
    const series = [["o2o", "--accent", null], ["o2m", "--hot", "5 3"], ["o2mN", "--hot", null], ["hyb", "--good", null]];
    series.forEach(([k, c, dash]) => {
      let d = ""; curve.forEach((p, i) => { d += (i ? "L" : "M") + X(p.s).toFixed(1) + " " + Y(p[k]).toFixed(1); });
      const a = { d, fill: "none", stroke: css(c), "stroke-width": 2, "stroke-linejoin": "round" }; if (dash) a["stroke-dasharray"] = dash;
      svgEl("path", a, svg);
    });
    $("#d610Key").innerHTML = keyHTML([["one-to-one, no NMS", css("--accent")], ["one-to-many, no NMS", css("--hot"), true], ["one-to-many + NMS 0.06", css("--hot")], ["hybrid (one-to-one head), no NMS", css("--good")]]);
  }
  function render() {
    NAMES.forEach(([k, n], i) => scene($("#d610Sc" + i), k, n));
    $("#d610ImgOut").textContent = `${img + 1} of ${LAB.NTEST}`;
    chart();
    const keep = LAB.RNMS; if (nmsR) LAB.RNMS = nmsR;
    const ev = NAMES.map(([k]) => [evaluate(run.nets[k], run.test, false), nmsR ? evaluate(run.nets[k], run.test, true) : null]);
    LAB.RNMS = keep;
    const f = v => v.toFixed(3), f2 = v => v.toFixed(2);
    const cell = (i) => nmsR ? `${f(ev[i][0].ap)} → ${f(ev[i][1].ap)}` : f(ev[i][0].ap);
    const sub = nmsR ? `no NMS → NMS radius ${nmsR}` : "no NMS; pick a radius to compare";
    $("#d610Res").innerHTML = resHTML([
      ["One-to-one AP", cell(0), sub],
      ["One-to-many AP", cell(1), sub],
      ["Hybrid AP (one-to-one head)", cell(2), sub],
      ["Confident duplicates per image", `${f2(ev[0][0].dup)} · ${f2(ev[1][0].dup)} · ${f2(ev[2][0].dup)}`, `score ≥ 0.5, no NMS; one-to-one · one-to-many · hybrid${nmsR ? ` (after NMS: ${f2(ev[0][1].dup)} · ${f2(ev[1][1].dup)} · ${f2(ev[2][1].dup)})` : ""}`],
      ["Progress", `${run.s} / ${LAB.STEPS}`, `seed ${seed}; same batches and same start for all three`]
    ]);
  }
  function init() {
    segInit("d610Nms", nmsR, v => { nmsR = +v; render(); });
    $("#d610Run").addEventListener("click", () => { if (!running) start(); });
    $("#d610Seed").addEventListener("click", () => { seed++; $("#d610SeedOut").textContent = seed; reset(); start(); });
    $("#d610Prev").addEventListener("click", () => { img = (img + LAB.NTEST - 1) % LAB.NTEST; render(); });
    $("#d610Next").addEventListener("click", () => { img = (img + 1) % LAB.NTEST; render(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= 3. Global against deformable attention cost ================= */
const Ac = (function () {
  let stride = 8;
  const fmtN = v => v >= 1e12 ? (v / 1e12).toFixed(1) + " T" : v >= 1e9 ? (v / 1e9).toFixed(1) + " G" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : v >= 1e3 ? (v / 1e3).toFixed(1) + " k" : v.toFixed(0);
  const fmtB = v => v >= 1e9 ? (v / 1e9).toFixed(1) + " GB" : v >= 1e6 ? (v / 1e6).toFixed(1) + " MB" : (v / 1e3).toFixed(1) + " kB";
  const sup = e => String(e).split("").map(ch => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+ch]).join("");
  function render() {
    const H = +$("#d610AcH").value, W = Math.round(H * 5 / 3), d = 256, M = 8, K = 4;
    $("#d610AcHOut").textContent = H;
    const tok = s => Math.ceil(H / s) * Math.ceil(W / s);
    const gl = [], dl = [];
    for (let s = stride; s <= 32; s *= 2) gl.push(s);
    for (let s = stride; s <= 64; s *= 2) dl.push(s);
    const Ng = gl.reduce((a, s) => a + tok(s), 0), Nd = dl.reduce((a, s) => a + tok(s), 0), L = dl.length;
    const gP = 2 * Ng * Ng * d, gF = 4 * Ng * d * d + gP, gM = M * Ng * Ng * 4;
    const dS = 5 * Nd * L * K * d, dO = 3 * Nd * d * M * L * K, dF = 2 * Nd * d * d + dO + dS, dM = Nd * M * L * K * 3 * 4;
    const svg = $("#d610AcSvg"); svg.innerHTML = "";
    const rows = [["Global: compute", gF, "--hot", fmtN(gF) + " MACs"], ["Deformable: compute", dF, "--accent", fmtN(dF) + " MACs"], ["Global: attention map", gM, "--hot", fmtB(gM)], ["Deformable: offsets, weights", dM, "--accent", fmtB(dM)]];
    const x0 = 150, x1 = 390, lo = 5, hi = 12, sx = v => x0 + (Math.log10(Math.max(v, 1e5)) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: sx(10 ** e), y1: 8, x2: sx(10 ** e), y2: 186, stroke: css("--line"), "stroke-width": 0.6 }, svg); txt(svg, { x: sx(10 ** e), y: 202, "text-anchor": "middle", class: "rs-n" }, "10" + sup(e)); }
    rows.forEach(([l, v, c, s], i) => {
      const y = 14 + i * 44 + (i >= 2 ? 6 : 0);
      txt(svg, { x: 4, y: y + 17, class: "rs-t" }, l);
      svgEl("rect", { x: x0, y, width: Math.max(2, sx(v) - x0), height: 26, rx: 3, fill: css(c), "fill-opacity": 0.8 }, svg);
      const far = sx(v) > x1 - 70, t = txt(svg, { x: far ? sx(v) - 5 : sx(v) + 5, y: y + 17, "text-anchor": far ? "end" : "start", class: "rs-t" }, s);
      if (far) t.style.fill = css("--surface");
    });
    txt(svg, { x: x0, y: 218, class: "rs-n" }, "log scale; one encoder layer, attention module only");
    $("#d610AcRes").innerHTML = resHTML([
      ["Tokens (global)", Ng.toLocaleString("en-US"), `strides ${gl.join(", ")} at ${H} × ${W}`],
      ["Tokens (deformable)", Nd.toLocaleString("en-US"), `strides ${dl.join(", ")}; L = ${L}, K = 4, M = 8 heads`],
      ["Global ÷ deformable", `${(gF / dF).toFixed(gF / dF >= 10 ? 0 : 1)}×`, `compute; the N² products alone are ${fmtN(gP)}`],
      ["Deformable: where it goes", `${Math.round(100 * dO / dF)}%`, `offset and weight projections; sampling itself ${Math.round(100 * dS / dF)}%`]
    ]);
  }
  function init() { segInit("d610AcS", stride, v => { stride = +v; render(); }); $("#d610AcH").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= 4. Deformable attention sampler ================= */
const Def = (function () {
  const IMG = 256, STR = [8, 16, 32, 64], M = 8;
  let K = 4, L = 4, qmode = 0;
  /* toy scene: a large ellipse and a small square; a level's value is the covered fraction of each cell */
  const inObj = (x, y) => (((x - 150) / 70) ** 2 + ((y - 150) / 40) ** 2 <= 1) || (x >= 52 && x <= 68 && y >= 52 && y <= 68);
  const maps = STR.map(s => {
    const n = IMG / s, v = new Float64Array(n * n), sub = 8;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      let c = 0; for (let i = 0; i < sub; i++) for (let j = 0; j < sub; j++) if (inObj(b * s + (j + 0.5) * s / sub, a * s + (i + 0.5) * s / sub)) c++;
      v[a * n + b] = c / (sub * sub);
    }
    return { n, v };
  });
  /* bilinear sample at normalized (x, y), zero outside, pixel centres at (i + 0.5) / n */
  function bil(map, x, y) {
    const n = map.n, px = x * n - 0.5, py = y * n - 0.5, x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0;
    const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n) ? 0 : map.v[j * n + i];
    return (1 - fx) * (1 - fy) * at(x0, y0) + fx * (1 - fy) * at(x0 + 1, y0) + (1 - fx) * fy * at(x0, y0 + 1) + fx * fy * at(x0 + 1, y0 + 1);
  }
  /* two fixed random "query features" pushed through fixed random projections (seeded, untrained) */
  const QR = [1, 2].map(k => { const g = gauss(rngU(610 + k)); return { off: Array.from({ length: M * 4 * 8 * 2 }, () => 0.6 * g()), att: Array.from({ length: M * 4 * 8 }, () => 1.2 * g()) }; });
  function samples(px, py, head, box) {
    const th = 2 * Math.PI * head / M, c = Math.cos(th), s = Math.sin(th), mx = Math.max(Math.abs(c), Math.abs(s)), dir = [c / mx, s / mx];
    const out = [];
    for (let l = 0; l < L; l++) for (let k = 0; k < K; k++) {
      const idx = (head * 4 + l) * 8 + k;
      let ox = dir[0] * (k + 1), oy = dir[1] * (k + 1);
      if (qmode) { ox += QR[qmode - 1].off[2 * idx]; oy += QR[qmode - 1].off[2 * idx + 1]; }
      const n = maps[l].n;
      const x = box ? px + ox / K * box[0] * 0.5 : px + ox / n, y = box ? py + oy / K * box[1] * 0.5 : py + oy / n;
      out.push({ l, k, x, y, v: bil(maps[l], x, y), z: qmode ? QR[qmode - 1].att[idx] : 0 });
    }
    const mz = Math.max(...out.map(o => o.z)), e = out.map(o => Math.exp(o.z - mz)), Z = e.reduce((a, b) => a + b, 0);
    out.forEach((o, i) => { o.w = e[i] / Z; });
    return out;
  }
  function state() {
    const px = +$("#d610DfX").value / 100, py = +$("#d610DfY").value / 100, head = +$("#d610DfH").value;
    const box = $("#d610DfBox").checked ? [+$("#d610DfW").value / 100, +$("#d610DfBH").value / 100] : null;
    return { px, py, head, box };
  }
  function render() {
    const { px, py, head, box } = state();
    $("#d610DfXOut").textContent = px.toFixed(2); $("#d610DfYOut").textContent = py.toFixed(2); $("#d610DfHOut").textContent = head;
    $("#d610DfWOut").textContent = (+$("#d610DfW").value / 100).toFixed(2); $("#d610DfBHOut").textContent = (+$("#d610DfBH").value / 100).toFixed(2);
    ["#d610DfW", "#d610DfBH"].forEach(s => { $(s).disabled = !box; });
    const sm = samples(px, py, head, box);
    const bg = rgbOf("--sunk"), acc = rgbOf("--accent"), hot = rgbOf("--hot"), ink = rgbOf("--ink"), mut = rgbOf("--muted"), line = rgbOf("--line");
    STR.forEach((s, l) => {
      const cv = $("#d610Cv" + l), wrap = cv.parentElement, used = l < L;
      wrap.classList.toggle("d610-off", !used);
      const D = 2, CS = Math.max(120, Math.round(cv.clientWidth || 160)) * D; cv.width = CS; cv.height = CS;
      const g = cv.getContext("2d"), m = maps[l], c = CS / m.n;
      g.fillStyle = rgba(bg, 1); g.fillRect(0, 0, CS, CS);
      for (let a = 0; a < m.n; a++) for (let b = 0; b < m.n; b++) { const v = m.v[a * m.n + b]; if (v > 0) { g.fillStyle = rgba(acc, 0.12 + 0.5 * v); g.fillRect(b * c, a * c, c + 0.5, c + 0.5); } }
      if (m.n <= 16) { g.strokeStyle = rgba(line, 1); g.lineWidth = 1; for (let i = 1; i < m.n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, CS); g.moveTo(0, i * c); g.lineTo(CS, i * c); g.stroke(); } }
      if (box) { g.strokeStyle = rgba(ink, 0.7); g.setLineDash([6, 5]); g.lineWidth = 2; g.strokeRect((px - box[0] / 2) * CS, (py - box[1] / 2) * CS, box[0] * CS, box[1] * CS); g.setLineDash([]); }
      if (used) sm.filter(o => o.l === l).forEach(o => {
        g.strokeStyle = rgba(hot, 0.55); g.lineWidth = 2; g.beginPath(); g.moveTo(px * CS, py * CS); g.lineTo(o.x * CS, o.y * CS); g.stroke();
        g.fillStyle = rgba(hot, 0.85); g.beginPath(); g.arc(o.x * CS, o.y * CS, 4 + 60 * Math.sqrt(o.w / 4), 0, 7); g.fill();
      });
      g.fillStyle = rgba(ink, 1); g.beginPath(); g.arc(px * CS, py * CS, 7, 0, 7); g.fill();
      g.strokeStyle = rgba(used ? mut : line, 1); g.lineWidth = 2; g.strokeRect(1, 1, CS - 2, CS - 2);
      $("#d610Cap" + l).textContent = `stride ${s} · ${m.n}×${m.n}${used ? "" : " · not used"}`;
    });
    const outV = sm.reduce((a, o) => a + o.w * o.v, 0), top = sm.slice().sort((a, b) => b.w - a.w)[0];
    $("#d610DfTab").innerHTML = `<table class="d610-dft"><thead><tr><th>level</th><th class="num">point</th><th class="num">x</th><th class="num">y</th><th class="num">value</th><th class="num">weight</th><th class="num">w × v</th></tr></thead><tbody>${sm.map(o => `<tr><td>stride ${STR[o.l]}</td><td class="num">${o.k + 1}</td><td class="num">${o.x.toFixed(3)}</td><td class="num">${o.y.toFixed(3)}</td><td class="num">${o.v.toFixed(3)}</td><td class="num">${o.w.toFixed(4)}</td><td class="num">${(o.w * o.v).toFixed(4)}</td></tr>`).join("")}</tbody></table>`;
    $("#d610DfRes").innerHTML = resHTML([
      ["Head output", outV.toFixed(3), `Σ weight × sampled value over ${L * K} points (one channel)`],
      ["Largest weight", top.w.toFixed(4), qmode ? `stride ${STR[top.l]}, point ${top.k + 1}` : `uniform: 1 / (L·K) = 1 / ${L * K}`],
      ["Samples per query", (M * L * K).toString(), `${M} heads × ${L} levels × ${K} points; ${4 * M * L * K} grid values read`],
      ["Global attention would read", "22,223", "keys for one query: all tokens of strides 8–64 at 800 × 1333"]
    ]);
  }
  function init() {
    segInit("d610DfK", K, v => { K = +v; render(); });
    segInit("d610DfL", L, v => { L = +v; render(); });
    segInit("d610DfQ", qmode, v => { qmode = +v; render(); });
    ["#d610DfX", "#d610DfY", "#d610DfH", "#d610DfW", "#d610DfBH"].forEach(s => $(s).addEventListener("input", render));
    $("#d610DfBox").addEventListener("change", render);
    STR.forEach((_, l) => $("#d610Cv" + l).addEventListener("click", (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      $("#d610DfX").value = Math.round(100 * (e.clientX - r.left) / r.width); $("#d610DfY").value = Math.round(100 * (e.clientY - r.top) / r.height); render();
    }));
    let rt = 0; const onR = () => { clearTimeout(rt); rt = setTimeout(render, 120); };
    window.addEventListener("resize", onR); Course.onCleanup(() => window.removeEventListener("resize", onR));
    render();
  }
  return { init, render };
})();

REPLACE_QUESTIONS

/* ================= boot ================= */
Course.lesson({
  id: "m06-l10",
  setup() {
    const has = (id) => !!document.getElementById(id);
    const W = [];
    if (has("d610Hm")) W.push(Hm);
    if (has("d610Lab")) W.push(Lab);
    if (has("d610Ac")) W.push(Ac);
    if (has("d610Def")) W.push(Def);
    W.forEach(w => w.init());
    Course.onTheme(() => W.forEach(w => w.render()));
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
