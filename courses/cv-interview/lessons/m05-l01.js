/* Lesson 5.1 · Depthwise separable convolutions */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const num = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + " K" : String(Math.round(n));
const bytes = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " GB" : n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : (n / 1e3).toFixed(0) + " KB";
const comma = (n) => Math.round(n).toLocaleString("en-US");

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

/* ================= cost calculator ================= */
const Cc = (function () {
  const HS = [14, 28, 56, 112, 224, 448], CS = [32, 64, 128, 256, 512, 1024], GS = [1, 2, 4, 8, 16, 32];
  let k = 3, s = 1;
  function render() {
    const H = HS[+$("#ccH").value], Ci = CS[+$("#ccCi").value], Co = CS[+$("#ccCo").value];
    let g = GS[+$("#ccG").value]; while (Ci % g || Co % g) g /= 2;
    $("#ccHOut").textContent = H; $("#ccCiOut").textContent = Ci; $("#ccCoOut").textContent = Co; $("#ccGOut").textContent = g;
    const Ho = Math.ceil(H / s), b = 2, A = Ho * Ho;
    const std = { p: k * k * Ci * Co, m: A * k * k * Ci * Co, t: b * (H * H * Ci + A * Co + k * k * Ci * Co) };
    const grp = { p: std.p / g, m: std.m / g, t: b * (H * H * Ci + A * Co + k * k * Ci * Co / g) };
    const dw = { p: k * k * Ci, m: A * k * k * Ci, t: b * (H * H * Ci + A * Ci + k * k * Ci) };
    const pw = { p: Ci * Co, m: A * Ci * Co, t: b * (A * Ci + A * Co + Ci * Co) };
    const sep = { p: dw.p + pw.p, m: dw.m + pw.m, t: dw.t + pw.t };
    const svg = $("#svgCc"); svg.innerHTML = "";
    const panels = [["Multiply-adds", "m", 20, 330], ["Memory traffic (FP16, batch 1)", "t", 360, 670]];
    const rows = [["standard", [[std, css("--muted")]]], [`grouped, g = ${g}`, [[grp, css("--good")]]], ["separable", [[dw, css("--hot")], [pw, css("--accent")]]]];
    panels.forEach(([title, key, x0, x1]) => {
      txt(svg, { x: x0, y: 16, class: "ks-t" }, title);
      const max = Math.max(std[key], grp[key], sep[key]), lx = x0 + 104, W = x1 - lx - 66;
      rows.forEach(([lab, parts], r) => {
        const y = 34 + r * 46;
        txt(svg, { x: x0, y: y + 19 }, lab);
        let acc = 0;
        parts.forEach(([o, c]) => { const w = o[key] / max * W; svgEl("rect", { x: lx + acc, y, width: Math.max(0.8, w), height: 26, rx: 2, fill: c, "fill-opacity": 0.85 }, svg); acc += w; });
        const tot = parts.reduce((a, [o]) => a + o[key], 0);
        txt(svg, { x: lx + acc + 6, y: y + 18 }, key === "m" ? num(tot) : bytes(tot));
      });
    });
    [["depthwise", css("--hot")], ["pointwise 1×1", css("--accent")]].forEach(([l, c], i) => {
      svgEl("rect", { x: 20 + i * 130, y: 180, width: 12, height: 12, rx: 2, fill: c }, svg);
      txt(svg, { x: 38 + i * 130, y: 190 }, l);
    });
    const I = o => o.m / o.t;
    txt(svg, { x: 20, y: 222, class: "ks-t" }, "Arithmetic intensity (MACs per byte moved)");
    txt(svg, { x: 20, y: 242 }, `standard ${I(std).toFixed(0)} · grouped ${I(grp).toFixed(0)} · separable pair ${I(sep).toFixed(1)}`);
    txt(svg, { x: 20, y: 262 }, `of which depthwise ${I(dw).toFixed(2)} · pointwise ${I(pw).toFixed(1)}`);
    const ratio = sep.m / std.m;
    $("#ccRes").innerHTML = resCells([
      ["Standard", num(std.m) + " MACs", `${comma(std.p)} parameters`],
      [`Grouped (g = ${g})`, num(grp.m) + " MACs", `${comma(grp.p)} parameters · ${g}× fewer`],
      ["Depthwise separable", num(sep.m) + " MACs", k === 1 ? "with a 1×1 kernel the depthwise step is just a per-channel scale: no saving" : `${comma(sep.p)} parameters · ${(1 / ratio).toFixed(1)}× fewer`],
      ["Ratio check", ratio.toFixed(4), `1/C_out + 1/k² = 1/${Co} + 1/${k * k} = ${(1 / Co + 1 / (k * k)).toFixed(4)}`],
      ["Pointwise share", (100 * pw.m / sep.m).toFixed(1) + "%", `of the separable pair's MACs · C_out/(k² + C_out) = ${(100 * Co / (k * k + Co)).toFixed(1)}%`],
      ["Traffic, standard ÷ separable", (std.t / sep.t).toFixed(2) + "×", std.t / sep.t < 1 ? "the separable pair moves more bytes than the standard layer" : "the separable pair moves fewer bytes, but its MAC saving is larger"]
    ]);
  }
  function init() {
    segInit("ccK", k, v => { k = v; render(); });
    segInit("ccS", s, v => { s = v; render(); });
    ["ccH", "ccCi", "ccCo", "ccG"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= separable approximation of a full kernel ================= */
/* best rank-m approximation of each input channel's (C_out x 9) slice, via the eigenvectors of its 9x9 Gram matrix */
function eigSym(A0, n) {
  const A = A0.map(r => r.slice()), V = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += A[p][q] * A[p][q];
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-15) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  const idx = [...Array(n).keys()].sort((a, b) => A[b][b] - A[a][a]);
  return { vals: idx.map(i => Math.max(0, A[i][i])), vecs: idx.map(i => V.map(r => r[i])) };
}
const Dsk = (function () {
  const CI = 4, CO = 6;
  const SX = [-1, 0, 1, -2, 0, 2, -1, 0, 1], SY = [-1, -2, -1, 0, 0, 0, 1, 2, 1], BL = [1, 2, 1, 2, 4, 2, 1, 2, 1].map(v => v / 4), LP = [0, 1, 0, 1, -4, 1, 0, 1, 0];
  const SHAPES = [SX, SY, BL, LP];
  const SC = [1, -0.6, 0.8, 1.3, -1.1, 0.5, 0.9, -0.4, 1.2, -0.8, 0.7, 1.0];
  function preset(id) {
    const K = [];  /* K[o][i] = array of 9 */
    const gs = gauss(rngU(12345));
    for (let o = 0; o < CO; o++) { K.push([]); for (let i = 0; i < CI; i++) {
      let w;
      if (id === 0) { const base = SHAPES[i]; const p = SC[(o * 5 + i * 3) % SC.length]; w = base.map(v => p * v); }
      else if (id === 1) { const th = (o * 37 + i * 61) * Math.PI / 180, a = 0.6 + 0.1 * ((o + 2 * i) % 5); w = SX.map((v, t) => a * (Math.cos(th) * v + Math.sin(th) * SY[t])); }
      else if (id === 2) { const base = SHAPES[(o + i) % 4]; const p = SC[(o * 7 + i * 5) % SC.length]; w = base.map(v => p * v); }
      else w = Array.from({ length: 9 }, () => gs());
      K[o].push(w);
    } }
    return K;
  }
  let pre = 1, cache = {};
  function decomp(K) {
    return [...Array(CI).keys()].map(i => {
      const G = [...Array(9)].map((_, a) => [...Array(9)].map((__, b) => { let s = 0; for (let o = 0; o < CO; o++) s += K[o][i][a] * K[o][i][b]; return s; }));
      return eigSym(G, 9);
    });
  }
  function render() {
    const m = +$("#dskM").value; $("#dskMOut").textContent = m;
    const K = preset(pre); if (!cache[pre]) cache[pre] = decomp(K); const E = cache[pre];
    /* approximation: project each row of K_i onto the top-m right singular vectors */
    const A = K.map((row, o) => row.map((w, i) => { const out = new Array(9).fill(0); for (let j = 0; j < m; j++) { const v = E[i].vecs[j]; let c = 0; for (let t = 0; t < 9; t++) c += w[t] * v[t]; for (let t = 0; t < 9; t++) out[t] += c * v[t]; } return out; }));
    let tot = 0, err = 0, kept = 0;
    E.forEach(e => { const T = e.vals.reduce((a, b) => a + b, 0); tot += T; kept += e.vals.slice(0, m).reduce((a, b) => a + b, 0); });
    K.forEach((row, o) => row.forEach((w, i) => w.forEach((v, t) => { err += (v - A[o][i][t]) ** 2; })));
    const R = K.map((row, o) => row.map((w, i) => w.map((v, t) => v - A[o][i][t])));
    let mx = 0; K.forEach(row => row.forEach(w => w.forEach(v => { mx = Math.max(mx, Math.abs(v)); })));
    const svg = $("#svgDsk"); svg.innerHTML = "";
    const pos = css("--hot"), neg = css("--accent"), bg = css("--sunk"), cs = 13, kw = 3 * cs, gap = 9;
    const panels = [["Full kernel K", K, 8], [`Separable, m = ${m}`, A, 238], ["Difference K − K̂", R, 468]];
    panels.forEach(([title, T, x0]) => {
      txt(svg, { x: x0, y: 14, class: "ks-t" }, title);
      for (let o = 0; o < CO; o++) for (let i = 0; i < CI; i++) {
        const gx = x0 + i * (kw + gap), gy = 26 + o * (kw + gap);
        svgEl("rect", { x: gx - 1, y: gy - 1, width: kw + 2, height: kw + 2, fill: bg }, svg);
        T[o][i].forEach((v, t) => {
          const a = Math.min(1, Math.abs(v) / (mx || 1));
          if (a < 0.02) return;
          svgEl("rect", { x: gx + (t % 3) * cs, y: gy + Math.floor(t / 3) * cs, width: cs, height: cs, fill: v > 0 ? pos : neg, "fill-opacity": a.toFixed(3) }, svg);
        });
      }
    });
    txt(svg, { x: 8, y: 26 + CO * (kw + gap) + 10, class: "rs-n" }, "rows: 6 output channels · columns: 4 input channels");
    const fullP = 9 * CI * CO, sepP = 9 * m * CI + m * CI * CO;
    $("#dskRes").innerHTML = resCells([
      ["Energy kept", (100 * kept / tot).toFixed(1) + "%", "sum of the kept squared singular values ÷ total"],
      ["Relative error", (100 * Math.sqrt(err / tot)).toFixed(1) + "%", "‖K − K̂‖ ÷ ‖K‖"],
      ["Weights", `${sepP} separable · ${fullP} full`, sepP > fullP ? "more than the full layer: the restriction no longer saves anything" : `${(fullP / sepP).toFixed(1)}× fewer than the full layer`]
    ]);
  }
  function init() {
    segInit("dskPre", pre, v => { pre = v; render(); });
    $("#dskM").addEventListener("input", render);
    render();
  }
  return { init, render, preset, decomp };
})();

/* ================= MobileNet explorer ================= */
const Mb = (function () {
  const BLOCKS = [[64, 1], [128, 2], [128, 1], [256, 2], [256, 1], [512, 2], [512, 1], [512, 1], [512, 1], [512, 1], [512, 1], [1024, 2], [1024, 1]];
  const B = 2; /* bytes per value, FP16 */
  function cost(a, r) {
    const ch = c => Math.round(c * a); let s = Math.ceil(r / 2), cin = ch(32);
    const layers = [{ name: "conv1", c1: s * s * 27 * cin, p: { c1: 27 * cin }, I: { c1: s * s * 27 * cin / (B * (r * r * 3 + s * s * cin + 27 * cin)) } }];
    let P = 27 * cin;
    BLOCKS.forEach(([co, st], i) => {
      const s2 = Math.ceil(s / st), c2 = ch(co);
      const dw = s2 * s2 * 9 * cin, pw = s2 * s2 * cin * c2;
      layers.push({ name: `b${i + 1}`, dw, pw, size: s2, p: { dw: 9 * cin, pw: cin * c2 },
        I: { dw: dw / (B * (s * s * cin + s2 * s2 * cin + 9 * cin)), pw: pw / (B * (s2 * s2 * cin + s2 * s2 * c2 + cin * c2)) } });
      P += 9 * cin + cin * c2; s = s2; cin = c2;
    });
    layers.push({ name: "fc", fc: cin * 1000, p: { fc: cin * 1000 + 1000 }, I: { fc: cin * 1000 / (B * (cin + 1000 + cin * 1000)) } });
    P += cin * 1000 + 1000;
    const tot = layers.reduce((acc, l) => acc + (l.c1 || 0) + (l.dw || 0) + (l.pw || 0) + (l.fc || 0), 0);
    return { layers, M: tot, P };
  }
  const ACC = { "1|224": 70.6, "1|192": 69.1, "1|160": 67.2, "1|128": 64.4, "0.75|224": 68.4, "0.5|224": 63.7, "0.25|224": 50.6, "0.5|160": 60.2 };
  const OTHERS = [["VGG-16", 15300, 71.5, 0, 18, "middle"], ["GoogLeNet", 1550, 69.8, 8, 14, "start"], ["MobileNet, full conv", 4866, 71.7, 0, -10, "middle"], ["SqueezeNet", 1700, 57.5, 8, 14, "start"], ["AlexNet", 720, 57.2, 8, 4, "start"]];
  const AS = [1, 0.75, 0.5, 0.25], RS = [224, 192, 160, 128];
  let a = 1, r = 224, view = 0;
  function render() {
    const C = cost(a, r);
    /* per-layer bars */
    const svg = $("#svgMbLayers"); svg.innerHTML = "";
    const L = C.layers, x0 = 56, x1 = 664, y0 = 22, y1 = 180, bw = (x1 - x0) / L.length;
    const KEYS = [["c1", "--muted"], ["dw", "--hot"], ["pw", "--accent"], ["fc", "--good"]];
    if (view < 2) {
      const val = (l, key) => view === 0 ? (l[key] || 0) : ((l.p && l.p[key]) || 0);
      const maxV = Math.max(...L.map(l => KEYS.reduce((s, [k]) => s + val(l, k), 0)));
      const unit = view === 0 ? 1e6 : 1e3, top = view === 0 ? Math.max(1e6, Math.ceil(maxV / 1e7) * 1e7) : Math.ceil(maxV / 1e5) * 1e5;
      const Y = v => y1 - v / top * (y1 - y0);
      [0, 0.5, 1].forEach(f => { svgEl("line", { x1: x0, y1: Y(top * f), x2: x1, y2: Y(top * f), stroke: css("--line"), "stroke-width": f ? 0.5 : 1 }, svg); txt(svg, { x: x0 - 6, y: Y(top * f) + 4, "text-anchor": "end" }, (top * f / unit).toFixed(view === 0 && top < 2e7 ? 1 : 0) + (view === 0 ? "M" : "K")); });
      txt(svg, { x: x0, y: 12, class: "ks-t" }, view === 0 ? "Multiply-adds per layer" : "Parameters per layer");
      L.forEach((l, i) => {
        const x = x0 + i * bw + bw * 0.18, w = bw * 0.64; let acc = 0;
        KEYS.forEach(([key, c]) => { const v = val(l, key); if (!v) return; svgEl("rect", { x, y: Y(acc + v), width: w, height: Math.max(0.5, Y(acc) - Y(acc + v)), fill: css(c), "fill-opacity": 0.85 }, svg); acc += v; });
      });
    } else {
      const lo = 0.3, hi = 300, Y = v => y1 - (Math.log10(Math.max(lo, v)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) * (y1 - y0);
      [1, 10, 100].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, String(v)); });
      svgEl("line", { x1: x0, y1: Y(76.5), x2: x1, y2: Y(76.5), stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: x1, y: Y(76.5) - 4, "text-anchor": "end", class: "rs-n" }, "A100 FP16 balance ≈ 76 MACs/byte");
      txt(svg, { x: x0, y: 12, class: "ks-t" }, "Arithmetic intensity per layer (MACs per byte, log scale)");
      L.forEach((l, i) => {
        const ks = KEYS.filter(([k]) => l.I[k] !== undefined), w = bw * 0.64 / ks.length;
        ks.forEach(([key, c], j) => { const x = x0 + i * bw + bw * 0.18 + j * w, v = l.I[key]; svgEl("rect", { x, y: Y(v), width: w, height: y1 - Y(v), fill: css(c), "fill-opacity": 0.85 }, svg); });
      });
    }
    L.forEach((l, i) => {
      const x = x0 + i * bw + bw / 2;
      txt(svg, { x, y: y1 + 14, "text-anchor": "middle" }, l.name);
      if (l.size) txt(svg, { x, y: y1 + 27, "text-anchor": "middle" }, String(l.size));
    });
    txt(svg, { x: x0 - 6, y: y1 + 27, "text-anchor": "end" }, "size");
    [["first 3×3 conv", "--muted"], ["depthwise", "--hot"], ["pointwise 1×1", "--accent"], ["fully connected", "--good"]].forEach(([l, c], i) => {
      svgEl("rect", { x: x0 + i * 150, y: y1 + 38, width: 11, height: 11, rx: 2, fill: css(c) }, svg);
      txt(svg, { x: x0 + 16 + i * 150, y: y1 + 47 }, l);
    });
    /* accuracy vs cost */
    const s2 = $("#svgMbAcc"); s2.innerHTML = "";
    const X0 = 56, X1 = 664, Y0 = 18, Y1 = 226, lo = Math.log10(30), hi = Math.log10(20000), alo = 45, ahi = 75;
    const X = m => X0 + (Math.log10(m) - lo) / (hi - lo) * (X1 - X0), YA = v => Y1 - (v - alo) / (ahi - alo) * (Y1 - Y0);
    [50, 55, 60, 65, 70, 75].forEach(v => { svgEl("line", { x1: X0, y1: YA(v), x2: X1, y2: YA(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 6, y: YA(v) + 4, "text-anchor": "end" }, v + "%"); });
    [30, 100, 300, 1000, 3000, 10000].forEach(m => { svgEl("line", { x1: X(m), y1: Y0, x2: X(m), y2: Y1, stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X(m), y: Y1 + 15, "text-anchor": "middle" }, m >= 1000 ? (m / 1000) + "G" : m + "M"); });
    txt(s2, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle" }, "multiply-adds (log scale)");
    txt(s2, { x: 12, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(Y0 + Y1) / 2})` }, "ImageNet top-1");
    OTHERS.forEach(([n, m, v, dx, dy, an]) => {
      svgEl("rect", { x: X(m) - 4, y: YA(v) - 4, width: 8, height: 8, fill: css("--muted") }, s2);
      txt(s2, { x: X(m) + dx, y: YA(v) + dy, "text-anchor": an }, n);
    });
    Object.entries(ACC).forEach(([key, v]) => {
      const [aa, rr] = key.split("|").map(Number), m = cost(aa, rr).M / 1e6;
      svgEl("circle", { cx: X(m), cy: YA(v), r: 4.5, fill: css("--accent"), "fill-opacity": 0.8 }, s2);
    });
    const cur = ACC[`${a}|${r}`], cm = C.M / 1e6;
    if (cur !== undefined) {
      svgEl("circle", { cx: X(cm), cy: YA(cur), r: 9, fill: "none", stroke: css("--hot"), "stroke-width": 2.5 }, s2);
      txt(s2, { x: X(cm) + 12, y: YA(cur) - 8, class: "ks-t" }, `α ${a}, ${r} px: ${cur}%`);
    } else {
      svgEl("line", { x1: X(cm), y1: Y0, x2: X(cm), y2: Y1, stroke: css("--hot"), "stroke-width": 2, "stroke-dasharray": "5 4" }, s2);
      txt(s2, { x: X(cm) + 6, y: YA(52), class: "ks-t" }, `α ${a}, ${r} px`);
      txt(s2, { x: X(cm) + 6, y: YA(52) + 15 }, "accuracy not reported");
    }
    svgEl("circle", { cx: X0 + 10, cy: Y1 + 30, r: 4.5, fill: css("--accent") }, s2); txt(s2, { x: X0 + 20, y: Y1 + 34 }, "MobileNet variants");
    svgEl("rect", { x: X1 - 128, y: Y1 + 26, width: 8, height: 8, fill: css("--muted") }, s2); txt(s2, { x: X1 - 116, y: Y1 + 34 }, "other networks");
    let dwM = 0, pwM = 0; L.forEach(l => { dwM += l.dw || 0; pwM += l.pw || 0; });
    const full = cost(1, 224);
    $("#mbRes").innerHTML = resCells([
      ["Multiply-adds", (C.M / 1e6).toFixed(1) + " M", `${(C.M / full.M).toFixed(3)} × the full model · α²ρ² = ${(a * a * (r / 224) ** 2).toFixed(3)}`],
      ["Parameters", (C.P / 1e6).toFixed(2) + " M", r !== 224 && a === 1 ? "unchanged by resolution" : `${(C.P / full.P).toFixed(3)} × the full model`],
      ["Pointwise share", (100 * pwM / C.M).toFixed(1) + "%", `depthwise ${(100 * dwM / C.M).toFixed(1)}% of multiply-adds`],
      ["ImageNet top-1", cur !== undefined ? cur.toFixed(1) + "%" : "—", cur !== undefined ? "reported in the MobileNet paper" : "this combination is not in the paper"]
    ]);
    /* alpha x resolution table */
    let h = `<caption class="small muted">Multiply-adds (M) for every combination; top-1 from the paper where reported</caption><thead><tr><th>α \\ input</th>${RS.map(x => `<th class="num">${x}</th>`).join("")}</tr></thead><tbody>`;
    AS.forEach(aa => {
      h += `<tr><th>${aa}</th>` + RS.map(rr => { const c = cost(aa, rr), ac = ACC[`${aa}|${rr}`]; const on = aa === a && rr === r; return `<td class="num${on ? " mb-on" : ""}">${(c.M / 1e6).toFixed(0)}${ac !== undefined ? `<br><span class="small">${ac}%</span>` : ""}</td>`; }).join("") + "</tr>";
    });
    $("#mbTab").innerHTML = h + "</tbody>";
  }
  function init() {
    segInit("mbA", a, v => { a = v; render(); });
    segInit("mbR", r, v => { r = v; render(); });
    segInit("mbV", view, v => { view = v; render(); });
    render();
  }
  return { init, render, cost };
})();

/* ================= live lab core: data, networks, training (prototyped in Node, 5 seeds) ================= */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

const N = 8, G = 5, K = 6, NOISE = 0.3;
/* glyphs built from the same 5-pixel bars: class = arrangement */
const GLYPHS = (function () {
  const mk = (cells) => { const a = new Float32Array(G * G); cells.forEach(([r, c]) => a[r * G + c] = 1); return a; };
  const row = (r) => [0, 1, 2, 3, 4].map(c => [r, c]), col = (c) => [0, 1, 2, 3, 4].map(r => [r, c]);
  return [
    mk([...row(0), ...col(2)]),          // T
    mk([...row(4), ...col(2)]),          // inverted T
    mk([...col(0), ...row(4)]),          // L
    mk([...col(4), ...row(0)]),          // rotated L (┐)
    mk([...row(2), ...col(2)]),          // +
    mk([...col(0), ...col(4), ...row(2)])// H
  ];
})();
const GLYPH_NAMES = ["T", "⊥", "L", "┐", "+", "H"];

function sample(u, g) {
  const X = new Float32Array(N * N), y = Math.floor(u() * K);
  for (let i = 0; i < N * N; i++) X[i] = NOISE * g();
  const r0 = Math.floor(u() * (N - G + 1)), c0 = Math.floor(u() * (N - G + 1)), gl = GLYPHS[y];
  for (let r = 0; r < G; r++) for (let c = 0; c < G; c++) if (gl[r * G + c]) X[(r0 + r) * N + c0 + c] += 1;
  /* clutter: one stray bar of length 3 somewhere */
  const vert = u() < 0.5, rr = Math.floor(u() * (vert ? N - 2 : N)), cc = Math.floor(u() * (vert ? N : N - 2));
  for (let k = 0; k < 3; k++) X[(rr + (vert ? k : 0)) * N + cc + (vert ? 0 : k)] += 1;
  return { X, y };
}

/* ---------- architecture and counting ---------- */
/* widths w = [c1, c2, c3]; sep = depthwise separable layers 2 and 3; mid = ReLU between dw and pw */
function counts(w, sep) {
  const [c1, c2, c3] = w, S1 = N * N, S2 = (N / 2) * (N / 2), S3 = (N / 4) * (N / 4);
  let P = 9 * 1 * c1 + c1, M = S1 * 9 * c1;               // stem
  const layer = (ci, co, S) => sep ? { p: 9 * ci + ci * co + co, m: S * (9 * ci + ci * co) } : { p: 9 * ci * co + co, m: S * 9 * ci * co };
  const a = layer(c1, c2, S2), b = layer(c2, c3, S3);
  P += a.p + b.p + c3 * K + K; M += a.m + b.m + c3 * K;
  /* activations written (floats) per image, a rough traffic proxy */
  const act = S1 * c1 + S2 * c1 + (sep ? S2 * c1 : 0) + S2 * c2 + S3 * c2 + (sep ? S3 * c2 : 0) + S3 * c3;
  return { P, M, act };
}
/* scale base widths by s so a budget matches */
function widen(base, s) { return base.map(c => Math.max(1, Math.round(c * s))); }
function matchWidths(base, key) {
  const target = counts(base, false)[key];
  let best = null;
  for (let s = 1; s <= 6; s += 0.01) {
    const w = widen(base, s), v = counts(w, true)[key];
    const d = Math.abs(v - target);
    if (!best || d < best.d) best = { w, d, v };
  }
  return best.w;
}

/* ---------- network ---------- */
function makeNet(w, sep, mid, seed) {
  const g = gauss(rngU(seed)), he = (n, fan) => Float32Array.from({ length: n }, () => g() * Math.sqrt(2 / fan));
  const [c1, c2, c3] = w;
  const net = { w, sep, mid, P: {} };
  const p = net.P;
  p.W1 = he(9 * c1, 9); p.b1 = new Float32Array(c1);
  if (sep) {
    p.D2 = he(9 * c1, 9); p.Q2 = he(c2 * c1, c1); p.b2 = new Float32Array(c2);
    p.D3 = he(9 * c2, 9); p.Q3 = he(c3 * c2, c2); p.b3 = new Float32Array(c3);
  } else {
    p.W2 = he(c2 * c1 * 9, 9 * c1); p.b2 = new Float32Array(c2);
    p.W3 = he(c3 * c2 * 9, 9 * c2); p.b3 = new Float32Array(c3);
  }
  p.Wf = Float32Array.from({ length: K * c3 }, () => g() * Math.sqrt(1 / c3)); p.bf = new Float32Array(K);
  net.keys = Object.keys(p);
  net.nParams = net.keys.reduce((t, k) => t + p[k].length, 0);
  net.m = {}; net.v = {}; net.gr = {}; net.keys.forEach(k => { net.m[k] = new Float32Array(p[k].length); net.v[k] = new Float32Array(p[k].length); net.gr[k] = new Float32Array(p[k].length); });
  net.t = 0;
  return net;
}

/* full 3x3 conv, same padding: x [ci][H][W] -> y [co][H][W] */
function convF(x, ci, H, W, Wt, b, co, y) {
  for (let o = 0; o < co; o++) {
    const yo = o * H * W, bo = b ? b[o] : 0;
    for (let i = 0; i < H * W; i++) y[yo + i] = bo;
    for (let c = 0; c < ci; c++) {
      const xc = c * H * W, wb = (o * ci + c) * 9;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const wv = Wt[wb + (dy + 1) * 3 + dx + 1];
        const r0 = Math.max(0, -dy), r1 = Math.min(H, H - dy), q0 = Math.max(0, -dx), q1 = Math.min(W, W - dx);
        for (let r = r0; r < r1; r++) { const yr = yo + r * W, xr = xc + (r + dy) * W + dx; for (let q = q0; q < q1; q++) y[yr + q] += wv * x[xr + q]; }
      }
    }
  }
}
/* backward of full conv: given dy, accumulate dW, db, and (optionally) dx */
function convB(x, ci, H, W, Wt, co, dy, dW, db, dx) {
  if (dx) dx.fill(0);
  for (let o = 0; o < co; o++) {
    const yo = o * H * W;
    if (db) { let s = 0; for (let i = 0; i < H * W; i++) s += dy[yo + i]; db[o] += s; }
    for (let c = 0; c < ci; c++) {
      const xc = c * H * W, wb = (o * ci + c) * 9;
      for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
        const wi = wb + (ddy + 1) * 3 + ddx + 1, wv = Wt[wi];
        const r0 = Math.max(0, -ddy), r1 = Math.min(H, H - ddy), q0 = Math.max(0, -ddx), q1 = Math.min(W, W - ddx);
        let s = 0;
        for (let r = r0; r < r1; r++) { const yr = yo + r * W, xr = xc + (r + ddy) * W + ddx; for (let q = q0; q < q1; q++) { const d = dy[yr + q]; s += d * x[xr + q]; if (dx) dx[xr + q] += d * wv; } }
        dW[wi] += s;
      }
    }
  }
}
/* depthwise 3x3 */
function dwF(x, C, H, W, D, y) {
  y.fill(0);
  for (let c = 0; c < C; c++) {
    const xc = c * H * W;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const wv = D[c * 9 + (dy + 1) * 3 + dx + 1];
      const r0 = Math.max(0, -dy), r1 = Math.min(H, H - dy), q0 = Math.max(0, -dx), q1 = Math.min(W, W - dx);
      for (let r = r0; r < r1; r++) { const yr = xc + r * W, xr = xc + (r + dy) * W + dx; for (let q = q0; q < q1; q++) y[yr + q] += wv * x[xr + q]; }
    }
  }
}
function dwB(x, C, H, W, D, dy, dD, dx) {
  if (dx) dx.fill(0);
  for (let c = 0; c < C; c++) {
    const xc = c * H * W;
    for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
      const wi = c * 9 + (ddy + 1) * 3 + ddx + 1, wv = D[wi];
      const r0 = Math.max(0, -ddy), r1 = Math.min(H, H - ddy), q0 = Math.max(0, -ddx), q1 = Math.min(W, W - ddx);
      let s = 0;
      for (let r = r0; r < r1; r++) { const yr = xc + r * W, xr = xc + (r + ddy) * W + ddx; for (let q = q0; q < q1; q++) { const d = dy[yr + q]; s += d * x[xr + q]; if (dx) dx[xr + q] += d * wv; } }
      dD[wi] += s;
    }
  }
}
/* pointwise: x [ci][S] -> y [co][S] */
function pwF(x, ci, S, Q, b, co, y) {
  for (let o = 0; o < co; o++) {
    const yo = o * S; for (let i = 0; i < S; i++) y[yo + i] = b[o];
    for (let c = 0; c < ci; c++) { const q = Q[o * ci + c], xc = c * S; for (let i = 0; i < S; i++) y[yo + i] += q * x[xc + i]; }
  }
}
function pwB(x, ci, S, Q, co, dy, dQ, db, dx) {
  dx.fill(0);
  for (let o = 0; o < co; o++) {
    const yo = o * S; let sb = 0; for (let i = 0; i < S; i++) sb += dy[yo + i]; db[o] += sb;
    for (let c = 0; c < ci; c++) { const q = Q[o * ci + c], xc = c * S; let s = 0; for (let i = 0; i < S; i++) { s += dy[yo + i] * x[xc + i]; dx[xc + i] += dy[yo + i] * q; } dQ[o * ci + c] += s; }
  }
}
function pool2(x, C, H, y) { const h = H / 2; for (let c = 0; c < C; c++) for (let r = 0; r < h; r++) for (let q = 0; q < h; q++) { const s = c * H * H + 2 * r * H + 2 * q; y[c * h * h + r * h + q] = 0.25 * (x[s] + x[s + 1] + x[s + H] + x[s + H + 1]); } }
/* backward of pool2 followed by the ReLU mask of the pooled layer's input a */
function pool2B(gy, a, C, H, gx) { const h = H / 2; for (let c = 0; c < C; c++) for (let r = 0; r < h; r++) for (let q = 0; q < h; q++) { const gv = 0.25 * gy[c * h * h + r * h + q], s = c * H * H + 2 * r * H + 2 * q; gx[s] = a[s] > 0 ? gv : 0; gx[s + 1] = a[s + 1] > 0 ? gv : 0; gx[s + H] = a[s + H] > 0 ? gv : 0; gx[s + H + 1] = a[s + H + 1] > 0 ? gv : 0; } }
const relu = (a) => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; };

function buffers(net) {
  if (net.buf) return net.buf;
  const [c1, c2, c3] = net.w, S1 = N * N, S2 = (N / 2) ** 2, S3 = (N / 4) ** 2;
  const f = (n) => new Float32Array(n);
  net.buf = { a1: f(c1 * S1), p1: f(c1 * S2), d2: f(c1 * S2), a2: f(c2 * S2), p2: f(c2 * S3), d3: f(c2 * S3), a3: f(c3 * S3), z: f(c3), lo: f(K),
    ga3: f(c3 * S3), gd3: f(c2 * S3), gp2: f(c2 * S3), ga2: f(c2 * S2), gd2: f(c1 * S2), gp1: f(c1 * S2), ga1: f(c1 * S1) };
  return net.buf;
}
function forward(net, X) {
  const p = net.P, B = buffers(net), [c1, c2, c3] = net.w, H2 = N / 2, S2 = H2 * H2, H3 = N / 4, S3 = H3 * H3;
  convF(X, 1, N, N, p.W1, p.b1, c1, B.a1); relu(B.a1); pool2(B.a1, c1, N, B.p1);
  if (net.sep) {
    dwF(B.p1, c1, H2, H2, p.D2, B.d2); if (net.mid) relu(B.d2);
    pwF(B.d2, c1, S2, p.Q2, p.b2, c2, B.a2); relu(B.a2); pool2(B.a2, c2, H2, B.p2);
    dwF(B.p2, c2, H3, H3, p.D3, B.d3); if (net.mid) relu(B.d3);
    pwF(B.d3, c2, S3, p.Q3, p.b3, c3, B.a3); relu(B.a3);
  } else {
    convF(B.p1, c1, H2, H2, p.W2, p.b2, c2, B.a2); relu(B.a2); pool2(B.a2, c2, H2, B.p2);
    convF(B.p2, c2, H3, H3, p.W3, p.b3, c3, B.a3); relu(B.a3);
  }
  for (let c = 0; c < c3; c++) { let s = 0; for (let i = 0; i < S3; i++) s += B.a3[c * S3 + i]; B.z[c] = s / S3; }
  for (let k = 0; k < K; k++) { let s = p.bf[k]; for (let c = 0; c < c3; c++) s += p.Wf[k * c3 + c] * B.z[c]; B.lo[k] = s; }
  return B.lo;
}
function backward(net, X, y, scale) {
  const p = net.P, gr = net.gr, B = buffers(net), [c1, c2, c3] = net.w, H2 = N / 2, S2 = H2 * H2, H3 = N / 4, S3 = H3 * H3;
  let mx = -1e9; for (let k = 0; k < K; k++) mx = Math.max(mx, B.lo[k]);
  let se = 0; const pr = new Float32Array(K); for (let k = 0; k < K; k++) { pr[k] = Math.exp(B.lo[k] - mx); se += pr[k]; }
  const loss = -Math.log(pr[y] / se);
  for (let k = 0; k < K; k++) pr[k] = (pr[k] / se - (k === y ? 1 : 0)) * scale;
  const gz = new Float32Array(c3);
  for (let k = 0; k < K; k++) { gr.bf[k] += pr[k]; for (let c = 0; c < c3; c++) { gr.Wf[k * c3 + c] += pr[k] * B.z[c]; gz[c] += pr[k] * p.Wf[k * c3 + c]; } }
  for (let c = 0; c < c3; c++) for (let i = 0; i < S3; i++) { const j = c * S3 + i; B.ga3[j] = B.a3[j] > 0 ? gz[c] / S3 : 0; }
  if (net.sep) {
    pwB(B.d3, c2, S3, p.Q3, c3, B.ga3, gr.Q3, gr.b3, B.gd3);
    if (net.mid) for (let i = 0; i < B.d3.length; i++) if (B.d3[i] <= 0) B.gd3[i] = 0;
    dwB(B.p2, c2, H3, H3, p.D3, B.gd3, gr.D3, B.gp2);
    pool2B(B.gp2, B.a2, c2, H2, B.ga2);
    pwB(B.d2, c1, S2, p.Q2, c2, B.ga2, gr.Q2, gr.b2, B.gd2);
    if (net.mid) for (let i = 0; i < B.d2.length; i++) if (B.d2[i] <= 0) B.gd2[i] = 0;
    dwB(B.p1, c1, H2, H2, p.D2, B.gd2, gr.D2, B.gp1);
  } else {
    convB(B.p2, c2, H3, H3, p.W3, c3, B.ga3, gr.W3, gr.b3, B.gp2);
    pool2B(B.gp2, B.a2, c2, H2, B.ga2);
    convB(B.p1, c1, H2, H2, p.W2, c2, B.ga2, gr.W2, gr.b2, B.gp1);
  }
  pool2B(B.gp1, B.a1, c1, N, B.ga1);
  convB(X, 1, N, N, p.W1, c1, B.ga1, gr.W1, gr.b1, null);
  return loss;
}
function trainStep(net, batch, lr) {
  net.keys.forEach(k => net.gr[k].fill(0));
  let L = 0; for (const e of batch) { forward(net, e.X); L += backward(net, e.X, e.y, 1 / batch.length); }
  net.t++;
  const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
  net.keys.forEach(k => { const w = net.P[k], g = net.gr[k], m = net.m[k], v = net.v[k]; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8); } });
  return L / batch.length;
}
function accuracy(net, test) { let ok = 0; for (const e of test) { const lo = forward(net, e.X); let b = 0; for (let k = 1; k < K; k++) if (lo[k] > lo[b]) b = k; if (b === e.y) ok++; } return ok / test.length; }


/* ================= live lab UI ================= */
const Lab = (function () {
  const BASE = [6, 12, 24], STEPS = 600, BS = 16, LR = 0.01, NTEST = 600, EVAL = 50;
  const MODES = ["same widths", "equal MACs", "equal parameters"];
  const WIDTHS = [BASE, matchWidths(BASE, "M"), matchWidths(BASE, "P")];
  let seed = 1, mode = 0, mid = false, test = [], runs = {}, job = null, raf = 0;
  const keyStd = () => `${seed}|std`, keySep = (m, md) => `${seed}|${m}|${md ? 1 : 0}`;
  function makeTest() { const du = rngU(seed * 7 + 3), dg = gauss(rngU(seed * 11 + 5)); test = []; for (let i = 0; i < NTEST; i++) test.push(sample(du, dg)); }
  function newRun(w, sep, md) { const net = makeNet(w, sep, md, seed * 13 + 1); return { net, w, sep, mid: md, c: counts(w, sep), curve: [[0, accuracy(net, test)]], done: false }; }
  function start() {
    stop();
    const list = [];
    if (!runs[keyStd()] || !runs[keyStd()].done) { runs[keyStd()] = newRun(BASE, false, false); list.push(runs[keyStd()]); }
    const ks = keySep(mode, mid);
    if (!runs[ks] || !runs[ks].done) { runs[ks] = newRun(WIDTHS[mode], true, mid); list.push(runs[ks]); }
    if (!list.length) { render(); return; }
    job = { list, s: 0, tu: rngU(seed * 5 + 9), tg: gauss(rngU(seed * 19 + 4)), t0: performance.now(), sepKey: ks };
    $("#dslRun").textContent = "Training…";
    raf = requestAnimationFrame(frame);
  }
  function frame() {
    const t0 = performance.now();
    while (job.s < STEPS && performance.now() - t0 < 14) {
      const batch = []; for (let i = 0; i < BS; i++) batch.push(sample(job.tu, job.tg));
      job.list.forEach(r => trainStep(r.net, batch, LR));
      job.s++;
      if (job.s % EVAL === 0) job.list.forEach(r => r.curve.push([job.s, accuracy(r.net, test)]));
    }
    if (job.s >= STEPS) { job.list.forEach(r => { r.done = true; r.ms = performance.now() - job.t0; }); job = null; raf = 0; $("#dslRun").textContent = "Train"; render(); return; }
    render();
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (job) job.list.forEach(r => { if (!r.done) delete runs[Object.keys(runs).find(k => runs[k] === r)]; }); job = null; const b = $("#dslRun"); if (b) b.textContent = "Train"; }
  function drawExamples() {
    const box = $("#dslEx"), u = rngU(seed * 3 + 1), g = gauss(rngU(seed * 3 + 2)), ex = [];
    while (ex.length < K) { const e = sample(u, g); if (!ex.some(x => x.y === e.y)) ex.push(e); }
    ex.sort((p, q) => p.y - q.y);
    box.innerHTML = ex.map(e => `<figure><canvas width="8" height="8" aria-label="Example of class ${GLYPH_NAMES[e.y]}"></canvas><figcaption class="small">${GLYPH_NAMES[e.y]}</figcaption></figure>`).join("");
    const ink = rgbOf("--ink"), bg = rgbOf("--sunk");
    box.querySelectorAll("canvas").forEach((cv, j) => {
      const g2 = cv.getContext("2d"), d = g2.createImageData(N, N), X = ex[j].X;
      for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, (X[i] + 0.3) / 1.6)); for (let k = 0; k < 3; k++) d.data[4 * i + k] = ink[k] * v + bg[k] * (1 - v); d.data[4 * i + 3] = 255; }
      g2.putImageData(d, 0, 0);
    });
  }
  const pct = (v) => isFinite(v) ? (100 * v).toFixed(1) + "%" : "–";
  const label = (r) => r.sep ? `Separable, ${MODES[WIDTHS.indexOf(r.w) >= 0 ? WIDTHS.indexOf(r.w) : 0]}${r.mid ? " + ReLU" : ""}` : "Standard";
  function render() {
    const svg = $("#svgDsl"); svg.innerHTML = "";
    const x0 = 46, x1 = 664, y0 = 16, y1 = 200, lo = 0.1, hi = 1;
    const X = (v) => x0 + v / STEPS * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    const line = css("--line");
    [0.2, 0.4, 0.6, 0.8, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    svgEl("line", { x1: x0, y1: Y(1 / 6), x2: x1, y2: Y(1 / 6), stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: Y(1 / 6) - 4, "text-anchor": "end", class: "rs-n" }, "chance 16.7%");
    [0, 100, 200, 300, 400, 500, 600].forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end", class: "rs-n" }, "training steps");
    txt(svg, { x: x0, y: 10, class: "rs-t" }, "test accuracy");
    const std = runs[keyStd()], sep = runs[job ? job.sepKey : keySep(mode, mid)];
    [[std, css("--hot")], [sep, css("--accent")]].forEach(([r, c]) => {
      if (!r) return; let d = ""; r.curve.forEach((p, k) => { d += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: c, "stroke-width": 2.2, "stroke-linejoin": "round" }, svg);
    });
    const vm = sep ? WIDTHS.indexOf(sep.w) : mode, vmid = sep ? sep.mid : mid, sw = WIDTHS[vm], sc = counts(sw, true), stc = counts(BASE, false);
    $("#dslLeg").innerHTML = [[`Standard (${BASE.join("/")} channels)`, css("--hot")], [`Separable, ${MODES[vm]} (${sw.join("/")} channels)${vmid ? ", ReLU in the middle" : ""}`, css("--accent")]]
      .map(([l, c]) => `<span class="rs-key"><i style="border-top:2px solid ${c}"></i>${l}</span>`).join("");
    const last = (r) => r ? r.curve[r.curve.length - 1][1] : NaN;
    const status = (r) => !r ? "not trained yet: press Train" : r.done ? "final, after 600 steps" : `step ${job ? job.s : 0} of ${STEPS}`;
    $("#dslRes").innerHTML = resCells([
      ["Standard", pct(last(std)), `${comma(stc.P)} params · ${comma(stc.M)} MACs · ${status(std)}`],
      ["Separable", pct(last(sep)), `${comma(sc.P)} params · ${comma(sc.M)} MACs · ${status(sep)}`]
    ]);
    const rows = Object.keys(runs).filter(k => k.startsWith(seed + "|") && runs[k].done).map(k => runs[k]);
    rows.sort((p, q) => (p.sep - q.sep) || (WIDTHS.indexOf(p.w) - WIDTHS.indexOf(q.w)) || (p.mid - q.mid));
    $("#dslTab").innerHTML = rows.length ? `<caption class="small muted">Finished runs, seed ${seed}</caption><thead><tr><th>Network</th><th class="num">Widths</th><th class="num">Params</th><th class="num">MACs</th><th class="num">Activations</th><th class="num">Test acc.</th></tr></thead><tbody>` +
      rows.map(r => `<tr><td>${label(r)}</td><td class="num">${r.w.join("/")}</td><td class="num">${comma(r.c.P)}</td><td class="num">${comma(r.c.M)}</td><td class="num">${comma(r.c.act)}</td><td class="num">${pct(last(r))}</td></tr>`).join("") + "</tbody>" : "";
    $("#dslSeedOut").textContent = `seed ${seed}`;
  }
  function init() {
    makeTest(); drawExamples();
    segInit("dslMode", mode, v => { mode = v; if (!job) render(); });
    $("#dslMid").addEventListener("change", e => { mid = e.target.checked; if (!job) render(); });
    $("#dslRun").addEventListener("click", () => { if (!job) start(); });
    $("#dslSeed").addEventListener("click", () => { stop(); seed++; makeTest(); drawExamples(); render(); start(); });
    Course.onCleanup(stop);
    render();
  }
  return { init, render: () => { drawExamples(); render(); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Standard conv cost", "Params k²·C_in·C_out; MACs H′W′·k²·C_in·C_out. One MAC = 2 FLOPs."],
  ["Depthwise conv", "One k×k filter per channel (groups = C): filters space, never mixes channels. k²·C params."],
  ["Pointwise conv", "1×1 conv = the same matrix at every pixel: mixes channels, sees no neighbors. C_in·C_out params; runs as a GEMM."],
  ["Separable ratio", "1/C_out + 1/k². 3×3: 8.4× at 128 channels, 8.7× at 256, never 9×."],
  ["Where the cost goes", "Pointwise share C_out/(k² + C_out): 98% at 512 channels. MobileNet: 1×1 layers 95% of MACs, 75% of params; depthwise 3%."],
  ["MobileNet (2017)", "3×3 conv + 13 separable blocks, 28 layers, 4.2 M params, 569 M MACs, 70.6% (VGG-16: 15.3 G, 71.5%). Full-conv version: 71.7% at 4.9 G."],
  ["Width multiplier α", "Channels × α → MACs ≈ × α². α = 0.5: 149 M, 1.3 M params (not 1.05: the classifier only halves), 63.7%."],
  ["Resolution multiplier ρ", "Input × ρ → MACs ≈ × ρ², params unchanged. 160 px: 290 M, 67.2%. Thin beat shallow: 68.4% vs 65.3%."],
  ["Factorized kernel", "Separable = full conv with K[o,i,δ] = P[o,i]·D[i,δ]: each input channel's C_out×k² slice has rank 1 (rank m with m filters per channel)."],
  ["Xception (2016)", "Inception with one segment per channel ('extreme Inception'). 79.0% vs Inception-v3's 78.2% at ~23 M params. No activation between dw and pw worked best."],
  ["Arithmetic intensity", "Depthwise ≈ k²/(2b) ≈ 2.25 MACs/byte in FP16, any size. A100 FP16 balance ≈ 76 MACs/byte → memory-bound."],
  ["When not to go separable", "Early high-res stages, GPUs/NPUs built for dense math, batch 1 on GPU. EfficientNetV2: +67% FLOPs, +39% V100 throughput."]
];

/* ================= questions ================= */
const QS = [
  { id: "ratio", type: "numeric", diff: 1,
    stem: "<p>A 3×3 convolution with 256 output channels is replaced by a depthwise separable one. By what factor does the number of multiply-adds drop? One decimal.</p>",
    answer: 8.7, tol: 0.05, unit: "×",
    mistakes: { 9: "That is the limit for very many output channels (ratio 1/k²). Include the 1/C_out term: 1/256 + 1/9.", 0.1: "That is the ratio of costs; the question asks for the reduction factor (its inverse)." },
    explain: "<p>Ratio = 1/256 + 1/9 = 0.1150, so the reduction is 1/0.1150 ≈ 8.7×. It does not depend on the map size or on C_in.</p>" },
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>How many weights (no biases) does a depthwise separable 3×3 convolution from 128 to 256 channels have?</p>",
    answer: 33920, tol: 0.5, unit: "",
    mistakes: { 294912: "That is the standard 3×3 convolution: 9 × 128 × 256.", 32768: "That counts only the pointwise part; add the depthwise 9 × 128 = 1,152.", 35072: "The depthwise step has one 3×3 filter per input channel (128), not per output channel (256)." },
    explain: "<p>Depthwise 9 × 128 = 1,152 plus pointwise 128 × 256 = 32,768: 33,920 in total, 8.7× fewer than the standard layer's 294,912.</p>" },
  { id: "macs", type: "numeric", diff: 2,
    stem: "<p>How many million multiply-adds does a standard 3×3 convolution from 128 to 128 channels need on a 56×56 map (stride 1, \"same\" padding)? Round to the nearest million.</p>",
    answer: 462, tol: 1, unit: "M",
    mistakes: { 147: "That is the number of parameters in thousands (147,456); multiply by the 3,136 output positions.", 51: "That is the 1×1 (pointwise) cost: 3,136 × 128 × 128.", 925: "That is FLOPs (2 per MAC); the question asks for multiply-adds." },
    explain: "<p>56² × 9 × 128 × 128 = 3,136 × 147,456 ≈ 462 M. The separable version needs 3.6 M + 51.4 M ≈ 55 M.</p>" },
  { id: "where", type: "single", diff: 1,
    stem: "<p>In MobileNet, which layers account for most of the multiply-adds?</p>",
    options: [
      ["The depthwise 3×3 convolutions", "Only about 3%: the depthwise step costs k² per channel, not per channel pair."],
      ["The 1×1 pointwise convolutions (about 95%)", "Correct. They also hold 75% of the parameters."],
      ["The fully connected classifier", "0.2% of compute, though 24% of the parameters: it runs once per image."],
      ["The first standard convolution", "About 2% (10.8 M MACs)."]
    ], correct: [1],
    explain: "<p>After the split, channel mixing is almost all of the cost. That is why ShuffleNet attacked the pointwise layers with group convolutions (lesson 5.2).</p>" },
  { id: "dwprop", type: "multi", diff: 2,
    stem: "<p>Which statements about depthwise convolutions are true? Select all that apply.</p>",
    options: [
      ["They do not mix information across channels.", "Correct: each output channel depends on one input channel."],
      ["A 3×3 depthwise layer on C channels has 9C weights.", "Correct."],
      ["In PyTorch they are nn.Conv2d with groups equal to the number of input channels.", "Correct."],
      ["On GPUs they usually run close to peak arithmetic throughput.", "No: at about k²/(2b) MACs per byte they are memory-bound."],
      ["They make the receptive field smaller than a standard convolution's.", "No: the spatial extent is the same k×k."]
    ], correct: [0, 1, 2],
    explain: "<p>The pointwise convolution that follows does all the channel mixing.</p>" },
  { id: "alpha", type: "single", diff: 1,
    stem: "<p>MobileNet's width multiplier is set to α = 0.5. Approximately how do multiply-adds and parameters change?</p>",
    options: [
      ["Both halve.", "Both C_in and C_out shrink, so the dominant pointwise term shrinks by α²."],
      ["MACs drop to about a quarter (569 M → 149 M); parameters to about a third (4.2 M → 1.3 M).", "Correct. Parameters fall less than α² because the classifier's 1,000 outputs stay fixed."],
      ["MACs drop to a quarter, parameters are unchanged.", "That describes the resolution multiplier (with ρ = 0.5)."],
      ["Only the classifier shrinks.", "All layers shrink."]
    ], correct: [1],
    explain: "<p>The classifier goes from 1024 × 1000 to 512 × 1000 weights: it only halves, and it holds 24% of the full model's parameters.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>What does this layer compute?</p><pre><code>layer = nn.Conv2d(64, 128, kernel_size=3, padding=1, groups=64)</code></pre>",
    options: [
      ["A depthwise separable convolution from 64 to 128 channels.", "There is no pointwise convolution; input channels are never mixed."],
      ["A depthwise convolution with channel multiplier 2: each input channel gets two 3×3 filters, giving 128 outputs, with no mixing between input channels. 64 × 2 × 9 = 1,152 weights.", "Correct."],
      ["A standard convolution with 73,728 weights.", "That would need groups=1."],
      ["An error, because 128 is not equal to 64.", "Output channels must be divisible by groups, and 128 is."]
    ], correct: [1],
    explain: "<p>Follow it with nn.Conv2d(128, C_out, 1) to make it a separable block with m = 2 (M2, step 4).</p>" },
  { id: "speed", type: "single", diff: 2,
    stem: "<p>Replacing standard convolutions with depthwise separable ones cut multiply-adds by 8×, but GPU latency at batch 1 improved only 1.5×. What is the main reason?</p>",
    options: [
      ["The measurement is wrong; latency is proportional to multiply-adds.", "It is not, especially on GPUs."],
      ["Depthwise layers do about 2 MACs per byte, so they wait on memory, not arithmetic; the pair also writes and reads an extra activation map and launches two kernels.", "Correct."],
      ["Depthwise convolutions use more parameters.", "They use far fewer."],
      ["GPUs cannot run grouped convolutions.", "They can, just less efficiently."]
    ], correct: [1],
    explain: "<p>A roofline estimate for 56×56×128 on an A100 already gives only 1.9× (M5); real kernels lose more. On phone CPUs the speed-up is usually closer to the MAC ratio.</p>" },
  { id: "ai", type: "numeric", diff: 3,
    stem: "<p>A 3×3 depthwise layer, stride 1, runs on a 28×28×256 map in FP16 (2 bytes per value). Counting only reading the input and writing the output once (ignore the weights), what is its arithmetic intensity in MACs per byte? Two decimals.</p>",
    answer: 2.25, tol: 0.02, unit: "MACs/byte",
    mistakes: { 4.5: "That is FLOPs per byte (2 FLOPs per MAC); the question asks for MACs.", 9: "You counted only the input bytes and forgot the 2 bytes per value, or the output.", 1.13: "You counted each value as 4 bytes (FP32)." },
    explain: "<p>MACs = 28·28·256·9; bytes = 2·(28·28·256)·2. The ratio is 9/4 = 2.25, whatever the map size or channel count.</p>" },
  { id: "factor", type: "single", diff: 3,
    stem: "<p>Viewed as a full convolution, the kernel of a depthwise separable layer satisfies K[o, i, u, v] = P[o, i]·D[i, u, v]. What does this restriction mean?</p>",
    options: [
      ["The layer cannot change the number of channels.", "The pointwise part can map C_in to any C_out."],
      ["For each input channel, every output channel uses the same spatial filter, only scaled: each C_out×k² slice has rank 1. A full convolution can use a different spatial pattern for every input–output pair.", "Correct."],
      ["The layer is linear while a full convolution is not.", "Both are linear (without the activations)."],
      ["The receptive field is 1×1.", "It is k×k."]
    ], correct: [1],
    explain: "<p>A channel multiplier m allows rank m per input channel; the best approximation of a given kernel is a per-channel truncated SVD (M4).</p>" },
  { id: "xcep", type: "single", diff: 3,
    stem: "<p>What did Xception find about the activation between the depthwise and pointwise steps, and how did Chollet explain it?</p>",
    options: [
      ["A ReLU between them was essential, as in Inception-v3's factorized convolutions.", "That was Inception-v3's finding for its factorization; Xception found the opposite for separable layers."],
      ["No nonlinearity worked best; the explanation is that a ReLU on a one-channel-deep space destroys information that no other channel carries.", "Correct. MobileNetV2's linear bottleneck uses a similar argument (lesson 5.2)."],
      ["ELU worked best because it keeps negative values.", "ELU and ReLU were both worse than no activation."],
      ["It made no difference.", "There was a clear difference in convergence and final accuracy."]
    ], correct: [1],
    explain: "<p>MobileNet v1 nevertheless uses batch norm and ReLU after both steps; the two papers disagree, and MobileNet did not report this ablation.</p>" },
  { id: "budget", type: "single", diff: 2,
    stem: "<p>In this lesson's lab, the separable network widened to match the standard network's <i>parameters</i> ends up with 18% <i>more</i> MACs. Why?</p>",
    options: [
      ["Separable layers have more MACs per parameter than standard ones.", "Per layer, MACs = positions × parameters for both types."],
      ["Its standard first layer runs on the full-resolution map and grows with width; MACs weigh such early layers heavily while parameters weigh all layers equally.", "Correct. The classifier, with parameters but almost no MACs, adds to the effect."],
      ["The depthwise layers use stride 1.", "Both networks use the same strides."],
      ["Counting error: MACs and parameters must match together.", "They match only for a single layer, not across layers at different resolutions."]
    ], correct: [1],
    explain: "<p>Always say which budget is matched: a comparison at equal parameters can be unequal in MACs, and either can be unequal in latency.</p>" },
  { id: "regular", type: "multi", diff: 3,
    stem: "<p>In which situations is a regular 3×3 convolution likely to be faster than a depthwise separable replacement, despite more multiply-adds? Select all that apply.</p>",
    options: [
      ["Early stages of a network on a GPU, at high resolution with few channels.", "Correct: EfficientNetV2 measured +39% V100 throughput after replacing early depthwise blocks, with 67% more FLOPs."],
      ["On an NPU whose depthwise kernels are slow or fall back to the CPU.", "Correct."],
      ["At batch 1 on a GPU, where launch overhead and memory latency dominate.", "Correct: fewer, fatter layers win."],
      ["The 7×7×1024 stage of MobileNet on a phone CPU.", "No: here the separable saving is near 9×, the maps are tiny, and phone CPUs have a low compute-to-bandwidth ratio."]
    ], correct: [0, 1, 2],
    explain: "<p>Hardware decides: dense math suits GPUs and many NPUs; depthwise layers suit CPUs and late, low-resolution stages.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Sifre's depthwise separable convolutions (Google Brain internship)", "Low-rank expansions of trained layers (Jaderberg et al.)", "SqueezeNet", "Xception", "MobileNet", "EfficientNetV2's Fused-MBConv"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>2013 → 2014 → Feb 2016 → Oct 2016 → Apr 2017 → 2021.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "derive", code: "M", label: "Derivation", diff: 1,
    prompt: "Derive the computational saving of a depthwise separable convolution over a standard one, say where the cost goes after the split, and explain why the measured speed-up is usually smaller.",
    model: `<p><b>Costs:</b> standard \\(k \\times k\\), \\(C_{in} \\to C_{out}\\), output \\(H'W'\\): \\(H'W'k^2C_{in}C_{out}\\) MACs. Separable: depthwise \\(H'W'k^2C_{in}\\) plus pointwise \\(H'W'C_{in}C_{out}\\).</p>
<p>\\[ \\frac{\\text{sep}}{\\text{std}} = \\frac{1}{C_{out}} + \\frac{1}{k^2}. \\]</p>
<p>For 3×3 and \\(C_{out} = 256\\): 0.115, about 8.7× fewer MACs and parameters. The pointwise share is \\(C_{out}/(k^2 + C_{out})\\), 96.6% here; MobileNet spends 95% of its MACs in 1×1 layers.</p>
<p><b>Why the measured speed-up is smaller:</b></p>
<ul>
<li><b>Memory-bound depthwise layers:</b> about \\(k^2/(2b)\\) = 2.25 MACs per byte in FP16, far below a GPU's balance point (about 76 MACs per byte for an A100 in FP16). Their share of time is much larger than their 3% share of MACs.</li>
<li><b>Extra traffic:</b> the intermediate map is written and read again, unless the runtime fuses the layers; at 56×56×128 the pair moves 3.25 MB against 1.90 MB.</li>
<li><b>Kernel maturity and launches:</b> dense convolutions and GEMMs are highly optimized; depthwise kernels less so, and two layers mean two launches.</li>
</ul>
<p>A roofline floor for 56×56×128 on an A100 gives 1.9× instead of 8.4×. On phone CPUs the speed-up is closer to the MAC ratio. Always measure on the target.</p>`,
    must: ["Correct cost formulas for both", "Ratio 1/C_out + 1/k²", "At least one reason (memory-bound depthwise) for the smaller speed-up"],
    nice: ["Pointwise share and MobileNet's 95%", "Extra intermediate tensor and kernel launches"],
    senior: ["Arithmetic intensity with numbers and a device's balance point", "CPU against GPU difference; fusion as a fix"],
    flags: ["Claims latency scales with FLOPs", "Counts depthwise filters per output channel"],
    follow: ["How would you fuse the depthwise and pointwise layers?", "What does batching change for each of the two layers?", "When is a regular 3×3 faster?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare standard convolutions, 1×1 bottlenecks, grouped convolutions, depthwise separable convolutions and spatially separable (k×1 then 1×k) convolutions. What does each save, and what does it give up?",
    model: `<ul>
<li><b>Standard k×k:</b> a separate spatial pattern for every input–output pair; the most expressive and best-optimized; \\(k^2C_{in}C_{out}\\) per position.</li>
<li><b>1×1 bottleneck (GoogLeNet, ResNet):</b> reduce channels before the k×k and expand after. Saves roughly the square of the reduction on the k×k. Gives up the rank of the map through the bottleneck.</li>
<li><b>Grouped (g groups):</b> cost / g. Channels mix only within groups, so the surrounding 1×1 layers or a shuffle must move information across groups. Lower arithmetic intensity; ResNeXt ran slower than ResNet at equal FLOPs.</li>
<li><b>Depthwise separable:</b> the g = C extreme plus a 1×1; ratio \\(1/C_{out} + 1/k^2\\). The kernel factorizes as \\(P[o,i]D[i,\\delta]\\): rank 1 per input channel. Depthwise part memory-bound. MobileNet loses 1.1 points against full convolutions at 8.6× fewer MACs.</li>
<li><b>Spatially separable (Inception-v3):</b> \\(2k\\) instead of \\(k^2\\) per channel pair; each kernel rank-1 in space for a single channel; worked well on medium grids, poorly early.</li>
</ul>
<p><b>Common view:</b> each imposes a low-rank or sparse structure on the full kernel tensor; stacking with nonlinearities and widening recovers expressiveness. CP and Tucker decompositions of trained layers produce these same structures. Choose by measured speed on the hardware, not only FLOPs.</p>`,
    must: ["Cost of each", "What restriction each imposes", "Information flow across groups"],
    nice: ["Grouped as the spectrum between standard and depthwise", "Inception-v3's asymmetric factorization"],
    senior: ["Low-rank tensor view (CP gives 1×1, depthwise, 1×1; Tucker gives a bottleneck)", "Hardware efficiency and arithmetic intensity"],
    flags: ["Says depthwise separable is strictly better", "Confuses grouped with depthwise, or depthwise with spatially separable"],
    follow: ["How does ResNeXt use grouped convolutions?", "What is a channel shuffle for?", "Why did ConvNeXt choose a 7×7 depthwise kernel?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A teammate converted a ResNet-50 detector backbone to depthwise separable blocks. FLOPs fell 7×, but on the production GPU latency improved only 20%, and mAP dropped 3 points. What do you investigate, and what would you try?",
    model: `<p><b>Latency:</b></p>
<ul>
<li>Profile per layer: expect depthwise layers and elementwise operations (batch norm, activations) to take far more time than their FLOP share, because they are memory-bound.</li>
<li>Check batch size, precision and layout: at batch 1 the GPU is underused either way; FP16 or INT8 with TensorRT and channels-last change the picture.</li>
<li>Fusion: fold batch norm into the convolutions, fuse activations, check that the runtime has efficient depthwise kernels.</li>
<li>GPU-friendly alternatives: regular convolutions in the high-resolution early stages (as EfficientNetV2's Fused-MBConv: +67% FLOPs, +39% throughput), fewer but wider layers, re-parametrized 3×3 blocks (RepVGG, lesson 3.1), or simply a smaller ResNet.</li>
</ul>
<p><b>Accuracy:</b></p>
<ul>
<li>Was the new backbone ImageNet-pretrained? A new architecture trained from scratch on detection data loses accuracy.</li>
<li>Capacity at equal budget: widen (in this lesson's lab the separable network needed about 2.4 times the channels to match at equal MACs), larger depthwise kernels for receptive field, SE blocks.</li>
<li>Recipe: less weight decay on depthwise filters, longer schedule, distillation from the original detector.</li>
</ul>
<p><b>Decision:</b> compare on the accuracy–latency curve measured on the target GPU against simple baselines (ResNet-18/34 detectors), not on FLOPs.</p>`,
    must: ["Per-layer profiling; depthwise layers memory-bound", "Hardware-appropriate alternatives", "Accuracy: pretraining or capacity"],
    nice: ["Batch size, precision and layout effects", "Fusion and runtime support"],
    senior: ["Accuracy–latency Pareto comparison on the target device", "Distillation from the original model"],
    flags: ["Assumes FLOPs predict latency", "Only suggests training longer"],
    follow: ["How would you profile a model on a GPU?", "What is RepVGG re-parametrization?", "When would you keep a MobileNet backbone anyway?"] },
  { id: "design", code: "S", label: "System design", diff: 2,
    prompt: "Design a person-segmentation model for video calls that must run at 30 fps on mid-range phones alongside the video encoder. Walk through backbone choice, resolution, and how you would verify that it meets the budget.",
    model: `<p><b>Budget:</b> 33 ms per frame in total; the model gets a fraction (say 8–10 ms) on the phone's NPU, GPU or CPU, leaving room for capture, encoding and rendering, without overheating the phone.</p>
<p><b>Model:</b> an encoder–decoder with a separable backbone (MobileNet-style, width multiplier tuned), a small input (for example 256×144) because the mask is upsampled and refined, a light decoder with skip connections, and edge refinement at full resolution. Check the NPU's operator support for depthwise layers; if they are slow there, use regular convolutions in the early stages.</p>
<p><b>Temporal:</b> feed the previous mask as an extra input or smooth over time to reduce flicker; optionally run at a lower rate and propagate.</p>
<p><b>Training:</b> diverse people, lighting and backgrounds; distillation from a large segmentation model; little weight decay on depthwise filters; quantization-aware training for INT8 (lesson 5.4).</p>
<p><b>Verification:</b> measure on several real target phones with the deployment runtime, in INT8, in steady state and after thermal throttling, while the encoder runs; check accuracy (IoU, boundary F-score) of the deployed model, temporal stability, and performance across skin tones and hair types.</p>
<p><b>Knobs if over budget:</b> resolution, width multiplier, decoder size, running every other frame.</p>`,
    must: ["Latency budget reasoning", "Efficient backbone and small resolution", "Measurement on target devices with the deployment runtime"],
    nice: ["Temporal stability", "Quantization and operator support"],
    senior: ["Thermal throttling and battery", "Evaluation across subgroups"],
    flags: ["Picks a large backbone and hopes", "Validates only in FP32 on a desktop GPU"],
    follow: ["How would you reduce flicker?", "What changes if the NPU runs depthwise layers poorly?", "How do you choose the input resolution?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Xception claims that spatial and cross-channel correlations can be entirely decoupled. Summarize the argument, the evidence for it, and how strong that evidence is.",
    model: `<p><b>Argument:</b> an Inception module maps the input into a few channel subspaces with 1×1 convolutions, then filters space in each: it assumes the two kinds of correlation are partly decoupled. With one subspace per channel the module becomes a 1×1 plus a depthwise convolution; Xception reverses the order (depthwise first), which matters little in a deep stack, and removes the activation in between.</p>
<p><b>Evidence:</b> Xception (36 separable layers in 14 modules with residual connections) beat Inception-v3 at about the same parameter count: 79.0% against 78.2% ImageNet top-1, and 6.70 against 6.36 MAP@100 on JFT (about 5% relative). No activation between the steps beat ReLU and ELU. MobileNet's ablation, from a different group: full convolutions gain only 1.1 points at 8.6× the cost.</p>
<p><b>How strong:</b> moderate. Xception also differs in residual connections, layout and tuned weight decay, so the gain is not cleanly due to separability. It was also slower per step (28 against 31 steps per second) despite fewer parameters. All networks keep a standard first layer. There is no theory that features decouple; it is an inductive bias that works at the scales tested. MobileNet's opposite choice of activations, which also works, shows how much depends on the full recipe.</p>
<p><b>What I would run:</b> same architecture with full, grouped (several g) and depthwise layers, at matched MACs and matched latency, several seeds, ImageNet plus a dense task.</p>`,
    must: ["The spectrum argument (segments from 1 to C)", "Xception against Inception-v3 numbers at equal parameters", "Identifies a confound"],
    nice: ["The activation ablation", "MobileNet's full-conv ablation as independent evidence"],
    senior: ["Proposes a controlled experiment at matched budgets", "Notes speed per step and hardware cost"],
    flags: ["Treats the hypothesis as proven", "Says Xception has fewer FLOPs so it must be faster"],
    follow: ["Why might the order of 1×1 and depthwise not matter in a deep stack?", "What does MobileNetV2 change in response to the same information argument?", "How would you test decoupling at the first layer?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l01",
  setup() {
    Cc.init(); Dsk.init(); Mb.init(); Lab.init();
    Course.onTheme(() => { Cc.render(); Dsk.render(); Mb.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
