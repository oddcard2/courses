/* Lesson 6.2 · R-CNN: CNNs meet detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v) => (100 * v).toFixed(0) + "%";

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
const rgbStr = (c) => `rgb(${c.map(v => Math.round(v)).join(",")})`;

/* ==== scene algorithm ==== */
/* A synthetic street scene and a small selective-search-style proposal method, measured in the page.
   Everything is seeded, so the same scene and the same proposals come out on every device. */
const SW = 480, SH = 320;
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function iou(a, b) { const iw = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), ih = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (iw <= 0 || ih <= 0) return 0; const i = iw * ih; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i); }
const Scene = (function () {
  const W = SW, H = SH;
  /* object templates: footprint (w, h) for size s, and how to paint the parts */
  const DIM = { person: s => [s, 3 * s], car: s => [s, .42 * s], pole: s => [Math.max(6, s * .09), s], sign: s => [s, s], ball: s => [s, s], bench: s => [s, .28 * s], dog: s => [s, .62 * s], truck: s => [s, .55 * s], bottle: s => [s, 2.2 * s] };
  const PLAN = [["truck", 130, 180], ["car", 70, 130], ["car", 60, 100], ["person", 14, 30], ["person", 10, 22], ["person", 8, 16], ["pole", 70, 120], ["pole", 50, 90], ["sign", 14, 26], ["ball", 8, 14], ["ball", 6, 10], ["bench", 60, 90], ["dog", 30, 50], ["bottle", 8, 16], ["bottle", 10, 20], ["sign", 10, 18]];
  function make(seed) {
    const R = rngU(seed * 101 + 7), lab = new Int32Array(W * H), mats = [];
    const addMat = (f, grad) => { mats.push({ f, grad: grad || 0 }); return mats.length - 1; };
    const hor = Math.round(H * (0.42 + 0.08 * R()));
    const sky = addMat([0.62, 0.74, 0.9], 0.12), wall = addMat([0.6, 0.55, 0.5]), wall2 = addMat([0.5, 0.5, 0.56]), road = addMat([0.36, 0.36, 0.38], 0.08), grass = addMat([0.36, 0.58, 0.32]);
    const bTop = Math.round(hor * 0.3), bh = [];
    for (let x = 0; x < W; x += 40 + Math.floor(R() * 60)) bh.push([x, bTop + Math.floor(R() * hor * 0.45), R() < 0.5 ? wall : wall2]);
    const gs = Math.round(hor + (H - hor) * (0.12 + 0.1 * R()));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let m;
      if (y >= hor) m = y < gs ? grass : road;
      else { let top = bTop, mm = wall; for (const [bx, by, bm] of bh) if (x >= bx) { top = by; mm = bm; } m = y >= top ? mm : sky; }
      lab[y * W + x] = m;
    }
    const win = addMat([0.28, 0.32, 0.42]);
    for (let k = 0; k < 18; k++) {
      const x = Math.floor(R() * W), y = bTop + Math.floor(R() * (hor - bTop)), w = 7 + Math.floor(R() * 12), h = 9 + Math.floor(R() * 12);
      for (let yy = y; yy < Math.min(hor, y + h); yy++) for (let xx = x; xx < Math.min(W, x + w); xx++) { const m = lab[yy * W + xx]; if (m === wall || m === wall2) lab[yy * W + xx] = win; }
    }
    const mark = addMat([0.85, 0.85, 0.8]), my = Math.round((gs + H) / 2);
    for (let x = Math.floor(R() * 30); x < W; x += 60) for (let yy = my; yy < my + 4; yy++) for (let xx = x; xx < Math.min(W, x + 28); xx++) lab[yy * W + xx] = mark;
    const col = (camo) => {
      if (camo) { const b = mats[camo].f, ch = Math.floor(R() * 3); return b.map((v, i) => Math.min(0.95, Math.max(0.05, v + (i === ch ? (R() < 0.5 ? -1 : 1) * 0.22 : (R() - 0.5) * 0.1)))); }
      return [R(), R(), R()];
    };
    const rect = (m, x0, y0, x1, y1) => { for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x1)); x++) lab[y * W + x] = m; };
    const ell = (m, cx, cy, rx, ry) => { for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(H, Math.ceil(cy + ry)); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(W, Math.ceil(cx + rx)); x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1) lab[y * W + x] = m; } };
    const M = (c) => addMat(c, (R() - 0.5) * 0.3), dark = () => addMat([0.08, 0.08, 0.08]);
    const T = {
      person(x, y, s, c) { const w = s, h = 3 * s, hd = M(col(c)), bd = M(col(c)), lg = M(col(c)); ell(hd, x + w / 2, y + h * 0.1, w * 0.32, h * 0.1); rect(bd, x, y + h * 0.2, x + w, y + h * 0.6); rect(lg, x + w * 0.15, y + h * 0.6, x + w * 0.85, y + h); },
      car(x, y, s, c) { const w = s, h = 0.42 * s, b = M(col(c)), cc = M(col(c)), wh = dark(); rect(cc, x + w * 0.22, y, x + w * 0.75, y + h * 0.42); rect(b, x, y + h * 0.4, x + w, y + h * 0.85); ell(wh, x + w * 0.22, y + h * 0.85, w * 0.1, h * 0.15); ell(wh, x + w * 0.78, y + h * 0.85, w * 0.1, h * 0.15); },
      pole(x, y, s, c) { const w = Math.max(6, s * 0.09), h = s, p = M(col(c)), l = M(col(c)); rect(p, x + w * 0.3, y + h * 0.1, x + w * 0.7, y + h); rect(l, x, y, x + w, y + h * 0.1); },
      sign(x, y, s, c) { const p = M(col(c)), q = M(col(c)); rect(p, x, y, x + s, y + s); rect(q, x + s * 0.25, y + s * 0.25, x + s * 0.75, y + s * 0.75); },
      ball(x, y, s, c) { ell(M(col(c)), x + s / 2, y + s / 2, s / 2, s / 2); },
      bench(x, y, s, c) { const w = s, h = 0.28 * s, a = M(col(c)), b = M(col(c)); rect(a, x, y, x + w, y + h * 0.45); rect(b, x + w * 0.05, y + h * 0.45, x + w * 0.15, y + h); rect(b, x + w * 0.85, y + h * 0.45, x + w * 0.95, y + h); },
      dog(x, y, s, c) { const w = s, h = 0.62 * s, b = M(col(c)), hd = M(col(c)); ell(b, x + w * 0.42, y + h * 0.6, w * 0.42, h * 0.3); ell(hd, x + w * 0.85, y + h * 0.25, w * 0.15, h * 0.25); },
      truck(x, y, s, c) { const w = s, h = 0.55 * s, cc = M(col(c)), cb = M(col(c)), wh = dark(); rect(cc, x, y, x + w * 0.7, y + h * 0.85); rect(cb, x + w * 0.72, y + h * 0.3, x + w, y + h * 0.85); ell(wh, x + w * 0.15, y + h * 0.87, w * 0.07, h * 0.13); ell(wh, x + w * 0.85, y + h * 0.87, w * 0.07, h * 0.13); },
      bottle(x, y, s, c) { const w = s, h = 2.2 * s, a = M(col(c)), b = M(col(c)); rect(b, x + w * 0.3, y, x + w * 0.7, y + h * 0.25); rect(a, x, y + h * 0.25, x + w, y + h); }
    };
    const objs = [], occ = [];
    PLAN.forEach(([k, a, b], pi) => {
      for (let tries = 0; tries < 400; tries++) {
        const s = a + R() * (b - a), d = DIM[k](s), x = Math.floor(R() * (W - d[0] - 2)) + 1, yb = hor + 4 + R() * (H - hor - 6), y = Math.floor(yb - d[1]);
        if (y < 1) continue;
        const box = [x, y, Math.round(x + d[0]), Math.round(y + d[1])];
        let ok = true;
        for (const o of occ) { const iw = Math.min(o[2], box[2]) - Math.max(o[0], box[0]), ih = Math.min(o[3], box[3]) - Math.max(o[1], box[1]); if (iw > 0 && ih > 0) { const a2 = Math.min((o[2] - o[0]) * (o[3] - o[1]), (box[2] - box[0]) * (box[3] - box[1])); if (iw * ih > 0.2 * a2) { ok = false; break; } } }
        if (!ok) continue;
        occ.push(box);
        const under = lab[Math.min(H - 1, Math.round(y + d[1] / 2)) * W + Math.round(x + d[0] / 2)], camo = pi % 5 === 2 ? under : 0;
        T[k](x, y, s, camo); objs.push({ k, box, camo: !!camo }); break;
      }
    });
    const feat = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, m = mats[lab[i]], g = m.grad * (y / H - 0.5) * 2; for (let c = 0; c < 3; c++) feat[i * 3 + c] = Math.min(0.999, Math.max(0, m.f[c] + g + (R() - 0.5) * 0.16)); }
    return { feat, objs, gts: objs.map(o => o.box) };
  }
  /* graph-based oversegmentation (Felzenszwalb and Huttenlocher 2004): 8-neighbour edges, threshold k/|C| */
  function edges(feat) {
    const n = W * H, ea = new Int32Array(n * 4), eb = new Int32Array(n * 4), ew = new Float32Array(n * 4); let m = 0;
    const d = (a, b) => { const x = feat[a * 3] - feat[b * 3], y = feat[a * 3 + 1] - feat[b * 3 + 1], z = feat[a * 3 + 2] - feat[b * 3 + 2]; return Math.sqrt(x * x + y * y + z * z); };
    const add = (a, b) => { ea[m] = a; eb[m] = b; ew[m] = d(a, b); m++; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x + 1 < W) add(i, i + 1); if (y + 1 < H) add(i, i + W); if (x + 1 < W && y + 1 < H) add(i, i + W + 1); if (x > 0 && y + 1 < H) add(i, i + W - 1); }
    const ord = new Uint32Array(m); for (let i = 0; i < m; i++) ord[i] = i; ord.sort((a, b) => ew[a] - ew[b]);
    return { ea, eb, ew, ord, m };
  }
  function fh(E, k, minSize) {
    const n = W * H, par = new Int32Array(n), sz = new Int32Array(n).fill(1), th = new Float32Array(n).fill(k);
    for (let i = 0; i < n; i++) par[i] = i;
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let q = 0; q < E.m; q++) { const e = E.ord[q]; let a = find(E.ea[e]), b = find(E.eb[e]); if (a === b) continue; const w = E.ew[e]; if (w <= th[a] && w <= th[b]) { if (sz[a] < sz[b]) { const t = a; a = b; b = t; } par[b] = a; sz[a] += sz[b]; th[a] = w + k / sz[a]; } }
    for (let q = 0; q < E.m; q++) { const e = E.ord[q], a = find(E.ea[e]), b = find(E.eb[e]); if (a !== b && (sz[a] < minSize || sz[b] < minSize)) { if (sz[a] < sz[b]) { par[a] = b; sz[b] += sz[a]; } else { par[b] = a; sz[a] += sz[b]; } } }
    const id = new Int32Array(n), map = new Map(); let c = 0;
    for (let i = 0; i < n; i++) { const r = find(i); let v = map.get(r); if (v === undefined) { v = c++; map.set(r, v); } id[i] = v; }
    return { id, count: c };
  }
  const NB = 10;
  function regions(feat, seg) {
    const { id, count } = seg, regs = [];
    for (let r = 0; r < count; r++) regs.push({ n: 0, bb: [1e9, 1e9, -1, -1], h: new Float32Array(3 * NB) });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, R = regs[id[i]]; R.n++; if (x < R.bb[0]) R.bb[0] = x; if (y < R.bb[1]) R.bb[1] = y; if (x + 1 > R.bb[2]) R.bb[2] = x + 1; if (y + 1 > R.bb[3]) R.bb[3] = y + 1; for (let c = 0; c < 3; c++) R.h[c * NB + Math.min(NB - 1, Math.floor(feat[i * 3 + c] * NB))]++; }
    for (const R of regs) for (let c = 0; c < 3 * NB; c++) R.h[c] /= R.n;
    const adj = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = id[y * W + x]; if (x + 1 < W) { const b = id[y * W + x + 1]; if (a !== b) adj.add(a < b ? a * 100000 + b : b * 100000 + a); } if (y + 1 < H) { const b = id[(y + 1) * W + x]; if (a !== b) adj.add(a < b ? a * 100000 + b : b * 100000 + a); } }
    return { regs, adj: [...adj].map(k => [Math.floor(k / 100000), k % 100000]) };
  }
  /* hierarchical grouping: always merge the most similar neighbouring pair; similarity = colour + size + fill (Uijlings et al.) */
  function group(rs, useC, useS, useF) {
    const N = W * H, regs = rs.regs.map(r => ({ n: r.n, bb: r.bb.slice(), h: r.h, alive: true, nb: new Set() }));
    for (const [a, b] of rs.adj) { regs[a].nb.add(b); regs[b].nb.add(a); }
    const sim = (a, b) => {
      const A = regs[a], B = regs[b]; let s = 0;
      if (useC) { let c = 0; for (let k = 0; k < 3 * NB; k++) c += Math.min(A.h[k], B.h[k]); s += c / 3; }
      if (useS) s += 1 - (A.n + B.n) / N;
      if (useF) { const bw = Math.max(A.bb[2], B.bb[2]) - Math.min(A.bb[0], B.bb[0]), bh = Math.max(A.bb[3], B.bb[3]) - Math.min(A.bb[1], B.bb[1]); s += 1 - (bw * bh - A.n - B.n) / N; }
      return s;
    };
    const hp = []; // binary max-heap of [similarity, a, b]
    const push = (p, a, b) => { hp.push([p, a, b]); let i = hp.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (hp[j][0] >= hp[i][0]) break; const t = hp[i]; hp[i] = hp[j]; hp[j] = t; i = j; } };
    const pop = () => { const top = hp[0], last = hp.pop(); if (hp.length) { hp[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hp.length && hp[l][0] > hp[m][0]) m = l; if (r < hp.length && hp[r][0] > hp[m][0]) m = r; if (m === i) break; const t = hp[i]; hp[i] = hp[m]; hp[m] = t; i = m; } } return top; };
    for (const [a, b] of rs.adj) push(sim(a, b), a, b);
    const out = regs.map(r => ({ bb: r.bb.slice(), t: -1 })); let t = 0;
    while (hp.length) {
      const [, a, b] = pop(); if (!regs[a].alive || !regs[b].alive) continue;
      const A = regs[a], B = regs[b], n = A.n + B.n, h = new Float32Array(3 * NB);
      for (let k = 0; k < 3 * NB; k++) h[k] = (A.h[k] * A.n + B.h[k] * B.n) / n;
      const bb = [Math.min(A.bb[0], B.bb[0]), Math.min(A.bb[1], B.bb[1]), Math.max(A.bb[2], B.bb[2]), Math.max(A.bb[3], B.bb[3])], k = regs.length, nb = new Set([...A.nb, ...B.nb]);
      nb.delete(a); nb.delete(b); regs.push({ n, bb, h, alive: true, nb }); A.alive = B.alive = false;
      for (const m of nb) { regs[m].nb.delete(a); regs[m].nb.delete(b); regs[m].nb.add(k); push(sim(k, m), k, m); }
      out.push({ bb, t: t++ });
    }
    return out.map(o => ({ bb: o.bb, v: o.t < 0 ? t + 1 : t - o.t })); // v = 1 for the last merge (the whole image)
  }
  /* four strategies (two segmentation scales x two similarity mixes); rank = position in hierarchy x random, as in selective search */
  const STRATS = [[0.5, 1, 1, 1], [0.5, 0, 1, 1], [1, 1, 1, 1], [1, 1, 1, 0]];
  function proposals(feat, seed) {
    const R = rngU(seed * 7 + 1), E = edges(feat), cache = {}, all = [];
    for (const [k, c, s, f] of STRATS) {
      const rs = cache[k] || (cache[k] = regions(feat, fh(E, k, 8)));
      for (const o of group(rs, c, s, f)) all.push({ bb: o.bb, r: o.v * R() });
    }
    all.sort((a, b) => a.r - b.r);
    const seen = new Set(), res = [];
    for (const o of all) { const key = o.bb.join(","); if (!seen.has(key)) { seen.add(key); res.push(o.bb); } }
    return res;
  }
  /* sliding windows: square sizes from 8 to 320 px, spo scales per octave, stride = fr x window side; best window per object found analytically */
  function windows(spo, fr, ratios) {
    const ns = Math.round(Math.log2(320 / 8) * spo) + 1, sizes = [];
    for (let i = 0; i < ns; i++) { const s = 8 * Math.pow(40, i / (ns - 1)); for (const r of ratios) { const w = s * Math.sqrt(r), h = s / Math.sqrt(r); if (w <= W && h <= H) sizes.push([w, h, Math.max(1, fr * w), Math.max(1, fr * h)]); } }
    let n = 0; for (const [w, h, sx, sy] of sizes) n += (Math.floor((W - w) / sx + 1e-9) + 1) * (Math.floor((H - h) / sy + 1e-9) + 1);
    return { ns, sizes, n };
  }
  function bestWindow(cfg, g) {
    let best = 0, bb = null;
    for (const [w, h, sx, sy] of cfg.sizes) {
      const nx = Math.floor((W - w) / sx + 1e-9), ny = Math.floor((H - h) / sy + 1e-9), ox = (g[0] + g[2]) / 2 - w / 2, oy = (g[1] + g[3]) / 2 - h / 2;
      for (const i of [Math.floor(ox / sx), Math.ceil(ox / sx)]) for (const j of [Math.floor(oy / sy), Math.ceil(oy / sy)]) {
        const ci = Math.min(nx, Math.max(0, i)), cj = Math.min(ny, Math.max(0, j)), b = [ci * sx, cj * sy, ci * sx + w, cj * sy + h], v = iou(b, g);
        if (v > best) { best = v; bb = b; }
      }
    }
    return { best, bb };
  }
  /* best IoU per object after the first N proposals, for every N (one pass) */
  function bestCurve(P, gts) {
    const best = gts.map(() => 0), idx = gts.map(() => -1), steps = [];
    P.forEach((p, j) => { gts.forEach((g, q) => { const v = iou(p, g); if (v > best[q]) { best[q] = v; idx[q] = j; steps.push([j, q, v]); } }); });
    return steps;
  }
  const cache = {};
  function get(seed) {
    if (cache[seed]) return cache[seed];
    const sc = make(seed), P = proposals(sc.feat, seed);
    return (cache[seed] = { ...sc, P, steps: bestCurve(P, sc.gts) });
  }
  return { W, H, get, windows, bestWindow };
})();
/* ==== end scene algorithm ==== */

/* ================= scene image (theme colours) ================= */
/* The algorithm works on abstract 3-channel features; the picture maps them onto theme colours,
   so the scene follows light and dark mode while the measured numbers stay the same. */
const Img = (function () {
  const cache = {};
  function key() { return css("--surface") + css("--ink") + css("--accent") + css("--hot") + css("--good"); }
  function get(seed) {
    const k = seed + "|" + key();
    if (cache[k]) return cache[k];
    const d = Scene.get(seed), W = Scene.W, H = Scene.H;
    const A = rgbOf("--accent"), Ho = rgbOf("--hot"), G = rgbOf("--good"), K = rgbOf("--ink"), S = rgbOf("--surface");
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), im = g.createImageData(W, H), mean = [0, 0, 0];
    for (let i = 0; i < W * H; i++) {
      const f0 = d.feat[i * 3], f1 = d.feat[i * 3 + 1], f2 = d.feat[i * 3 + 2], L = (f0 + f1 + f2) / 3;
      const w0 = f0 * f0 * f0, w1 = f1 * f1 * f1, w2 = f2 * f2 * f2, ws = w0 + w1 + w2 + 1e-6;
      const sat = Math.min(1, 2.2 * (Math.max(f0, f1, f2) - Math.min(f0, f1, f2))), k = 0.3 + 0.6 * sat;
      for (let c = 0; c < 3; c++) {
        const hue = (w0 * A[c] + w1 * Ho[c] + w2 * G[c]) / ws, base = K[c] * (1 - L) + S[c] * L, v = k * hue + (1 - k) * base;
        im.data[i * 4 + c] = v; mean[c] += v;
      }
      im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return (cache[k] = { cv, mean: rgbStr(mean.map(v => v / (W * H))) });
  }
  return { get };
})();

/* ================= proposal budget ================= */
const Bud = (function () {
  const RATIOS = { 1: [1], 3: [0.5, 1, 2], 5: [1 / 3, 0.5, 1, 2, 3] };
  let seed = 1, t = 0.5, show = 0, N = 300, spo = 2, fr = 0.25, ar = 3;
  const recallAt = (d, n, th) => { const best = d.gts.map(() => 0); for (const [j, q, v] of d.steps) { if (j >= n) break; if (v > best[q]) best[q] = v; } return { best, r: best.filter(v => v >= th).length / d.gts.length }; };
  const winEval = {}; // seed|spo|fr|ar -> {n, best[], bb[]}
  function evalWin(d, s, f, a) {
    const k = [seed, s, f, a].join("|");
    if (winEval[k]) return winEval[k];
    const cfg = Scene.windows(s, f, RATIOS[a]), res = d.gts.map(g => Scene.bestWindow(cfg, g));
    return (winEval[k] = { n: cfg.n, ns: cfg.ns, best: res.map(r => r.best), bb: res.map(r => r.bb) });
  }
  const nFromIdx = (i, tot) => Math.max(10, Math.min(tot, Math.round(10 * Math.pow(tot / 10, i / 100))));
  const idxFromN = (n, tot) => Math.round(100 * Math.log(n / 10) / Math.log(tot / 10));
  function render() {
    const d = Scene.get(seed), tot = d.P.length;
    N = Math.min(N, tot);
    $("#d62BdNo").textContent = comma(N);
    const pr = recallAt(d, N, t), pr5 = recallAt(d, N, 0.5).r, pr7 = recallAt(d, N, 0.7).r;
    const we = evalWin(d, spo, fr, ar), wr = (th) => we.best.filter(v => v >= th).length / d.gts.length;
    /* scene */
    const cv = $("#d62BdCv"), g = cv.getContext("2d"), im = Img.get(seed);
    g.drawImage(im.cv, 0, 0);
    const bestBox = (q) => { if (show) return we.bb[q]; let bb = null, bv = 0; for (let j = 0; j < N; j++) { const v = iou(d.P[j], d.gts[q]); if (v > bv) { bv = v; bb = d.P[j]; } } return bb; };
    const covered = (q) => (show ? we.best[q] : pr.best[q]) >= t;
    d.gts.forEach((gt, q) => {
      g.setLineDash([]); g.lineWidth = 2; g.strokeStyle = css(covered(q) ? "--good" : "--bad");
      g.strokeRect(gt[0] + 0.5, gt[1] + 0.5, gt[2] - gt[0] - 1, gt[3] - gt[1] - 1);
      const b = bestBox(q);
      if (b) { g.setLineDash([4, 3]); g.lineWidth = 1.5; g.strokeStyle = css(show ? "--hot" : "--accent"); g.strokeRect(b[0] + 0.5, b[1] + 0.5, b[2] - b[0] - 1, b[3] - b[1] - 1); }
    });
    g.setLineDash([]);
    /* chart */
    const svg = $("#d62BdCh"); svg.innerHTML = "";
    const x0 = 64, x1 = 664, y0 = 244, y1 = 40, lo = 1, hi = 6.5;
    const X = (n) => x0 + (Math.log10(n) - lo) / (hi - lo) * (x1 - x0), Y = (r) => y0 - r * (y0 - y1);
    for (let e = 1; e <= 6; e++) { svgEl("line", { x1: X(10 ** e), y1: y1, x2: X(10 ** e), y2: y0, stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: X(10 ** e), y: y0 + 16, "text-anchor": "middle", style: `font-size:12px;fill:${css("--muted")}` }, ["10", "100", "1k", "10k", "100k", "1M"][e - 1]); }
    for (let r = 0; r <= 1.001; r += 0.25) { svgEl("line", { x1: x0, y1: Y(r), x2: x1, y2: Y(r), stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: x0 - 6, y: Y(r) + 4, "text-anchor": "end", style: `font-size:12px;fill:${css("--muted")}` }, (r * 100) + "%"); }
    txt(svg, { x: (x0 + x1) / 2, y: y0 + 36, "text-anchor": "middle", style: `font-size:12px;fill:${css("--muted")}` }, `boxes per image (log scale) · recall at IoU ${t}`);
    // window settings
    for (const s of [1, 2, 4]) for (const f of [0.5, 0.25, 0.125]) for (const a of [1, 3, 5]) {
      const e = evalWin(d, s, f, a), r = e.best.filter(v => v >= t).length / d.gts.length, cur = s === spo && f === fr && a === ar;
      svgEl("circle", { cx: X(e.n), cy: Y(r), r: cur ? 6.5 : 3.5, fill: css("--hot"), "fill-opacity": cur ? 1 : 0.45, stroke: cur ? css("--ink") : "none", "stroke-width": 1.5 }, svg);
    }
    // proposal curve
    let path = "", prev = 0;
    for (let k = 0; k <= 160; k++) {
      const n = Math.round(10 * Math.pow(tot / 10, k / 160)), r = recallAt(d, n, t).r, xs = X(n).toFixed(1);
      path += k ? `L${xs} ${Y(prev).toFixed(1)}L${xs} ${Y(r).toFixed(1)}` : `M${xs} ${Y(r).toFixed(1)}`; prev = r;
    }
    svgEl("path", { d: path, fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    svgEl("line", { x1: X(N), y1: y1, x2: X(N), y2: y0, stroke: css("--accent"), "stroke-dasharray": "3 3" }, svg);
    svgEl("circle", { cx: X(N), cy: Y(pr.r), r: 5, fill: css("--accent") }, svg);
    txt(svg, { x: X(tot) + 6, y: Y(recallAt(d, tot, t).r) + 14, style: `font-size:12px;fill:${css("--accent")}` }, `all ${comma(tot)}`);
    // legend
    svgEl("line", { x1: x0, y1: 14, x2: x0 + 24, y2: 14, stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    txt(svg, { x: x0 + 30, y: 18, style: `font-size:12px;fill:${css("--ink")}` }, "proposals (top N)");
    svgEl("circle", { cx: x0 + 182, cy: 14, r: 4, fill: css("--hot") }, svg);
    txt(svg, { x: x0 + 192, y: 18, style: `font-size:12px;fill:${css("--ink")}` }, "sliding-window settings (ringed: current)");
    /* numbers */
    $("#d62BdRes").innerHTML = resHTML([
      [`Top ${comma(N)} proposals`, `${pct(pr5)} / ${pct(pr7)}`, "recall at IoU 0.5 / 0.7"],
      ["Sliding windows", comma(we.n), `${we.ns} sizes × ${ar} ratio${ar > 1 ? "s" : ""}, stride ${fr === 0.5 ? "1/2" : fr === 0.25 ? "1/4" : "1/8"} of the window`],
      ["Windows' recall", `${pct(wr(0.5))} / ${pct(wr(0.7))}`, "recall at IoU 0.5 / 0.7"],
      ["Boxes, windows ÷ proposals", (we.n / N).toFixed(0) + "×", "how many more boxes the windows spend"]
    ]);
    const miss = (arr) => d.objs.filter((o, q) => arr[q] < t).map(o => o.k + (o.camo ? " (camouflaged)" : "")).join(", ") || "none";
    $("#d62BdMiss").innerHTML = `<b>Missed at IoU ${t}.</b> Top ${comma(N)} proposals: ${miss(pr.best)}. Windows: ${miss(we.best)}.`;
  }
  function init() {
    const d = Scene.get(seed);
    $("#d62BdN").value = idxFromN(N, d.P.length);
    segInit("d62BdSc", seed, v => { seed = +v; const dd = Scene.get(seed); N = Math.min(N, dd.P.length); $("#d62BdN").value = idxFromN(N, dd.P.length); render(); });
    segInit("d62BdT", t, v => { t = +v; render(); });
    segInit("d62BdShow", show, v => { show = +v; render(); });
    segInit("d62BdSpo", spo, v => { spo = +v; render(); });
    segInit("d62BdFr", fr, v => { fr = +v; render(); });
    segInit("d62BdAr", ar, v => { ar = +v; render(); });
    $("#d62BdN").addEventListener("input", () => { N = nFromIdx(+$("#d62BdN").value, Scene.get(seed).P.length); render(); });
    render();
  }
  return { init, render };
})();

/* ================= warp against crop ================= */
const Wp = (function () {
  const KINDS = ["person", "car", "pole", "bench", "ball"];
  let kind = "pole", p = 16;
  const S = 227;
  function rects(b) {
    const w = b[2] - b[0], h = b[3] - b[1], cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, f = S / (S - 2 * p);
    const ww = w * f, wh = h * f, sq = Math.max(w, h) * f;
    return { w, h, warp: [cx - ww / 2, cy - wh / 2, cx + ww / 2, cy + wh / 2], sq: [cx - sq / 2, cy - sq / 2, cx + sq / 2, cy + sq / 2] };
  }
  /* draw image rectangle r (image coordinates) into a dw x dh canvas; clip = only this box keeps image pixels */
  function drawRect(cv, im, r, clip, smooth) {
    const g = cv.getContext("2d"), dw = cv.width, dh = cv.height, W = Scene.W, H = Scene.H;
    g.imageSmoothingEnabled = smooth; g.fillStyle = im.mean; g.fillRect(0, 0, dw, dh);
    const lim = clip || [0, 0, W, H];
    const ix0 = Math.max(r[0], lim[0], 0), iy0 = Math.max(r[1], lim[1], 0), ix1 = Math.min(r[2], lim[2], W), iy1 = Math.min(r[3], lim[3], H);
    if (ix1 <= ix0 || iy1 <= iy0) return;
    const sx = dw / (r[2] - r[0]), sy = dh / (r[3] - r[1]);
    g.drawImage(im.cv, ix0, iy0, ix1 - ix0, iy1 - iy0, (ix0 - r[0]) * sx, (iy0 - r[1]) * sy, (ix1 - ix0) * sx, (iy1 - iy0) * sy);
  }
  function outline(g, r, view, sc, style, dash, lw) {
    g.setLineDash(dash); g.lineWidth = lw; g.strokeStyle = style;
    g.strokeRect((r[0] - view[0]) * sc, (r[1] - view[1]) * sc, (r[2] - r[0]) * sc, (r[3] - r[1]) * sc);
  }
  function render() {
    const d = Scene.get(1), im = Img.get(1), o = d.objs.find(x => x.k === kind), b = o.box, R = rects(b);
    /* neighbourhood view */
    const side = Math.max(R.sq[2] - R.sq[0], 24) * 1.5, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, view = [cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2];
    const src = $("#d62WpSrc"); drawRect(src, im, view, null, false);
    const g = src.getContext("2d"), sc = src.width / side;
    outline(g, R.sq, view, sc, css("--hot"), [2, 3], 2);
    outline(g, R.warp, view, sc, css("--accent"), [6, 4], 2);
    outline(g, b, view, sc, css("--ink"), [], 1.5);
    g.setLineDash([]);
    drawRect($("#d62WpA"), im, R.warp, null, true);
    drawRect($("#d62WpB"), im, R.sq, null, true);
    drawRect($("#d62WpC"), im, R.sq, b, true);
    for (const id of ["#d62WpA", "#d62WpB", "#d62WpC"]) { const gg = $(id).getContext("2d"); gg.setLineDash([3, 3]); gg.lineWidth = 1; gg.strokeStyle = css("--ink"); const q = id === "#d62WpA" ? [p, p, S - 2 * p, S - 2 * p] : (() => { const s2 = S / (R.sq[2] - R.sq[0]); return [(b[0] - R.sq[0]) * s2, (b[1] - R.sq[1]) * s2, R.w * s2, R.h * s2]; })(); gg.strokeRect(q[0] + 0.5, q[1] + 0.5, q[2] - 1, q[3] - 1); gg.setLineDash([]); }
    /* table */
    const rows = [];
    const wsx = S / (R.warp[2] - R.warp[0]), wsy = S / (R.warp[3] - R.warp[1]), ss = S / (R.sq[2] - R.sq[0]);
    const row = (name, r, sx, sy, share) => `<tr><td>${name}</td><td class="num">${(r[2] - r[0]).toFixed(1)} × ${(r[3] - r[1]).toFixed(1)}</td><td class="num">${sx.toFixed(2)} × ${sy.toFixed(2)}</td><td class="num">${(Math.max(sx, sy) / Math.min(sx, sy)).toFixed(1)}×</td><td class="num">${(100 * share).toFixed(1)}%</td></tr>`;
    rows.push(row("Warp (R-CNN)", R.warp, wsx, wsy, R.w * wsx * R.h * wsy / (S * S)));
    rows.push(row("Square, with context", R.sq, ss, ss, R.w * R.h * ss * ss / (S * S)));
    rows.push(row("Square, no context", R.sq, ss, ss, R.w * R.h * ss * ss / (S * S)));
    $("#d62WpTbl").innerHTML = `<thead><tr><th>Method (box ${R.w} × ${R.h} px)</th><th class="num">Source rectangle (px)</th><th class="num">Scale x × y</th><th class="num">Distortion</th><th class="num">Object share</th></tr></thead><tbody>${rows.join("")}</tbody>`;
  }
  function init() {
    segInit("d62WpObj", KINDS.indexOf(kind), v => { kind = KINDS[v]; render(); });
    segInit("d62WpP", p, v => { p = +v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= pipeline ================= */
const Pipe = (function () {
  const ST = [
    ["Proposals", "Selective search in fast mode proposes about 2,000 class-agnostic boxes per image by grouping superpixels on colour, texture, size and fill. It takes seconds per image on a CPU (2 s in the Faster R-CNN paper's measurement) and sets the recall ceiling of the whole detector: an object without a proposal near it cannot be found."],
    ["Warp", "Each box is enlarged so that, after warping, 16 pixels of image context surround it, then stretched to 227 × 227 pixels whatever its aspect ratio. Pixels outside the image are filled with the image mean. This beat square crops by 3 to 5 mAP points (appendix A)."],
    ["CNN features", "The fine-tuned AlexNet runs once per crop, about 0.72 G multiply-adds each, and keeps the 4,096-dimensional fc7 vector: 2,000 forward passes per image, shared by all classes. Proposals plus features took about 13 s per image on a GPU and 53 s on a CPU."],
    ["SVMs + NMS", "One linear SVM per class scores every feature vector: a 2,000 × 4,096 by 4,096 × 20 matrix product, about 164 M multiply-adds for VOC. Greedy NMS then runs separately for each class, rejecting boxes that overlap a higher-scoring box of the same class by more than a learned IoU threshold."],
    ["Box regression", "A class-specific ridge regressor on the 9,216-dimensional pool5 features predicts (t_x, t_y, t_w, t_h) and moves each scored box. On VOC 2007 it lifted mAP from 54.2% to 58.5%, mostly by fixing mislocalized detections."]
  ];
  const SHORT = ["Proposals", "Warp", "CNN features", "SVMs + NMS", "Regression"];
  let s = 0;
  function render() {
    const svg = $("#d62PpSvg"); svg.innerHTML = "";
    const R = rngU(3), W = 118, gap = 20, y = 44, H = 120;
    ST.forEach(([name], i) => {
      const x = 6 + i * (W + gap), on = i === s;
      svgEl("rect", { x, y, width: W, height: H, rx: 8, fill: css(on ? "--accent-soft" : "--sunk"), stroke: css(on ? "--accent" : "--line"), "stroke-width": on ? 2 : 1 }, svg);
      txt(svg, { x: x + W / 2, y: y - 12, "text-anchor": "middle", style: `font-size:13px;font-weight:600;fill:${css(on ? "--accent" : "--ink")}` }, `${i + 1}. ${SHORT[i]}`);
      if (i < 4) { svgEl("line", { x1: x + W + 3, y1: y + H / 2, x2: x + W + gap - 6, y2: y + H / 2, stroke: css("--ink"), "stroke-width": 1.3 }, svg); svgEl("path", { d: `M${x + W + gap - 2} ${y + H / 2}l-7 -4v8z`, fill: css("--ink") }, svg); }
      const cx = x + W / 2, cy = y + H / 2, lab = (s2) => txt(svg, { x: cx, y: y + H + 20, "text-anchor": "middle", style: `font-size:12px;fill:${css("--muted")}` }, s2);
      if (i === 0) {
        svgEl("rect", { x: x + 12, y: y + 14, width: W - 24, height: H - 28, fill: css("--surface"), stroke: css("--muted") }, svg);
        for (let k = 0; k < 14; k++) { const w = 12 + R() * 40, h = 12 + R() * 40, px = x + 14 + R() * (W - 28 - w), py = y + 16 + R() * (H - 32 - h); svgEl("rect", { x: px, y: py, width: w, height: h, fill: "none", stroke: css("--hot"), "stroke-opacity": 0.75 }, svg); }
        lab("≈ 2,000 boxes");
      } else if (i === 1) {
        svgEl("rect", { x: cx - 38, y: cy - 38, width: 76, height: 76, fill: css("--surface"), stroke: css("--hot"), "stroke-width": 2 }, svg);
        svgEl("rect", { x: cx - 32, y: cy - 32, width: 64, height: 64, fill: "none", stroke: css("--muted"), "stroke-dasharray": "3 2" }, svg);
        svgEl("rect", { x: cx - 10, y: cy - 30, width: 20, height: 60, fill: css("--accent"), "fill-opacity": 0.35 }, svg);
        lab("227 × 227, p = 16");
      } else if (i === 2) {
        [0, 1, 2, 3, 4].forEach(k => svgEl("rect", { x: x + 10 + k * 15, y: cy - 36 + k * 8, width: 11, height: 72 - k * 16, fill: css("--accent"), "fill-opacity": 0.3 + k * 0.12 }, svg));
        svgEl("rect", { x: x + 92, y: cy - 42, width: 9, height: 84, fill: css("--good"), "fill-opacity": 0.8 }, svg);
        svgEl("rect", { x: x + 104, y: cy - 42, width: 9, height: 84, fill: css("--good"), "fill-opacity": 0.8 }, svg);
        lab("fc7: 4,096-d");
      } else if (i === 3) {
        [0.9, 0.2, 0.1, 0.05, 0.6, 0.15].forEach((v, k) => svgEl("rect", { x: x + 14 + k * 15, y: cy + 34 - v * 66, width: 11, height: v * 66, fill: css(k === 0 ? "--hot" : "--accent"), "fill-opacity": 0.85 }, svg));
        lab("20 scores, then NMS");
      } else {
        svgEl("rect", { x: cx - 36, y: cy - 30, width: 58, height: 52, fill: "none", stroke: css("--hot"), "stroke-dasharray": "4 3", "stroke-width": 1.5 }, svg);
        svgEl("rect", { x: cx - 26, y: cy - 38, width: 64, height: 68, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
        lab("P → Ĝ");
      }
    });
    $("#d62PpInfo").innerHTML = `<b>${s + 1}. ${ST[s][0]}.</b> ${ST[s][1]}`;
  }
  function init() { segInit("d62PpS", s, v => { s = +v; render(); }); render(); }
  return { init, render };
})();

/* ================= box regression ================= */
const Bb = (function () {
  const PRE = [
    { P: [200, 110, 320, 210], G: [212, 100, 340, 220] },
    { P: [265, 135, 325, 185], G: [215, 80, 395, 245] },
    { P: [150, 95, 270, 215], G: [235, 90, 365, 220] },
    { P: [60, 40, 150, 120], G: [400, 150, 560, 280] }
  ];
  let P = PRE[0].P.slice(), G = PRE[0].G.slice(), drag = null, pre = 0;
  const toC = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[2] - b[0], b[3] - b[1]];
  const fromC = c => [c[0] - c[2] / 2, c[1] - c[3] / 2, c[0] + c[2] / 2, c[1] + c[3] / 2];
  const enc = (p, g) => { const a = toC(p), b = toC(g); return [(b[0] - a[0]) / a[2], (b[1] - a[1]) / a[3], Math.log(b[2] / a[2]), Math.log(b[3] / a[3])]; };
  const dec = (p, d) => { const a = toC(p); return fromC([a[0] + a[2] * d[0], a[1] + a[3] * d[1], a[2] * Math.exp(d[2]), a[3] * Math.exp(d[3])]); };
  function svgPt(svg, e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
  function render() {
    const f = +$("#d62BbF").value; $("#d62BbFo").textContent = f.toFixed(2);
    const svg = $("#d62BbSvg"); svg.innerHTML = "";
    svgEl("rect", { x: 0, y: 0, width: 680, height: 300, fill: css("--sunk") }, svg);
    const t = enc(P, G), cur = dec(P, t.map(v => v * f));
    const drawBox = (b, c, k, dash) => {
      const r = svgEl("rect", { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], fill: css(c), "fill-opacity": k === null ? 0 : 0.1, stroke: css(c), "stroke-width": 2, "stroke-dasharray": dash || "" }, svg);
      if (k === null) return;
      r.setAttribute("tabindex", "0"); r.setAttribute("role", "button");
      r.setAttribute("aria-label", (k ? "Ground-truth box G" : "Proposal box P") + ": arrow keys move it, Shift with arrow keys resizes it");
      r.style.cursor = "move";
      r.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "move", x: p.x, y: p.y, b0: (k ? G : P).slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); });
      r.addEventListener("keydown", e => key(e, k));
      const h = svgEl("rect", { x: b[2] - 6, y: b[3] - 6, width: 12, height: 12, rx: 2, fill: css(c), style: "cursor:nwse-resize" }, svg);
      h.addEventListener("pointerdown", e => { const p = svgPt(svg, e); drag = { k, mode: "size", x: p.x, y: p.y, b0: (k ? G : P).slice() }; svg.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
    };
    drawBox(G, "--accent", 1); drawBox(P, "--hot", 0);
    if (f > 0) drawBox(cur, "--good", null, "6 4");
    const a = toC(P), b = toC(G);
    svgEl("circle", { cx: a[0], cy: a[1], r: 3, fill: css("--hot") }, svg); svgEl("circle", { cx: b[0], cy: b[1], r: 3, fill: css("--accent") }, svg);
    svgEl("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: P[0] + 3, y: P[1] - 6, style: `font-size:14px;font-weight:600;fill:${css("--hot")}` }, "P");
    txt(svg, { x: G[0] + 3, y: G[1] - 6, style: `font-size:14px;font-weight:600;fill:${css("--accent")}` }, "G");
    const ov = iou(P, G), used = ov > 0.6;
    $("#d62BbRes").innerHTML = resHTML([
      ["Targets (t_x, t_y)", `${t[0].toFixed(3)}, ${t[1].toFixed(3)}`, "centre offset in proposal widths and heights"],
      ["Targets (t_w, t_h)", `${t[2].toFixed(3)}, ${t[3].toFixed(3)}`, "log size ratios"],
      ["Raw pixel offsets", `${(b[0] - a[0]).toFixed(0)}, ${(b[1] - a[1]).toFixed(0)}, ${(b[2] - a[2]).toFixed(0)}, ${(b[3] - a[3]).toFixed(0)}`, "Δx, Δy, Δw, Δh: these change with scale"],
      ["IoU with G", `${ov.toFixed(3)} → ${iou(cur, G).toFixed(3)}`, `proposal → after ${Math.round(f * 100)}% of the correction`],
      ["Training pair for R-CNN?", used ? "yes" : "no", used ? "IoU > 0.6: the regressor learns from this pair" : "IoU ≤ 0.6: R-CNN would not train on this pair"]
    ]);
  }
  function key(e, k) {
    const b = k ? G : P, st = e.shiftKey ? "size" : "move", d = 5;
    const m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
    if (!m) return;
    e.preventDefault();
    if (st === "move") { b[0] += m[0]; b[2] += m[0]; b[1] += m[1]; b[3] += m[1]; }
    else { b[2] = Math.max(b[0] + 6, b[2] + m[0]); b[3] = Math.max(b[1] + 6, b[3] + m[1]); }
    render();
    const el = $("#d62BbSvg").querySelectorAll("rect[tabindex]")[k ? 0 : 1]; if (el) el.focus();
  }
  function move(e) {
    if (!drag) return;
    const svg = $("#d62BbSvg"), p = svgPt(svg, e), dx = p.x - drag.x, dy = p.y - drag.y, b = drag.k ? G : P, b0 = drag.b0;
    if (drag.mode === "move") { b[0] = b0[0] + dx; b[1] = b0[1] + dy; b[2] = b0[2] + dx; b[3] = b0[3] + dy; }
    else { b[2] = Math.max(b0[0] + 6, b0[2] + dx); b[3] = Math.max(b0[1] + 6, b0[3] + dy); }
    render();
  }
  function setPre(i) { pre = i; P = PRE[i].P.slice(); G = PRE[i].G.slice(); $("#d62BbF").value = 0; render(); }
  function init() {
    const svg = $("#d62BbSvg");
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerup", () => { drag = null; }); svg.addEventListener("pointercancel", () => { drag = null; });
    $("#d62BbF").addEventListener("input", render);
    segInit("d62BbPre", pre, v => setPre(+v));
    $("#d62BbX").addEventListener("click", () => { const z = b => [340 + (b[0] - 340) * 2, 150 + (b[1] - 150) * 2, 340 + (b[2] - 340) * 2, 150 + (b[3] - 150) * 2]; P = z(P); G = z(G); render(); });
    $("#d62BbH").addEventListener("click", () => { const z = b => [340 + (b[0] - 340) / 2, 150 + (b[1] - 150) / 2, 340 + (b[2] - 340) / 2, 150 + (b[3] - 150) / 2]; P = z(P); G = z(G); render(); });
    render();
  }
  return { init, render };
})();

/* ================= cost: crops against shared features ================= */
const Rc = (function () {
  /* multiply-adds of the convolutional layers for an H x W input, exact layer arithmetic */
  function caffeConv(H, W) {
    const L = [["c", 11, 4, 0, 3, 96, 1], ["p"], ["c", 5, 1, 2, 96, 256, 2], ["p"], ["c", 3, 1, 1, 256, 384, 1], ["c", 3, 1, 1, 384, 384, 2], ["c", 3, 1, 1, 384, 256, 2], ["p"]];
    let h = H, w = W, m = 0;
    for (const l of L) {
      if (l[0] === "c") { const [, k, s, p, ci, co, g] = l; h = Math.floor((h - k + 2 * p) / s) + 1; w = Math.floor((w - k + 2 * p) / s) + 1; m += h * w * co * k * k * ci / g; }
      else { h = Math.ceil((h - 3) / 2) + 1; w = Math.ceil((w - 3) / 2) + 1; }
    }
    return m;
  }
  function vggConv(H, W) {
    const cfg = [64, 64, 0, 128, 128, 0, 256, 256, 256, 0, 512, 512, 512, 0, 512, 512, 512, 0];
    let h = H, w = W, ci = 3, m = 0;
    for (const c of cfg) { if (!c) { h = Math.floor(h / 2); w = Math.floor(w / 2); } else { m += h * w * 9 * ci * c; ci = c; } }
    return m;
  }
  const NETS = [
    { name: "AlexNet", crop: () => caffeConv(227, 227), conv: caffeConv, head: 9216 * 4096 + 4096 * 4096 },
    { name: "VGG-16", crop: () => vggConv(224, 224), conv: vggConv, head: 25088 * 4096 + 4096 * 4096 }
  ];
  const IMGS = [[375, 500], [600, 800]];
  let b = 0, im = 1;
  function render() {
    const N = +$("#d62RcN").value; $("#d62RcNo").textContent = comma(N);
    const M = NETS[b], crop = M.crop() + M.head, [H, W] = IMGS[im], conv = M.conv(H, W);
    const rc = N * crop, heads = N * M.head, sh = conv + heads;
    const svg = $("#d62RcSvg"); svg.innerHTML = "";
    const x0 = 150, x1 = 650, lo = 9, hi = 14, X = v => x0 + (Math.log10(v) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X(10 ** e), y1: 18, x2: X(10 ** e), y2: 124, stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: X(10 ** e), y: 140, "text-anchor": "middle", style: `font-size:12px;fill:${css("--muted")}` }, e >= 12 ? (10 ** (e - 12)) + " T" : (10 ** (e - 9)) + " G"); }
    const bar = (y, v, c, op) => svgEl("rect", { x: x0, y, width: Math.max(2, X(v) - x0), height: 26, rx: 3, fill: css(c), "fill-opacity": op }, svg);
    txt(svg, { x: 8, y: 49, style: `font-size:13px;fill:${css("--ink")}` }, "R-CNN (per crop)");
    bar(32, rc, "--bad", 0.8); txt(svg, { x: X(rc) + 6, y: 50, style: `font-size:12px;fill:${css("--ink")}` }, (rc / 1e12).toFixed(2) + " T");
    txt(svg, { x: 8, y: 97, style: `font-size:13px;fill:${css("--ink")}` }, "Shared features");
    bar(80, sh, "--good", 0.8); bar(80, conv, "--accent", 0.75);
    txt(svg, { x: X(sh) + 6, y: 98, style: `font-size:12px;fill:${css("--ink")}` }, (sh / 1e12).toFixed(3) + " T");
    txt(svg, { x: x1, y: 162, "text-anchor": "end", style: `font-size:12px;fill:${css("--muted")}` }, "multiply-adds per image (log scale); blue part: convolutions on the whole image");
    $("#d62RcRes").innerHTML = resHTML([
      ["R-CNN", (rc / 1e12).toFixed(2) + " T", `${comma(N)} crops × ${(crop / 1e9).toFixed(2)} G`],
      ["Shared features", (sh / 1e12).toFixed(3) + " T", `convolutions once on ${W}×${H}: ${(conv / 1e9).toFixed(1)} G; ${comma(N)} heads: ${(heads / 1e9).toFixed(0)} G`],
      ["Ratio", (rc / sh).toFixed(0) + "×", "MAC model; measured with VGG-16: 47 s → 0.32 s per image, 146×"],
      ["Heads' share of the shared cost", pct(heads / sh), "fc6 + fc7 per proposal: what truncated SVD attacks in 6.3"]
    ]);
  }
  function init() { segInit("d62RcB", b, v => { b = +v; render(); }); segInit("d62RcIm", im, v => { im = +v; render(); }); $("#d62RcN").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["R-CNN in one line", "About 2,000 selective-search proposals → each enlarged for 16 px of context and warped to 227×227 → fine-tuned AlexNet, fc7 features (4,096-d) → one linear SVM per class → greedy NMS per class → class-specific box regression on pool5."],
  ["Headline numbers (and which paper)", "VOC 2007: 58.5% mAP with AlexNet (CVPR 2014), 66.0% with VGG-16 (arXiv v5). VOC 2012: 53.3% (CVPR), 62.4% (TPAMI 2016). ILSVRC 2013: 31.4% against OverFeat's 24.3% (arXiv v5). DPM v5 on VOC 2007: 33.7%."],
  ["Cost", "13 s per image on a GPU, 53 s on a CPU (AlexNet). 47 s with VGG-16. Training with VGG-16: 84 h; features for VOC 2007 trainval: 2.5 GPU-days and hundreds of GB of disk."],
  ["Fine-tuning labels", "IoU ≥ 0.5 with a ground-truth box → positive of its class, else background. (N + 1)-way softmax, learning rate 0.001, batches of 128 = 32 positives + 96 background."],
  ["SVM labels", "Positives: ground-truth boxes only. Negatives: IoU < 0.3 with every instance of the class; 0.3 and above (not ground truth) ignored. Hard negative mining; one pass was enough. Threshold 0.5 cost 5 points, 0 cost 4."],
  ["SVM or softmax?", "2014: fine-tuned softmax 50.9% against SVM 54.2% (loose positives, random negatives). 2015, Fast R-CNN: softmax ≥ SVM by 0.1 to 0.8 points once trained jointly on hard examples."],
  ["Box targets and decoding", "t_x = (G_x − P_x)/P_w, t_y = (G_y − P_y)/P_h, t_w = log(G_w/P_w), t_h = log(G_h/P_h). Decode: Ĝ_x = P_x + P_w d_x, Ĝ_w = P_w e^{d_w}. Invariant to translation and scale."],
  ["Box regressor", "Ridge regression per class and coordinate on pool5 (9,216-d), λ = 1,000, trained on proposals with IoU > 0.6. Applied once at test time. VOC 2007: 54.2 → 58.5."],
  ["Warping", "AlexNet's fc6 needs a 6×6×256 input, so crops are 227×227. Box enlarged so 16 px of context surround it in the warped frame, then stretched anisotropically. Beat square crops by 3 to 5 mAP points."],
  ["Selective search", "Graph-based oversegmentation, then greedy merging of the most similar neighbours (colour + texture + size + fill); every region's box is a proposal. Fast mode: 8 strategies, 2,134 boxes, 98.0% recall at IoU 0.5 on VOC 2007."],
  ["Judging proposals", "Recall at IoU t for a budget N. Detector recall ≤ proposal recall. Recall at 0.5 predicts AP poorly; average recall over IoU 0.5–1 (Hosang et al.) predicts it well."],
  ["The ablations", "Frozen features: pool5 44.2, fc6 46.2, fc7 44.7. Fine-tuned: 47.3, 53.1, 54.2. Conv layers carry most of the power; fine-tuning helps the top layers most; VGG-16 adds 7.5 points."],
  ["OverFeat", "Sliding windows computed convolutionally: FC layers as convolutions, stride 36 → 12 with offset pooling, 6 scales, greedy box merging. ILSVRC 2013 localization winner; detection 24.3% mAP."]
];

/* ================= questions ================= */
const QS = [
  { id: "props", type: "single", diff: 1,
    stem: "<p>How did R-CNN decide where to look for objects?</p>",
    options: [
      ["A sliding window over all positions, scales and aspect ratios", "That is what proposals replaced: with a CNN per window it would have cost hundreds of thousands of forward passes per image."],
      ["About 2,000 class-agnostic boxes per image from selective search", "Correct. One set of proposals serves all classes, so detection becomes classifying a few thousand crops."],
      ["Anchors scored by a region proposal network", "That is Faster R-CNN (lesson 6.4), which learned the proposals from shared CNN features."],
      ["A grid of cells, each predicting a fixed number of boxes", "That is YOLO (lesson 6.5), a one-stage detector without proposals."]
    ], correct: [1],
    explain: "<p>Selective search groups superpixels bottom-up; every region formed along the way gives a candidate box. Fast mode produced about 2,000 per image with about 98% recall at IoU 0.5 on VOC.</p>" },
  { id: "warp", type: "single", diff: 1,
    stem: "<p>How did R-CNN turn a proposal of arbitrary shape into the CNN's input?</p>",
    options: [
      ["It cropped the tightest square around the proposal and scaled it without distortion.", "That was one of the alternatives in appendix A; it scored 3 to 5 points lower than the warp with context."],
      ["It enlarged the box so that 16 pixels of context surround it at the warped size, then stretched it to 227×227 regardless of aspect ratio.", "Correct. The distortion is consistent between fine-tuning and test, so the network learns it; the object uses the full resolution of the input."],
      ["It pooled the box's region of a shared feature map into a fixed grid.", "That is spatial pyramid pooling and RoI pooling (lesson 6.3), which removed the per-crop warp."],
      ["It padded every proposal with zeros to 512×512.", "No. Pixels outside the image were filled with the image mean, and the crop size was 227×227."]
    ], correct: [1],
    explain: "<p>The fixed size comes from fc6, whose weight matrix expects a 6×6×256 pool5 map. The 16 pixels are measured in the warped frame, so the box fills the central 195×195 pixels.</p>" },
  { id: "labels", type: "multi", diff: 2,
    stem: "<p>Which statements about R-CNN's training labels are correct? Select all that apply.</p>",
    options: [
      ["Fine-tuning treats proposals with IoU ≥ 0.5 to a ground-truth box as positives of that box's class.", "Correct. This multiplies the positives by about 30, which the paper credits with avoiding overfitting."],
      ["The SVMs use only ground-truth boxes as positives and proposals with IoU &lt; 0.3 as negatives.", "Correct. The threshold 0.3 came from a grid search; 0.5 cost 5 points and 0 cost 4."],
      ["Box regressors are trained on proposals with IoU &gt; 0.6 to a ground-truth box.", "Correct. Far proposals have no well-defined target and a correction too large for a linear model."],
      ["All three stages use one IoU threshold of 0.5, which is why the pipeline was simple to tune.", "Wrong. Each stage had its own rule, a source of complexity that Fast R-CNN removed."],
      ["For the SVMs, proposals with IoU between 0.3 and 1 that are not ground-truth boxes are ignored.", "Correct. Leaving this ambiguous zone out keeps half-objects from being forced to either side."]
    ], correct: [0, 1, 2, 4],
    explain: "<p>Fine-tuning needed many positives, so it accepted loose ones; the SVMs needed precise ones, so they took only ground truth; the regressor needed pairs where a small correction is visible in the crop.</p>" },
  { id: "svm", type: "single", diff: 2,
    stem: "<p>R-CNN trained linear SVMs on fc7 features instead of using the fine-tuned network's softmax. Why?</p>",
    options: [
      ["SVMs are much faster at test time.", "Speed was not the reason: both are a 4,096 × 21 matrix product per proposal."],
      ["The softmax gave 50.9% against 54.2% on VOC 2007: it was trained on loose positives (IoU ≥ 0.5) and random background, while the SVMs saw exact positives and hard negatives.", "Correct. The SVM's advantage came from its training examples, not from being an SVM."],
      ["A softmax cannot handle 21 outputs.", "It can; the fine-tuned network had a 21-way softmax."],
      ["SVMs are always better than softmax classifiers on CNN features.", "Fast R-CNN found the opposite once the softmax was trained jointly on hard examples: softmax was 0.1 to 0.8 points better."]
    ], correct: [1],
    explain: "<p>Appendix B of the paper. A year later, Fast R-CNN sampled background RoIs between IoU 0.1 and 0.5 (near misses) during fine-tuning, and the separate SVM stage became unnecessary.</p>" },
  { id: "tx", type: "numeric", diff: 1,
    stem: "<p>A proposal has centre x = 50 and width 20; its ground-truth box has centre x = 60 and width 40. What is the regression target t_x?</p>",
    answer: 0.5, tol: 0.005, unit: "",
    mistakes: { 10: "That is the raw pixel offset; divide it by the proposal width (20).", 0.25: "Normalize by the proposal width (20), not the ground-truth width (40).", 0.693: "That is t_w, the log width ratio." },
    explain: "<p>t_x = (G_x − P_x)/P_w = (60 − 50)/20 = 0.5: move by half of the proposal's own width.</p>" },
  { id: "tw", type: "numeric", diff: 1,
    stem: "<p>A proposal is 60 pixels wide; the ground-truth box is 180 pixels wide. What is t_w? Give three decimals.</p>",
    answer: 1.099, tol: 0.002, unit: "",
    mistakes: { 3: "That is the ratio itself; the target is its natural logarithm.", 2: "That is the relative difference (180 − 60)/60; R-CNN uses log(G_w/P_w).", 0.477: "That is log₁₀ 3; the parametrization uses the natural log." },
    explain: "<p>t_w = ln(180/60) = ln 3 ≈ 1.099. A box three times too wide in the other direction would have t_w = −1.099: the log makes growing and shrinking symmetric.</p>" },
  { id: "fc", type: "single", diff: 2,
    stem: "<p>Without fine-tuning, SVMs on fc7 features scored 44.7% on VOC 2007 and on fc6 46.2%. After fine-tuning, fc7 was best (54.2% against 53.1%). What explains the reversal?</p>",
    options: [
      ["fc7 has more parameters than fc6, so it needs more data.", "fc6 has more parameters (about 37.7 M against 16.8 M), and that is not the mechanism."],
      ["The top layers of a classification network are specific to its source classes; fine-tuning re-purposes them for the detection classes, so the most specific layer becomes the most useful.", "Correct. Before fine-tuning, fc7 is specific to ImageNet's classes; after it, to VOC's."],
      ["Dropout is only active in fc7 during fine-tuning.", "Dropout is in both fc6 and fc7 and is off at test time."],
      ["fc7 features are higher-dimensional than fc6.", "Both are 4,096-dimensional."]
    ], correct: [1],
    explain: "<p>The same pattern appears in Yosinski et al.'s transfer experiments (lesson 4.5): generality falls with depth, and fine-tuning recovers the top layers.</p>" },
  { id: "cost", type: "numeric", diff: 2,
    stem: "<p>R-CNN with VGG-16 runs the whole network (about 15.47 G multiply-adds per 224×224 crop) on 2,000 proposals per image. How many tera multiply-adds (T) is that per image? Two decimals.</p>",
    answer: 30.94, tol: 0.1, unit: "T",
    mistakes: { 15.47: "That is one crop, in G; multiply by 2,000 and convert to T.", 30940: "That is in G; divide by 1,000 for T.", 1.44: "That is AlexNet (0.72 G per crop)." },
    explain: "<p>2,000 × 15.47 G = 30,940 G ≈ 30.94 T. Running the convolutions once on an 800×600 image and the heads per proposal costs about 0.39 T, 80 times less.</p>" },
  { id: "ar", type: "single", diff: 3,
    stem: "<p>Two proposal methods both reach 98% recall at IoU 0.5 with 2,000 boxes per image. Which measurement best predicts which one will give the better detector?</p>",
    options: [
      ["Recall at IoU 0.5 with 10,000 boxes", "Still IoU 0.5: Hosang et al. found it only weakly correlated with detection mAP."],
      ["Average recall over IoU thresholds from 0.5 to 1 at the budget you will use", "Correct. It rewards proposals that are well localized, which the classifier scores higher and the regressor can fix."],
      ["The number of unique boxes each method produces", "More boxes do not say how well they fit the objects."],
      ["Run time per image", "Important for deployment, but it says nothing about accuracy."]
    ], correct: [1],
    explain: "<p>Hosang et al. (2016): recall at 0.5 is a poor predictor; recall at roughly 0.6 to 0.8, or average recall over 0.5 to 1, correlates strongly with the detector's AP.</p>" },
  { id: "neg", type: "single", diff: 3,
    stem: "<p>Raising the SVM's negative threshold from IoU 0.3 to 0.5 lowered mAP by 5 points. What is the most likely mechanism?</p>",
    options: [
      ["Fewer negatives are left to train on.", "The opposite: a higher threshold makes more proposals negatives."],
      ["Proposals at IoU 0.3 to 0.5 contain much of the object; as negatives they ask a linear SVM to score object-like features low, so positives and negatives overlap and the margin degrades.", "Correct. The ambiguous zone should be ignored, not forced to one side."],
      ["The SVM no longer sees badly localized boxes as negatives.", "That is what happens at threshold 0, which cost 4 points."],
      ["Hard negative mining stops converging.", "The paper reports convergence after one pass; the threshold changes what is learned, not whether training converges."]
    ], correct: [1],
    explain: "<p>Threshold 0 has the opposite problem: the SVM never learns to reject poorly placed boxes. An ignore zone between the thresholds is the compromise that later detectors kept (0.3 to 0.7 in Faster R-CNN, 0.4 to 0.5 in RetinaNet).</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This decoder gives boxes with the right centres but wildly wrong sizes. What is the bug?</p><pre><code>def decode(P, d):          # P = (cx, cy, w, h), d = (dx, dy, dw, dh)\n    cx = P[0] + P[2] * d[0]\n    cy = P[1] + P[3] * d[1]\n    w  = P[2] * d[2]\n    h  = P[3] * d[3]\n    return cx, cy, w, h</code></pre>",
    options: [
      ["The centres should be divided by the widths, not multiplied.", "Encoding divides; decoding multiplies. The centre lines are right."],
      ["Width and height targets are log ratios: w = P[2] * exp(d[2]) and h = P[3] * exp(d[3]). As written, a prediction of 0 (no change) gives zero width, and a negative prediction gives a negative width.", "Correct."],
      ["cx should use P[3] and cy P[2].", "x pairs with the width and y with the height, as written."],
      ["Nothing is wrong.", "With d = (0, 0, 0, 0), which means 'keep the proposal', this returns a box of zero size."]
    ], correct: [1],
    explain: "<p>Implementations also clamp d[2] and d[3] (for example at ln(1000/16) ≈ 4.14) before the exponential, so a wild prediction cannot overflow.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Viola–Jones face detector", "HOG pedestrian detector", "Deformable part models", "AlexNet wins ILSVRC", "R-CNN on arXiv", "OverFeat on arXiv", "Fast R-CNN"],
    start: [3, 5, 0, 6, 2, 4, 1],
    explain: "<p>2001 → 2005 → 2008 → 2012 → November 2013 → December 2013 → 2015.</p>" },
  { id: "heads", type: "single", diff: 3,
    stem: "<p>You share VGG-16's convolutions over an 800×600 image and run fc6 and fc7 once per proposal, with 2,000 proposals. Which part of the remaining cost dominates, and what follows?</p>",
    options: [
      ["The convolutions over the image, so a smaller backbone is the only lever.", "They cost about 147 G multiply-adds, 38% of the total."],
      ["The per-proposal heads, about 62% of the cost, so fewer proposals or a cheaper head (truncated SVD, R-FCN) is the next lever.", "Correct. 2,000 × 119.5 M ≈ 239 G against 147 G for the convolutions."],
      ["The SVMs, because there is one per class.", "About 164 M multiply-adds for 20 classes: negligible."],
      ["Warping the crops.", "With shared features there are no crops to warp."]
    ], correct: [1],
    explain: "<p>Sharing moves the bottleneck from the backbone to the per-region head. Fast R-CNN compressed fc6 and fc7 with truncated SVD, Faster R-CNN cut the proposals to 300, and R-FCN moved the per-region work into position-sensitive score maps (lessons 6.3 and 6.4).</p>" },
  { id: "left", type: "multi", diff: 3,
    stem: "<p>Fast R-CNN (2015) removed several of R-CNN's costs. Which of these were still present in Fast R-CNN? Select all that apply.</p>",
    options: [
      ["A CNN forward pass for each proposal", "Removed: Fast R-CNN runs the convolutions once per image and pools each region from the shared map."],
      ["Hand-designed proposals computed on the CPU", "Correct: Fast R-CNN still used selective search; the RPN (lesson 6.4) removed it."],
      ["Greedy NMS to remove duplicate detections", "Correct: NMS remained in two-stage and one-stage detectors until set prediction (lesson 6.10)."],
      ["Separate SVM and regressor stages trained on cached features", "Removed: one network with a multi-task loss, trained in a single stage."],
      ["Anisotropic warping of each crop to 227×227", "Removed: RoI pooling maps any region of the feature map to a fixed grid."]
    ], correct: [1, 2],
    explain: "<p>After Fast R-CNN, the proposals were the bottleneck (about 2 s per image against a fraction of a second for the network), which is what Faster R-CNN fixed.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "explain", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Explain how R-CNN works end to end, and why each design choice made sense with what was available in 2013.",
    model: `<ul>
<li><b>Proposals (selective search, about 2,000 per image):</b> a CNN cost about 0.72 G multiply-adds per window, so exhaustive sliding windows (hundreds of thousands per image) were out of reach. Class-agnostic proposals cut the candidates by two orders of magnitude while keeping about 98% recall at IoU 0.5 on VOC.</li>
<li><b>Warp to 227×227 with 16 px of context:</b> fc6 needs a fixed 6×6×256 input. Anisotropic warping with context beat square crops by 3 to 5 points, because fine-tuning on warped crops makes the distortion consistent and the object keeps the full resolution.</li>
<li><b>ImageNet-pretrained AlexNet, fine-tuned:</b> VOC 2007 has about 5,000 training images, too few to train a CNN. Fine-tuning on warped proposals (IoU ≥ 0.5 positives, 32 of 128 per batch, learning rate 0.001) added 8 points over the best frozen layer.</li>
<li><b>Linear SVM per class on fc7:</b> ground-truth positives, IoU &lt; 0.3 negatives, hard negative mining. Better than the fine-tuned softmax (54.2% against 50.9%), because of tighter positives and hard negatives.</li>
<li><b>Greedy NMS per class</b> to remove duplicates.</li>
<li><b>Box regression:</b> ridge regression on pool5, normalized log-space targets, trained on proposals with IoU &gt; 0.6; +4.3 points.</li>
</ul>
<p><b>Results:</b> VOC 2007 58.5% (66.0% with VGG-16) against DPM's 33.7%; VOC 2012 53.3%; ILSVRC 2013 31.4% against OverFeat's 24.3%.</p>
<p><b>Costs:</b> 13 s per image on a GPU (47 s with VGG-16); three training stages with features cached on disk.</p>`,
    must: ["All stages in order", "Why proposals instead of sliding windows, with the cost argument", "Pretraining plus fine-tuning, and why (small VOC)"],
    nice: ["The IoU rules of each stage", "Why warping with context, and the 3 to 5 point result"],
    senior: ["Quantifies the costs and names what 6.3 and 6.4 fixed", "Explains SVM against softmax as a training-data effect"],
    flags: ["Says R-CNN uses an RPN or anchors", "Omits box regression or fine-tuning", "Claims the SVMs were faster"],
    follow: ["Why does the warp ignore aspect ratio, and why did that work?", "What limits R-CNN's recall?", "Which stage would you remove first, and how?"] },
  { id: "param", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive R-CNN's box-regression parametrization and its decoding, prove it is invariant to translation and scale, and explain what would go wrong with raw pixel offsets.",
    model: `<p><b>Targets:</b> \\(t_x = (G_x - P_x)/P_w\\), \\(t_y = (G_y - P_y)/P_h\\), \\(t_w = \\log(G_w/P_w)\\), \\(t_h = \\log(G_h/P_h)\\). <b>Decoding:</b> \\(\\hat G_x = P_x + P_w d_x\\), \\(\\hat G_w = P_w e^{d_w}\\) (same for y, h).</p>
<p><b>Invariance:</b> under \\(x \\mapsto s x + c\\), \\(G_x - P_x \\mapsto s(G_x - P_x)\\) and \\(P_w \\mapsto s P_w\\), so \\(t_x\\) is unchanged; \\(\\log(sG_w / sP_w) = t_w\\).</p>
<p><b>Why log for sizes:</b> ratios 2 and 0.5 map to ±0.693, so errors are symmetric; any real prediction decodes to a positive width; an additive error in log space is a relative error in size.</p>
<p><b>Raw offsets:</b> the warped crop looks the same for a small and a large proposal, so the features cannot tell the regressor whether to output 5 or 50 pixels; target magnitudes grow with object size, so large objects dominate a squared loss; widths could become negative.</p>
<p><b>Training:</b> ridge regression on pool5 with λ = 1,000, only proposals with IoU &gt; 0.6. Later detectors standardize the targets (for example dividing by 0.1 and 0.2) to balance them against the classification loss.</p>`,
    must: ["Four targets and their decoding", "Proof of translation and scale invariance", "Problems with raw offsets"],
    nice: ["Symmetry and positivity of the log", "The IoU > 0.6 rule and why"],
    senior: ["Connects invariance to the warped, scale-normalized features", "Mentions clamping d_w before exp and target standardization"],
    flags: ["Takes the log of the centre offset", "Normalizes by the ground-truth size instead of the proposal's"],
    follow: ["Why clamp d_w before the exponential?", "How would you parametrize a rotated box?", "Why do IoU-based losses (lesson 6.9) sometimes replace this?"] },
  { id: "where", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare three ways a 2013–2015 detector could decide where to look: sliding windows on hand-designed features, class-agnostic proposals (selective search, EdgeBoxes), and a sliding window computed convolutionally on CNN features (OverFeat). Where does each spend its compute, and what limits its accuracy?",
    model: `<ul>
<li><b>Sliding windows (HOG, DPM):</b> exhaustive over positions, scales and aspect ratios; window counts scale with area over stride squared, so small objects dominate. Affordable because features are cheap and shared across windows. Accuracy limited by the features and by a grid that misaligns objects between positions, scales and shapes.</li>
<li><b>Proposals:</b> bottom-up grouping (selective search) or edge-based scoring (EdgeBoxes) puts about 1,000 to 2,000 boxes where the image has object-like structure, at any aspect ratio. Seconds per image on a CPU; not learned. Recall at IoU 0.5 is high (98% for selective search on VOC) but drops at stricter IoU, and the detector cannot exceed it. Each crop is then classified separately, which is accurate but redundant.</li>
<li><b>OverFeat:</b> fully connected layers as convolutions, so one pass gives a map of window scores; stride 36 reduced to 12 by offset pooling, 6 scales, a box regressor per position. Fast (about 2 s for 6 scales on a 2013 GPU) but windows are fixed in size and shape; ILSVRC 2013 detection 24.3% against R-CNN's 31.4%.</li>
</ul>
<p><b>What happened next:</b> Fast R-CNN combined proposals with shared convolutional features; the RPN learned the proposals; one-stage detectors (YOLO, SSD) are OverFeat's descendants, with anchors and better training.</p>`,
    must: ["Cost structure of each", "Accuracy limit of each (grid misalignment, recall ceiling, fixed windows)", "Correct numbers for at least two methods"],
    nice: ["Recall against IoU and average recall as the evaluation of proposals", "FC layers as convolutions explained"],
    senior: ["Traces each idea to its descendants (Fast R-CNN, RPN, one-stage detectors)", "Explains why small objects drive sliding-window cost"],
    flags: ["Says proposals were class-specific", "Ignores the recall ceiling of proposals"],
    follow: ["Is a one-stage detector a sliding-window detector?", "Why is recall at 0.5 a poor predictor of AP?", "How would proposals cope with unseen classes?"] },
  { id: "speed", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You inherit a crop-and-classify detection pipeline (a classical proposal method, then a CNN on each warped crop). It takes 8 s per image and must run under 500 ms with no more than 1 point of AP lost. How do you get there?",
    model: `<p><b>Profile first.</b> Time each stage: proposals (often seconds on a CPU), crop extraction and resizing, CNN passes, post-processing; check GPU utilization and batching.</p>
<ul>
<li><b>Share the backbone:</b> run the convolutions once per image and pool each region from the feature map (RoIAlign); per-crop passes repeat each pixel about 20 times. Expect one to two orders of magnitude.</li>
<li><b>Replace the proposals:</b> a region proposal network on the same features (Faster R-CNN), or a one-stage detector if its AP is within budget.</li>
<li><b>Fewer regions:</b> measure proposal recall at the IoU you need against the budget; often 300 learned proposals match 2,000 hand-designed ones. Once the backbone is shared, the per-region head dominates, so fewer regions or a lighter head pays directly.</li>
<li><b>Engineering:</b> batch, FP16 or INT8, TensorRT (lesson 5.5); resize inputs to what accuracy needs.</li>
<li><b>Validate after each change:</b> AP overall and per size, proposal recall, and latency at the 95th percentile on the target hardware.</li>
</ul>`,
    must: ["Profiles before changing anything", "Shares the backbone with RoI pooling or RoIAlign", "Replaces or speeds up proposals"],
    nice: ["Measures proposal recall against the budget", "Notes that the head dominates after sharing"],
    senior: ["Keeps a separate crop classifier only where it adds value (for example a verifier on few candidates)", "Defines the accuracy check per stage and per object size"],
    flags: ["Only buys a faster GPU", "Removes NMS or the regressor to save time without measuring"],
    follow: ["What is RoIAlign and why does it matter at high IoU?", "When would you keep a separate crop classifier?", "How do you measure proposal recall on your data?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "R-CNN (2014) reports that its fine-tuned softmax scores 50.9% mAP on VOC 2007 against 54.2% for SVMs on the same features, and keeps the SVMs. Fast R-CNN (2015) reports the softmax slightly better than SVMs and drops them. Reconcile the two results, and say what they teach about evaluating components of multi-stage pipelines.",
    model: `<p><b>What differed.</b> In R-CNN the softmax was fine-tuned with IoU ≥ 0.5 positives (loose, about 30 times more than the ground-truth boxes) and randomly sampled background; the SVMs were trained afterwards on exact ground-truth positives and mined hard negatives. In Fast R-CNN the softmax is trained jointly with box regression, with background RoIs between IoU 0.1 and 0.5 (near misses, a built-in form of hard negatives), 25% positives per batch. Fast R-CNN's table 8: softmax ahead by 0.1 to 0.8 points on three networks.</p>
<p><b>Reconciling.</b> Both are right for their training setups. The comparison measured the training data each classifier saw, not the classifier type. Once the softmax saw hard examples, a linear SVM on frozen features had nothing to add.</p>
<p><b>Lessons.</b> (1) A component's measured value depends on what earlier stages feed it; ablate under the final training recipe. (2) Separate stages with separate label rules can compensate for each other's weaknesses, which hides where the real problem is. (3) Report effect sizes with their setups; a 3-point result in one pipeline can be −0.8 in the next.</p>`,
    must: ["States both results with their training setups", "Explains the difference as training data (positives, hard negatives), not classifier type", "A general lesson about ablations in pipelines"],
    nice: ["Mentions the 0.1 to 0.5 background range in Fast R-CNN", "Mentions the jittered positives and the paper's overfitting argument"],
    senior: ["Proposes how to test it (softmax with hard-negative sampling inside R-CNN)", "Connects to multi-task training and shared features"],
    flags: ["Says SVMs are inherently better or worse", "Ignores the different sampling"],
    follow: ["How would you test the explanation inside R-CNN?", "Why might joint training with box regression help classification?", "Where else did a stage's apparent value depend on the stage before it?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m06-l02",
  setup() {
    Bud.init(); Wp.init(); Pipe.init(); Bb.init(); Rc.init();
    Course.onTheme(() => { Bud.render(); Wp.render(); Pipe.render(); Bb.render(); Rc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
