/* Lesson 7.3 · Encoder–decoder architectures */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const keyHTML = (items) => items.map(([l, c, dash, w]) => `<span class="rs-key"><i style="border-top:${w || 2}px ${dash ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
const fmtB = v => v >= 1e9 ? (v / 1e9).toFixed(2) + " GB" : (v / 1e6).toFixed(0) + " MB";
const fmtP = v => v >= 1e6 ? (v / 1e6).toFixed(2) + " M" : (v / 1e3).toFixed(1) + " K";
const comma = n => Math.round(n).toLocaleString("en-US");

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
const mix = (a, b, t) => [0, 1, 2].map(k => Math.round(a[k] + (b[k] - a[k]) * t));

/* ================= U-Net sizes and memory ================= */
const Un = (function () {
  let pad = 0, base = 64;
  /* sizes, activation memory (every conv, pool, up-conv and concat output once, batch 1, FP32) and parameters */
  function compute(n, D) {
    const enc = []; let ok = true, why = "", mem = 0, mem0 = 0, s = n, par = 0, cin = 1;
    for (let l = 0; l < D; l++) {
      const c = base << l, a = pad ? s : s - 2, b = pad ? s : s - 4;
      if (b <= 0) return { ok: false, why: "maps shrink to nothing" };
      mem += (a * a + b * b) * c; if (l === 0) mem0 += (a * a + b * b) * c;
      if (b % 2 && ok) { ok = false; why = `level ${l + 1}: size ${b} is odd before pooling`; }
      enc.push({ s: b, c });
      par += 9 * cin * c + c + 9 * c * c + c; cin = c;
      s = Math.floor(b / 2); mem += s * s * c;
    }
    const cb = base << D, a = pad ? s : s - 2, b = pad ? s : s - 4;
    if (b <= 0) return { ok: false, why: "the bottleneck shrinks to nothing" };
    mem += (a * a + b * b) * cb; par += 9 * cin * cb + cb + 9 * cb * cb + cb; cin = cb;
    const bott = { s: b, c: cb }, dec = []; s = b;
    for (let l = D - 1; l >= 0; l--) {
      const c = base << l, u = 2 * s, a2 = pad ? u : u - 2, b2 = pad ? u : u - 4;
      if (b2 <= 0) return { ok: false, why: "the decoder maps shrink to nothing" };
      const m = u * u * c + u * u * 2 * c + (a2 * a2 + b2 * b2) * c; mem += m; if (l === 0) mem0 += m;
      if (enc[l].s < u && ok) { ok = false; why = `level ${l + 1}: skip smaller than decoder map`; }
      par += 4 * cin * c + c + 9 * 2 * c * c + c + 9 * c * c + c; cin = c;
      dec.unshift({ s: b2, c, crop: enc[l].s - u }); s = b2;
    }
    mem += s * s * 2; mem0 += s * s * 2; par += cin * 2 + 2;
    return { ok, why, enc, dec, bott, out: s, mem: mem * 4, mem0: mem0 * 4, par };
  }
  function render() {
    const n = +$("#s73UnI").value, D = +$("#s73UnD").value; $("#s73UnIOut").textContent = n; $("#s73UnDOut").textContent = D;
    const r = compute(n, D), svg = $("#s73UnSvg"); svg.innerHTML = "";
    if (!r.enc) { txt(svg, { x: 20, y: 40 }, "Impossible: " + r.why).style.fill = css("--bad"); $("#s73UnRes").innerHTML = resCells([["Status", "impossible", r.why]]); return; }
    const rowH = 240 / (D + 1), bw = l => Math.max(26, 70 - l * 8);
    const box = (x, y, l, item, col) => {
      svgEl("rect", { x: x - bw(l) / 2, y, width: bw(l), height: rowH - 14, rx: 4, fill: css(col), "fill-opacity": 0.25, stroke: css(col) }, svg);
      txt(svg, { x, y: y + (rowH - 14) / 2 - 1, "text-anchor": "middle", class: "ks-t" }, `${item.s}²`).style.fontSize = "11px";
      txt(svg, { x, y: y + (rowH - 14) / 2 + 12, "text-anchor": "middle" }, `×${item.c}`).style.fontSize = "10px";
    };
    r.enc.forEach((e, l) => {
      box(130 + l * 40, 10 + l * rowH, l, e, "--accent");
      const d = r.dec[l]; box(550 - l * 40, 10 + l * rowH, l, d, "--good");
      const y = 10 + l * rowH + (rowH - 14) / 2;
      svgEl("line", { x1: 130 + l * 40 + bw(l) / 2, y1: y, x2: 550 - l * 40 - bw(l) / 2, y2: y, stroke: css("--muted"), "stroke-dasharray": "5 4" }, svg);
      if (!pad && d.crop > 0) txt(svg, { x: 340, y: y - 4, "text-anchor": "middle" }, `crop ${d.crop / 2} px per side`).style.fontSize = "10px";
      else if (!r.ok && d.crop < 0) txt(svg, { x: 340, y: y - 4, "text-anchor": "middle" }, "skip too small").style.fill = css("--bad");
    });
    box(340, 10 + D * rowH, D, r.bott, "--hot");
    txt(svg, { x: 10, y: 22 }, `in ${n}²`);
    txt(svg, { x: 670, y: 22, "text-anchor": "end" }, `out ${r.out}²`);
    $("#s73UnRes").innerHTML = resCells([
      ["Input → output", r.ok ? `${n} → ${r.out}` : "impossible", r.ok ? (pad ? "same padding keeps the size" : `${(n - r.out) / 2} px lost per side`) : r.why],
      ["Bottleneck", `${r.bott.s}² × ${r.bott.c}`, `${D} poolings, ${2 ** D}× downsampling`],
      ["Parameters", fmtP(r.par), `${2 * (2 * D + 1) + D + 1} convolutions, 1 input channel, 2 classes`],
      ["Activation memory", fmtB(r.mem), "batch 1, FP32, every layer output once"],
      ["Full-resolution level", `${(100 * r.mem0 / r.mem).toFixed(0)}%`, "share of that memory in the top encoder and decoder level"]
    ]);
  }
  function init() {
    segInit("s73UnP", pad, v => { pad = v; render(); });
    segInit("s73UnB", 0, v => { base = v ? 32 : 64; render(); });
    ["#s73UnI", "#s73UnD"].forEach(s => $(s).addEventListener("input", render)); render();
  }
  return { init, render };
})();
/* SW-CORE-START */
/* Sliding-window toy model. No DOM: the same code runs in Node to measure the numbers in the text.
   Tile starts follow nnU-Net's rule: as few steps as allow a step of at most (1 − overlap) × tile, spread evenly, the last tile flush with the border.
   Error model: each tile's prediction is wrong near its own edges, by s_t · exp(−d / ℓ), where d is the distance to the nearest
   tile edge that lies inside the image (an edge on the image border is excluded: whole-image inference has the same error there),
   ℓ is how far the missing context reaches and s_t a fixed pseudo-random amplitude between −1 and 1 (−1 to −0.5 or 0.5 to 1). */
const SwCore = (function () {
  function starts(size, tile, overlap) {
    if (tile >= size) return [0];
    const stepMax = tile * (1 - overlap), n = Math.ceil((size - tile) / stepMax) + 1, a = (size - tile) / (n - 1), out = [];
    for (let j = 0; j < n; j++) out.push(Math.round(a * j));
    return out;
  }
  function amp(i, j) { let h = Math.imul(i * 73856093 ^ j * 19349663, 0x9E3779B1) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B) >>> 0; h ^= h >>> 13; const u = (h >>> 0) / 4294967296; return (u < 0.5 ? -1 : 1) * (0.5 + (u < 0.5 ? u : u - 0.5)); }
  /* blended error on a grid of G × G cells (cell = size / G pixels); gauss: weight each tile by a Gaussian with σ = tile / 8 */
  function simulate(size, tile, overlap, gaussW, ell, G) {
    tile = Math.min(tile, size);
    const st = starts(size, tile, overlap), c = size / G, E = new Float64Array(G * G), Wt = new Float64Array(G * G);
    const sig = tile / 8;
    st.forEach((y0, j) => st.forEach((x0, i) => {
      const s = amp(i, j), gx0 = Math.max(0, Math.floor(x0 / c)), gx1 = Math.min(G - 1, Math.floor((x0 + tile - 1e-9) / c));
      const gy0 = Math.max(0, Math.floor(y0 / c)), gy1 = Math.min(G - 1, Math.floor((y0 + tile - 1e-9) / c));
      for (let gy = gy0; gy <= gy1; gy++) {
        const py = (gy + 0.5) * c; if (py < y0 || py > y0 + tile) continue;
        const dyT = y0 > 0 ? py - y0 : Infinity, dyB = y0 + tile < size ? y0 + tile - py : Infinity;
        const wy = gaussW ? Math.exp(-0.5 * Math.pow((py - y0 - tile / 2) / sig, 2)) : 1;
        for (let gx = gx0; gx <= gx1; gx++) {
          const px = (gx + 0.5) * c; if (px < x0 || px > x0 + tile) continue;
          const dxL = x0 > 0 ? px - x0 : Infinity, dxR = x0 + tile < size ? x0 + tile - px : Infinity;
          const d = Math.min(dyT, dyB, dxL, dxR), e = isFinite(d) ? s * Math.exp(-d / ell) : 0;
          const w = wy * (gaussW ? Math.exp(-0.5 * Math.pow((px - x0 - tile / 2) / sig, 2)) : 1) + 1e-12;
          E[gy * G + gx] += w * e; Wt[gy * G + gx] += w;
        }
      }
    }));
    let sum = 0, mx = 0;
    for (let k = 0; k < G * G; k++) { E[k] /= Wt[k]; const a = Math.abs(E[k]); sum += a; if (a > mx) mx = a; }
    return { E, G, starts: st, passes: st.length * st.length, processed: st.length * st.length * tile * tile / (size * size), mean: sum / (G * G), max: mx };
  }
  return { starts, simulate };
})();
/* SW-CORE-END */

/* ================= sliding-window planner ================= */
const Sw = (function () {
  const TILES = [128, 256, 512, 1024], OVS = [0, 0.25, 0.5, 0.75], GRID = 240;
  let ti = 2, oi = 2, gw = 1;
  function render() {
    const size = +$("#s73SwS").value, ell = +$("#s73SwL").value, tile = Math.min(TILES[ti], size);
    $("#s73SwSOut").textContent = comma(size); $("#s73SwLOut").textContent = ell;
    const r = SwCore.simulate(size, tile, OVS[oi], gw, ell, GRID);
    /* error map: background colour = no error, accent = positive, hot = negative, full colour at 0.5 of the edge error */
    const cv = $("#s73SwMap"), ctx = cv.getContext("2d"), G = r.G, img = ctx.createImageData(G, G);
    const bg = rgbOf("--sunk"), pos = rgbOf("--accent"), neg = rgbOf("--hot");
    for (let k = 0; k < G * G; k++) { const e = r.E[k], col = mix(bg, e >= 0 ? pos : neg, Math.min(1, Math.abs(e) / 0.5)); img.data.set([col[0], col[1], col[2], 255], 4 * k); }
    cv.width = G; cv.height = G; ctx.putImageData(img, 0, 0);
    /* profile along the middle row */
    const svg = $("#s73SwSvg"); svg.innerHTML = "";
    const x0 = 44, x1 = 520, y0 = 26, y1 = 176, Y = v => (y0 + y1) / 2 - Math.max(-1, Math.min(1, v)) * (y1 - y0) / 2, X = g => x0 + (g + 0.5) / G * (x1 - x0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "error along the middle row, in units of one tile's edge error");
    [-1, -0.5, 0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v ? 0.5 : 1 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, String(v)); });
    r.starts.forEach(s0 => [s0, s0 + tile].forEach(e => { if (e > 0 && e < size) svgEl("line", { x1: x0 + e / size * (x1 - x0), y1: y0, x2: x0 + e / size * (x1 - x0), y2: y1, stroke: css("--muted"), "stroke-dasharray": "2 3", "stroke-width": 0.8 }, svg); }));
    const row = Math.floor(G / 2); let d = "";
    for (let g = 0; g < G; g++) d += (g ? "L" : "M") + X(g).toFixed(1) + " " + Y(r.E[row * G + g]).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 1.8, "stroke-linejoin": "round" }, svg);
    txt(svg, { x: x1, y: y1 + 16, "text-anchor": "end", class: "rs-n" }, `0 to ${comma(size)} px; dotted lines: tile edges`);
    const nAx = r.starts.length;
    $("#s73SwRes").innerHTML = resCells([
      ["Passes", comma(r.passes), `${nAx} × ${nAx} tiles of ${tile} px, starts ${r.starts.slice(0, 3).join(", ")}${nAx > 3 ? ", …" : ""}`],
      ["Pixels processed", `${r.processed.toFixed(2)}×`, "the image's pixels, counted once per tile that covers them"],
      ["Worst seam error", r.max.toFixed(3), "1 = a tile's own error at its edge"],
      ["Mean error", r.mean.toFixed(4), "over the whole image"]
    ]);
  }
  function init() {
    segInit("s73SwT", ti, v => { ti = v; render(); });
    segInit("s73SwO", oi, v => { oi = v; render(); });
    segInit("s73SwW", gw, v => { gw = v; render(); });
    ["#s73SwS", "#s73SwL"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= what each loss says about a prediction ================= */
const Ls = (function () {
  const NAMES = ["Cross-entropy", "Weighted CE", "Focal (γ = 2)", "Soft Dice", "Tversky (0.3, 0.7)"], COLS = ["--muted", "--hot", "--accent", "--good", "--ink"];
  const TA = 0.3, TB = 0.7;
  /* per-pixel averages: a share f of pixels is foreground with probability p, the rest background with probability q */
  function vals(f, p, q) {
    const ce = -(f * Math.log(p) + (1 - f) * Math.log(1 - q));
    const wce = -(0.5 * Math.log(p) + 0.5 * Math.log(1 - q));
    const fo = -(f * (1 - p) ** 2 * Math.log(p) + (1 - f) * q * q * Math.log(1 - q));
    const I = f * p, P = f * p + (1 - f) * q, G = f, dice = 1 - 2 * I / (P + G);
    const FP = (1 - f) * q, FN = f * (1 - p), tv = 1 - I / (I + TA * FP + TB * FN);
    return [ce, wce, fo, dice, tv, { I, P, G, FP, FN }];
  }
  /* share of the total gradient magnitude (with respect to the probabilities) that comes from foreground pixels */
  function shares(f, p, q, v) {
    const ce = (f / p) / (f / p + (1 - f) / (1 - q));
    const wce = (0.5 / p) / (0.5 / p + 0.5 / (1 - q));
    const gf = Math.abs(2 * (1 - p) * Math.log(p) - (1 - p) ** 2 / p), gb = Math.abs(-2 * q * Math.log(1 - q) + q * q / (1 - q));
    const fo = f * gf / (f * gf + (1 - f) * gb);
    const { I, P, G, FP, FN } = v[5], df = f * 2 * (P + G - I), db = (1 - f) * 2 * I;
    const Dn = I + TA * FP + TB * FN, tf = f * (Dn - I * (1 - TB)), tb = (1 - f) * I * TA;
    return [ce, wce, fo, df / (df + db), tf / (tf + tb)];
  }
  function render() {
    const f = 0.001 * Math.pow(500, +$("#s73LsF").value / 100), p = +$("#s73LsP").value, q = +$("#s73LsQ").value;
    $("#s73LsFOut").textContent = f < 0.01 ? (100 * f).toFixed(2) + "%" : (100 * f).toFixed(1) + "%";
    $("#s73LsPOut").textContent = p.toFixed(2); $("#s73LsQOut").textContent = q.toFixed(3);
    const v = vals(f, p, q), v0 = vals(f, 0.5, 0.5), sh = shares(f, p, q, v);
    const norm = [0, 1, 2, 3, 4].map(i => v[i] / v0[i]);
    const svg = $("#s73LsSvg"); svg.innerHTML = "";
    const panel = (x0, title, arr, fmt, maxv) => {
      txt(svg, { x: x0, y: 16, class: "ks-t" }, title);
      arr.forEach((a, i) => {
        const y = 30 + i * 46, w = 200 * Math.min(a, maxv) / maxv;
        txt(svg, { x: x0, y: y + 12 }, NAMES[i]);
        svgEl("rect", { x: x0, y: y + 18, width: 200, height: 16, fill: "none", stroke: css("--line") }, svg);
        svgEl("rect", { x: x0, y: y + 18, width: Math.max(0.5, w), height: 16, fill: css(COLS[i]), "fill-opacity": 0.85 }, svg);
        txt(svg, { x: x0 + 206, y: y + 31 }, fmt(a));
      });
    };
    panel(10, "Loss ÷ loss of guessing (p = q = 0.5)", norm, a => a.toFixed(2), 1.2);
    svgEl("line", { x1: 10 + 200 / 1.2, y1: 26, x2: 10 + 200 / 1.2, y2: 266, stroke: css("--ink"), "stroke-dasharray": "3 3" }, svg);
    panel(360, "Share of gradient from foreground", sh, a => (100 * a).toFixed(0) + "%", 1);
    const { I, P, G } = v[5], dscore = 2 * I / (P + G);
    $("#s73LsRes").innerHTML = resCells([
      ["Foreground pixels", comma(1e5 * f), `of 100,000; ${p >= 0.5 ? "found" : "missed"} at threshold 0.5`],
      ["Cross-entropy", v[0].toFixed(4), `${(100 * norm[0]).toFixed(0)}% of the guessing loss`],
      ["Soft Dice score", dscore.toFixed(3), `loss ${v[3].toFixed(3)}; Tversky loss ${v[4].toFixed(3)}`],
      ["False-positive mass", comma(1e5 * (1 - f) * q), "background probability summed: expected false positives"]
    ]);
  }
  function init() { ["#s73LsF", "#s73LsP", "#s73LsQ"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();
/* LAB-CORE-START */
/* Tiny segmentation network for the live lab. No DOM in this block: the same code runs in Node for the 5-seed measurements. */
const LabCore = (function () {
  const W = 32, N = W * W, C1 = 4, C2 = 4, BS = 4, STEPS = 200, EVAL = 15, NTE = 16, LR = 0.02, EPS = 1, DIL = 2, NOISE = 0.3;
  const METHODS = [
    { key: "ce", name: "Cross-entropy", ce: 1, wfg: 1, dice: 0 },
    { key: "wce", name: "Weighted CE (foreground × 99)", ce: 1, wfg: 99, dice: 0 },
    { key: "dice", name: "Soft Dice", ce: 0, wfg: 1, dice: 1 },
    { key: "dce", name: "Dice + CE", ce: 1, wfg: 1, dice: 1 }
  ];
  const sig = (x) => 1 / (1 + Math.exp(-x));
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

  /* One 32 × 32 image: a small bright disc (the target, radius 1.5 to 2.1 px), two bright line segments
     and one large bright blob of the same brightness (distractors), on a noisy, slowly varying background.
     The label is the disc only, so a pixel's brightness alone cannot tell target from distractor: the net has to see shape. */
  function makeImage(seed) {
    const u = rngU(seed), g = gauss(rngU(seed * 13 + 7));
    const x = new Float64Array(N), y = new Uint8Array(N);
    const gx = (u() - 0.5) * 0.6, gy = (u() - 0.5) * 0.6, amp = 0.85 + 0.3 * u();
    for (let i = 0; i < N; i++) { const px = i % W, py = (i / W) | 0; x[i] = gx * (px / W - 0.5) + gy * (py / W - 0.5); }
    const occ = [];
    const free = (cx, cy, r) => occ.every(o => Math.hypot(o[0] - cx, o[1] - cy) > o[2] + r + 2);
    const paint = (f) => { for (let i = 0; i < N; i++) { const v = f(i % W, (i / W) | 0); if (v > 0) x[i] += amp * v; } };
    let cx, cy, r;
    // big blob
    r = 4 + 2 * u(); do { cx = r + 1 + u() * (W - 2 * r - 2); cy = r + 1 + u() * (W - 2 * r - 2); } while (!free(cx, cy, r));
    occ.push([cx, cy, r]); { const a = cx, b = cy, rr = r; paint((px, py) => Math.hypot(px - a, py - b) <= rr ? 1 : 0); }
    // two lines
    for (let k = 0; k < 2; k++) {
      const L = 7 + 4 * u(), th = u() * Math.PI; let ok = false, t = 0;
      while (!ok && t++ < 200) { cx = L / 2 + 1 + u() * (W - L - 2); cy = L / 2 + 1 + u() * (W - L - 2); ok = free(cx, cy, L / 2); }
      occ.push([cx, cy, L / 2]);
      const a = cx, b = cy, dx = Math.cos(th), dy = Math.sin(th);
      paint((px, py) => { const rx = px - a, ry = py - b, s = rx * dx + ry * dy, d = Math.abs(-rx * dy + ry * dx); return Math.abs(s) <= L / 2 && d <= 0.6 ? 1 : 0; });
    }
    // target disc
    r = 1.5 + 0.6 * u(); let t = 0; do { cx = r + 1 + u() * (W - 2 * r - 2); cy = r + 1 + u() * (W - 2 * r - 2); } while (!free(cx, cy, r) && t++ < 500);
    { const a = cx, b = cy, rr = r; for (let i = 0; i < N; i++) { const px = i % W, py = (i / W) | 0; if (Math.hypot(px - a, py - b) <= rr) { x[i] += amp; y[i] = 1; } } }
    let nfg = 0;
    for (let i = 0; i < N; i++) { x[i] += NOISE * g(); nfg += y[i]; }
    return { x, y, nfg };
  }

  /* weights: conv 3×3 (1 → C1), ReLU, conv 3×3 (C1 → C2), ReLU, conv 1×1 (C2 → 1) */
  const SHAPES = { wa: 9 * C1, ba: C1, wb: 9 * C1 * C2, bb: C2, wc: C2, bc: 1 };
  const KEYS = Object.keys(SHAPES);
  function initNet(seed) {
    const g = gauss(rngU(seed * 31 + 11)), net = {};
    KEYS.forEach(k => net[k] = new Float64Array(SHAPES[k]));
    for (let i = 0; i < net.wa.length; i++) net.wa[i] = g() * Math.sqrt(2 / 9);
    for (let i = 0; i < net.wb.length; i++) net.wb[i] = g() * Math.sqrt(2 / (9 * C1));
    for (let i = 0; i < net.wc.length; i++) net.wc[i] = g() * Math.sqrt(1 / C2);
    return net;
  }
  const clone = (net) => { const o = {}; KEYS.forEach(k => o[k] = Float64Array.from(net[k])); return o; };

  /* 3 × 3 convolution with zero padding; inp has ci channels, out co channels */
  function conv3(inp, ci, w, b, co, out, dil) {
    for (let o = 0; o < co; o++) {
      const ob = o * N; for (let i = 0; i < N; i++) out[ob + i] = b[o];
      for (let c = 0; c < ci; c++) {
        const ib = c * N, wb = (o * ci + c) * 9;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
          const wv = w[wb + ky * 3 + kx], dy = (ky - 1) * dil, dx = (kx - 1) * dil;
          const y0 = Math.max(0, -dy), y1 = Math.min(W, W - dy), x0 = Math.max(0, -dx), x1 = Math.min(W, W - dx);
          for (let yy = y0; yy < y1; yy++) { const orow = ob + yy * W, irow = ib + (yy + dy) * W + dx; for (let xx = x0; xx < x1; xx++) out[orow + xx] += wv * inp[irow + xx]; }
        }
      }
    }
  }
  /* gradients of the same convolution: dw, db and (if din) the gradient for the input */
  function conv3b(inp, ci, w, co, dout, dw, db, din, dil) {
    if (din) din.fill(0);
    for (let o = 0; o < co; o++) {
      const ob = o * N; let s = 0; for (let i = 0; i < N; i++) s += dout[ob + i]; db[o] += s;
      for (let c = 0; c < ci; c++) {
        const ib = c * N, wb = (o * ci + c) * 9;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) {
          const dy = (ky - 1) * dil, dx = (kx - 1) * dil, wv = w[wb + ky * 3 + kx];
          const y0 = Math.max(0, -dy), y1 = Math.min(W, W - dy), x0 = Math.max(0, -dx), x1 = Math.min(W, W - dx);
          let acc = 0;
          for (let yy = y0; yy < y1; yy++) {
            const orow = ob + yy * W, irow = ib + (yy + dy) * W + dx;
            if (din) for (let xx = x0; xx < x1; xx++) { const d = dout[orow + xx]; acc += d * inp[irow + xx]; din[irow + xx] += wv * d; }
            else for (let xx = x0; xx < x1; xx++) acc += dout[orow + xx] * inp[irow + xx];
          }
          dw[wb + ky * 3 + kx] += acc;
        }
      }
    }
  }
  function forward(net, x, buf) {
    conv3(x, 1, net.wa, net.ba, C1, buf.a, 1); for (let i = 0; i < C1 * N; i++) if (buf.a[i] < 0) buf.a[i] = 0;
    conv3(buf.a, C1, net.wb, net.bb, C2, buf.b, DIL); for (let i = 0; i < C2 * N; i++) if (buf.b[i] < 0) buf.b[i] = 0;
    const z = buf.z;
    for (let i = 0; i < N; i++) { let s = net.bc[0]; for (let c = 0; c < C2; c++) s += net.wc[c] * buf.b[c * N + i]; z[i] = s; }
    return z;
  }
  const newBuf = () => ({ a: new Float64Array(C1 * N), b: new Float64Array(C2 * N), z: new Float64Array(N), da: new Float64Array(C1 * N), db: new Float64Array(C2 * N) });
  function predict(net, x, buf) { const z = forward(net, x, buf || newBuf()), p = new Float64Array(N); for (let i = 0; i < N; i++) p[i] = sig(z[i]); return p; }

  /* one Adam step on a batch; returns the loss */
  function step(r, batch) {
    const M = r.M, net = r.net, G = r.g; KEYS.forEach(k => G[k].fill(0));
    const B = batch.length, zs = [], ps = [];
    const bufs = r.bufs;
    for (let n = 0; n < B; n++) { const z = Float64Array.from(forward(net, batch[n].x, bufs[n])); zs.push(z); const p = new Float64Array(N); for (let i = 0; i < N; i++) p[i] = sig(z[i]); ps.push(p); }
    // loss terms over the whole batch
    let I = 0, P = 0, Gs = 0, wsum = 0, L = 0;
    for (let n = 0; n < B; n++) { const p = ps[n], y = batch[n].y; for (let i = 0; i < N; i++) { I += p[i] * y[i]; P += p[i]; Gs += y[i]; wsum += y[i] ? M.wfg : 1; } }
    const den = P + Gs + EPS, num = 2 * I + EPS;
    if (M.dice) L += 1 - num / den;
    for (let n = 0; n < B; n++) {
      const p = ps[n], z = zs[n], y = batch[n].y, dz = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        let d = 0;
        if (M.ce) { const w = y[i] ? M.wfg : 1; d += w * (p[i] - y[i]) / wsum; L += w * (y[i] ? Math.log1p(Math.exp(-z[i])) : Math.log1p(Math.exp(z[i]))) / wsum; }
        if (M.dice) d += -(2 * y[i] * den - num) / (den * den) * p[i] * (1 - p[i]);
        dz[i] = d;
      }
      // backprop through the 1×1 layer, the ReLUs and the two convolutions
      const bf = bufs[n];
      const db2 = bf.db;
      for (let c = 0; c < C2; c++) { let s = 0; const o = c * N; for (let i = 0; i < N; i++) { s += dz[i] * bf.b[o + i]; db2[o + i] = bf.b[o + i] > 0 ? dz[i] * net.wc[c] : 0; } G.wc[c] += s; }
      let sb = 0; for (let i = 0; i < N; i++) sb += dz[i]; G.bc[0] += sb;
      conv3b(bf.a, C1, net.wb, C2, db2, G.wb, G.bb, bf.da, DIL);
      for (let i = 0; i < C1 * N; i++) if (bf.a[i] <= 0) bf.da[i] = 0;
      conv3b(batch[n].x, 1, net.wa, C1, bf.da, G.wa, G.ba, null, 1);
    }
    r.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, r.t), c2 = 1 - Math.pow(b2, r.t);
    KEYS.forEach(k => { const w = net[k], g = G[k], m = r.m[k], v = r.v[k]; for (let i = 0; i < w.length; i++) { m[i] = b1 * m[i] + (1 - b1) * g[i]; v[i] = b2 * v[i] + (1 - b2) * g[i] * g[i]; w[i] -= LR * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); } });
    return L;
  }

  /* test metrics at threshold 0.5, pooled over all test pixels, plus calibration */
  function evaluate(net, te) {
    let tp = 0, fp = 0, fn = 0, nll = 0, P = 0, G = 0;
    const NB = 10, bc = new Float64Array(NB), bp = new Float64Array(NB), by = new Float64Array(NB);
    const NH = 200, hp = new Float64Array(NH), hn = new Float64Array(NH);
    const buf = newBuf();
    for (const d of te) {
      const p = predict(net, d.x, buf);
      for (let i = 0; i < N; i++) {
        const q = Math.min(1 - 1e-7, Math.max(1e-7, p[i])), y = d.y[i];
        if (q >= 0.5) { if (y) tp++; else fp++; } else if (y) fn++;
        nll -= y ? Math.log(q) : Math.log(1 - q);
        P += p[i]; G += y;
        const b = Math.min(NB - 1, Math.floor(p[i] * NB)); bc[b]++; bp[b] += p[i]; by[b] += y;
        const h = Math.min(NH - 1, Math.floor(p[i] * NH)); if (y) hp[h]++; else hn[h]++;
      }
    }
    const tot = te.length * N;
    let ece = 0; for (let b = 0; b < NB; b++) if (bc[b]) ece += Math.abs(bp[b] - by[b]) / tot;
    // calibration on the flagged pixels (p ≥ 0.1): bins 1 to 9 only, weighted by their pixel counts
    let eceF = 0, nF = 0; for (let b = 1; b < NB; b++) nF += bc[b];
    for (let b = 1; b < NB; b++) if (bc[b]) eceF += Math.abs(bp[b] - by[b]) / nF;
    let mid = 0; for (let h = 0; h < NH; h++) if (h >= 10 && h < 190) mid += hp[h] + hn[h];
    // best-threshold Dice (ranking quality; the threshold is chosen on the test images themselves, in steps of 0.005)
    let best = 0, ctp = 0, cfp = 0, bestT = 0.5;
    for (let h = NH - 1; h >= 0; h--) { ctp += hp[h]; cfp += hn[h]; const dsc = 2 * ctp / Math.max(1, 2 * ctp + cfp + (G - ctp)); if (dsc > best) { best = dsc; bestT = h / NH; } }
    return { eceF, nF, mid: mid / tot, dice: 2 * tp / Math.max(1, 2 * tp + fp + fn), rec: tp / Math.max(1, tp + fn), prec: tp / Math.max(1, tp + fp), nll: nll / tot, ece, mass: P / G, bestDice: best, bestT, rel: { bc: Array.from(bc), bp: Array.from(bp), by: Array.from(by) } };
  }

  function session(seed) {
    const te = []; for (let i = 0; i < NTE; i++) te.push(makeImage(seed * 100000 + 50000 + i));
    const net0 = initNet(seed);
    const runs = METHODS.map(M => {
      const r = { M, net: clone(net0), g: {}, m: {}, v: {}, t: 0, bufs: [], hist: [] };
      KEYS.forEach(k => { r.g[k] = new Float64Array(SHAPES[k]); r.m[k] = new Float64Array(SHAPES[k]); r.v[k] = new Float64Array(SHAPES[k]); });
      for (let n = 0; n < BS; n++) r.bufs.push(newBuf());
      r.hist.push([0, evaluate(r.net, te)]);
      return r;
    });
    let s = 0;
    function advance() {
      if (s >= STEPS) return false;
      const batch = []; for (let n = 0; n < BS; n++) batch.push(makeImage(seed * 100000 + s * BS + n + 1));
      s++;
      for (const r of runs) { r.lastL = step(r, batch); if (s % EVAL === 0) r.hist.push([s, evaluate(r.net, te)]); }
      return s < STEPS;
    }
    return { te, runs, advance, steps: () => s };
  }
  return { W, N, STEPS, EVAL, METHODS, session, predict, makeImage, sig };
})();
/* LAB-CORE-END */

/* ================= live lab: four losses on a 1% foreground ================= */
const Lab = (function () {
  const COLS = ["--muted", "--hot", "--good", "--accent"], DASH = [true, false, false, false], SHORT = ["CE", "Weighted CE", "Soft Dice", "Dice + CE"];
  let seed = 1, mapI = 2, diceMode = 0, S = null, raf = 0, running = false, lastDraw = 0;
  function reset() { stop(); S = LabCore.session(seed); render(); }
  function frame() {
    const t0 = performance.now();
    do { if (!S.advance()) break; } while (performance.now() - t0 < 30); /* train in chunks of about 30 ms, so the page stays responsive */
    if (t0 - lastDraw > 150 || S.steps() >= LabCore.STEPS) { render(); lastDraw = performance.now(); } /* redraw a few times per second */
    if (S.steps() < LabCore.STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#s73LabRun").textContent = "Train again"; }
  }
  function run() { if (S.steps() >= LabCore.STEPS) reset(); running = true; $("#s73LabRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#s73LabRun"); if (b) b.textContent = "Train"; }
  function chart(svg, get, title, hi, ticks, fmt) {
    svg.innerHTML = "";
    const x0 = 40, x1 = 345, y0 = 24, y1 = 196, line = css("--line"), T = LabCore.STEPS;
    const X = (v) => x0 + v / T * (x1 - x0), Y = (v) => y1 - Math.max(0, Math.min(hi, v)) / hi * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, title);
    ticks.forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, fmt(v)); });
    [0, 50, 100, 150, 200].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "training steps");
    S.runs.forEach((r, i) => {
      let d = "", pen = false;
      r.hist.forEach(h => { const v = get(h[1]); if (v == null || !isFinite(v)) { pen = false; return; } d += (pen ? "L" : "M") + X(h[0]).toFixed(1) + " " + Y(v).toFixed(1); pen = true; });
      if (!d) return;
      const a = { d, fill: "none", stroke: css(COLS[i]), "stroke-width": i === 3 ? 2.6 : 1.8, "stroke-linejoin": "round" }; if (DASH[i]) a["stroke-dasharray"] = "5 3";
      svgEl("path", a, svg);
    });
  }
  function paint(cv, vals, from, to, lo, hi, label) {
    const ctx = cv.getContext("2d"), W = LabCore.W, k = cv.width / W, a = rgbOf(from), b = rgbOf(to), img = ctx.createImageData(cv.width, cv.height);
    for (let i = 0; i < W * W; i++) {
      const col = mix(a, b, Math.max(0, Math.min(1, (vals[i] - lo) / (hi - lo)))), gx = i % W, gy = Math.floor(i / W);
      for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) img.data.set([col[0], col[1], col[2], 255], ((gy * k + yy) * cv.width + gx * k + xx) * 4);
    }
    ctx.putImageData(img, 0, 0);
    /* outline of the ground-truth target */
    ctx.strokeStyle = css("--hot"); ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < W * W; i++) {
      if (!label[i]) continue; const x = i % W, y = Math.floor(i / W);
      if (y === 0 || !label[i - W]) { ctx.moveTo(x * k, y * k); ctx.lineTo((x + 1) * k, y * k); }
      if (y === W - 1 || !label[i + W]) { ctx.moveTo(x * k, (y + 1) * k); ctx.lineTo((x + 1) * k, (y + 1) * k); }
      if (x === 0 || !label[i - 1]) { ctx.moveTo(x * k, y * k); ctx.lineTo(x * k, (y + 1) * k); }
      if (x === W - 1 || !label[i + 1]) { ctx.moveTo((x + 1) * k, y * k); ctx.lineTo((x + 1) * k, (y + 1) * k); }
    }
    ctx.stroke();
  }
  function drawRel(r) {
    const svg = $("#s73LabRel"); svg.innerHTML = "";
    const x0 = 60, x1 = 250, y0 = 24, y1 = 196, X = v => x0 + v * (x1 - x0), Y = v => y1 - v * (y1 - y0), line = css("--line");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, `reliability: ${SHORT[mapI]}, pixels with p ≥ 0.1`);
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v); });
    svgEl("line", { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), stroke: css("--muted"), "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: x1, y: y1 + 27, "text-anchor": "end", class: "rs-n" }, "mean predicted p in the bin");
    [["share of", 90], ["the bin's", 104], ["pixels that", 118], ["are target", 132]].forEach(([t, y]) => txt(svg, { x: x1 + 12, y, class: "rs-n" }, t));
    const e = r.hist[r.hist.length - 1][1].rel; let any = false;
    for (let b = 1; b < 10; b++) {
      const n = e.bc[b]; if (!n) continue; any = true;
      const mp = e.bp[b] / n, fr = e.by[b] / n;
      svgEl("line", { x1: X(mp), y1: Y(mp), x2: X(mp), y2: Y(fr), stroke: css("--hot"), "stroke-width": 1.2 }, svg);
      svgEl("circle", { cx: X(mp), cy: Y(fr), r: Math.min(8, 2.5 + Math.sqrt(n) / 3), fill: css(COLS[mapI]), "fill-opacity": 0.8, stroke: css("--ink"), "stroke-width": 0.6 }, svg);
    }
    if (!any) txt(svg, { x: x0 + 8, y: y0 + 16, class: "rs-n" }, "no pixel has p ≥ 0.1 yet");
  }
  function render() {
    const valid = h => h.nF >= 20 ? h.eceF : null;
    chart($("#s73LabDice"), h => diceMode ? h.bestDice : h.dice, diceMode ? "test Dice at the best threshold" : "test Dice at threshold 0.5", 1, [0, 0.2, 0.4, 0.6, 0.8, 1], v => v.toFixed(1));
    chart($("#s73LabRec"), h => h.rec, "test recall at threshold 0.5", 1, [0, 0.2, 0.4, 0.6, 0.8, 1], v => v.toFixed(1));
    chart($("#s73LabCal"), valid, "calibration error, pixels with p ≥ 0.1", 0.6, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6], v => v.toFixed(1));
    $("#s73LabKey").innerHTML = keyHTML(S.runs.map((r, i) => [r.M.name, css(COLS[i]), DASH[i], i === 3 ? 3 : 2]));
    const r = S.runs[mapI], d = S.te[0], p = LabCore.predict(r.net, d.x);
    paint($("#s73LabImg"), d.x, "--sunk", "--ink", -0.6, 1.6, d.y);
    paint($("#s73LabMap"), p, "--sunk", "--accent", 0, 1, d.y);
    $("#s73LabMapCap").textContent = `${SHORT[mapI]}: foreground probability on test image 1` + (S.steps() ? "" : " (before training)");
    drawRel(r);
    const done = S.steps() >= LabCore.STEPS;
    $("#s73LabRes").innerHTML = resCells(S.runs.map((q, i) => {
      const e = q.hist[q.hist.length - 1][1];
      return [`${SHORT[i]} · Dice at 0.5`, e.dice.toFixed(2),
        `recall ${e.rec.toFixed(2)} · precision ${e.prec.toFixed(2)} · best Dice ${e.bestDice.toFixed(2)} at t = ${e.bestT.toFixed(2)} · Σp/Σg ${e.mass.toFixed(2)} · NLL ${e.nll.toFixed(3)} · unsure pixels ${(100 * e.mid).toFixed(1)}%`];
    }));
    $("#s73LabStep").textContent = done ? `done: ${LabCore.STEPS} steps` : `step ${S.steps()} of ${LabCore.STEPS}`;
  }
  function init() {
    segInit("s73LabM", mapI, v => { mapI = v; render(); });
    segInit("s73LabT", diceMode, v => { diceMode = v; render(); });
    $("#s73LabRun").addEventListener("click", () => { if (!running) run(); });
    $("#s73LabSeed").addEventListener("click", () => { seed++; $("#s73LabSeedOut").textContent = seed; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why a decoder?", "The encoder halves resolution 4–5 times: deep features know what, not exactly where. A decoder rebuilds resolution in learned ×2 steps, fed with encoder detail (positions in SegNet, full feature maps in U-Net)."],
  ["SegNet's pooling indices", "2 bits per 2 × 2 window per channel: 64× less than the window's FP32 features. Inference memory 1,052 MB vs 1,806 (FCN). Its own ablation: best accuracy when encoder maps are kept in full."],
  ["U-Net in numbers", "Two 3 × 3 convs per level, channels 64 → 1,024, 2 × 2 up-convs, skips concatenated. 23 conv layers, 31.0 M parameters (1 input channel, 2 classes)."],
  ["Valid convolutions", "Each conv −2 px: 572 → 388, 92 px lost per side, skips center-cropped. Valid inputs 16b + 124 (188, 204, …). Overlap-tile: input windows overlap by 184, outputs abut, borders mirrored."],
  ["Border weight map", "w = w_c + w₀ exp(−(d₁ + d₂)² / 2σ²), w₀ = 10, σ ≈ 5 px. Pixel in a 2 px gap: +9.2; 10 px gap: +1.4. Makes merging touching cells expensive."],
  ["U-Net's data recipe", "30 EM images of 512²; elastic warps (3 × 3 grid, displacement σ = 10 px, bicubic); batch 1, momentum 0.99; He init √(2/N). Cell tracking: 92% vs 83% and 77.5% vs 46% IoU."],
  ["3D U-Net and V-Net", "3D U-Net: sparse slice labels, unlabeled voxels weight 0, BN; 132 × 132 × 116 → 44 × 44 × 28. V-Net: residual stages, strided convs, Dice loss: 0.869 vs 0.739 Dice with a logistic loss."],
  ["nnU-Net", "Fixed: U-Net template, Dice + CE, SGD 0.99, 1,000 × 250 iterations. Rules from the fingerprint: spacing, normalization, patch, batch, depth. Cross-validation: 2D / 3D / cascade, ensemble, post-processing."],
  ["Sliding windows", "Tiles per axis ⌈(n − k)/(s k)⌉ + 1, last tile flush. nnU-Net: s = 0.5, Gaussian weights σ = k/8 (edge weight e⁻⁸ ≈ 0.0003), mirroring. Half overlap ≈ 4× passes in 2D, 8× in 3D."],
  ["Weighted cross-entropy", "Optimum moves from π to wπ / (wπ + 1 − π): a logit shift of log w. w = 99, π = 0.1 → 0.92. Higher recall, over-segmentation, uncalibrated."],
  ["Soft Dice gradient", "Foreground −2(S − I)/S², background +2I/S², S = Σp + Σg: scale 1/S, set by the object. Best response: p = 1 if π > Dice/2, else 0, so outputs are near-binary and overconfident. Add CE."],
  ["Tversky and Lovász", "T = TP / (TP + α FP + β FN): 0.5/0.5 = Dice, 1/1 = Jaccard; β > α favors recall. Lovász-softmax: sort errors, weight each by the marginal Jaccard loss; tight convex closure of a submodular loss."]
];

/* ================= questions ================= */
const QS = [
  { id: "skip", type: "single", diff: 1,
    stem: "<p>What do U-Net's skip connections carry from the encoder to the decoder?</p>",
    options: [
      ["Class scores from earlier layers, added to the upsampled scores", "That is FCN's skip fusion (lesson 7.2): one score per class, far less information than a feature map."],
      ["The positions of the max-pooling winners", "That is SegNet: 2 bits per pooling window, positions without content."],
      ["The full encoder feature map of each level, concatenated with the upsampled decoder features", "Correct. The decoder's convolutions then learn how to combine the encoder's detail with the deep features' meaning."],
      ["The encoder's feature map added element-wise, as in a residual block", "U-Net concatenates; addition (FPN, ResNet) forces both sources into the same channels."]
    ], correct: [2],
    explain: "<p>Deep features know what, shallow features know where. U-Net puts both side by side at every scale.</p>" },
  { id: "valid", type: "numeric", diff: 2,
    stem: "<p>The original U-Net uses two unpadded 3 × 3 convolutions per level and four 2 × 2 poolings. What output size does a 572 × 572 input produce (one side, in pixels)?</p>",
    answer: 388, tol: 0.1, unit: "px",
    mistakes: { 572: "Valid convolutions shrink every map by 2 pixels; only same padding keeps the size.", 392: "That is the size after the last up-convolution; the two convolutions after it remove 4 more pixels." },
    explain: "<p>572 → 568 → 284 → 280 → 140 → 136 → 68 → 64 → 32 → 28 at the bottleneck, then 52 → 100 → 196 → 388. In general, input 16b + 124 gives output 16b − 60: always 184 pixels less.</p>" },
  { id: "segnet", type: "single", diff: 2,
    stem: "<p>Which statement about SegNet's unpooling with stored indices is supported by the SegNet paper itself?</p>",
    options: [
      ["It is more accurate than any decoder that keeps encoder feature maps", "Its own ablation found the best accuracy when encoder feature maps were stored in full (50.1 against 47.7 mIoU, at 64 times the storage)."],
      ["It needs much less memory: at inference 1,052 MB against 1,806 MB for FCN, at similar accuracy in the small-model ablation", "Correct. SegNet-Basic (47.7) matched FCN-Basic (47.3) while FCN-Basic stored 11 times more. Memory, not accuracy, is its advantage."],
      ["It is the fastest of the compared networks", "In the same table SegNet's forward pass took 422 ms against 110 ms for DeepLab-LargeFOV."],
      ["It needs no convolutions in the decoder", "Unpooling makes a sparse map; trainable convolutions densify it."]
    ], correct: [1],
    explain: "<p>Indices carry positions, not appearance. They are a cheap partial substitute for the features.</p>" },
  { id: "nnu", type: "multi", diff: 2,
    stem: "<p>In nnU-Net, which of these are set by fixed rules from the dataset fingerprint? Select all that apply.</p>",
    options: [
      ["The target voxel spacing (median, or the 10th percentile along a much coarser axis)", "Correct: a rule-based parameter."],
      ["The patch size and batch size, from the estimated GPU memory", "Correct: shrink the patch until the estimate fits; batch at least 2."],
      ["The loss function", "Fixed for every dataset: Dice plus cross-entropy with deep supervision."],
      ["Whether to use the 2D, 3D full-resolution or cascade configuration", "Empirical: chosen by five-fold cross-validation (the cascade is only trained when the 12.5% rule triggers it)."],
      ["The intensity normalization (CT: clip and normalize with foreground statistics; MRI: per-image z-score)", "Correct: decided by the modality in the fingerprint."]
    ], correct: [0, 1, 4],
    explain: "<p>Fixed parameters do not depend on the data, rule-based ones are computed from the fingerprint, empirical ones are chosen by cross-validation.</p>" },
  { id: "dice", type: "numeric", diff: 2,
    stem: "<p>Ground truth has 100 foreground pixels. The model gives p = 0.8 to each of them and p = 0.01 to each of 10,000 background pixels. What is the soft Dice score 2Σpg / (Σp + Σg)? Three decimals.</p>",
    answer: 0.571, tol: 0.003, unit: "",
    mistakes: { 0.889: "Include the background probabilities in Σp: 10,000 × 0.01 adds 100.", 0.8: "Dice is not the mean foreground probability.", 0.4: "That is the soft Jaccard index, I / (P + G − I)." },
    explain: "<p>Σpg = 80; Σp = 80 + 100 = 180; Σg = 100; Dice = 160 / 280 = 0.571. Small probabilities over many background pixels add up to as much mass as the object.</p>" },
  { id: "wce", type: "numeric", diff: 3,
    stem: "<p>A pixel type is foreground 5% of the time. The network is trained with weighted cross-entropy, foreground weight w = 99, background weight 1, and reaches the loss's optimum. What probability does it output for such pixels? Two decimals.</p>",
    answer: 0.84, tol: 0.01, unit: "",
    mistakes: { 0.05: "That is the optimum of unweighted cross-entropy. Weighting moves it.", 4.95: "That is wπ, not normalized. Set the derivative of −wπ log p − (1 − π) log(1 − p) to zero.", 0.5: "That is the optimum for π = 0.01, where wπ = 1 − π." },
    explain: "<p>p* = wπ / (wπ + 1 − π) = 4.95 / (4.95 + 0.95) = 0.839. Weighting shifts every logit by log 99 ≈ 4.6: the model over-segments unless the threshold is raised or log w is subtracted.</p>" },
  { id: "binary", type: "single", diff: 3,
    stem: "<p>Why does a network trained with soft Dice alone output probabilities that are almost all near 0 or 1?</p>",
    options: [
      ["Because Dice uses a logarithm that saturates", "Dice has no logarithm; cross-entropy does."],
      ["Because, for each pixel, the Dice loss is (to first order) linear in its probability, so the best response is an end point: 1 if the pixel's chance of being foreground exceeds half the current Dice, else 0", "Correct (derivation M3). Cross-entropy, a proper scoring rule, has an interior optimum at the true probability."],
      ["Because Dice ignores background pixels completely", "Background pixels enter through Σp; Dice pushes them down in proportion to the overlap."],
      ["Because the sigmoid cannot output intermediate values late in training", "It can; cross-entropy-trained networks do."]
    ], correct: [1],
    explain: "<p>Consequence: overconfident errors and useless uncertainty. Add cross-entropy, recalibrate, or ensemble if probabilities matter downstream. In the lab only 0.4–0.6% of the Dice run's pixels end between 0.05 and 0.95.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This loss is computed per image. Training on a dataset where 40% of the images contain no lesion gives NaN losses. What is the best fix?</p><pre><code>def dice_loss(prob, target):\n    inter = (prob * target).sum()\n    return 1 - 2 * inter / (prob.sum() + target.sum())</code></pre>",
    options: [
      ["Use target.mean() instead of target.sum()", "Still 0 for an empty mask, so the 0/0 remains when the prediction is also empty."],
      ["Add a smoothing term, 1 − (2·inter + ε) / (prob.sum() + target.sum() + ε), and preferably compute the sums over the whole batch and add cross-entropy", "Correct. ε defines the empty case (loss 0 for an empty prediction); batch sums and cross-entropy keep the gradient useful on empty images."],
      ["Apply a sigmoid to target", "Targets are labels; the 0/0 comes from empty masks with empty predictions."],
      ["Skip the images without lesions", "Then the model never learns to predict nothing, and false positives explode on healthy scans."]
    ], correct: [1],
    explain: "<p>With ε = 1 an empty image with a false-positive mass of 5 costs 0.83; with ε = 10⁻⁵ any false positive costs almost 1. Report empty-image behavior separately at evaluation.</p>" },
  { id: "sw", type: "single", diff: 3,
    stem: "<p>You run a same-padding U-Net on 512-pixel tiles with 50% overlap and average the overlapping logits with equal weights. Faint seams remain. What change removes them, and why?</p>",
    options: [
      ["Increase the overlap to 75%, keeping equal weights", "Edges still get an equal vote: in the planner the worst seam error stays at about 0.5 while the passes grow from 49 to 169."],
      ["Weight each tile's logits with a Gaussian centered on the tile (σ = tile/8), so predictions near a tile's edge, made with missing context, get almost no weight wherever another tile covers the pixel", "Correct. The edge weight is e⁻⁸ ≈ 0.0003 of the center's; in the planner the worst error drops to about 0.001."],
      ["Threshold each tile and take the union of the masks", "Union keeps every tile's false positives; blend logits or probabilities, not masks."],
      ["Use non-overlapping tiles to avoid double counting", "That gives the full edge error on every seam."]
    ], correct: [1],
    explain: "<p>The overlap must also exceed how far the missing context reaches; then Gaussian blending makes the more central prediction win.</p>" },
  { id: "lovasz", type: "single", diff: 3,
    stem: "<p>What makes the Lovász-softmax loss a good surrogate for IoU?</p>",
    options: [
      ["It is the soft Dice loss with squared terms", "That is V-Net's Dice variant."],
      ["The Jaccard loss is a submodular function of the set of mispredicted pixels, so its Lovász extension is convex, piecewise linear and equal to the Jaccard loss at every hard mask (its tight convex closure); it is computed by sorting the errors", "Correct (derivation M5)."],
      ["It weights every pixel by its distance to the boundary", "That is the boundary loss of Kervadec et al."],
      ["It is convex in the network's weights, so training finds the global optimum", "It is convex in the errors, not in the weights of a deep network."]
    ], correct: [1],
    explain: "<p>It optimizes image or batch IoU, which can hurt dataset-level IoU; it is usually used to fine-tune after cross-entropy (ENet on Cityscapes: 58.3 → 63.1 class IoU).</p>" },
  { id: "tversky", type: "single", diff: 1,
    stem: "<p>The Tversky index is TP / (TP + α FP + β FN). Which setting gives the Dice coefficient?</p>",
    options: [
      ["α = β = 0.5", "Correct: TP / (TP + ½FP + ½FN) = 2TP / (2TP + FP + FN)."],
      ["α = β = 1", "That gives the Jaccard index (IoU)."],
      ["α = 0.3, β = 0.7", "Salehi et al.'s best setting for MS lesions: false negatives cost more, so recall rises."],
      ["α = 0, β = 0", "That gives TP / TP = 1 for any prediction with overlap."]
    ], correct: [0],
    explain: "<p>Tversky is a family through Dice and Jaccard; β &gt; α trades precision for recall.</p>" },
  { id: "sparse", type: "single", diff: 1,
    stem: "<p>3D U-Net learns from volumes in which only a few slices are annotated. How are the unlabeled voxels handled?</p>",
    options: [
      ["They are labeled as background", "That teaches the network that most of every organ is background."],
      ["They get weight 0 in the loss, so they give no gradient; the fully convolutional network still predicts them", "Correct. The same mechanism as an ignore index."],
      ["They are filled by interpolating the labeled slices before training", "The network is trained only on the labeled voxels; it does the filling."],
      ["The network is trained on 2D slices only", "It is a 3D network on 3D tiles."]
    ], correct: [1],
    explain: "<p>3D U-Net reached 0.863 IoU from 77 annotated slices in three volumes.</p>" },
  { id: "where", type: "single", diff: 1,
    stem: "<p>Which of these does NOT typically use a U-Net-style encoder–decoder with skips?</p>",
    options: [
      ["The denoiser of diffusion models such as the original Stable Diffusion", "It is a U-Net (lesson 13.6)."],
      ["Medical segmentation with nnU-Net", "It is a U-Net by design."],
      ["pix2pix image-to-image translation", "Its generator is a U-Net (lesson 13.4)."],
      ["An ImageNet classifier such as ResNet-50", "Correct: a classifier outputs one label per image and has no decoder."]
    ], correct: [3],
    explain: "<p>Skips pay off whenever the output is an image aligned with the input.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["FCN (arXiv)", "U-Net", "V-Net and the Dice loss", "Generalized Dice loss", "Lovász-softmax (CVPR)", "nnU-Net (Nature Methods)"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>FCN (November 2014) → U-Net (2015) → V-Net (2016) → generalized Dice (2017) → Lovász-softmax (CVPR 2018) → nnU-Net (2021).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "nnunet", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Summarize the nnU-Net paper: what problem it addresses, how it configures a pipeline, and what its results say about architectural novelty in medical segmentation. What are its limits?",
    model: `<ul>
<li><b>Problem:</b> medical segmentation methods were hand-configured per dataset; configuration (spacing, normalization, patch and batch size, depth, 2D vs 3D) mattered more than the architecture, and was done by experience.</li>
<li><b>Method:</b> three kinds of parameters. Fixed: a plain U-Net template with instance norm and leaky ReLU, Dice + CE with deep supervision, SGD (Nesterov 0.99, LR 0.01, poly), 1,000 epochs of 250 iterations, a heavy augmentation pipeline. Rule-based, from a dataset fingerprint (sizes, spacings, modality, classes, intensity statistics): target spacing (median; 10th percentile for a coarse axis), CT vs MRI normalization, patch size from a GPU memory estimate, batch ≥ 2, downsampling until 4 voxels, a cascade if the patch covers under 12.5% of the median image. Empirical, by five-fold cross-validation: 2D, 3D full resolution or cascade, ensembles, largest-component post-processing.</li>
<li><b>Results:</b> unchanged on 23 public datasets it beat most specialized methods (best in 33 of 53 tasks by the institute's count). The KiTS 2019 analysis: the top 15 entries were all 3D U-Net variants and residual, dense or attention changes were not needed for a high rank.</li>
<li><b>Meaning:</b> a strong, well-configured baseline is essential; many claimed architectural gains were configuration gains. "nnU-Net Revisited" (2024) found the same for transformer and Mamba proposals.</li>
<li><b>Limits:</b> heavy compute (several configurations × 5 folds), designed for medical volumes (not natural images with pretrained backbones), heuristics tuned on the Decathlon tasks, Dice-trained probabilities are poorly calibrated, and tiny or rare structures still need care (sampling, loss, post-processing).</li>
</ul>`,
    must: ["Fixed / rule-based / empirical split with examples", "Dataset fingerprint", "Main result and what it implies for architecture papers"],
    nice: ["KiTS 2019 analysis", "Foreground oversampling and sliding-window inference with Gaussian weighting"],
    senior: ["Limits: compute, domain, calibration", "How to use it as a baseline in your own project"],
    flags: ["Describes nnU-Net as a new architecture", "Cannot name a single rule"],
    follow: ["When would you not use nnU-Net?", "Why InstanceNorm?", "How does it decide between 2D and 3D?"] },
  { id: "dicegrad", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradient of the soft Dice loss with respect to one pixel's probability. Use it to explain Dice's behavior under class imbalance, on tiny or empty masks, and why Dice-trained probabilities are badly calibrated.",
    model: `<p>L = 1 − 2I/S with I = Σp_i g_i, S = Σp_i + Σg_i. Since ∂I/∂p_i = g_i and ∂S/∂p_i = 1: ∂L/∂p_i = −(2g_i S − 2I)/S².</p>
<ul>
<li><b>Foreground pixel:</b> −2(S − I)/S², pushes up. <b>Background pixel:</b> +2I/S², pushes down in proportion to the overlap.</li>
<li><b>Imbalance:</b> everything scales with 1/S, set by the object and the predicted foreground; correctly predicted background (p ≈ 0) changes neither I nor S, so it cannot drown the foreground (unlike CE averaged over all pixels).</li>
<li><b>Tiny masks:</b> S small → large, noisy gradients; through the sigmoid multiply by p(1 − p), which vanishes where the network is confidently negative (why Dice + CE can sit at zero early).</li>
<li><b>Empty masks:</b> I = 0, G = 0: 0/0 without ε; with ε, loss = 1 − ε/(Σp + ε), a cliff for tiny ε. Use batch Dice, add CE.</li>
<li><b>Calibration:</b> for an uncertain pixel with foreground probability π, the expected slope is −(2/S)(π − D/2), independent of p_i: the best response is 1 if π &gt; D/2, else 0. No interior optimum, unlike CE (optimum p = π). Outputs become near-binary and overconfident.</li>
</ul>`,
    must: ["Correct gradient with sign", "Foreground vs background terms", "Imbalance explanation via 1/S"],
    nice: ["ε and empty masks", "Sigmoid factor p(1 − p)"],
    senior: ["Best-response argument for calibration (threshold D/2)", "Link to the F1-optimal threshold"],
    flags: ["Claims Dice is a proper scoring rule", "Wrong sign on background pixels"],
    follow: ["What does ε = 1 do for an image with no lesion?", "Batch Dice or per-image Dice?", "How would you recalibrate a Dice-trained model?"] },
  { id: "losses", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare cross-entropy, weighted cross-entropy, focal loss, soft Dice, Dice + cross-entropy, Tversky and Lovász-softmax for segmenting a structure that covers about 1% of the image. Which would you start with, and what would you watch?",
    model: `<ul>
<li><b>Cross-entropy:</b> proper scoring rule, calibrated; dominated by easy background, slow to learn a tiny foreground; calibrated probabilities need a threshold well below 0.5 for Dice (≈ half the achievable Dice).</li>
<li><b>Weighted CE:</b> faster learning and high recall; optimum shifted to wπ/(wπ + 1 − π) (logit + log w), so over-segmentation and uncalibrated probabilities unless corrected.</li>
<li><b>Focal:</b> down-weights confident pixels; per-pixel form keeps it stable; γ to tune; often one term of a combination.</li>
<li><b>Soft Dice:</b> ratio over the foreground, indifferent to background size, aligned with the metric; noisy on tiny masks, undefined on empty ones without ε, near-binary overconfident outputs.</li>
<li><b>Dice + CE:</b> the default (nnU-Net): Dice's imbalance handling plus CE's smooth, calibrating gradient; may start slowly.</li>
<li><b>Tversky:</b> separate prices for FP and FN; β &gt; α for recall (screening).</li>
<li><b>Lovász-softmax:</b> tight convex surrogate of per-batch IoU; fine-tuning after CE.</li>
</ul>
<p><b>Start:</b> foreground oversampling plus Dice + CE; tune the threshold on validation; watch per-structure Dice, recall, empty-image false positives and a reliability diagram; add Tversky, boundary or clDice terms only for a measured failure (missed lesions, bad contours, broken connectivity).</p>`,
    must: ["Imbalance behavior of each", "Calibration differences", "A justified default"],
    nice: ["Threshold choice", "Empty images"],
    senior: ["Sampling before loss", "Matching the loss to the failure mode and the metric"],
    flags: ["Says Dice is always better", "Ignores calibration and thresholds"],
    follow: ["How do you recalibrate after Dice training?", "When does Lovász help?", "What does foreground oversampling change?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A U-Net for retinal vessels trained with soft Dice gives a good mean Dice, but (1) the full-resolution predictions show a faint grid pattern, (2) thin capillaries are broken into pieces, and (3) a downstream team using the probabilities as an uncertainty map says they are useless. What is going on and what do you do?",
    model: `<ul>
<li><b>Grid:</b> tiled inference with same padding and too little overlap or equal-weight averaging; tile borders predicted with missing context. Use at least half-tile overlap with Gaussian weighting (σ = tile/8), mirror padding at the image border, blend logits not masks; check BatchNorm is in eval mode.</li>
<li><b>Broken capillaries:</b> Dice barely notices one-pixel gaps in thin structures; resolution may also be too low (check that inputs are not downsampled and the output stride is 1). Add a topology-aware term (clDice), evaluate connectivity, and oversample patches with capillaries.</li>
<li><b>Useless probabilities:</b> soft Dice drives outputs to 0 or 1 (no interior optimum), so they are overconfident. Add cross-entropy to the loss, recalibrate on validation data (temperature scaling on logits), or use an ensemble for uncertainty.</li>
<li><b>Measure:</b> seam error against whole-image inference, per-width vessel recall and connectivity, reliability diagram and ECE.</li>
</ul>`,
    must: ["Overlap with weighted blending for seams", "Topology/thin-structure fix", "Dice-calibration explanation"],
    nice: ["Resolution check", "Foreground or capillary oversampling"],
    senior: ["Concrete measurements for each fix", "Recalibration method"],
    flags: ["Just trains longer", "Thresholds tiles then stitches masks"],
    follow: ["How much overlap is enough?", "What does clDice compute?", "How do you calibrate a segmentation network?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design training and inference for segmenting small liver lesions in CT (512 × 512 × 300 voxels after resampling) on GPUs with 16 GB, with a 60-second latency budget per scan in production.",
    model: `<ul>
<li><b>Data:</b> resample to a common spacing (median), clip and normalize CT with foreground statistics; patch-based training (for example 128³ or anisotropic patches), batch 2, InstanceNorm; foreground oversampling (a third of patches contain a lesion); augmentation (rotation, scaling, intensity, mirroring).</li>
<li><b>Model and loss:</b> 3D U-Net (or nnU-Net's planned configuration; a cascade or a liver crop first if lesions need more context), Dice + CE with deep supervision; possibly Tversky with β &gt; α if missed lesions are the main cost; tune the threshold on validation.</li>
<li><b>Memory:</b> mixed precision, gradient checkpointing if needed; the full-resolution level dominates activation memory.</li>
<li><b>Inference cost:</b> 128³ patches, half overlap: 7 × 7 × 4 = 196 passes; mirroring ×8 = 1,568. At about 50 ms per pass, 196 passes take about 10 s, 1,568 about 80 s: over budget. Options: segment the liver first at low resolution and tile only the liver box, use step 0.75, mirror along fewer axes, or run TTA only on uncertain scans. Gaussian weighting to avoid seams.</li>
<li><b>Evaluation:</b> per-lesion detection (recall at a false-positive rate), per-lesion Dice and HD95, empty-scan false positives; calibration if probabilities drive triage.</li>
</ul>`,
    must: ["Patch training with sampling and a suitable loss", "Sliding-window inference with a pass count", "Latency trade-offs"],
    nice: ["Cascade or ROI crop", "Mixed precision and checkpointing"],
    senior: ["Per-lesion metrics and empty scans", "Explicit budget arithmetic"],
    flags: ["Runs the whole volume at once without checking memory", "No plan for empty scans or tiny lesions"],
    follow: ["How would you set the patch size?", "What if lesions are 3 voxels wide?", "How do you validate the threshold?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l03",
  setup() {
    Un.init(); Sw.init(); Ls.init(); Lab.init();
    Course.onTheme(() => { Un.render(); Sw.render(); Ls.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
