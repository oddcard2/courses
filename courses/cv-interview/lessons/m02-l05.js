/* Lesson 2.5 · What CNNs learn (rewrite, 2026-12) */
(function () {
"use strict";
const { $, $$, css, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const pct = (v, d = 0) => (100 * v).toFixed(d) + "%";

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = String(c.fillStyle);
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
/* dark and light ends of a grey ramp in the current theme */
function greyEnds() { const a = rgbOf("--ink"), b = rgbOf("--surface"); return lum(a) < lum(b) ? [a, b] : [b, a]; }
const mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { return () => { let x = 0; while (x === 0) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); }; }

/* paint a W×H grid of colours onto a canvas, scaled up without smoothing */
function paintGrid(cv, W, H, f) {
  const g = cv && cv.getContext("2d"); if (!g) return;
  const d = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = f(x, y), o = 4 * (y * W + x); d.data[o] = p[0]; d.data[o + 1] = p[1]; d.data[o + 2] = p[2]; d.data[o + 3] = 255; }
  const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H;
  const tg = tmp.getContext("2d"); if (!tg) return;
  tg.putImageData(d, 0, 0);
  g.imageSmoothingEnabled = false; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(tmp, 0, 0, cv.width, cv.height);
}

/* ================= first-layer filter figure ================= */
function drawGabors() {
  const cv = $("#wlGb"), g = cv && cv.getContext("2d"); if (!g) return;
  const P = 48, gap = 4, COLS = 8, ROWS = 4;
  const [dk, lt] = greyEnds(), mid = mix(dk, lt, 0.5), bg = rgbOf("--surface");
  const pairs = [[rgbOf("--hot"), rgbOf("--accent")], [rgbOf("--good"), rgbOf("--bad")], [rgbOf("--accent"), rgbOf("--hot")]];
  const img = g.createImageData(cv.width, cv.height);
  for (let i = 0; i < img.data.length; i += 4) { img.data[i] = bg[0]; img.data[i + 1] = bg[1]; img.data[i + 2] = bg[2]; img.data[i + 3] = 255; }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const idx = r * COLS + c, blob = idx % 5 === 3, theta = (idx * 0.39 + rnd() * 0.3) % Math.PI;
    const freq = [0.09, 0.14, 0.2, 0.28][(idx + r) % 4], phase = rnd() * Math.PI * 2, sig = blob ? 9 : 7 + rnd() * 3;
    const [pa, pb] = pairs[idx % 3];
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
      const dx = x - P / 2, dy = y - P / 2, env = Math.exp(-(dx * dx + dy * dy) / (2 * sig * sig));
      let col;
      if (blob) { const v = env * Math.cos(Math.sqrt(dx * dx + dy * dy) * 0.12); col = v >= 0 ? mix(mid, pa, Math.min(1, v)) : mix(mid, pb, Math.min(1, -v)); }
      else { const xr = dx * Math.cos(theta) + dy * Math.sin(theta), v = env * Math.cos(2 * Math.PI * freq * xr + phase); col = v >= 0 ? mix(mid, lt, v) : mix(mid, dk, -v); }
      const o = 4 * ((r * (P + gap) + gap / 2 + y) * cv.width + c * (P + gap) + gap / 2 + x);
      img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2];
    }
  }
  g.putImageData(img, 0, 0);
}

/* ================= receptive field explorer ================= */
const RF = (function () {
  // name, kernel, stride, padding, ceil-mode pooling
  const NETS = [
    { name: "AlexNet", IN: 227, L: [["conv1", 11, 4, 0, 0], ["pool1", 3, 2, 0, 0], ["conv2", 5, 1, 2, 0], ["pool2", 3, 2, 0, 0], ["conv3", 3, 1, 1, 0], ["conv4", 3, 1, 1, 0], ["conv5", 3, 1, 1, 0], ["pool5", 3, 2, 0, 0]] },
    { name: "ZFNet", IN: 224, L: [["conv1", 7, 2, 1, 0], ["pool1", 3, 2, 0, 1], ["conv2", 5, 2, 0, 0], ["pool2", 3, 2, 0, 1], ["conv3", 3, 1, 1, 0], ["conv4", 3, 1, 1, 0], ["conv5", 3, 1, 1, 0], ["pool5", 3, 2, 0, 1]] }
  ];
  // Zhou et al. 2015, table 1: empirical receptive field (side, px) of their AlexNet-style ImageNet-CNN
  const EMP = { pool1: [17.9, 1.6], pool2: [36.7, 5.4], conv3: [51.1, 9.9], conv4: [60.4, 16.0], pool5: [70.3, 21.6] };
  const S = 2, VIEW = 227;
  let net = 0, layer = 6, ux = 113, uy = 113;
  function walk(n) {
    const N = NETS[n]; let r = 1, j = 1, c = 0, size = N.IN; const out = [];
    N.L.forEach(([name, k, s, p, ceil]) => {
      r = r + (k - 1) * j; c = c + ((k - 1) / 2 - p) * j; j = j * s;
      const f = (size + 2 * p - k) / s; size = (ceil ? Math.ceil(f) : Math.floor(f)) + 1;
      out.push({ name, k, s, p, r, j, c, size });
    });
    return out;
  }
  function drawScene() {
    const cv = document.createElement("canvas"); cv.width = cv.height = VIEW * S;
    const g = cv.getContext("2d"); if (!g) return cv;
    g.scale(S * VIEW / 256, S * VIEW / 256);
    g.fillStyle = css("--accent-soft"); g.fillRect(0, 0, 256, 170);
    g.fillStyle = css("--hot"); g.beginPath(); g.arc(52, 48, 22, 0, 7); g.fill();
    g.fillStyle = css("--surface"); [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    g.fillStyle = css("--good-soft"); g.fillRect(0, 160, 256, 96);
    g.fillStyle = css("--bad"); g.fillRect(118, 112, 84, 66);
    g.fillStyle = css("--ink"); g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
    g.fillStyle = css("--surface"); g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
    g.fillStyle = css("--muted"); g.fillRect(58, 130, 10, 46);
    g.fillStyle = css("--good"); g.beginPath(); g.arc(63, 118, 26, 0, 7); g.fill();
    g.fillStyle = css("--hot"); for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3, 0, 7); g.fill(); }
    return cv;
  }
  function snap(L, px) { const i = Math.max(0, Math.min(L.size - 1, Math.round((px - L.c) / L.j))); return { i, center: L.c + i * L.j }; }
  let setLayer = () => {};
  function render() {
    const scene = drawScene();
    const N = NETS[net], W = walk(net), L = W[layer], sx = snap(L, ux), sy = snap(L, uy), emp = EMP[L.name];
    const cv = $("#wlRfCv"), g = cv.getContext("2d");
    if (g) {
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(scene, 0, 0);
      g.fillStyle = rgba(rgbOf("--bg"), 0.62); g.fillRect(0, 0, cv.width, cv.height);
      if (N.IN < VIEW) { g.fillStyle = rgba(rgbOf("--ink"), 0.25); g.fillRect(N.IN * S, 0, (VIEW - N.IN) * S, cv.height); g.fillRect(0, N.IN * S, N.IN * S, (VIEW - N.IN) * S); }
      const x0 = (sx.center - (L.r - 1) / 2) * S, y0 = (sy.center - (L.r - 1) / 2) * S, w = L.r * S;
      g.save(); g.beginPath(); g.rect(x0, y0, w, w); g.clip(); g.drawImage(scene, 0, 0); g.restore();
      if ($("#wlRfEmp").checked && net === 0 && emp) {
        const e = emp[0] * S, cx = (sx.center + 0.5) * S, cy = (sy.center + 0.5) * S;
        g.setLineDash([6, 4]); g.lineWidth = 2.5; g.strokeStyle = css("--accent"); g.strokeRect(cx - e / 2, cy - e / 2, e, e); g.setLineDash([]);
      }
      if (L.j >= 8) {
        g.fillStyle = rgba(rgbOf("--ink"), 0.55);
        for (let a = 0; a < L.size; a++) for (let b = 0; b < L.size; b++) {
          const px = (L.c + a * L.j + 0.5) * S, py = (L.c + b * L.j + 0.5) * S;
          if (px >= 0 && py >= 0 && px <= N.IN * S && py <= N.IN * S) { g.beginPath(); g.arc(px, py, 1.6, 0, 7); g.fill(); }
        }
      }
      g.lineWidth = 3; g.strokeStyle = css("--surface"); g.strokeRect(x0, y0, w, w);
      g.lineWidth = 1.5; g.strokeStyle = css("--ink"); g.strokeRect(x0 + 2, y0 + 2, w - 4, w - 4);
      g.fillStyle = css("--hot"); g.strokeStyle = css("--ink"); g.lineWidth = 1.5;
      g.beginPath(); g.arc((sx.center + 0.5) * S, (sy.center + 0.5) * S, 5, 0, 7); g.fill(); g.stroke();
    }
    $("#wlRfTable").innerHTML = `<thead><tr><th>Layer</th><th class="num">k / s / p</th><th class="num">Map</th><th class="num">RF</th><th class="num">Jump</th><th class="num">Centre of unit 0</th></tr></thead><tbody>` +
      W.map((l, i) => `<tr data-i="${i}" tabindex="0" class="${i === layer ? "hl" : ""}"><td>${l.name}</td><td class="num">${l.k} / ${l.s} / ${l.p}</td><td class="num">${l.size}×${l.size}</td><td class="num">${l.r}</td><td class="num">${l.j}</td><td class="num">${l.c}</td></tr>`).join("") + `</tbody>`;
    $$("#wlRfTable tr[data-i]").forEach(tr => {
      const pick = () => { layer = +tr.dataset.i; setLayer(layer); render(); const t = $(`#wlRfTable tr[data-i="${layer}"]`); if (t) t.focus(); };
      tr.addEventListener("click", pick);
      tr.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    const lo = v => Math.max(0, v), hi = v => Math.min(N.IN - 1, v);
    const xa = sx.center - (L.r - 1) / 2, ya = sy.center - (L.r - 1) / 2;
    const vis = Math.max(0, hi(xa + L.r - 1) - lo(xa) + 1) * Math.max(0, hi(ya + L.r - 1) - lo(ya) + 1);
    const empTxt = net === 0 && emp ? ` · measured empirical field (Zhou et al.) <b>${emp[0]} ± ${emp[1]}</b> px, ${pct(emp[0] / L.r)} of the side` : "";
    $("#wlRfInfo").innerHTML = `${N.name} (${N.IN}×${N.IN} input) ${L.name}: receptive field <b>${L.r}×${L.r}</b> px, jump <b>${L.j}</b> px, ${L.size}×${L.size} units · unit (${sx.i}, ${sy.i}) centred at pixel (${sx.center}, ${sy.center}) · <b>${pct(vis / (L.r * L.r))}</b> of its field lies inside the image${empTxt}`;
  }
  function init() {
    segInit("wlRfNet", 0, v => { net = v; render(); });
    setLayer = segInit("wlRfLayer", layer, v => { layer = v; render(); });
    $("#wlRfEmp").addEventListener("change", render);
    const cv = $("#wlRfCv");
    cv.addEventListener("click", e => { const b = cv.getBoundingClientRect(); if (!b.width) return; ux = (e.clientX - b.left) / b.width * VIEW; uy = (e.clientY - b.top) / b.height * VIEW; render(); });
    cv.addEventListener("keydown", e => {
      const L = walk(net)[layer], d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return; e.preventDefault();
      ux = snap(L, ux).center + d[0] * L.j; uy = snap(L, uy).center + d[1] * L.j; render();
    });
    render();
  }
  return { init, render, walk, NETS, EMP };
})();

/* ================= occlusion: object or context? ================= */
const Occ = (function () {
  const N = 32;
  const BOAT = ["....S....", "...SS....", "..SSS....", ".SSSS....", "....M....", "HHHHHHHHH", ".HHHHHHH."];
  const BH = BOAT.length, BW = BOAT[0].length, VAL = { S: 0.95, M: 0.1, H: 0.08 }, R0 = 9, C0 = 11;
  const marked = [], Wt = [];
  BOAT.forEach((row, i) => row.split("").forEach((ch, j) => { if (ch !== ".") marked.push([i, j, VAL[ch]]); }));
  const mMean = marked.reduce((a, m) => a + m[2] - 0.5, 0) / marked.length;
  marked.forEach(m => Wt.push(m[2] - 0.5 - mMean));
  const PERFECT = marked.reduce((a, m, k) => a + Wt[k] * m[2], 0);
  const SCENES = ["boat on water", "boat on grass", "water, no boat"];
  const CLASSES = ["boat", "lake", "other"], CCOL = ["--hot", "--accent", "--muted"];
  // two toy models: class logits from an object feature o and a context feature c ("other" has logit 0)
  const MODELS = [
    { name: "object model", boat: (o, c) => 9 * o + 1.5 * c - 3.5, lake: (o, c) => 6 * c - 5 * o - 1.5 },
    { name: "context model", boat: (o, c) => 1.5 * o + 8 * c - 3.5, lake: (o, c) => 3 * c - 2 }
  ];
  function makeScene(kind) {
    const u = rngU(5 + kind), im = [];
    for (let y = 0; y < N; y++) { const row = []; for (let x = 0; x < N; x++) {
      let v; if (y < 14) v = 0.82; else if (kind === 1) v = 0.42; else v = (Math.floor((y - 14) / 2) % 2) ? 0.3 : 0.62;
      row.push(v + (u() - 0.5) * 0.06); } im.push(row); }
    if (kind !== 2) marked.forEach(([i, j, v]) => { im[R0 + i][C0 + j] = v + (u() - 0.5) * 0.04; });
    return im;
  }
  // object feature: zero-mean boat template, best match over positions; 40% of a perfect match counts as 0, a perfect match as 1
  function fObj(im) {
    let best = -1e9;
    for (let r = 0; r <= N - BH; r++) for (let c = 0; c <= N - BW; c++) { let s = 0; for (let k = 0; k < marked.length; k++) s += Wt[k] * im[r + marked[k][0]][c + marked[k][1]]; if (s > best) best = s; }
    return Math.max(0, best / PERFECT - 0.4) / 0.6;
  }
  // context feature: horizontal stripes of period 4 (rows y and y+2 differ, rows y and y+4 agree), summed over the image
  const CTXN = N * 16 * 0.17 * 0.73;
  function fCtx(im) {
    let s = 0;
    for (let y = 0; y < N - 2; y++) for (let x = 0; x < N; x++) { const d = Math.abs(im[y][x] - im[y + 2][x]), e = y + 4 < N ? Math.abs(im[y][x] - im[y + 4][x]) : 1; s += Math.max(0, d - 0.15) * Math.max(0, 1 - e / 0.12); }
    return Math.min(1, s / CTXN);
  }
  function probs(im, m) {
    const o = fObj(im), c = fCtx(im), M = MODELS[m], z = [M.boat(o, c), M.lake(o, c), 0];
    const mx = Math.max(...z), e = z.map(v => Math.exp(v - mx)), S = e[0] + e[1] + e[2];
    return { p: e.map(v => v / S), o, c };
  }
  function occMap(im, m, size, valIdx) {
    const base = probs(im, m), h = Math.floor(size / 2), cp = im.map(r => r.slice());
    const mean = im.reduce((a, r) => a + r.reduce((s, v) => s + v, 0), 0) / (N * N), v = [0.5, mean, 0][valIdx];
    const drop = [], lab = [];
    for (let r = 0; r < N; r++) { drop.push(new Float64Array(N)); lab.push(new Uint8Array(N)); for (let c = 0; c < N; c++) {
      for (let i = r - h; i <= r + h; i++) if (i >= 0 && i < N) for (let j = c - h; j <= c + h; j++) if (j >= 0 && j < N) cp[i][j] = v;
      const p = probs(cp, m).p; drop[r][c] = base.p[0] - p[0]; lab[r][c] = p.indexOf(Math.max(...p));
      for (let i = r - h; i <= r + h; i++) if (i >= 0 && i < N) for (let j = c - h; j <= c + h; j++) if (j >= 0 && j < N) cp[i][j] = im[i][j];
    } }
    return { base, drop, lab, v };
  }
  // the readout's numbers: mean drop with the occluder centred on the boat's box, and on the lower half of the image
  function summary(res) {
    let ob = 0, on = 0, wb = 0, wn = 0, mx = -1, mn = 1;
    res.drop.forEach((row, r) => row.forEach((d, c) => { if (r >= R0 && r < R0 + BH && c >= C0 && c < C0 + BW) { ob += d; on++; } else if (r >= 18) { wb += d; wn++; } mx = Math.max(mx, d); mn = Math.min(mn, d); }));
    const labs = [0, 0, 0]; res.lab.forEach(row => row.forEach(l => labs[l]++));
    return { boat: ob / on, lower: wb / wn, max: mx, min: mn, labs };
  }
  let model = 0, scene = 0, size = 9, valIdx = 0, imgs = null;
  function render() {
    if (!imgs) imgs = [0, 1, 2].map(makeScene);
    const im = imgs[scene], res = occMap(im, model, size, valIdx), sm = summary(res);
    const [dk, lt] = greyEnds(), pos = rgbOf("--bad"), neg = rgbOf("--accent");
    const grey = (v) => mix(dk, lt, Math.max(0, Math.min(1, v)));
    paintGrid($("#wlOcIn"), N, N, (x, y) => grey(im[y][x]));
    paintGrid($("#wlOcDrop"), N, N, (x, y) => { const d = res.drop[y][x], base = mix(dk, lt, 0.35 + 0.4 * im[y][x]); return d >= 0 ? mix(base, pos, Math.min(1, d)) : mix(base, neg, Math.min(1, -d)); });
    const lc = CCOL.map(rgbOf);
    paintGrid($("#wlOcLab"), N, N, (x, y) => mix(lc[res.lab[y][x]], grey(im[y][x]), 0.35));
    const cv = $("#wlOcIn"), g = cv.getContext("2d");
    if (g) { const h = Math.floor(size / 2), s = cv.width / N; g.strokeStyle = css("--hot"); g.lineWidth = 2; g.setLineDash([4, 3]); g.strokeRect((16 - h) * s, (16 - h) * s, size * s, size * s); g.setLineDash([]); }
    const p = res.base.p, n2 = N * N;
    $("#wlOcOut").innerHTML = resHTML([
      ["p(boat), nothing covered", p[0].toFixed(2), `lake ${p[1].toFixed(2)} · other ${p[2].toFixed(2)}`],
      ["mean drop, patch on the boat", sm.boat.toFixed(2), "occluder centred inside the boat's box"],
      ["mean drop, patch on the lower half", sm.lower.toFixed(3), "water or grass, away from the boat"],
      ["top label as the patch moves", `${pct(sm.labs[0] / n2)} boat`, `lake ${pct(sm.labs[1] / n2)} · other ${pct(sm.labs[2] / n2)}`]
    ]);
    $("#wlOcLegend").innerHTML = CLASSES.map((c, i) => `<span class="wl-key"><i style="background:${css(CCOL[i])}"></i>${c}</span>`).join("");
  }
  function init() {
    segInit("wlOcModel", 0, v => { model = v; render(); });
    segInit("wlOcScene", 0, v => { scene = v; render(); });
    segInit("wlOcSize", 9, v => { size = v; render(); });
    segInit("wlOcVal", 0, v => { valIdx = v; render(); });
    render();
  }
  return { init, render, makeScene, probs, occMap, summary, SCENES, MODELS };
})();

/* ================= activation maximization ================= */
const AM = (function () {
  const S = 24, K = 5, M = S - K + 1;
  const F = [[], [], []], V = [new Float64Array(M * M), new Float64Array(M * M), new Float64Array(M * M)];
  (function build() {
    const g = gauss(rngU(3));
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) {
      F[0].push(0.1 * (i < 2 ? -1 : i > 2 ? 1 : 0));   // horizontal edge: dark above, bright below
      F[1].push(0.1 * (j < 2 ? -1 : j > 2 ? 1 : 0));   // vertical edge: dark left, bright right
      F[2].push(0.1 * g());                              // a noisy filter, as trained first layers often have
    }
    for (let c = 5; c <= 14; c++) V[0][5 * M + c] = 1;  // the unit wants a horizontal edge along row 5 ...
    for (let r = 5; r <= 14; r++) V[1][r * M + 5] = 1;  // ... and a vertical edge along column 5: a corner
    const u = gauss(rngU(9)); for (let p = 0; p < M * M; p++) V[2][p] = 0.4 * u(); // plus a weak, scattered response to the noisy filter
  })();
  function forward(x, paths) {
    const parts = [0, 0, 0], act = [];
    for (let c = 0; c < 3; c++) { const a = new Float64Array(M * M);
      if (paths[c]) for (let r = 0; r < M; r++) for (let q = 0; q < M; q++) { let s = 0; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) s += F[c][i * K + j] * x[(r + i) * S + q + j]; a[r * M + q] = s; parts[c] += V[c][r * M + q] * Math.max(0, s); }
      act.push(a); }
    return { parts, total: parts[0] + parts[1] + parts[2], act };
  }
  function grad(x, paths) {
    const { act } = forward(x, paths), gr = new Float64Array(S * S);
    for (let c = 0; c < 3; c++) { if (!paths[c]) continue; for (let r = 0; r < M; r++) for (let q = 0; q < M; q++) { const v = V[c][r * M + q]; if (v === 0 || act[c][r * M + q] <= 0) continue; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) gr[(r + i) * S + q + j] += v * F[c][i * K + j]; } }
    return gr;
  }
  function blur(x) {
    const t = new Float64Array(S * S), o = new Float64Array(S * S), cl = (v) => Math.min(S - 1, Math.max(0, v));
    for (let r = 0; r < S; r++) for (let q = 0; q < S; q++) t[r * S + q] = 0.25 * x[r * S + cl(q - 1)] + 0.5 * x[r * S + q] + 0.25 * x[r * S + cl(q + 1)];
    for (let r = 0; r < S; r++) for (let q = 0; q < S; q++) o[r * S + q] = 0.25 * t[cl(r - 1) * S + q] + 0.5 * t[r * S + q] + 0.25 * t[cl(r + 1) * S + q];
    return o;
  }
  function roll(x, dx, dy) { const o = new Float64Array(S * S); for (let r = 0; r < S; r++) for (let q = 0; q < S; q++) o[((r + dy + S) % S) * S + ((q + dx + S) % S)] = x[r * S + q]; return o; }
  // gradient ascent: x ← clip(x + 0.1 g / max|g|) to [−1, 1], then the chosen regularizers
  function run(opt) {
    const paths = opt.paths || [1, 1, 1], u = rngU(opt.seed || 1);
    let x = new Float64Array(S * S); for (let i = 0; i < S * S; i++) x[i] = (u() - 0.5) * 0.2;
    for (let t = 0; t < opt.steps; t++) {
      let dx = 0, dy = 0; if (opt.jitter) { dx = Math.floor(u() * 5) - 2; dy = Math.floor(u() * 5) - 2; }
      let gr = grad(opt.jitter ? roll(x, dx, dy) : x, paths); if (opt.jitter) gr = roll(gr, -dx, -dy);
      let m = 0; for (let i = 0; i < gr.length; i++) m = Math.max(m, Math.abs(gr[i])); if (m === 0) m = 1;
      for (let i = 0; i < S * S; i++) { x[i] += 0.1 * gr[i] / m; if (opt.l2) x[i] *= 1 - 0.02; x[i] = Math.max(-1, Math.min(1, x[i])); }
      if (opt.blur && t % 2 === 0) x = blur(x);
    }
    const f = forward(x, [1, 1, 1]), b = blur(x); let hf = 0, en = 0;
    for (let i = 0; i < S * S; i++) { hf += (x[i] - b[i]) ** 2; en += x[i] ** 2; }
    return { x, parts: f.parts, total: f.total, hf: en ? hf / en : 0 };
  }
  const opt = { l2: false, blur: false, jitter: false, steps: 200 };
  let ref = null;
  function paint(cv, x) { const [dk, lt] = greyEnds(); paintGrid(cv, S, S, (q, r) => mix(dk, lt, (x[r * S + q] + 1) / 2)); }
  function render() {
    const r = run(opt); if (!ref) ref = run({ steps: 200, blur: true, paths: [1, 1, 0] });
    paint($("#wlAmImg"), r.x); paint($("#wlAmRef"), ref.x);
    $("#wlAmOut").innerHTML = resHTML([
      ["unit activation", r.total.toFixed(1), `corner path ${(r.parts[0] + r.parts[1]).toFixed(1)} · noisy path ${r.parts[2].toFixed(1)}`],
      ["share from the noisy filter", pct(r.parts[2] / (r.total || 1)), "how much of the activation the noise pattern buys"],
      ["high-frequency energy", pct(r.hf, 1), "share of image energy that one 3×3 blur removes"]
    ]);
  }
  function init() {
    ["l2", "blur", "jitter"].forEach(k => { const el = $("#wlAm_" + k); el.checked = opt[k]; el.addEventListener("change", () => { opt[k] = el.checked; render(); }); });
    segInit("wlAmSteps", 200, v => { opt.steps = v; render(); });
    render();
  }
  return { init, render, run };
})();

/* ================= Network Dissection on toy maps ================= */
const ND = (function () {
  const P = 64, G = 16, ST = 4, NIMG = 40;
  const CONCEPTS = ["sky", "grass", "road", "car", "wheel", "dog face"];
  const CVARS = ["--accent-soft", "--good-soft", "--sunk", "--hot", "--ink", "--bad"];
  const UNITS = [
    { name: "unit A", w: { 4: 1.0 } },
    { name: "unit B", w: { 0: 0.6 } },
    { name: "unit C", w: { 4: 1.0, 5: 1.0 } },
    { name: "unit D", w: {}, edge: 1.0 },
    { name: "unit E", w: { 3: 0.8, 4: 0.4 } }
  ];
  let imgs = null, maps = null, unit = 0, q = 0.005, idx = 0;
  function build() {
    const u = rngU(21); imgs = [];
    for (let n = 0; n < NIMG; n++) {
      const m = CONCEPTS.map(() => new Uint8Array(P * P)), hor = 18 + Math.floor(u() * 14), road = u() < 0.5;
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { if (y < hor) m[0][y * P + x] = 1; else if (road && y >= hor + 8) m[2][y * P + x] = 1; else m[1][y * P + x] = 1; }
      const hasCar = road ? u() < 0.8 : u() < 0.15, hasDog = u() < 0.4;
      if (hasCar) { const cx = 8 + Math.floor(u() * 24), cy = hor + 4 + Math.floor(u() * 6), w = 22 + Math.floor(u() * 8), h = 10;
        for (let y = cy; y < cy + h && y < P; y++) for (let x = cx; x < cx + w && x < P; x++) m[3][y * P + x] = 1;
        for (const wx of [cx + 5, cx + w - 5]) { const wy = cy + h; for (let y = wy - 4; y <= wy + 4; y++) for (let x = wx - 4; x <= wx + 4; x++) if (y >= 0 && y < P && x >= 0 && x < P && (x - wx) ** 2 + (y - wy) ** 2 <= 16) { m[4][y * P + x] = 1; m[3][y * P + x] = 1; } } }
      if (hasDog) { const dx = 40 + Math.floor(u() * 14), dy = hor + 6 + Math.floor(u() * 12), r = 6;
        for (let y = dy - r; y <= dy + r; y++) for (let x = dx - r; x <= dx + r; x++) if (y >= 0 && y < P && x >= 0 && x < P && (x - dx) ** 2 + (y - dy) ** 2 <= r * r) { m[5][y * P + x] = 1; m[0][y * P + x] = m[1][y * P + x] = m[2][y * P + x] = 0; } }
      imgs.push({ m, hor });
    }
    const g = gauss(rngU(77));
    maps = UNITS.map(U => imgs.map(im => { const a = new Float64Array(G * G);
      for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) { const cy = gy * ST + 1.5, cx = gx * ST + 1.5; let s = 0;
        for (const [ci, w] of Object.entries(U.w)) { let k = 0, t = 0; for (let y = Math.round(cy - 3); y <= Math.round(cy + 3); y++) for (let x = Math.round(cx - 3); x <= Math.round(cx + 3); x++) if (y >= 0 && y < P && x >= 0 && x < P) { t += im.m[+ci][y * P + x]; k++; } s += w * t / k; }
        if (U.edge) { const d = Math.abs(cy - im.hor); s += U.edge * Math.exp(-d * d / 8); }
        a[gy * G + gx] = Math.max(0, s + 0.06 * g()); }
      return a; }));
  }
  // bilinear upsampling to image size, anchored at the centre of each unit's cell
  function upsample(a) {
    const o = new Float64Array(P * P), c0 = (ST - 1) / 2;
    for (let y = 0; y < P; y++) { const fy = Math.min(G - 1, Math.max(0, (y - c0) / ST)), y0 = Math.floor(fy), y1 = Math.min(G - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < P; x++) { const fx = Math.min(G - 1, Math.max(0, (x - c0) / ST)), x0 = Math.floor(fx), x1 = Math.min(G - 1, x0 + 1), tx = fx - x0;
        o[y * P + x] = (1 - ty) * ((1 - tx) * a[y0 * G + x0] + tx * a[y0 * G + x1]) + ty * ((1 - tx) * a[y1 * G + x0] + tx * a[y1 * G + x1]); } }
    return o;
  }
  // T_k: the value exceeded by a fraction q of all of the unit's positions in the dataset
  function threshold(ms, frac) { const all = []; ms.forEach(a => a.forEach(v => all.push(v))); all.sort((a, b) => b - a); return all[Math.max(1, Math.round(frac * all.length)) - 1]; }
  function dissect(k, frac) {
    const T = threshold(maps[k], frac), inter = CONCEPTS.map(() => 0), uni = CONCEPTS.map(() => 0); let mk = 0;
    imgs.forEach((im, n) => { const up = upsample(maps[k][n]); for (let i = 0; i < P * P; i++) { const on = up[i] > T; if (on) mk++; for (let c = 0; c < CONCEPTS.length; c++) { const l = im.m[c][i]; if (on && l) inter[c]++; if (on || l) uni[c]++; } } });
    return { T, iou: inter.map((v, c) => v / uni[c]), mask: mk / (NIMG * P * P) };
  }
  function render() {
    if (!imgs) build();
    const im = imgs[idx], r = dissect(unit, q), up = upsample(maps[unit][idx]);
    const cols = CVARS.map(rgbOf), [dk, lt] = greyEnds(), hot = rgbOf("--hot"), acc = rgbOf("--accent");
    const conceptAt = (i) => { for (const c of [4, 5, 3, 2, 1, 0]) if (im.m[c][i]) return c; return 0; };
    let amax = 0; maps[unit].forEach(a => a.forEach(v => { amax = Math.max(amax, v); }));
    const on = (x, y) => x >= 0 && y >= 0 && x < P && y < P && up[y * P + x] > r.T;
    paintGrid($("#wlNdImg"), P, P, (x, y) => { const edge = on(x, y) && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)); return edge ? acc : cols[conceptAt(y * P + x)]; });
    paintGrid($("#wlNdAct"), P, P, (x, y) => { const v = Math.min(1, up[y * P + x] / (amax || 1)), c = mix(mix(dk, lt, 0.5), hot, v); return on(x, y) ? mix(c, acc, 0.75) : c; });
    const best = r.iou.indexOf(Math.max(...r.iou)), label = r.iou[best] > 0.04 ? CONCEPTS[best] : "none";
    $("#wlNdTable").innerHTML = `<thead><tr><th>Concept</th><th class="num">IoU</th></tr></thead><tbody>` +
      CONCEPTS.map((c, i) => `<tr class="${i === best ? "hl" : ""}"><td><span class="wl-key"><i style="background:${css(CVARS[i])}"></i>${c}</span></td><td class="num">${r.iou[i].toFixed(3)}</td></tr>`).join("") + `</tbody>`;
    $("#wlNdOut").innerHTML = resHTML([
      ["label earned", label, label === "none" ? `best IoU ${r.iou[best].toFixed(3)} is not above 0.04` : `IoU ${r.iou[best].toFixed(3)} &gt; 0.04`],
      ["mask share", pct(r.mask, 2), "of all pixels in the 40 images, after upsampling"],
      ["image", `${idx + 1} / ${NIMG}`, "mask outlined on the concept map"]
    ]);
  }
  function init() {
    segInit("wlNdUnit", 0, v => { unit = v; render(); });
    segInit("wlNdQ", 0.005, v => { q = v; render(); });
    $("#wlNdPrev").addEventListener("click", () => { idx = (idx + NIMG - 1) % NIMG; render(); });
    $("#wlNdNext").addEventListener("click", () => { idx = (idx + 1) % NIMG; render(); });
    render();
  }
  return { init, render, dissect, ensure() { if (!imgs) build(); }, CONCEPTS, UNITS };
})();

/* ================= comparing representations: linear CKA against CCA ================= */
const CK = (function () {
  const mat = (n, p, f) => Array.from({ length: n }, (_, i) => Array.from({ length: p }, (_, j) => f(i, j)));
  const mul = (A, B) => A.map(r => B[0].map((_, j) => { let s = 0; for (let k = 0; k < r.length; k++) s += r[k] * B[k][j]; return s; }));
  const T = (A) => A[0].map((_, j) => A.map(r => r[j]));
  const center = (A) => { const m = A[0].map((_, j) => A.reduce((s, r) => s + r[j], 0) / A.length); return A.map(r => r.map((v, j) => v - m[j])); };
  const fro2 = (A) => A.reduce((s, r) => s + r.reduce((t, v) => t + v * v, 0), 0);
  function orthoBasis(A) {
    const cols = T(A), Q = [], scale = Math.sqrt(fro2(A) / cols.length) || 1;
    for (const c of cols) { const v = c.slice();
      for (let pass = 0; pass < 2; pass++) for (const qv of Q) { let d = 0; for (let i = 0; i < v.length; i++) d += v[i] * qv[i]; for (let i = 0; i < v.length; i++) v[i] -= d * qv[i]; }
      const nrm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)); if (nrm > 1e-8 * scale * Math.sqrt(c.length)) Q.push(v.map(x => x / nrm)); }
    return Q;
  }
  function linCKA(X, Y) { X = center(X); Y = center(Y); return fro2(mul(T(Y), X)) / Math.sqrt(fro2(mul(T(X), X)) * fro2(mul(T(Y), Y))); }
  function ccaR2(X, Y) { const Qx = orthoBasis(center(X)), Qy = orthoBasis(center(Y)); let s = 0; for (const a of Qx) for (const b of Qy) { let d = 0; for (let i = 0; i < a.length; i++) d += a[i] * b[i]; s += d * d; } return { r2: s / Math.min(Qx.length, Qy.length), rx: Qx.length, ry: Qy.length }; }
  const KINDS = ["rotated", "scaled ×3", "stretched", "top 2 directions only", "unrelated"];
  function make(n, p, kind, noise) {
    const g = gauss(rngU(4)), sd = Array.from({ length: p }, (_, j) => Math.pow(0.7, j * 6 / p));
    const X = mat(n, p, (i, j) => sd[j] * g()), R = T(orthoBasis(mat(p, p, () => g())));
    let Y;
    if (kind === 0) Y = mul(X, R);
    else if (kind === 1) Y = X.map(r => r.map(v => 3 * v));
    else if (kind === 2) { const D = Array.from({ length: p }, (_, j) => j === 0 ? 0.2 : j === p - 1 ? 5 : 1); Y = mul(mul(X, R).map(r => r.map((v, j) => v * D[j])), T(R)); }
    else if (kind === 3) Y = X.map(r => r.map((v, j) => j < 2 ? v : 0));
    else Y = mat(n, p, (i, j) => sd[j] * g());
    const ys = Math.sqrt(fro2(Y) / (n * p));
    if (noise) Y = Y.map(r => r.map(v => v + noise * ys * g()));
    return { X, Y };
  }
  let kind = 0, p = 6, noise = 0;
  function compute(k, width, nz) { const { X, Y } = make(60, width, k, nz); return { cka: linCKA(X, Y), cca: ccaR2(X, Y) }; }
  function render() {
    const r = compute(kind, p, noise);
    $("#wlCkOut").innerHTML = resHTML([
      ["linear CKA", r.cka.toFixed(3), "1 = same up to rotation and overall scale"],
      ["mean CCA R²", r.cca.r2.toFixed(3), `ranks ${r.cca.rx} and ${r.cca.ry}; 60 centred examples allow at most 59`],
      ["setup", `60 × ${p}`, `Y = X ${KINDS[kind]}${noise ? ", plus noise at half the signal size" : ", no noise"}`]
    ]);
  }
  function init() {
    segInit("wlCkKind", 0, v => { kind = v; render(); });
    segInit("wlCkP", 6, v => { p = v; render(); });
    segInit("wlCkNoise", 0, v => { noise = v; render(); });
    render();
  }
  return { init, render, compute, KINDS };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Receptive field recursion", "r_l = r_{l−1} + (k_l − 1)·j_{l−1}; j_l = j_{l−1}·s_l; centre c_l = c_{l−1} + ((k_l − 1)/2 − p_l)·j_{l−1}. Start r = j = 1, c = 0."],
  ["AlexNet and ZFNet fields", "AlexNet: 11, 19, 51, 67, 99, 131, 163, 195 (pool5, jump 32). ZFNet: 7, 11, 27, 43, 75, 107, 139, 171 (pool5, jump 32)."],
  ["Theoretical against empirical field", "Theory counts every pixel that can matter. Zhou et al. measured about 70 px at pool5 of an AlexNet-style network, against 195 in theory. Influence is concentrated at the centre (3.1)."],
  ["Feature hierarchy", "conv1 oriented edges and colour blobs → conv2 corners, edge and colour conjunctions → conv3 textures and patterns → conv4 class-specific parts → conv5 whole objects across poses. A tendency, not a law."],
  ["ZFNet's fix", "Saw: conv1 mixed very high and very low frequencies and had dead filters; conv2 showed aliasing from stride 4. Changed conv1 to 7×7 stride 2 (conv2 to stride 2). One net: 40.5 / 18.1 → 38.4 / 16.5 top-1 / top-5 val. Six nets: 14.8% test top-5."],
  ["Deconvnet projection", "Keep one activation, zero the rest; go down with unpooling by switches, ReLU on the backward signal, transposed filters. Equal to the gradient except at the ReLUs."],
  ["Occlusion, as Zeiler and Fergus used it", "Slide a grey square; watch the true class's probability and the top label. A drop over the object means the model uses the object, not only its context. One forward pass per position."],
  ["Activation maximization", "argmax_x a(x) − λR(x). The raw optimum is extreme-valued, high-frequency noise. Fixes: L2 decay, blur, jitter (transformation robustness), a decorrelated Fourier parameterization."],
  ["Network Dissection", "Per-unit threshold at the top 0.5% of activations over the dataset; upsample; IoU with each concept's pixel masks summed over images; a detector if the best IoU > 0.04."],
  ["Units against directions", "Some units match concepts; many are polysemantic. A random rotation of AlexNet conv5 cut unique detectors by 80% with the same information: interpretability depends on the basis."],
  ["Superposition", "With sparse features, a layer can store more features than it has dimensions, on nearly orthogonal directions; units then mix several features. Sparse dictionaries try to undo it (9.1)."],
  ["Linear CKA", "‖YᵀX‖²_F / (‖XᵀX‖_F ‖YᵀY‖_F), centred. Invariant to rotation and overall scale, not to every invertible map. Matched corresponding layers 99.3% of the time; CCA-based indices 1.4% to 15.1%."]
];

/* ================= questions ================= */
const QS = [
  { id: "rf3", type: "numeric", diff: 1,
    stem: "<p>Three 3×3 convolutions with stride 1 are stacked. What is the receptive field (one side) of a unit in the third layer?</p>",
    answer: 7, tol: 0, unit: "pixels",
    mistakes: { 9: "That would be 3 × 3. Each layer adds k − 1 = 2, starting from 1: 1 + 2 + 2 + 2.", 6: "Start from r₀ = 1: 1 + 3 · 2 = 7.", 27: "Receptive fields add when strides are 1; they do not multiply." },
    explain: "r = 1 + 3 · (3 − 1) = 7, the same as one 7×7 layer. This is VGG's argument (lesson 3.1)." },
  { id: "rf5", type: "numeric", diff: 2,
    stem: "<p>AlexNet: conv1 (11×11, stride 4), max pool (3×3, stride 2), conv2 (5×5, stride 1). What is the receptive field of a conv2 unit?</p>",
    answer: 51, tol: 0, unit: "pixels",
    mistakes: { 19: "That is after the first pooling layer. Add conv2: (5 − 1) · 8.", 35: "After pooling the jump is 4 · 2 = 8, not 4: 19 + 4 · 8 = 51.", 27: "That is the spatial size of conv2's output map, not its receptive field." },
    explain: "conv1: r = 11, j = 4. pool1: r = 11 + 2·4 = 19, j = 8. conv2: r = 19 + 4·8 = 51." },
  { id: "zfrf", type: "numeric", diff: 2,
    stem: "<p>ZFNet: conv1 7×7 stride 2, pool1 3×3 stride 2, conv2 5×5 stride 2. What is the receptive field of a conv2 unit?</p>",
    answer: 27, tol: 0, unit: "pixels",
    mistakes: { 51: "That is AlexNet's conv2. ZFNet's smaller first stride gives a jump of 4 after pool1, not 8.", 19: "That uses AlexNet's numbers. pool1 gives 7 + 2 · 2 = 11 with jump 4; conv2 adds 4 · 4 = 16.", 43: "That is after pool2. Stop at conv2: 11 + (5 − 1) · 4 = 27." },
    explain: "conv1: r = 7, j = 2. pool1: r = 7 + 2·2 = 11, j = 4. conv2: r = 11 + 4·4 = 27, j = 8. The jump after conv2 is 8, as in AlexNet: ZFNet moved a factor of 2 of stride from conv1 to conv2, so the total stride at pool5 is still 32." },
  { id: "rfcode", type: "code", diff: 2,
    stem: "<p>This loop is meant to compute AlexNet's receptive field and jump up to pool2. What does it print?</p><pre><code>r, j = 1, 1\nfor k, s in [(11, 4), (3, 2), (5, 1), (3, 2)]:\n    j *= s\n    r += (k - 1) * j\nprint(r, j)</code></pre>",
    options: [
      ["<code>67 16</code>, the correct values", "That is what the loop should print. It updates the jump before using it."],
      ["<code>121 16</code>, because it multiplies the jump before adding the layer's growth", "Correct. conv1 adds 10 · 4 = 40 instead of 10 · 1. Each layer must grow by (k − 1) times the jump of the layer below, so update r first, then j."],
      ["<code>51 8</code>", "That is the correct state after conv2, not after pool2, and the loop has the bug anyway."],
      ["<code>195 32</code>", "That is pool5's field and jump; the loop stops at pool2."]
    ], correct: [1],
    explain: "Trace: conv1 j = 4, r = 41; pool1 j = 8, r = 57; conv2 j = 8, r = 89; pool2 j = 16, r = 121. With the two lines swapped: 11, 19, 51, 67, the values in the widget's table. The jump is right either way; only the field is wrong." },
  { id: "zf2", type: "single", diff: 1,
    stem: "<p>What did Zeiler and Fergus's visualizations show about AlexNet's first two layers?</p>",
    options: [
      ["The dense layers were too small.", "Their ablations found wider dense layers did not help their model (8,192 units: 38.8% against 38.4% top-1)."],
      ["Layer 1 mixed very high and very low frequencies with little in between and had dead filters; layer 2 showed aliasing from the stride of 4.", "Correct. They changed layer 1 to 7×7 filters with stride 2, and used stride 2 in layer 2."],
      ["ReLUs were dying, so they returned to tanh.", "Not their finding; ZFNet kept ReLUs."],
      ["Contrast normalization removed useful information, so they dropped it.", "They kept contrast normalization across feature maps."]
    ], correct: [1],
    explain: "The fix was tested with a controlled comparison: their single network reached 38.4% / 16.5% top-1 / top-5 validation error, against 40.5% / 18.1% for their own replication of AlexNet." },
  { id: "hier2", type: "order", diff: 1,
    stem: "<p>Order the typical features from the lowest to the highest layer of an AlexNet-style network, as Zeiler and Fergus described them.</p>",
    items: ["Oriented edges and colour blobs", "Corners and edge or colour conjunctions", "Textures and repeated patterns such as meshes and text", "Class-specific parts such as dog faces and bird legs", "Whole objects across poses"],
    start: [3, 0, 4, 2, 1],
    explain: "This is the hierarchy read from the top nine validation activations of layers 1 to 5 and their projections. Treat it as a tendency: lesson 9.3 shows that ImageNet CNNs rely on texture more than this picture suggests." },
  { id: "occctx", type: "single", diff: 3,
    stem: "<p>A classifier says \"boat\" with probability 0.99. Sliding a grey 9×9 patch over the image barely changes that probability anywhere, even over the boat. A photo of the same lake with no boat also gets \"boat\" at 0.97. What is the best reading?</p>",
    options: [
      ["The model uses the boat; occlusion is just too weak to show it.", "If it relied on the boat, covering the boat would drop the score, and the empty lake would not score 0.97."],
      ["The evidence is the context, spread over the whole water surface, so no single patch removes it: a context shortcut.", "Correct. A flat occlusion map plus a high score on the context-only control is the signature, as with the widget's context model."],
      ["The occluder value is wrong; a black patch would reveal the boat.", "The occluder value matters, but none explains the empty lake scoring 0.97."],
      ["Occlusion maps are always flat for confident predictions.", "With the widget's object model, covering the boat drops p(boat) by 0.89 on average."]
    ], correct: [1],
    explain: "Zeiler and Fergus used occlusion to ask whether the model uses the object or its surroundings. A small patch cannot remove evidence that is spread out or repeated, so pair the map with control images: the object on a new background, and the background without the object." },
  { id: "occcost", type: "numeric", diff: 1,
    stem: "<p>An occlusion map for a 224×224 image uses a 32×32 patch moved with stride 8, keeping the patch fully inside the image. How many forward passes does it need, including one for the unoccluded image?</p>",
    answer: 626, tol: 0, unit: "forward passes",
    mistakes: { 625: "Add the pass on the unoccluded image.", 785: "Positions per side are (224 − 32)/8 + 1 = 25, not 224/8 = 28.", 577: "Positions per side: (224 − 32)/8 + 1 = 25, so 25² = 625, plus one." },
    explain: "(224 − 32)/8 + 1 = 25 positions per side, 625 occluded passes, plus the baseline: 626. Batching makes this practical; 9.1 compares the cost with gradient methods." },
  { id: "deconv", type: "single", diff: 3,
    stem: "<p>Simonyan et al. showed that a deconvnet projection is almost the gradient of the chosen activation with respect to the input. Where do the two differ?</p>",
    options: [
      ["At convolutions: the deconvnet uses transposed filters, the gradient uses the original ones.", "Both use the transposed (flipped) filters; that is what backpropagation through a convolution does."],
      ["At max pooling: the deconvnet's switches route the signal differently from the gradient.", "The gradient of max pooling also goes only to the argmax, which is exactly what the switches record."],
      ["At ReLUs: the gradient masks by where the forward input was positive; the deconvnet masks by where the backward signal is positive.", "Correct. That is the only difference."],
      ["Nowhere: they are identical.", "They differ at every ReLU."]
    ], correct: [2],
    explain: "Gradient: R_in = [f > 0] · R. Deconvnet: R_in = [R > 0] · R. Guided backpropagation applies both masks; lesson 9.1 shows why its sharp pictures fail the sanity checks." },
  { id: "unnorm2", type: "single", diff: 2,
    stem: "<p>Simonyan et al. made class images by maximizing the unnormalized class score S_c, not the softmax probability. Why?</p>",
    options: [
      ["The softmax is not differentiable.", "It is differentiable."],
      ["The probability can be raised by lowering the other classes' scores, which need not add any evidence for class c.", "Correct. The paper gives this reason and reports that optimizing the posterior gave less visually prominent images."],
      ["The unnormalized score is cheaper to compute.", "The cost difference is negligible."],
      ["Softmax probabilities saturate at 1 for any image.", "Not for arbitrary images, and saturation is not the reason given."]
    ], correct: [1],
    explain: "p_c = exp(S_c) / Σ_j exp(S_j) grows when any S_j with j ≠ c shrinks. Maximizing S_c rewards only evidence for class c." },
  { id: "noreg2", type: "multi", diff: 2,
    stem: "<p>You maximize a unit's activation by gradient ascent on the input. Which statements are true? Select all that apply.</p>",
    options: [
      ["With no regularizer, the result is usually high-frequency, extreme-valued patterns.", "Correct. Yosinski et al. describe exactly this; in the widget the unregularized image has 45% of its energy at high frequency."],
      ["L2 decay alone reliably removes the noise.", "It shrinks everything; in the widget the noisy filter's share of the activation only falls from 51% to 42%."],
      ["Blurring the image every few steps suppresses the high-frequency part.", "Correct. A [1/4, 1/2, 1/4] blur removes a pattern that alternates every pixel completely; in the widget the high-frequency energy falls to 0.6%."],
      ["Regularized images always activate the unit more than unregularized ones.", "The opposite: regularizers trade activation for readability (77 against 27 in the widget with blur)."]
    ], correct: [0, 2],
    explain: "The network responds to patterns natural images rarely contain. Priors such as blur, jitter and decorrelated parameterizations keep the optimization near natural images, at the cost of a lower activation." },
  { id: "iou", type: "numeric", diff: 1,
    stem: "<p>In Network Dissection, a unit's thresholded masks cover 1,200 pixels over the dataset, the concept \"wheel\" covers 2,000 pixels, and they overlap on 400 pixels. What is the IoU? Three decimals.</p>",
    answer: 0.143, tol: 0.001, unit: "",
    mistakes: { 0.333: "That is overlap / mask size (a precision). The union is 1,200 + 2,000 − 400.", 0.2: "That is overlap / concept size (a recall).", 0.125: "The union subtracts the overlap once: 1,200 + 2,000 − 400 = 2,800." },
    explain: "400 / (1,200 + 2,000 − 400) = 400 / 2,800 ≈ 0.143, above the 0.04 threshold, so the unit counts as a wheel detector if no other concept scores higher." },
  { id: "rotate", type: "single", diff: 3,
    stem: "<p>Bau et al. applied a random rotation to the feature space of AlexNet's conv5. The rotated layer carries exactly the same information. What happened, and what does it show?</p>",
    options: [
      ["Nothing changed, so units are an arbitrary basis.", "The number of unique detectors changed a lot."],
      ["The number of unique concept detectors fell by 80%: interpretability of single units is a property of the basis, not of the information.", "Correct. A rotation leaves discriminative power unchanged, so interpretability is neither inevitable nor required for it."],
      ["Accuracy dropped by 80%.", "A rotation followed by its inverse in the next layer changes no output."],
      ["Detectors doubled, because rotations mix concepts.", "The effect goes the other way."]
    ], correct: [1],
    explain: "Training places some concepts along unit axes; a rotation spreads each over many units. This is one reason later work studies directions and sparse dictionaries rather than single units." },
  { id: "cka", type: "multi", diff: 3,
    stem: "<p>X and Y are representations of the same examples. Which changes to Y leave linear CKA(X, Y) unchanged? Select all that apply.</p>",
    options: [
      ["Y → YQ for an orthogonal matrix Q", "Correct. ‖QᵀYᵀX‖_F = ‖YᵀX‖_F and ‖QᵀYᵀYQ‖_F = ‖YᵀY‖_F."],
      ["Y → 3Y", "Correct. A factor of 9 appears in the numerator and in the denominator."],
      ["Y → YA for any invertible A, such as stretching one direction by 5", "Not invariant: in the widget a stretch moves CKA from 1 to 0.555 while CCA stays at 1. Kornblith et al. argue this is a feature."],
      ["Adding the same vector to every row of Y", "Correct, because CKA centres each column first."]
    ], correct: [0, 1, 3],
    explain: "Linear CKA is invariant to orthogonal transforms, isotropic scaling and (through centring) translation, but not to arbitrary invertible linear maps. That keeps it informative when a layer is wider than the number of examples." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "unit", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "How would you find out what a particular unit (or channel) in a trained CNN responds to? Describe several methods and how much you would trust each.",
    model: `<ol>
<li><b>Top activating examples</b> (the most trustworthy first look): run a large, varied dataset through the network and keep the images, or receptive-field crops, with the highest activation. Look at many, and also at examples from the middle of the activation range, because the top nine show only the extreme.</li>
<li><b>Projection or attribution on those examples</b>: a deconvnet projection or a gradient map shows which part of each crop drives the unit. Prefer methods that pass randomization checks (lesson 9.1).</li>
<li><b>Activation maximization</b> with priors (jitter, blur, a decorrelated parameterization) and a diversity term: shows the pattern in isolation and reveals several facets of a polysemantic unit. Without priors it gives noise; with strong priors you partly see the prior.</li>
<li><b>Network Dissection</b>: the IoU between the unit's thresholded maps and pixel-labelled concepts gives a measured label, limited to the concepts in the labelled set.</li>
<li><b>Causal tests</b>: ablate the unit (set it to zero or to its mean) and measure the change per class; or edit inputs (add or remove the suspected feature) and check the response.</li>
</ol>
<p><b>Trust:</b> pictures give hypotheses; only causal tests confirm them. Expect polysemantic units and features spread over many units; Bau et al.'s rotation result shows that a clean single-unit label depends on the basis.</p>`,
    must: ["Top activating dataset examples", "At least one projection, optimization or dissection method", "A causal test (ablation or controlled inputs)"],
    nice: ["Activation maximization needs priors", "Network Dissection's IoU and the limit of its concept list"],
    senior: ["Polysemantic units and features as directions (superposition)", "Treats visualizations as hypotheses, not proof"],
    flags: ["Labels a unit from its single top image", "Claims every unit has one clear meaning"],
    follow: ["What does it mean if ablating a 'dog unit' barely changes dog accuracy?", "How would you check whether a concept is spread across many units?", "How would you do this for a vision transformer?"] },
  { id: "zfdebug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You train a new backbone with a 9×9, stride-4 stem on high-resolution inspection images. It underperforms a ResNet-style stem by 3 points. Looking at the first-layer filters, you see a third of them nearly flat and the rest either very fine or very coarse. What is going on, and what do you try?",
    model: `<p>This is ZFNet's finding in a new setting. Flat filters are <b>dead</b>: they carry no signal. A mix of very high and very low frequencies with nothing in between suggests the stem is not using its middle band, and a stride of 4 makes things worse: any frequency above 1/8 cycle per pixel that a filter passes aliases after sampling (a 0.3 cycle-per-pixel pattern reappears at 0.05). The second layer then sees aliased, unstable inputs.</p>
<ol>
<li><b>Confirm:</b> look at second-layer visualizations or activation maps for aliasing artefacts; shift the input by one or two pixels and measure how much the stem's outputs change (2.2); count filters whose norm is a few percent of the median.</li>
<li><b>Fix the stem:</b> smaller kernels with a smaller stride (7×7 stride 2, or a stack of 3×3 layers with stride 2, 3.1), moving downsampling later; or blur before subsampling (2.2).</li>
<li><b>Check the training setup:</b> input normalization and initialization (3.3), a learning rate too high for the stem, filters whose scale has exploded (Zeiler and Fergus renormalized any filter whose RMS exceeded 0.1).</li>
<li><b>Re-run as a controlled comparison:</b> same data, schedule and number of seeds, and report the difference with its spread.</li>
</ol>`,
    must: ["Recognizes dead filters and missing mid frequencies", "Links stride 4 to aliasing", "Smaller stride or kernel in the stem, tested by a controlled comparison"],
    nice: ["A shift test or a filter-norm count as a check", "Blur before subsampling"],
    senior: ["Accounts for the compute cost of a finer stem (ZFNet's conv1: 171 M multiply–adds against AlexNet's 105 M)", "Treats the visualization as a hypothesis that the ablation confirms"],
    flags: ["Only tunes the learning rate", "Cannot say why a stride causes aliasing"],
    follow: ["Why does a smaller first stride raise compute?", "Would BatchNorm alone fix it?", "How does a ViT's patchify stem relate to this?"] },
  { id: "objctx", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A product classifier for 'bicycle' scores 0.97 on catalogue photos. How would you find out whether it relies on the bicycle or on the street around it? Compare occlusion, top activating examples and control images.",
    model: `<p><b>Occlusion</b>, as Zeiler and Fergus used it: slide a grey patch and record p(bicycle) and the top label. If covering the bicycle drops the probability and the label switches (to "street", say), the model uses the object. Limits: if the evidence is spread out (a whole street texture) or repeated, no single patch removes it and the map looks flat; the occluder value can add evidence of its own; resolution is set by the patch size.</p>
<p><b>Top activating examples</b> of the class unit or of late channels: if many top images are streets without bicycles, the units key on context. Cheap, but it shows correlations in the dataset, not what the decision needs.</p>
<p><b>Control images</b> answer the question directly: bicycles on plain or unusual backgrounds, and streets with no bicycle. A context model scores high on the street alone and drops on the bicycle against a new background.</p>
<p><b>Use them together:</b> occlusion and top examples form the hypothesis; the controls test it, on enough images for the difference to be significant (2.3). Lesson 9.3 turns this into worst-group evaluation.</p>`,
    must: ["Occlusion measures the drop when the object is covered", "A flat map can mean spread-out or repeated evidence", "Control images (object on a new background, background alone)"],
    nice: ["The occluder value can add evidence", "Top activating examples show dataset correlations"],
    senior: ["Quantifies the test on enough images, per group", "Links to shortcut learning and worst-group accuracy (9.3)"],
    flags: ["Trusts one heatmap", "Never tests the background alone"],
    follow: ["How large should the occluder be?", "What occluder value would you use on X-rays?", "How would you make the model use the object?"] },
  { id: "cka", code: "M", label: "Derivation", diff: 3,
    prompt: "Define linear CKA between two layers' representations, show which transformations it is invariant to, and explain why Kornblith et al. argued against invariance to all invertible linear maps.",
    model: `<p>Let \\(X \\in \\mathbb{R}^{n\\times p_1}\\) and \\(Y \\in \\mathbb{R}^{n\\times p_2}\\) be the two layers' activations for the same \\(n\\) examples, each column centred.</p>
\\[ \\text{CKA}(X, Y) = \\frac{\\lVert Y^\\top X\\rVert_F^2}{\\lVert X^\\top X\\rVert_F\\,\\lVert Y^\\top Y\\rVert_F}. \\]
<p>The numerator equals \\(\\langle XX^\\top, YY^\\top\\rangle_F\\): it compares the two \\(n\\times n\\) Gram matrices, so it asks whether the two layers find the same pairs of examples similar.</p>
<p><b>Orthogonal \\(Q\\):</b> \\(\\lVert Y^\\top X Q\\rVert_F = \\lVert Y^\\top X\\rVert_F\\) and \\(\\lVert Q^\\top X^\\top X Q\\rVert_F = \\lVert X^\\top X\\rVert_F\\), so CKA is unchanged. <b>Scaling</b> \\(X \\to aX\\) multiplies numerator and denominator by \\(a^2\\). <b>Translation</b> is removed by centring. A general invertible \\(A\\) changes the Gram matrix to \\(XAA^\\top X^\\top\\), so CKA changes.</p>
<p><b>Why not all invertible maps:</b> an index invariant to them, such as mean CCA, depends only on the column spaces. When a layer has at least as many units as there are examples, its centred column space is the whole space, and any two such representations get the same score (Kornblith et al.'s theorem 1). Invariance to stretching would also ignore which directions carry the most variance, which matters to the next layer. In their sanity check, linear CKA matched corresponding layers of networks trained from different seeds 99.3% of the time; CCA-based indices managed 1.4% to 15.1%.</p>`,
    must: ["Correct formula with centring", "Proof of rotation and isotropic-scale invariance", "Not invariant to general invertible maps, with the width argument"],
    nice: ["The Gram-matrix reading", "The sanity-check result"],
    senior: ["Caveats: depends on the dataset, dominated by the top principal directions, needs many examples relative to width", "Says what 'similar layers' does and does not mean (not the same units)"],
    flags: ["Claims CKA compares units one by one", "Confuses CKA with a correlation of weights"],
    follow: ["Why is CKA fairly high between two unrelated wide layers when n is small?", "How would you use CKA to pick a layer to transfer?", "What does block structure in a ResNet's CKA map mean?"] },
  { id: "superpos", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Summarize the argument of 'Toy Models of Superposition' (Elhage et al., 2022) and what it implies for interpreting units in vision models.",
    model: `<p><b>Setup.</b> A toy model compresses \\(n\\) features into \\(m \\lt n\\) dimensions, \\(h = Wx\\), and reconstructs them with \\(x' = \\text{ReLU}(W^\\top h + b)\\). Features have different importances and a chosen sparsity (how often each is non-zero).</p>
<p><b>Finding.</b> With dense features the model keeps only the most important ones, on orthogonal directions, and drops the rest. As features become sparse, it stores more features than dimensions on non-orthogonal directions (five equally important sparse features in two dimensions form a regular pentagon) and relies on the ReLU and bias to filter out the small interference. The change between regimes is sharp, like a phase change.</p>
<p><b>Implication.</b> If real layers do this, a unit mixes several features (it is polysemantic) not because training failed but because it is efficient. Reading single units then misleads, and the right objects are directions. That motivates sparse dictionary learning: find an overcomplete set of directions in which each activation is sparse, and test each feature by intervention (9.1 covers sparse autoencoders on vision transformers).</p>
<p><b>Caveats.</b> The evidence comes from toy models, and the authors say it is unclear how far it generalizes; the features a dictionary finds may partly reflect the method.</p>`,
    must: ["More features than dimensions when features are sparse", "Polysemantic units as a consequence", "Directions, not units, as the objects of study"],
    nice: ["The dense regime keeps the most important features orthogonally", "Sparse dictionary learning as the response"],
    senior: ["Links to Bau et al.'s rotation result and to polysemantic units in feature visualization", "States the toy-model caveat"],
    flags: ["Equates superposition with overfitting", "Claims every unit is meaningless"],
    follow: ["Why does a ReLU help a model tolerate interference?", "How would you test a dictionary feature causally?", "Would you expect more or less superposition in a wider layer?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l05",
  setup() {
    drawGabors(); RF.init(); Occ.init(); AM.init(); ND.init(); CK.init();
    Course.onTheme(() => { drawGabors(); RF.render(); Occ.render(); AM.render(); ND.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
