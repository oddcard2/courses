/* Lesson 12.4 · Vision encoders for LLMs */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const f1 = (n) => n.toFixed(1), f2 = (n) => n.toFixed(2);
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t));

/* ================= shared model shapes and cost formulas (M1) ================= */
/* from the published config.json files: hidden size, FFN width, layers, query heads, KV heads */
const LLMS = [
  { name: "Vicuna-7B", d: 4096, ffn: 11008, L: 32, h: 32, kv: 32 },
  { name: "Qwen2-7B", d: 3584, ffn: 18944, L: 28, h: 28, kv: 4 },
  { name: "Qwen2-72B", d: 8192, ffn: 29568, L: 80, h: 64, kv: 8 }];
function layerParams(m) { const dh = m.d / m.h; return 2 * m.d * m.h * dh + 2 * m.d * m.kv * dh + 3 * m.d * m.ffn; }
function lmParams(m) { return layerParams(m) * m.L; }
function kvPerToken(m, bytes) { const dh = m.d / m.h; return 2 * m.L * m.kv * dh * (bytes || 2); }
function prefillConcat(m, T) { return 2 * lmParams(m) * T + 2 * m.L * m.d * T * T; }
function prefillXattn(m, Tt, Tv, k) {
  const Lx = Math.floor(m.L / k), dh = m.d / m.h;
  const per = 2 * 2 * m.d * m.kv * dh * Tv + 2 * 2 * m.d * Tt * Tv + 2 * layerParams(m) * Tt;
  return { total: prefillConcat(m, Tt) + Lx * per, Lx, xParams: Lx * layerParams(m), kvVis: 2 * Lx * m.kv * dh * 2 * Tv };
}
const TF = (f) => (f / 1e12 >= 100 ? comma(f / 1e12) : f2(f / 1e12)) + " TFLOPs";
const MiB = (b) => (b / 1048576 >= 100 ? comma(b / 1048576) : f1(b / 1048576)) + " MiB";

/* ================= tile and token rules (M4) ================= */
/* LLaVA-NeXT: reference select_best_resolution over the post's grids, then the token count with padding removed */
const NEXT_GRIDS = [[2, 2], [1, 2], [2, 1], [1, 3], [3, 1], [1, 4], [4, 1]];   // [columns, rows] of 336 px tiles
function llavaNext(W, H) {
  let best = null, maxEff = 0, minWaste = Infinity;
  for (const [c, r] of NEXT_GRIDS) {
    const w = 336 * c, h = 336 * r, s = Math.min(w / W, h / H);
    const eff = Math.min(Math.floor(W * s) * Math.floor(H * s), W * H), waste = w * h - eff;
    if (eff > maxEff || (eff === maxEff && waste < minWaste)) { maxEff = eff; minWaste = waste; best = [c, r]; }
  }
  const [c, r] = best, s = Math.min(336 * c / W, 336 * r / H);
  let ch = 24 * r, cw = 24 * c;
  if (W / H > cw / ch) { const nh = Math.floor(+(H * cw / W).toFixed(7)); ch -= 2 * Math.floor((ch - nh) / 2); }
  else { const nw = Math.floor(+(W * ch / H).toFixed(7)); cw -= 2 * Math.floor((cw - nw) / 2); }
  return { grid: best, scale: s, sx: s, sy: s, eff: maxEff, waste: minWaste, tokens: ch * cw + ch + 576, rows: ch, cols: cw };
}
/* InternVL: the model card's find_closest_aspect_ratio over all grids with i*j <= maxN */
function internTargets(maxN) {
  const seen = new Map();
  for (let n = 1; n <= maxN; n++) for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) if (i * j <= maxN) seen.set(i + "," + j, [i, j]);
  return [...seen.values()].sort((a, b) => a[0] * a[1] - b[0] * b[1]);
}
function internVL(W, H, maxN) {
  const ar = W / H, S = 448; let bestD = Infinity, best = [1, 1];
  for (const r of internTargets(maxN)) {
    const dd = Math.abs(ar - r[0] / r[1]);
    if (dd < bestD) { bestD = dd; best = r; } else if (dd === bestD && W * H > 0.5 * S * S * r[0] * r[1]) best = r;
  }
  const n = best[0] * best[1];
  return { grid: best, tiles: n, tokens: 256 * (n + (n > 1 ? 1 : 0)), sx: best[0] * S / W, sy: best[1] * S / H, stretch: (best[0] / best[1]) / ar };
}
/* Qwen2-VL: smart_resize to multiples of 28 within [minTok, maxTok] merged tokens */
function qwen2vl(W, H, maxTok) {
  const f = 28, minP = 4 * f * f, maxP = maxTok * f * f;
  let h = Math.max(f, Math.round(H / f) * f), w = Math.max(f, Math.round(W / f) * f);
  if (h * w > maxP) { const b = Math.sqrt(H * W / maxP); h = Math.floor(H / b / f) * f; w = Math.floor(W / b / f) * f; }
  else if (h * w < minP) { const b = Math.sqrt(minP / (H * W)); h = Math.ceil(H * b / f) * f; w = Math.ceil(W * b / f) * f; }
  return { w, h, tokens: (w / f) * (h / f) + 2, sx: w / W, sy: h / H };
}

/* ================= connector comparison ================= */
const Conn = (function () {
  const G = 24;
  const ENC = [{ name: "CLIP ViT-L/14 at 336 px", dv: 1024, g: 24 }, { name: "InternViT-6B at 448 px", dv: 3200, g: 32 }];
  const NAMES = ["Linear", "Two-layer MLP", "Pixel shuffle (2 × 2) + MLP", "2 × 2 average pool + MLP", "Resampler, 64 queries", "Q-Former, 32 queries"];
  let type = 1, enc = 0, lm = 0;
  function scene() {
    const a = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      let v = 0.15 + 0.25 * y / (G - 1);
      const dx = x - 6.5, dy = y - 15.5; if (dx * dx + dy * dy < 16) v = 0.85;
      if (x >= 12 && x <= 21 && y >= 3 && y <= 9) v = 0.95;
      if ((y === 5 || y === 7) && x >= 13 && x <= 20 && x % 2 === 1) v = 0.05;
      if (x >= 16 && x <= 17 && y >= 10 && y <= 20) v = 0.45;
      a.push(v);
    }
    return a;
  }
  const SC = scene();
  function blockAvg(a, bw, bh) {
    const out = new Array(G * G);
    for (let by = 0; by < G; by += bh) for (let bx = 0; bx < G; bx += bw) {
      let s = 0, n = 0;
      for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) { s += a[y * G + x]; n++; }
      for (let y = by; y < by + bh; y++) for (let x = bx; x < bx + bw; x++) out[y * G + x] = s / n;
    }
    return out;
  }
  function kept(a, r) { const m = a.reduce((s, v) => s + v, 0) / a.length; let tv = 0, e = 0; for (let i = 0; i < a.length; i++) { tv += (a[i] - m) ** 2; e += (a[i] - r[i]) ** 2; } return 1 - e / tv; }
  function stroke(a) { let s = 0, n = 0; for (const y of [5, 7]) for (let x = 13; x <= 20; x += 2) { s += Math.abs(a[y * G + x] - a[y * G + x + 1]); n++; } return s / n; }
  /* block size of the idealized read-back, per connector */
  const BLOCK = [[1, 1], [1, 1], [1, 1], [2, 2], [3, 3], [3, 6]];
  function compute(t, e, l) {
    const E = ENC[e], M = LLMS[l], d = M.d, N = E.g * E.g, w = 1024;
    let tokens, params, order;
    if (t === 0) { tokens = N; params = E.dv * d; order = `kept (${E.g} × ${E.g})`; }
    if (t === 1) { tokens = N; params = E.dv * d + d * d; order = `kept (${E.g} × ${E.g})`; }
    if (t === 2) { tokens = N / 4; params = 4 * E.dv * d + d * d; order = `coarser (${E.g / 2} × ${E.g / 2}), detail moved into channels`; }
    if (t === 3) { tokens = N / 4; params = E.dv * d + d * d; order = `coarser (${E.g / 2} × ${E.g / 2}), detail averaged`; }
    if (t === 4) { tokens = 64; params = 12 * 6 * w * w + (E.dv !== w ? E.dv * w : 0) + w * d; order = "none: 64 slots"; }
    if (t === 5) { tokens = 32; params = 188e6 + 768 * d; order = "none: 32 slots"; }
    const rb = BLOCK[t][0] === 1 ? SC.slice() : blockAvg(SC, BLOCK[t][0], BLOCK[t][1]);
    return { tokens, params, order, llm: 2 * lmParams(M) * tokens, kept: kept(SC, rb), stroke: stroke(rb), rb, N, E, M };
  }
  function paint(cv, a, blk) {
    const g = cv.getContext("2d"); if (!g) return;
    const W = cv.width, c = W / G, bg = rgbOf("--surface"), ink = rgbOf("--ink"), acc = rgbOf("--accent");
    g.fillStyle = rgba(bg, 1); g.fillRect(0, 0, W, W);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { g.fillStyle = rgba(mix(bg, ink, a[y * G + x]), 1); g.fillRect(x * c, y * c, c, c); }
    if (blk) {
      g.strokeStyle = rgba(acc, 0.85); g.lineWidth = 1;
      for (let x = 0; x <= G; x += blk[0]) { g.beginPath(); g.moveTo(x * c + 0.5, 0); g.lineTo(x * c + 0.5, W); g.stroke(); }
      for (let y = 0; y <= G; y += blk[1]) { g.beginPath(); g.moveTo(0, y * c + 0.5); g.lineTo(W, y * c + 0.5); g.stroke(); }
    }
  }
  function render() {
    const r = compute(type, enc, lm);
    paint($("#ve4CnA"), SC, null);
    const blk = type === 2 ? [2, 2] : (BLOCK[type][0] === 1 ? null : BLOCK[type]);
    paint($("#ve4CnB"), r.rb, blk);
    $("#ve4CnBc").textContent = type === 2 ? "Read back: exact (lines: one token per 2 × 2 block)" : type <= 1 ? "Read back: exact, one token per patch" : type === 3 ? "Read back: 2 × 2 block averages" : `Read back: ${r.tokens} region averages (idealized)`;
    $("#ve4CnRes").innerHTML = resHTML([
      ["Visual tokens", comma(r.tokens), `from ${comma(r.N)} patches of width ${comma(r.E.dv)}`],
      ["Connector weights", (r.params / 1e6).toFixed(1) + " M", NAMES[type]],
      ["LLM cost of the image", TF(r.llm), `${r.M.name}, weight FLOPs for the visual tokens`],
      ["Spatial order", r.order.split(":")[0].split(" (")[0], r.order],
      ["Grid variance kept", (r.kept * 100).toFixed(0) + "%", "drawn scene, best linear read-back"],
      ["Letter-stroke contrast", f2(r.stroke), "0.90 in the original"]]);
  }
  return {
    init() {
      segInit("ve4CnT", type, v => { type = v; render(); });
      segInit("ve4CnE", enc, v => { enc = v; render(); });
      segInit("ve4CnL", lm, v => { lm = v; render(); });
      render();
    }, render, compute
  };
})();

/* ================= tiling planner ================= */
const Tile = (function () {
  const PRE = [[1920, 1080], [1240, 1754], [4032, 3024], [800, 3000], [224, 224]];
  const QCAPS = [256, 512, 1024, 1280, 2048, 4096, 8192, 16384];
  let W = 1920, H = 1080, model = 0, maxTiles = 12, capIdx = 7, font = 12, setPre = null;
  function plan() {
    if (model === 0) return Object.assign({ kind: 0 }, llavaNext(W, H));
    if (model === 1) return Object.assign({ kind: 1 }, internVL(W, H, maxTiles));
    return Object.assign({ kind: 2 }, qwen2vl(W, H, QCAPS[capIdx]));
  }
  function syncK() {
    const k = $("#ve4TiK"), lab = $("#ve4TiKl");
    if (model === 0) { k.disabled = true; k.min = 1; k.max = 40; k.value = 4; lab.textContent = "Max tiles (fixed grid set: up to 4)"; $("#ve4TiKo").textContent = "4"; }
    if (model === 1) { k.disabled = false; k.min = 1; k.max = 40; k.step = 1; k.value = maxTiles; lab.textContent = "Max tiles"; $("#ve4TiKo").textContent = String(maxTiles); }
    if (model === 2) { k.disabled = false; k.min = 0; k.max = QCAPS.length - 1; k.step = 1; k.value = capIdx; lab.textContent = "Max tokens per image"; $("#ve4TiKo").textContent = comma(QCAPS[capIdx]); }
  }
  function draw(p) {
    const svg = $("#ve4TiSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), soft = css("--accent-soft"), line = css("--line");
    const AW = 300, AH = 250, X0 = 10, Y0 = 24;
    let cw, chh, label;
    if (p.kind === 0) { cw = 336 * p.grid[0]; chh = 336 * p.grid[1]; label = `${p.grid[0]} × ${p.grid[1]} tiles of 336 px`; }
    else if (p.kind === 1) { cw = 448 * p.grid[0]; chh = 448 * p.grid[1]; label = `${p.grid[0]} × ${p.grid[1]} tiles of 448 px`; }
    else { cw = p.w; chh = p.h; label = `${p.w} × ${p.h} px, ${p.w / 28} × ${p.h / 28} merged tokens`; }
    const k = Math.min(AW / cw, AH / chh), w = cw * k, h = chh * k;
    txt(svg, { x: X0, y: 15, "font-size": 12 }, label, `fill:${ink}`);
    svgEl("rect", { x: X0, y: Y0, width: w, height: h, fill: "none", stroke: line, "stroke-width": 1 }, svg);
    if (p.kind === 0) {
      const iw = W * p.scale * k, ih = H * p.scale * k;
      svgEl("rect", { x: X0, y: Y0, width: w, height: h, fill: line, opacity: 0.45 }, svg);
      svgEl("rect", { x: X0 + (w - iw) / 2, y: Y0 + (h - ih) / 2, width: iw, height: ih, fill: soft, stroke: acc, "stroke-width": 1.5 }, svg);
    } else {
      svgEl("rect", { x: X0, y: Y0, width: w, height: h, fill: soft, stroke: acc, "stroke-width": 1.5 }, svg);
    }
    if (p.kind !== 2) {
      const gc = p.grid[0], gr = p.grid[1];
      for (let i = 1; i < gc; i++) svgEl("line", { x1: X0 + w * i / gc, y1: Y0, x2: X0 + w * i / gc, y2: Y0 + h, stroke: ink, "stroke-width": 1, "stroke-dasharray": "4 3" }, svg);
      for (let j = 1; j < gr; j++) svgEl("line", { x1: X0, y1: Y0 + h * j / gr, x2: X0 + w, y2: Y0 + h * j / gr, stroke: ink, "stroke-width": 1, "stroke-dasharray": "4 3" }, svg);
      const hasThumb = p.kind === 0 || p.tiles > 1;
      if (hasThumb) {
        const ts = 70, tx = 345, ty = Y0;
        svgEl("rect", { x: tx, y: ty, width: ts, height: ts, fill: p.kind === 1 ? soft : line, opacity: p.kind === 1 ? 1 : 0.45, stroke: acc, "stroke-width": 1 }, svg);
        if (p.kind === 0) { const s0 = Math.min(ts / W, ts / H); svgEl("rect", { x: tx + (ts - W * s0) / 2, y: ty + (ts - H * s0) / 2, width: W * s0, height: H * s0, fill: soft, stroke: acc }, svg); }
        txt(svg, { x: tx + ts / 2, y: ty + ts + 15, "font-size": 11, "text-anchor": "middle" }, p.kind === 0 ? "base view 336" : "thumbnail 448", `fill:${mut}`);
      }
    }
    txt(svg, { x: 345, y: 140, "font-size": 11 }, p.kind === 0 ? "grey: padding" : p.kind === 1 ? "image stretched" : "native size,", `fill:${mut}`);
    txt(svg, { x: 345, y: 155, "font-size": 11 }, p.kind === 0 ? "(tokens removed)" : p.kind === 1 ? "to fill the grid" : "rounded to 28 px", `fill:${mut}`);
  }
  function render() {
    $("#ve4TiWo").textContent = W + " px"; $("#ve4TiHo").textContent = H + " px"; $("#ve4TiFo").textContent = font + " px";
    const p = plan(); draw(p);
    const textH = font * p.sy;
    let rows;
    if (p.kind === 0) {
      const canvas = 336 * p.grid[0] * 336 * p.grid[1];
      rows = [["Grid", `${p.grid[0]} × ${p.grid[1]}`, `canvas ${336 * p.grid[0]} × ${336 * p.grid[1]} + base view`],
        ["Resize", `× ${f2(p.scale)}`, `image becomes ${Math.floor(W * p.scale)} × ${Math.floor(H * p.scale)}, no distortion`],
        ["Padding", (p.waste / canvas * 100).toFixed(0) + "%", "of the canvas; its tokens are removed"],
        ["Visual tokens", comma(p.tokens), `${p.rows} × ${p.cols} grid + ${p.rows} newlines + 576 base`]];
    } else if (p.kind === 1) {
      rows = [["Grid", `${p.grid[0]} × ${p.grid[1]}`, `${p.tiles} tile${p.tiles > 1 ? "s + thumbnail" : ", no thumbnail"}`],
        ["Resize", `× ${f2(p.sx)} by ${f2(p.sy)}`, `to ${448 * p.grid[0]} × ${448 * p.grid[1]} (width × height)`],
        ["Stretch", (p.stretch >= 1 ? "+" : "") + ((p.stretch - 1) * 100).toFixed(1) + "%", "change of the aspect ratio"],
        ["Visual tokens", comma(p.tokens), "256 per view after pixel shuffle"]];
    } else {
      rows = [["Resized to", `${p.w} × ${p.h}`, "multiples of 28 px, aspect kept"],
        ["Resize", `× ${f2(Math.sqrt(p.sx * p.sy))}`, `cap ${comma(QCAPS[capIdx])} tokens`],
        ["Visual tokens", comma(p.tokens), `${p.w / 28} × ${p.h / 28} + 2 markers`]];
    }
    rows.push(["Text height after resize", f1(textH) + " px", `${font} px in the original; a patch is 14 px`]);
    $("#ve4TiRes").innerHTML = resHTML(rows);
  }
  return {
    init() {
      const sw = $("#ve4TiW"), sh = $("#ve4TiH");
      setPre = segInit("ve4TiP", 0, v => { [W, H] = PRE[v]; sw.value = W; sh.value = H; render(); });
      sw.step = 2; sh.step = 2; sw.value = W; sh.value = H;
      sw.addEventListener("input", () => { W = +sw.value; setPre(-1); render(); });
      sh.addEventListener("input", () => { H = +sh.value; setPre(-1); render(); });
      segInit("ve4TiM", model, v => { model = v; syncK(); render(); });
      $("#ve4TiK").addEventListener("input", (e) => { const v = +e.target.value; if (model === 1) { maxTiles = v; $("#ve4TiKo").textContent = String(v); } if (model === 2) { capIdx = v; $("#ve4TiKo").textContent = comma(QCAPS[v]); } render(); });
      $("#ve4TiF").addEventListener("input", (e) => { font = +e.target.value; render(); });
      syncK(); render();
    }, render,
    _set(o) { if ("W" in o) W = o.W; if ("H" in o) H = o.H; if ("model" in o) model = o.model; if ("maxTiles" in o) maxTiles = o.maxTiles; if ("capIdx" in o) capIdx = o.capIdx; return plan(); }
  };
})();

/* ================= token budget calculator ================= */
const Tok = (function () {
  let side = 336, patch = 14, r = 1, views = 1, nImg = 1, nText = 64, lm = 0, join = 0, thr = 200;
  function compute() {
    const g = Math.floor(side / patch / r), perView = g * g, perImg = perView * views, Tv = perImg * nImg, M = LLMS[lm];
    const textOnly = prefillConcat(M, nText);
    let F, kv, extra = 0, attnShare;
    if (join === 0) { const T = Tv + nText; F = prefillConcat(M, T); kv = kvPerToken(M) * T; attnShare = 2 * M.L * M.d * T * T / F; }
    else { const x = prefillXattn(M, nText, Tv, join); F = x.total; kv = kvPerToken(M) * nText + x.kvVis; extra = x.xParams; attnShare = null; }
    return { g, perView, perImg, Tv, M, F, kv, textOnly, textKv: kvPerToken(M) * nText, extra, attnShare };
  }
  function bars(c) {
    const svg = $("#ve4TkSvg"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), line = css("--line");
    const rows = [["Prefill", c.textOnly, c.F, TF], ["KV cache", c.textKv, c.kv, MiB]];
    rows.forEach((row, i) => {
      const y = 14 + i * 52, max = Math.max(row[2], row[1]), W0 = 250, x0 = 120;
      txt(svg, { x: 0, y: y + 14, "font-size": 12 }, row[0], `fill:${ink}`);
      svgEl("rect", { x: x0, y, width: Math.max(1, W0 * row[1] / max), height: 16, fill: line }, svg);
      txt(svg, { x: x0 + Math.max(1, W0 * row[1] / max) + 4, y: y + 12, "font-size": 11 }, "text only: " + row[3](row[1]), `fill:${mut}`);
      svgEl("rect", { x: x0, y: y + 20, width: Math.max(1, W0 * row[2] / max), height: 16, fill: acc }, svg);
      txt(svg, { x: x0 + 4, y: y + 47, "font-size": 11 }, "with images: " + row[3](row[2]), `fill:${ink}`);
    });
  }
  function render() {
    $("#ve4TkSo").textContent = side + " px"; $("#ve4TkVo").textContent = String(views); $("#ve4TkNo").textContent = String(nImg);
    $("#ve4TkTo").textContent = String(nText); $("#ve4TkFo").textContent = String(thr);
    const c = compute();
    const rows = [
      ["Visual tokens", comma(c.Tv), `${c.g} × ${c.g} = ${comma(c.perView)} per view × ${views} view${views > 1 ? "s" : ""} × ${nImg} image${nImg > 1 ? "s" : ""}`],
      ["Prefill", TF(c.F), `${f1(c.F / c.textOnly)} × the text alone` + (c.attnShare !== null ? `; attention ${(c.attnShare * 100).toFixed(1)}%` : "")],
      ["Time to first token", (c.F / (thr * 1e12) * 1000 >= 1000 ? f2(c.F / (thr * 1e12)) + " s" : comma(c.F / (thr * 1e12) * 1000) + " ms"), `at ${thr} TFLOP/s effective (assumed); LLM only`],
      ["KV cache", MiB(c.kv), `16-bit; ${c.M.kv} KV heads of ${c.M.h}` + (join ? `; visual keys in ${Math.floor(c.M.L / join)} layers` : "")]];
    if (join) rows.push(["New parameters", f2(c.extra / 1e9) + " B", `${Math.floor(c.M.L / join)} cross-attention layers (+FFN)`]);
    $("#ve4TkRes").innerHTML = resHTML(rows);
    bars(c);
  }
  function rng(id, fn) { $(id).addEventListener("input", (e) => { fn(+e.target.value); render(); }); }
  return {
    init() {
      rng("#ve4TkS", v => side = v); rng("#ve4TkV", v => views = v); rng("#ve4TkN", v => nImg = v); rng("#ve4TkT", v => nText = v); rng("#ve4TkF", v => thr = v);
      segInit("ve4TkP", patch, v => { patch = v; render(); });
      segInit("ve4TkR", r, v => { r = v; render(); });
      segInit("ve4TkL", lm, v => { lm = v; render(); });
      segInit("ve4TkJ", join, v => { join = v; render(); });
      render();
    }, render,
    _set(o) { side = o.side ?? side; patch = o.patch ?? patch; r = o.r ?? r; views = o.views ?? views; nImg = o.nImg ?? nImg; nText = o.nText ?? nText; lm = o.lm ?? lm; join = o.join ?? join; return compute(); }
  };
})();

/* ================= blind-and-hallucination explorer (published numbers) ================= */
const Eval = (function () {
  const BENCH = ["MMMU", "MMB", "ScienceQA", "AI2D", "SEED", "MathVista"];
  const RANDOM = [22.1, 0.0, 24.2, 23.8, 24.3, 17.9];
  /* MMStar paper, table 3 (Qwen-VL-Chat from table 7): [LLM alone, LVLM without image, LVLM with image] */
  const MMSTAR = [
    ["GPT4V (GPT4-Turbo)", [41.2, 12.2, 64.3, 59.7, 10.1, 24.2], [45.1, 17.6, 68.2, 62.5, 28.4, 25.4], [53.6, 69.6, 81.4, 75.3, 71.6, 44.7]],
    ["GeminiPro-Vision (GeminiPro)", [42.9, 18.4, 68.9, 59.2, 35.5, 23.3], [39.4, 16.7, 66.3, 54.5, 27.9, 24.5], [44.4, 68.1, 80.6, 68.0, 64.3, 36.0]],
    ["LLaVA-1.5 (Vicuna-v1.5-7B)", [29.9, 10.3, 58.9, 42.5, 32.6, 22.0], [29.9, 19.5, 64.1, 48.7, 37.5, 20.3], [34.4, 65.0, 68.7, 55.6, 65.6, 23.6]],
    ["Qwen-VL-Chat (Qwen-7B)", [19.8, 8.4, 52.7, 42.6, 7.6, 20.5], [24.0, 8.7, 56.7, 49.0, 19.5, 20.8], [34.0, 58.3, 67.7, 61.3, 64.0, 32.2]],
    ["InternLM-XComposer2 (InternLM2-7B)", [32.8, 8.9, 64.0, 48.3, 31.9, 18.9], [34.2, 26.2, 71.9, 63.3, 38.1, 29.4], [41.7, 79.6, 96.7, 81.4, 74.9, 57.4]],
    ["Sphinx-X-MoE (Mixtral-8x7B)", [25.7, 8.6, 57.2, 48.7, 13.5, 23.4], [43.6, 20.5, 68.4, 61.1, 39.9, 28.4], [44.8, 69.2, 72.2, 65.0, 71.1, 38.1]],
    ["Monkey-Chat (Qwen-7B)", [19.8, 8.4, 52.7, 42.6, 7.6, 20.5], [32.4, 15.6, 71.1, 56.8, 36.1, 25.0], [37.1, 71.0, 82.4, 68.5, 69.1, 34.0]],
    ["Yi-VL (Yi-34B)", [37.1, 10.5, 53.6, 57.3, 37.3, 21.7], [37.3, 23.2, 68.6, 59.9, 41.0, 22.7], [43.2, 71.5, 75.3, 65.9, 68.1, 25.6]]];
  /* POPE paper, table 3: [accuracy, precision, recall, F1, yes %] per split */
  const POPE_MODELS = ["mPLUG-Owl", "LLaVA", "MultiModal-GPT", "MiniGPT-4", "InstructBLIP"];
  const POPE = [
    [[53.30, 51.71, 99.53, 68.06, 96.23], [54.43, 52.32, 99.80, 68.65, 95.37], [50.03, 50.02, 100.00, 66.68, 99.97], [77.83, 75.38, 82.67, 78.86, 54.83], [88.73, 85.08, 93.93, 89.29, 55.20]],
    [[50.63, 50.32, 99.27, 66.79, 98.63], [52.43, 51.25, 99.80, 67.72, 97.37], [50.00, 50.00, 100.00, 66.67, 100.00], [68.30, 64.27, 82.40, 72.21, 64.10], [81.37, 75.07, 93.93, 83.45, 62.57]],
    [[50.67, 50.34, 99.33, 66.82, 98.67], [50.77, 50.39, 99.87, 66.98, 99.10], [50.00, 50.00, 100.00, 66.67, 100.00], [66.60, 62.45, 83.27, 71.37, 66.67], [74.37, 67.67, 93.33, 78.45, 68.97]]];
  const LLAVA15_F1 = [87.3, 86.1, 84.2];   /* LLaVA-1.5-7B, from the LLaVA-1.5 paper (F1 only) */
  const MMVP = [["Human", 95.7], ["Gemini", 40.7], ["GPT-4V", 38.7], ["Random guess", 25.0], ["LLaVA-1.5", 24.7], ["Bard", 19.0], ["Bing Chat", 17.3], ["InstructBLIP", 16.7], ["MiniGPT-4", 12.7], ["LLaVA", 6.0]];
  let view = 0, model = 5, split = 0;
  const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  function drawMMStar(svg) {
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), line = css("--line"), hot = css("--hot");
    const m = MMSTAR[model], X0 = 36, Y0 = 20, HH = 230, gw = 78;
    for (let v = 0; v <= 100; v += 25) { const y = Y0 + HH - HH * v / 100; svgEl("line", { x1: X0, y1: y, x2: X0 + 6 * gw, y2: y, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x: X0 - 4, y: y + 4, "font-size": 10, "text-anchor": "end" }, String(v), `fill:${mut}`); }
    const cols = [line, mut, acc];
    BENCH.forEach((b, i) => {
      const gx = X0 + i * gw + 8;
      [m[1][i], m[2][i], m[3][i]].forEach((v, j) => { const h = HH * v / 100; svgEl("rect", { x: gx + j * 21, y: Y0 + HH - h, width: 18, height: h, fill: cols[j], opacity: j === 0 ? 0.9 : 1 }, svg); });
      const ry = Y0 + HH - HH * RANDOM[i] / 100; svgEl("line", { x1: gx - 3, y1: ry, x2: gx + 64, y2: ry, stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg);
      txt(svg, { x: gx + 31, y: Y0 + HH + 15, "font-size": 11, "text-anchor": "middle" }, b, `fill:${ink}`);
    });
    const ly = Y0 + HH + 34; [["LLM alone", line], ["no image", mut], ["with image", acc]].forEach((l, j) => { svgEl("rect", { x: X0 + j * 120, y: ly - 9, width: 10, height: 10, fill: l[1] }, svg); txt(svg, { x: X0 + j * 120 + 14, y: ly, "font-size": 11 }, l[0], `fill:${ink}`); });
    svgEl("line", { x1: X0 + 360, y1: ly - 4, x2: X0 + 380, y2: ly - 4, stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "3 2" }, svg); txt(svg, { x: X0 + 384, y: ly, "font-size": 11 }, "random", `fill:${ink}`);
    const mg = avg(m[3]) - avg(m[2]), ml = Math.max(0, avg(m[2]) - avg(m[1]));
    const best = BENCH.map((b, i) => [b, m[3][i] - m[2][i]]).sort((a, c) => a[1] - c[1]);
    return `${m[0]}: average ${f1(avg(m[3]))} with the image, ${f1(avg(m[2]))} without, ${f1(avg(m[1]))} for the LLM alone. Gain from the image ${f1(mg)} points on average (smallest on ${best[0][0]}: ${f1(best[0][1])}); without the image it beats its own LLM by ${f1(ml)} points on average.`;
  }
  function drawPOPE(svg) {
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), line = css("--line"), hot = css("--hot");
    const rows = POPE[split], X0 = 120, W0 = 330, Y0 = 18, rh = 50;
    [0, 50, 100].forEach(v => { const x = X0 + W0 * v / 100; svgEl("line", { x1: x, y1: Y0 - 6, x2: x, y2: Y0 + rh * 5, stroke: line, "stroke-width": 0.6 }, svg); txt(svg, { x, y: Y0 + rh * 5 + 14, "font-size": 10, "text-anchor": "middle" }, v + "%", `fill:${mut}`); });
    rows.forEach((r, i) => {
      const y = Y0 + i * rh;
      txt(svg, { x: 0, y: y + 18, "font-size": 12 }, POPE_MODELS[i], `fill:${ink}`);
      svgEl("rect", { x: X0, y, width: W0 * r[0] / 100, height: 14, fill: acc }, svg);
      txt(svg, { x: X0 + W0 * r[0] / 100 + 4, y: y + 11, "font-size": 11 }, `accuracy ${r[0].toFixed(1)}`, `fill:${ink}`);
      svgEl("rect", { x: X0, y: y + 18, width: W0 * r[4] / 100, height: 14, fill: hot, opacity: 0.75 }, svg);
      txt(svg, { x: X0 + 4, y: y + 44, "font-size": 11 }, `says yes ${r[4].toFixed(1)}% · F1 ${r[3].toFixed(1)}`, `fill:${mut}`);
    });
    const sp = ["random", "popular", "adversarial"][split];
    return `Split: ${sp}. 50% of the answers should be yes. A constant "yes" scores accuracy 50.0 and F1 66.7. LLaVA-1.5-7B (from its own paper, F1 only): ${LLAVA15_F1[split]}.`;
  }
  function drawMMVP(svg) {
    const ink = css("--ink"), mut = css("--muted"), acc = css("--accent"), hot = css("--hot"), line = css("--line");
    const X0 = 110, W0 = 340, rh = 25;
    MMVP.forEach((r, i) => {
      const y = 10 + i * rh, base = r[0] === "Human" || r[0] === "Random guess";
      txt(svg, { x: 0, y: y + 13, "font-size": 12 }, r[0], `fill:${ink}`);
      svgEl("rect", { x: X0, y, width: W0 * r[1] / 100, height: 16, fill: base ? line : (r[1] <= 25 ? hot : acc), opacity: base ? 1 : 0.85 }, svg);
      txt(svg, { x: X0 + W0 * r[1] / 100 + 4, y: y + 13, "font-size": 11 }, r[1].toFixed(1), `fill:${mut}`);
    });
    return "MMVP: 150 CLIP-blind pairs, two questions with two options each; a pair counts only if both answers are right (random: 25%). Red: at or below random.";
  }
  function render() {
    const svg = $("#ve4EvSvg"); svg.innerHTML = "";
    $("#ve4EvMc").hidden = view !== 0; $("#ve4EvSc").hidden = view !== 1;
    const out = view === 0 ? drawMMStar(svg) : view === 1 ? drawPOPE(svg) : drawMMVP(svg);
    $("#ve4EvOut").textContent = out;
    $("#ve4EvCap").textContent = ["Source: MMStar paper (Chen et al., 2024), table 3; Qwen-VL-Chat from its table 7. \"LLM alone\" is the base language model given the question only; \"no image\" is the multimodal model with the image removed. MMB is scored with CircularEval, so random choice scores 0.",
      "Source: POPE paper (Li et al., 2023), table 3: 500 COCO images, 3 present and 3 absent objects each; absent objects sampled at random, from the most frequent objects, or from frequent co-occurrences.",
      "Source: Eyes Wide Shut (Tong et al., 2024), table of MMVP results."][view];
  }
  return {
    init() {
      segInit("ve4EvV", view, v => { view = v; render(); });
      segInit("ve4EvM", model, v => { model = v; render(); });
      segInit("ve4EvS", split, v => { split = v; render(); });
      render();
    }, render, MMSTAR, POPE
  };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Three ways to join an image to a language model", "Cross-attention layers inside the LM (Flamingo, Llama 3.2 Vision); visual tokens concatenated with text tokens (BLIP-2, LLaVA, Qwen2-VL); native early fusion with raw patches or image tokens (Fuyu, Chameleon)."],
  ["Flamingo's two new parts", "A Perceiver Resampler (learned queries → 64 visual tokens per image) and gated cross-attention + FFN blocks between frozen LM layers, scaled by tanh(α) with α = 0 at start. Flamingo-80B: one every 7th layer of a frozen Chinchilla 70B."],
  ["BLIP-2's Q-Former", "188 M parameters, 32 learned queries × 768. Stage 1 with a frozen image encoder: ITC, image-grounded generation, ITM with three attention masks. Stage 2: FC to the LM width, prepended as soft prompts to a frozen LLM."],
  ["LLaVA in one line", "CLIP ViT-L/14 patch features × one linear W into Vicuna's input; 158 K instructions written by text-only GPT-4 from captions and boxes; stage 1 trains W only, stage 2 W + LLM; loss on answer tokens."],
  ["LLaVA-1.5's three changes", "Two-layer MLP connector; CLIP ViT-L at 336 px (576 tokens); academic VQA/OCR/region data with format prompts (\"Answer the question using a single word or phrase.\"). About one day on 8 A100s."],
  ["Cost of a visual token, concatenation", "Like a text token: about 2P FLOPs (12.95 GFLOPs for Vicuna-7B) in prefill plus attention, and 2·L·n_kv·d_h values in the KV cache (512 KiB for Vicuna-7B, 56 KiB for Qwen2-7B in 16 bits)."],
  ["Pixel shuffle with r = 2", "Concatenate each 2 × 2 block of patch features: tokens ÷ 4, width × 4, nothing lost; the MLP projector's first matrix grows 4×. InternVL 1.5: 1,024 → 256 tokens per 448 px tile."],
  ["Token counts to remember", "LLaVA-1.5: 576. LLaVA-NeXT: 5 × 576 = 2,880 for a 2 × 2 grid plus base view, before padding removal and row-end tokens. InternVL 1.5: 256 per tile + thumbnail. Qwen2-VL: (H/28)(W/28) + 2, so 66 for 224 px. Flamingo: 64; BLIP-2: 32."],
  ["What MM1 and Idefics2 found", "Resolution and token count matter more than connector type; upgrading the LLM helped more than upgrading the encoder (+5.1 against +3.3); cross-attention wins frozen, concatenation wins with LoRA; image splitting helps text-heavy tasks."],
  ["CLIP-blind pairs (MMVP)", "Image pairs with CLIP cosine > 0.95 but DINOv2 < 0.6. 150 pairs, two binary questions each, pair scored only if both right: humans 95.7, random 25, GPT-4V 38.7, LLaVA-1.5 24.7."],
  ["MMStar's two problems", "Many questions need no image (GeminiPro, text only, 42.9% on MMMU) and training leaks benchmarks (Sphinx-X-MoE without the image beats its own LLM by 17.9 on MMMU). Metrics: multimodal gain and multimodal leakage."],
  ["POPE in one line", "\"Is there a <object> in the image?\" for 3 present and 3 absent objects per image; absent ones random, popular or co-occurring. Report the yes-ratio: always-yes gives 50% accuracy, F1 66.7."]
];

/* ================= quiz ================= */
const QS = [
  { id: "join", type: "single", diff: 1,
    stem: "<p>In LLaVA, where does the image enter the language model?</p>",
    options: [
      ["As keys and values of new cross-attention layers inserted every few blocks.", "That is Flamingo and Llama 3.2 Vision. LLaVA adds no layers to the LM."],
      ["As projected patch features placed in the LM's input sequence next to the text tokens.", "Correct. A linear (later MLP) projection maps each patch feature to the word-embedding width; the LM's own self-attention mixes them with the words."],
      ["As one pooled vector compared with the answer's embedding by a dot product.", "That is late fusion as in CLIP (12.1); it cannot generate free-form answers."],
      ["As discrete image tokens from a VQ tokenizer, learned from scratch by the LM.", "That is Chameleon's early fusion."]
    ], correct: [1],
    explain: "<p>LLaVA is the simplest concatenation design: encoder → projection → LM input.</p>" },
  { id: "qwentok", type: "numeric", diff: 1,
    stem: "<p>Qwen2-VL encodes a 448 × 448 image at patch size 14, merges every 2 × 2 group of patch tokens into one, and adds a start and an end marker. How many tokens does the image occupy in the language model?</p>",
    answer: 258, tol: 0, unit: "tokens",
    mistakes: { 256: "That forgets the two markers (vision start and end).", 1024: "That is the number of patch tokens before the 2 × 2 merge.", 1026: "1,024 patch tokens plus markers: the merge divides by 4 first.", 66: "66 is the count for a 224 × 224 image." },
    explain: "<p>448 / 28 = 16 merged tokens per side, 16² = 256, plus 2 markers = 258. The paper's example: 224 × 224 → 64 + 2 = 66.</p>" },
  { id: "gate", type: "single", diff: 2,
    stem: "<p>Flamingo multiplies the output of each new cross-attention block by tanh(α), with α initialized to 0. What does this achieve?</p>",
    options: [
      ["It makes the model identical to the frozen language model at the start of training, so new layers add vision gradually without disrupting it.", "Correct. tanh(0) = 0, so every new block adds nothing at step 0; the gate opens as training finds visual information useful."],
      ["It blocks gradients to the new layers until α becomes positive.", "No: the derivative of tanh at 0 is 1, so gradients flow at full strength from the first step."],
      ["It normalizes the visual tokens to unit length.", "Normalization is a different mechanism; the gate scales the block's whole output."],
      ["It lets the model skip images it does not need for a given prompt.", "α is a learned scalar per layer, the same for every input; it does not depend on the prompt."]
    ], correct: [0],
    explain: "<p>Zero-initialized branches (Flamingo's gates, LoRA's B, ControlNet's zero convolutions) keep a pretrained model unchanged at step 0.</p>" },
  { id: "fixedk", type: "multi", diff: 2,
    stem: "<p>Which connectors output the same number of visual tokens whatever the image resolution? Select all that apply.</p>",
    options: [
      ["Flamingo's Perceiver Resampler.", "Correct: 64 learned latents, always 64 outputs."],
      ["BLIP-2's Q-Former.", "Correct: 32 queries, always 32 outputs of width 768."],
      ["LLaVA-1.5's two-layer MLP.", "No: one output per patch, so the count grows with the number of patches."],
      ["Pixel shuffle with r = 2 followed by an MLP.", "No: it divides the patch count by 4, but that count still grows with resolution."],
      ["Qwen2-VL's 2 × 2 MLP merger.", "No: (H/28)(W/28) tokens, growing with the image."]
    ], correct: [0, 1],
    explain: "<p>Cross-attention with k learned queries gives k outputs regardless of N (M2). Fixed counts are cheap and predictable but lose fine, numerous details like text.</p>" },
  { id: "kv", type: "numeric", diff: 2,
    stem: "<p>Vicuna-7B has 32 layers, 32 key–value heads of dimension 128. A LLaVA-1.5 prompt holds 576 visual and 64 text tokens. How large is the KV cache in 16-bit precision, in MiB?</p>",
    answer: 320, tol: 1, unit: "MiB",
    mistakes: { 160: "That counts only keys or only values; both are cached.", 640: "That uses 4 bytes per number (32-bit).", 288: "That forgets the 64 text tokens.", 35: "That is Qwen2-7B with 4 KV heads." },
    explain: "<p>Per token: 2 (K and V) × 32 layers × 32 heads × 128 × 2 bytes = 524,288 B = 512 KiB. × 640 tokens = 320 MiB.</p>" },
  { id: "pope", type: "single", diff: 2,
    stem: "<p>On POPE's random split, a model reports F1 = 66.7 and a yes-ratio of 100%. What should you conclude?</p>",
    options: [
      ["It answers yes to every question: precision 50%, recall 100%, accuracy 50%; it has learned nothing about object presence.", "Correct. With 50% positives, always-yes gives exactly these numbers. MultiModal-GPT scored 50.03 accuracy with a 99.97% yes-ratio."],
      ["It is a decent model; 66.7 F1 is well above random.", "Random guessing with a balanced coin gives F1 = 50, but a constant yes gives 66.7: F1 alone hides the bias."],
      ["It hallucinates only on popular objects.", "This is the random split, and a constant answer does not depend on the object."],
      ["Its recall is too low.", "Recall is 100%; precision is the problem."]
    ], correct: [0],
    explain: "<p>Accuracy = recall + 50% − yes-ratio on POPE's balanced sets. Always read the yes-ratio next to F1.</p>" },
  { id: "intern", type: "numeric", diff: 3,
    stem: "<p>InternVL 1.5 processes a 1,920 × 1,080 screenshot with at most 12 tiles of 448 px. It picks the grid of i × j ≤ 12 tiles whose aspect ratio is closest to the image's, adds a thumbnail when there is more than one tile, and represents each view with 256 tokens after pixel shuffle. How many visual tokens?</p>",
    answer: 2304, tol: 0, unit: "tokens",
    mistakes: { 2048: "That forgets the thumbnail.", 3328: "That uses 12 tiles plus the thumbnail; the grid is chosen by aspect ratio, not by the maximum.", 1792: "That is the 3 × 2 grid (ratio 1.5); 4 × 2 (ratio 2.0) is closer to 1.78.", 9216: "That counts 1,024 tokens per view, before pixel shuffle." },
    explain: "<p>Ratio 1.78: 4 × 2 is off by 0.22, 3 × 2 by 0.28, so 8 tiles + thumbnail = 9 views × 256 = 2,304.</p>" },
  { id: "hist", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, oldest first.</p>",
    items: ["Bottom-up and top-down attention (detector region features)", "Frozen (a frozen 7 B LM with two image prefix embeddings)", "Flamingo (resampler and gated cross-attention)", "BLIP-2 (Q-Former between frozen models)", "LLaVA (linear projection, GPT-4-written instructions)", "Qwen2-VL (native resolution, M-RoPE)"],
    start: [3, 5, 0, 4, 2, 1],
    explain: "<p>2018 (bottom-up top-down), 2021 (Frozen), 2022 (Flamingo), January 2023 (BLIP-2), April 2023 (LLaVA), 2024 (Qwen2-VL).</p>" },
  { id: "mask", type: "code", diff: 2,
    stem: "<p>A training script builds labels for a conversation. <code>assistant_spans</code> lists the [start, end) positions of the assistant's answers. <code>IGNORE</code> marks positions without loss.</p><pre><code>labels = input_ids.clone()\nfor start, end in assistant_spans:\n    labels[start:end] = IGNORE</code></pre><p>What does this train?</p>",
    options: [
      ["The intended behaviour: loss on the answers only.", "No: it sets IGNORE on exactly the answers."],
      ["The opposite of the intent: loss on the system prompt, the questions and the image placeholder positions, none on the answers.", "Correct. Start from all-IGNORE and copy input_ids into the answer spans (plus the end marker) instead."],
      ["Nothing, because the attention mask hides the answers.", "Labels and attention are separate: this mask changes only which positions have targets."],
      ["Correct behaviour for single-turn data, wrong for multi-turn data.", "It is wrong for both: in every case the answers carry no loss."]
    ], correct: [1],
    explain: "<p>Mask the loss, not the attention: targets only on assistant tokens and the stop marker (M5), and no targets at image positions.</p>" },
  { id: "idefics", type: "single", diff: 3,
    stem: "<p>Idefics2 compared cross-attention with a fully autoregressive (concatenation) design using the same backbones and data. What did it find?</p>",
    options: [
      ["Concatenation was better in every setting.", "With frozen backbones, cross-attention scored higher (66.7 against 60.3)."],
      ["Cross-attention was better with frozen backbones; with LoRA-adapted backbones the fully autoregressive design was better (69.5 against 67.3) despite 1.3 B fewer trainable parameters.", "Correct. Fully unfreezing the autoregressive model made the loss diverge; LoRA kept it stable."],
      ["Both designs scored within 0.5 points in every setting.", "The gaps were 6.4 points frozen and 2.2 points with LoRA."],
      ["Cross-attention was better with LoRA because its extra parameters were trained.", "It had more trainable parameters but scored lower with LoRA."]
    ], correct: [1],
    explain: "<p>Choose cross-attention when the LM must stay frozen; choose concatenation when you can adapt the LM.</p>" },
  { id: "leak", type: "multi", diff: 3,
    stem: "<p>You evaluate a new vision–language model on a multiple-choice benchmark. Which observations point to training-data leakage rather than to a benchmark that needs no image? Select all that apply.</p>",
    options: [
      ["The model with the image removed scores far above its own base LLM given the same questions.", "Correct: MMStar's multimodal leakage, ML = max(0, S_no-image − S_LLM). The multimodal training taught answers to these questions."],
      ["The base LLM alone already scores far above random.", "That says the questions are answerable from text or knowledge: the benchmark needs no image. It is not leakage by the multimodal training."],
      ["The model's score barely changes when the image is removed, and both are close to the base LLM's.", "That is a benchmark testing language, not leakage."],
      ["The model gets many answers right without the image on questions whose answer can only be read from the picture.", "Correct: if the answer is not inferable from text, getting it right blind means it was memorized."]
    ], correct: [0, 3],
    explain: "<p>Separate the two: blind-answerable questions show up in the base LLM's score; leakage shows up as the multimodal model without the image beating its own base LLM (Sphinx-X-MoE: 43.6 against 25.7 on MMMU).</p>" },
  { id: "thumb", type: "single", diff: 1,
    stem: "<p>Why do tiling models (LLaVA-NeXT, InternVL 1.5) add a low-resolution view of the whole image to the tiles?</p>",
    options: [
      ["Tiles are encoded independently, so no view shows the whole layout or objects cut by tile borders; the thumbnail gives global context cheaply.", "Correct. One extra view costs 576 or 256 tokens against several tiles."],
      ["The thumbnail replaces the tiles when the image is large.", "Both are used together."],
      ["The encoder cannot process tiles without a reference image.", "Each tile is a normal image to the encoder."],
      ["It reduces the number of tokens.", "It adds a view, so it adds tokens."]
    ], correct: [0],
    explain: "<p>Tiles give pixels, the thumbnail gives context.</p>" },
  { id: "blind", type: "single", diff: 3,
    stem: "<p>MMVP selects image pairs whose CLIP embeddings have cosine similarity above 0.95 while DINOv2's are below 0.6. Leading multimodal models then score near the 25% random level on questions about the differences. What is the best explanation?</p>",
    options: [
      ["The language models are too small to reason about the questions.", "GPT-4V and Gemini, with very large LMs, scored 38.7 and 40.7, far below humans' 95.7."],
      ["The questions are ambiguous; humans also disagree.", "Humans scored 95.7%."],
      ["The visual tokens from CLIP-style encoders barely differ between the two images, because the contrastive objective did not need to keep details such as orientation or counts; the LM cannot answer about information it never received.", "Correct. Adding DINOv2 tokens (Interleaved MoF) raised LLaVA from 5.5 to 16.7 on MMVP."],
      ["DINOv2 is a better encoder in general, so CLIP should never be used.", "Cambrian-1 found language-supervised encoders better overall, especially on OCR and charts; DINOv2 helps on vision-centric tasks."]
    ], correct: [2],
    explain: "<p>An encoder keeps what its objective rewards; captions rarely state orientation or counts.</p>" },
  { id: "align", type: "single", diff: 1,
    stem: "<p>In LLaVA's first training stage, only the projection W is trained, on image–caption pairs. Why not train the language model from the start?</p>",
    options: [
      ["At initialization W maps image features to meaningless vectors; training the LM on them would push large, useless gradients into its weights. Aligning W first makes the visual tokens readable by the frozen LM.", "Correct. It is the multimodal version of LP-FT (lesson 4.5)."],
      ["The language model cannot be trained on images at all.", "Stage 2 trains it."],
      ["Captions are too short to train a language model.", "Length is not the reason."],
      ["To save memory only; results would be the same.", "Memory is saved, but the main reason is not damaging the LM with a random connector."]
    ], correct: [0],
    explain: "<p>Align, then tune.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "xcmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare Flamingo-style cross-attention with LLaVA-style visual tokens in the input sequence. Which would you choose for (a) adding image understanding to a chat model already in production whose text behaviour must not change, and (b) a new open model where you control all training?",
    model: "<p>Cross-attention inserts new layers between the LM's blocks; text tokens attend to visual features as keys and values; visual tokens never pass through the LM's own layers. With zero-initialized tanh gates the model equals the frozen LM at step 0 and text behaviour is preserved by construction (Flamingo; Llama 3.2 Vision froze its Llama 3.1 text model). A visual token costs one K and V projection per cross-attention layer: for Vicuna-7B shapes with one layer every 4 blocks, about 0.54 GFLOPs against 12.95 for a concatenated token, and the cache stores visual keys in 8 layers, not 32. It adds parameters (about the size of one LM layer per cross-attention layer) and a custom inference path.</p><p>Concatenation reuses the LM, its cache and tooling; every layer attends to every visual token with full capacity. Idefics2 found cross-attention better with frozen backbones (66.7 against 60.3) and concatenation better with LoRA (69.5 against 67.3) with 1.3 B fewer trainable parameters.</p><p>(a) Cross-attention with a frozen LM, gated layers, and regression tests on text tasks. (b) Concatenation with an MLP connector, LoRA or careful unfreezing, and a token budget set by the resolution needs.</p>",
    must: ["Where the image enters in each design", "Frozen LM preserved by gates initialized to zero", "Cost per visual token: K/V projections in a few layers vs a full pass", "Idefics2's frozen vs LoRA result"],
    nice: ["KV cache numbers or formula (M1)"],
    senior: ["Mentions inference-stack cost of custom layers and many-image prompts as a reason for cross-attention"],
    flags: ["Claims concatenation is always better", "Ignores that cross-attention adds parameters"],
    follow: ["How does grouped-query attention change the memory argument?", "How would you test that text behaviour did not regress?"] },
  { id: "mcost", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the prefill FLOPs and KV-cache size that one image adds to a concatenation-style model, and compute them for LLaVA-1.5 (576 visual tokens, 64 text tokens, Vicuna-7B: 32 layers, width 4,096, 32 KV heads, FFN 11,008). What changes with LLaVA-NeXT's 2,880 tokens?",
    model: "<p>Per layer weights: 4d² (Q, K, V, O with full KV heads) + 3·d·ffn (SwiGLU) = 67.1 M + 135.3 M = 202.4 M; × 32 = 6.48 B. Prefill ≈ 2P·T + 2·L·d·T² (causal attention: about T²/2 pairs, 4d FLOPs per pair). T = 640: 12.95 G × 640 = 8.29 T plus 0.11 T attention = 8.40 TFLOPs, against 0.83 for the text alone. KV cache per token: 2 · L · n_kv · d_h · 2 bytes = 2 · 32 · 32 · 128 · 2 = 512 KiB; 640 tokens = 320 MiB. With 2,880 visual tokens: T = 2,944, 40.4 TFLOPs (attention 5.6%) and 1,472 MiB. Weight FLOPs grow linearly with tokens, attention quadratically, so at very large token counts (15,000+) attention becomes a large share (about 19% for Qwen2-7B at 15,618 tokens).</p>",
    must: ["Per-token weight FLOPs ≈ 2P", "Attention term quadratic in T", "KV formula 2·L·n_kv·d_h·bytes", "Correct numbers within rounding"],
    nice: ["Grouped-query attention cuts KV (Qwen2-7B: 56 KiB/token)"],
    senior: ["Connects the numbers to latency (time to first token) and batch capacity"],
    flags: ["Forgets that K and V are both cached", "Counts embeddings as compute per token"],
    follow: ["How does the encoder's own cost compare?", "What would pixel shuffle change?"] },
  { id: "dyes", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your fine-tuned vision–language model describes product photos for a marketplace. Sellers complain that descriptions mention items not in the photo (\"comes with a charger\", \"includes a case\"). On an internal yes/no test, the model says yes 92% of the time. Debug it.",
    model: "<p>1. Measure: build a balanced POPE-style set from your own catalogue (present and absent accessories, absent ones chosen from frequent co-occurrences), report accuracy, F1 and yes-ratio; and CHAIR-style rates on generated descriptions. 2. Blind baseline: run with the image removed; if answers barely change, the model relies on language priors (\"phones come with chargers\"), a shortcut. 3. Data: check the instruction data's balance; if questions and descriptions were generated from listings that mention accessories, the model learned the prior. Add negative questions with \"no\" answers and descriptions that state only visible items. 4. Evidence: check resolution and token budget (are small accessories visible after resizing?), and the encoder's blind spots. 5. Decoding and format: shorter, structured outputs (a list of visible items) hallucinate less than long prose; ask for \"not visible\" explicitly. 6. Guardrails: verify claimed items with an open-vocabulary detector (12.3) before publishing, and route low-confidence cases to review. Track yes-ratio and hallucination rate per category after the fix.</p>",
    must: ["Balanced yes/no evaluation with yes-ratio", "Blind baseline to detect language priors", "Fix the data: negatives and visible-only descriptions", "Production check, e.g. a detector"],
    nice: ["Co-occurrence-based negatives (POPE adversarial)"],
    senior: ["Per-category monitoring and the cost of a false claim vs a missing one"],
    flags: ["Only lowers temperature", "Reports F1 without yes-ratio"],
    follow: ["How would you set the operating point between omissions and hallucinations?", "Would a larger LLM fix it?"] },
  { id: "sreceipt", code: "S", label: "System design", diff: 3,
    prompt: "Design a vision–language model that answers questions about phone screenshots and receipts for a support assistant, at 2 seconds per request on one GPU. Choose the encoder, resolution policy, connector, LLM size, training data and evaluation.",
    model: "<p>Requirements first: text 10–14 px tall in 1,080 × 2,400 phone screenshots; answers must be grounded. Resolution: native resolution (Qwen2-VL style) or tiling with a thumbnail; size the budget so the smallest text stays around 10+ px after resizing (tiling planner). A 1,080 × 2,400 screenshot at native resolution with a 2 × 2 merge is about 3,360 tokens: for a 7 B model about 47 TFLOPs of prefill, some 0.15 s at 300 TFLOP/s effective; a 70 B model would need about 480 TFLOPs, over 1.5 s before the first answer token. Encoder: language-supervised (SigLIP-class) for OCR strength; unfreeze with a small learning rate given enough document data. Connector: MLP with 2 × 2 merge; no resampler (loses text). LLM: 7–8 B with GQA to keep the cache small. Data: alignment on captions, then OCR, screenshot, receipt and chart data with short-answer format prompts, plus general instructions and text-only data against forgetting; synthetic receipts with known fields. Evaluation: in-house set with field-level accuracy, unanswerable questions, a blind baseline, and hallucination checks; validate numbers with rules (totals add up). Serve with a token cap per image and a fallback to OCR + LLM if confidence is low.</p>",
    must: ["Resolution policy tied to text size", "Token budget estimate vs latency", "Connector that keeps one token per small block", "Evaluation with blind baseline and unanswerable cases"],
    nice: ["GQA or small KV cache for throughput"],
    senior: ["Fallback path and rule-based validation of extracted values"],
    flags: ["Uses a 32-token resampler for OCR", "Downscales screenshots to 336 px"],
    follow: ["How do you handle a 10-page PDF?", "How would prompt injection in a screenshot be handled? (12.7)"] },
  { id: "pmmvp", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Discuss \"Eyes Wide Shut\" (MMVP): what did it show, how was the benchmark built, and what are its limits?",
    model: "<p>Built from CLIP-blind pairs: image pairs whose CLIP ViT-L/14 embeddings have cosine above 0.95 while DINOv2's are below 0.6, mined from ImageNet and LAION-Aesthetics; 150 pairs, 300 images, one two-option question per image, a pair counted only if both are right (random 25%). Humans 95.7%; GPT-4V 38.7%, Gemini 40.7%, LLaVA-1.5 24.7%, InstructBLIP 16.7%. Nine failure patterns, including orientation, counting, relations, colour, viewpoint and text. Mixing DINOv2 tokens with CLIP tokens (Interleaved MoF) improved MMVP (LLaVA 5.5 → 16.7) with little loss in instruction following. Limits: small (150 pairs), so confidence intervals are wide; the selection uses DINOv2 itself, which biases the benchmark in DINOv2's favour; two-option questions with pair scoring; models of 2024 onwards with higher resolution and other encoders have moved on. Cambrian-1 broadened the study to 23 encoders and built CV-Bench (2,638 questions).</p>",
    must: ["CLIP-blind pair construction", "Pair-level scoring and the 25% baseline", "Headline numbers vs humans", "The DINOv2 mixing result"],
    nice: ["Failure pattern categories"],
    senior: ["Selection bias from using DINOv2 to build the set, and sample size"],
    flags: ["Concludes CLIP encoders are useless", "Confuses MMVP with MMStar"],
    follow: ["How would you test your own product for CLIP-blind failures?", "Why did language-supervised encoders still win overall in Cambrian-1?"] }
];

Course.lesson({
  id: "m12-l04",
  setup() {
    Conn.init(); Tile.init(); Tok.init(); Eval.init();
    Course.onTheme(() => { Conn.render(); Tile.render(); Tok.render(); Eval.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
