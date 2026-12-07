/* Lesson 10.5 · Hierarchical transformers */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
/* SVG text: the engine's svg.diag text rule overrides a fill attribute, so colour and size go in an inline style */
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a.fs) { st.push("font-size:" + a.fs + "px"); delete a.fs; }
  if (a.fw) { st.push("font-weight:" + a.fw); delete a.fw; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const G3 = (v) => v >= 1e12 ? (v / 1e12).toFixed(2) + " T" : v >= 1e9 ? (v / 1e9).toFixed(v >= 1e11 ? 0 : v >= 1e10 ? 1 : 2) + " G" : (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + " M";
const MB = (bytes) => bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + " GB" : bytes >= 1e7 ? Math.round(bytes / 1e6) + " MB" : (bytes / 1e6).toFixed(bytes >= 1e6 ? 1 : 2) + " MB";
const pal = () => ({ a: css("--accent"), h: css("--hot"), g: css("--good"), b: css("--bad"), w: css("--w3"), mu: css("--muted"), li: css("--line"), ink: css("--ink"), su: css("--surface"), sk: css("--sunk") });

/* ================= cost model (multiply-adds); same formulas as the lesson's M1 and M4 ================= */
const ceil = Math.ceil;
function attnLayer(kind, h, w, C, o) {
  o = o || {};
  const N = h * w;
  if (kind === "global") return { proj: 4 * N * C * C, attn: 2 * N * N * C, keys: N, score: N * N };
  if (kind === "window") {
    const M = o.M, Np = ceil(h / M) * M * ceil(w / M) * M;
    return { proj: 4 * Np * C * C, attn: 2 * Np * M * M * C, keys: M * M, score: Np * M * M };
  }
  if (kind === "sra") {
    const R = o.R, Nk = R > 1 ? Math.floor(h / R) * Math.floor(w / R) : N;
    return { proj: 2 * N * C * C + 2 * Nk * C * C + (R > 1 ? Nk * R * R * C * C : 0), attn: 2 * N * Nk * C, keys: Nk, score: N * Nk };
  }
  if (kind === "lsra") { const Nk = 49; return { proj: 2 * N * C * C + 3 * Nk * C * C, attn: 2 * N * Nk * C, keys: Nk, score: N * Nk }; }
  if (kind === "pool") { const s = o.s, Nk = ceil(h / s) * ceil(w / s); return { proj: 4 * N * C * C + 2 * Nk * 9 * C, attn: 2 * N * Nk * C, keys: Nk, score: N * Nk }; }
}
const tot = (a) => a.proj + a.attn;

function swinNet(H, W) {
  const depths = [2, 2, 6, 2], st = []; let h = ceil(H / 4), w = ceil(W / 4), C = 96, macs = h * w * 48 * C;
  for (let s = 0; s < 4; s++) {
    let m = s === 0 ? macs : 0, att = 0, score = 0;
    if (s > 0) { h = ceil(h / 2); w = ceil(w / 2); m += h * w * 4 * (C / 2) * C; }
    const M = Math.min(7, h, w);
    for (let b = 0; b < depths[s]; b++) { const a = attnLayer("window", h, w, C, { M }); m += tot(a) + 8 * h * w * C * C; att += a.attn; score = a.score; }
    st.push({ stride: 4 << s, h, w, C, blocks: depths[s], macs: m, att, keys: String(M * M), score, mix: `window ${M}×${M}, shifted` });
    if (s < 3) C *= 2;
  }
  return st;
}
function pvtNet(H, W, E, name) {
  const Cs = [64, 128, 320, 512], depths = [3, 4, 6, 3], Rs = [8, 4, 2, 1], st = []; let h = 0, w = 0, Cin = 3;
  for (let s = 0; s < 4; s++) {
    const C = Cs[s], k = s === 0 ? 7 : 3;
    h = s === 0 ? Math.floor((H - 1) / 4) + 1 : Math.floor((h - 1) / 2) + 1;
    w = s === 0 ? Math.floor((W - 1) / 4) + 1 : Math.floor((w - 1) / 2) + 1;
    const N = h * w; let m = N * k * k * Cin * C, att = 0, a = null;
    for (let b = 0; b < depths[s]; b++) { a = attnLayer("sra", h, w, C, { R: Rs[s] }); m += tot(a) + 2 * E[s] * N * C * C + 9 * E[s] * N * C; att += a.attn; }
    st.push({ stride: 4 << s, h, w, C, blocks: depths[s], macs: m, att, keys: comma(a.keys), score: a.score, mix: Rs[s] > 1 ? `keys from a ÷${Rs[s]} map` : "global" });
    Cin = C;
  }
  return st;
}
function vitdetNet(H, W, all) {
  const h = ceil(H / 16), w = ceil(W / 16), N = h * w, C = 768, glob = all === "global" ? [...Array(12).keys()] : all === "window" ? [] : [2, 5, 8, 11];
  let m = N * 768 * C, att = 0, sg = 0, sw = 0;
  for (let b = 0; b < 12; b++) {
    const g = glob.includes(b), a = g ? attnLayer("global", h, w, C) : attnLayer("window", h, w, C, { M: 14 });
    m += tot(a) + 8 * N * C * C; att += a.attn; if (g) sg = a.score; else sw = a.score;
  }
  return [{ stride: 16, h, w, C, blocks: 12, macs: m, att, keys: glob.length === 12 ? comma(N) : `196 · ${comma(N)} in 4`, score: Math.max(sg, sw), mix: glob.length === 12 ? "global" : glob.length ? "8 window 14×14 + 4 global" : "window 14×14" }];
}
function resnetNet(H, W) {
  const conv = (h, w, k, ci, co) => h * w * k * k * ci * co;
  let h = ceil(H / 2), w = ceil(W / 2); const stem = conv(h, w, 7, 3, 64); h = ceil(h / 2); w = ceil(w / 2);
  const st = []; let cin = 64; const widths = [64, 128, 256, 512], depths = [3, 4, 6, 3];
  for (let s = 0; s < 4; s++) {
    const wd = widths[s], co = 4 * wd; let m = s === 0 ? stem : 0;
    for (let b = 0; b < depths[s]; b++) {
      const str = (b === 0 && s > 0) ? 2 : 1, ho = ceil(h / str), wo = ceil(w / str);
      m += conv(h, w, 1, cin, wd) + conv(ho, wo, 3, wd, wd) + conv(ho, wo, 1, wd, co) + (b === 0 ? conv(ho, wo, 1, cin, co) : 0);
      h = ho; w = wo; cin = co;
    }
    st.push({ stride: 4 << s, h, w, C: co, blocks: depths[s], macs: m, att: 0, keys: "9 (3×3)", score: 0, mix: "3×3 convolution" });
  }
  return st;
}
const NETS = [
  { name: "Swin-T", f: (H, W) => swinNet(H, W) },
  { name: "PVTv2-B2", f: (H, W) => pvtNet(H, W, [8, 8, 4, 4]) },
  { name: "MiT-B2", f: (H, W) => pvtNet(H, W, [4, 4, 4, 4]) },
  { name: "ViTDet-B", f: (H, W) => vitdetNet(H, W, "mix") },
  { name: "ResNet-50", f: (H, W) => resnetNet(H, W) }
];

/* ================= windows, shifted windows, cyclic shift ================= */
const Win = (function () {
  let G = 8, M = 4, L = 2, view = 0, sel = [2, 3];
  const fd = (a, b) => Math.floor(a / b);
  const s = () => M / 2;
  const W = (r, c) => fd(r, M) * 100 + fd(c, M);
  const SW = (r, c) => fd(r - s(), M) * 100 + fd(c - s(), M);      /* shifted window id; partial at borders = masked cyclic window */
  const band = (x) => x < G - M ? 0 : x < G - s() ? 1 : 2;
  const region = (r, c) => 3 * band(r) + band(c);
  function members(fn, id) { const out = []; for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) if (fn(i, j) === id) out.push(i * G + j); return out; }
  function compute() {
    const [r, c] = sel;
    const inW = members(W, W(r, c)), inSW = members(SW, SW(r, c));
    let S = new Set([r * G + c]);
    for (let k = L - 1; k >= 0; k--) {
      const fn = k % 2 === 0 ? W : SW, ids = new Set(), next = new Set();
      S.forEach(t => ids.add(fn(fd(t, G), t % G)));
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) if (ids.has(fn(i, j))) next.add(i * G + j);
      S = next;
    }
    const nW = (G / M) ** 2, nPad = (G / M + 1) ** 2, masked = 2 * (G / M) - 1;
    /* cyclic view: rolled position of the selected token, its window and that window's mask */
    const rr = (r - s() + G) % G, rc = (c - s() + G) % G, wr = fd(rr, M), wc = fd(rc, M);
    const tok = [];   /* tokens of the rolled window, row-major; regions are labelled on the rolled map's coordinates, as in the official code */
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const pr = wr * M + i, pc = wc * M + j, orr = (pr + s()) % G, oc = (pc + s()) % G; tok.push({ pr, pc, orr, oc, reg: region(pr, pc) }); }
    const regs = [...new Set(tok.map(t => t.reg))];
    let allowed = 0; tok.forEach(a => tok.forEach(b => { if (a.reg === b.reg) allowed++; }));
    const selIdx = tok.findIndex(t => t.orr === r && t.oc === c);
    const selAllowed = tok.filter(t => t.reg === tok[selIdx].reg).length;
    return { inW, inSW, reach: S, nW, nPad, masked, wr, wc, rr, rc, tok, regs, allowed, selIdx, selAllowed };
  }
  function render() {
    const R = compute(), P = pal(), svg = $("#h105WinSvg"); svg.innerHTML = "";
    const S = 192, cs = S / G, Y0 = 30, regCol = [P.a, P.h, P.g, P.w];
    const cell = (ox, i, j, fill, op) => svgEl("rect", { x: ox + j * cs, y: Y0 + i * cs, width: cs, height: cs, fill: fill || P.su, "fill-opacity": fill ? op : 1, stroke: P.li, "stroke-width": 0.6 }, svg);
    const borders = (ox, off) => {
      for (let t = off; t < G; t += M) { if (t === 0) continue;
        svgEl("line", { x1: ox + t * cs, x2: ox + t * cs, y1: Y0, y2: Y0 + S, stroke: P.ink, "stroke-width": 2 }, svg);
        svgEl("line", { x1: ox, x2: ox + S, y1: Y0 + t * cs, y2: Y0 + t * cs, stroke: P.ink, "stroke-width": 2 }, svg); }
      svgEl("rect", { x: ox, y: Y0, width: S, height: S, fill: "none", stroke: P.ink, "stroke-width": 2 }, svg);
    };
    const mark = (ox, i, j) => svgEl("rect", { x: ox + j * cs + 1.5, y: Y0 + i * cs + 1.5, width: cs - 3, height: cs - 3, fill: "none", stroke: P.b, "stroke-width": 2.5 }, svg);
    if (view === 0) {
      const PX = [14, 244, 474], sets = [new Set(R.inW), new Set(R.inSW), R.reach], cols = [P.a, P.h, P.g];
      const titles = [`layer ℓ: ${M}×${M} windows`, `layer ℓ+1: shifted by ${M / 2}`, `reach after ${L} layers`];
      PX.forEach((ox, k) => {
        txt(svg, { x: ox, y: 20, fs: 12, fill: P.mu }, titles[k]);
        for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) cell(ox, i, j, sets[k].has(i * G + j) ? cols[k] : null, 0.5);
        borders(ox, k === 1 ? M / 2 : 0); mark(ox, sel[0], sel[1]);
      });
      txt(svg, { x: 14, y: Y0 + S + 22, fs: 11.5, fill: P.mu }, "thick lines: window borders · red outline: selected token · click a token to select it");
    } else {
      const ox = 14; const sh = s();
      txt(svg, { x: ox, y: 20, fs: 12, fill: P.mu }, `map rolled by ${sh} up and left`);
      const inSel = new Map(R.tok.map(t => [t.pr * G + t.pc, t.reg]));
      for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const rg = inSel.get(i * G + j); cell(ox, i, j, rg === undefined ? null : regCol[R.regs.indexOf(rg)], 0.55); }
      /* seams: where wrapped rows and columns meet */
      [G - sh].forEach(t => {
        svgEl("line", { x1: ox, x2: ox + S, y1: Y0 + t * cs, y2: Y0 + t * cs, stroke: P.b, "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
        svgEl("line", { x1: ox + t * cs, x2: ox + t * cs, y1: Y0, y2: Y0 + S, stroke: P.b, "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg); });
      borders(ox, 0);
      /* windows needing a mask: last row and last column of the window grid */
      for (let a = 0; a < G / M; a++) for (let b = 0; b < G / M; b++) if (a === G / M - 1 || b === G / M - 1) txt(svg, { x: ox + (b + 1) * M * cs - 3, y: Y0 + a * M * cs + 11, "text-anchor": "end", fs: 10, fill: P.b, fw: 700 }, "m");
      mark(ox, R.rr, R.rc);
      /* mask matrix of the selected window */
      const mx = 244, n = M * M, ms = 192 / n;
      txt(svg, { x: mx, y: 20, fs: 12, fill: P.mu }, `mask of this window (${n}×${n})`);
      R.tok.forEach((a, i) => R.tok.forEach((b, j) => {
        const ok = a.reg === b.reg;
        svgEl("rect", { x: mx + j * ms, y: Y0 + i * ms, width: ms, height: ms, fill: ok ? regCol[R.regs.indexOf(a.reg)] : P.sk, "fill-opacity": ok ? 0.6 : 1, stroke: P.li, "stroke-width": n > 4 ? 0.3 : 0.8 }, svg);
      }));
      svgEl("rect", { x: mx, y: Y0 + R.selIdx * ms, width: 192, height: ms, fill: "none", stroke: P.b, "stroke-width": 2 }, svg);
      svgEl("rect", { x: mx, y: Y0, width: 192, height: 192, fill: "none", stroke: P.ink, "stroke-width": 1.5 }, svg);
      txt(svg, { x: mx, y: Y0 + 192 + 16, fs: 11, fill: P.mu }, "rows: queries · columns: keys");
      txt(svg, { x: mx, y: Y0 + 192 + 30, fs: 11, fill: P.mu }, "coloured: 0 (allowed) · grey: −100");
      /* legend */
      const lx = 474;
      txt(svg, { x: lx, y: 20, fs: 12, fill: P.mu }, "regions in this window");
      R.regs.forEach((rg, k) => {
        const n0 = R.tok.filter(t => t.reg === rg).length;
        svgEl("rect", { x: lx, y: 34 + k * 24, width: 16, height: 16, fill: regCol[k], "fill-opacity": 0.6, stroke: P.li }, svg);
        txt(svg, { x: lx + 24, y: 47 + k * 24, fs: 12, fill: P.ink }, `region ${rg}: ${n0} tokens`);
      });
      const ly = 34 + R.regs.length * 24 + 16;
      txt(svg, { x: lx, y: ly, fs: 11.5, fill: P.mu }, "dashed red: seam where rows and");
      txt(svg, { x: lx, y: ly + 15, fs: 11.5, fill: P.mu }, "columns wrapped by the roll meet");
      txt(svg, { x: lx, y: ly + 34, fs: 11.5, fill: P.mu }, "m: window that needs a mask");
      txt(svg, { x: 14, y: Y0 + S + 22, fs: 11.5, fill: P.mu }, "red outline: the selected token after the roll; its window is coloured by original region");
    }
    $("#h105WinRes").innerHTML = view === 0 ? resHTML([
      ["Tokens attended in layer ℓ", String(R.inW.length), `its ${M}×${M} window`],
      ["Tokens attended in layer ℓ+1", String(R.inSW.length), R.inSW.length < M * M ? "a border window: smaller (masked)" : "a full shifted window"],
      [`Reach after ${L} layers`, String(R.reach.size), `of ${G * G} tokens`],
      ["Windows per layer", `${R.nW}`, `shifted with padding: ${R.nPad}; with the cyclic shift: ${R.nW}, of which ${R.masked} need a mask`]
    ]) : resHTML([
      ["Windows after the roll", `${R.nW}`, `padding the shifted grid would need ${R.nPad}`],
      ["Windows that need a mask", `${R.masked}`, `the last row and column of the window grid`],
      ["Regions in this window", `${R.regs.length}`, R.regs.length === 1 ? "all neighbours before the roll: no mask needed" : "tokens from different regions may not attend to each other"],
      ["Allowed pairs in this mask", `${R.allowed} of ${M ** 4}`, `the selected token may attend to ${R.selAllowed} of ${M * M}`]
    ]);
    $("#h105WinCap").textContent = view === 0
      ? "Reach view. Left: the tokens the selected token attends to in a regular-window layer. Middle: in the next, shifted layer; at the borders the shifted window is partial, because tokens wrapped around by the cyclic shift are masked. Right: every input token that can influence the selected token's output after the chosen number of layers (regular and shifted alternating). Click a token or use the sliders."
      : "Cyclic shift view. Left: the map after rolling by M/2 up and left, partitioned into the same windows as the regular layer; the selected token's window is coloured by region. Swin labels three bands of rows and three of columns on the rolled map; tokens with the same label were neighbours before the roll. Middle: that window's attention mask, 0 between tokens of the same region and −100 between different regions. Right: the regions present.";
    $("#h105WinLc").hidden = view !== 0;
    return R;
  }
  function syncSliders() {
    ["#h105WinR", "#h105WinC"].forEach((id, k) => { const el = $(id); el.max = String(G - 1); el.value = String(sel[k]); $(id + "o").textContent = String(sel[k]); });
  }
  function init() {
    segInit("h105WinV", view, v => { view = v; render(); });
    segInit("h105WinG", G, v => { G = v; sel = [Math.min(sel[0], G - 1), Math.min(sel[1], G - 1)]; syncSliders(); render(); });
    segInit("h105WinM", M, v => { M = v; render(); });
    segInit("h105WinL", L, v => { L = v; render(); });
    ["#h105WinR", "#h105WinC"].forEach((id, k) => $(id).addEventListener("input", () => { sel[k] = +$(id).value; $(id + "o").textContent = $(id).value; render(); }));
    const svg = $("#h105WinSvg");
    svg.addEventListener("click", e => {
      const p = svgPt(svg, e), cs = 192 / G;
      const xs = view === 0 ? [14, 244, 474] : [14];
      for (const ox of xs) { const c = Math.floor((p.x - ox) / cs), r = Math.floor((p.y - 30) / cs);
        if (c >= 0 && c < G && r >= 0 && r < G) {
          if (view === 0) sel = [r, c]; else sel = [(r + M / 2) % G, (c + M / 2) % G];   /* rolled position back to the original token */
          syncSliders(); render(); return; } }
    });
    syncSliders(); render();
  }
  return { init, render, set(o) { if (o.G) G = o.G; if (o.M) M = o.M; if (o.L) L = o.L; if (o.view !== undefined) view = o.view; if (o.sel) sel = o.sel; return render(); } };
})();

/* ================= relative position bias indexer ================= */
const Rb = (function () {
  let M = 7, view = 0, target = 16, clickKey = 0, q = [1, 2], k = [4, 0];
  /* Swin V2's table 1 (Swin-T, ImageNet-1K top-1): [without fine-tuning, after fine-tuning] for V1's table, linear CPB, log CPB */
  const V2 = { 8: [[81.7], [81.7], [81.8]], 12: [[79.4, 82.7], [82.0, 82.9], [82.4, 83.2]], 16: [[77.2, 83.0], [81.2, 83.3], [81.7, 83.8]], 20: [[73.2, 83.2], [79.8, 83.6], [80.4, 84.0]], 24: [[68.7, 83.2], [77.6, 83.7], [79.1, 84.2]] };
  const idx = (q, k, M) => (q[0] - k[0] + M - 1) * (2 * M - 1) + (q[1] - k[1] + M - 1);
  function compute() {
    const dr = q[0] - k[0], dc = q[1] - k[1], i = idx(q, k, M);
    return { dr, dc, i, table: (2 * M - 1) ** 2, pairs: M ** 4 };
  }
  function renderTable(svg, P, R) {
    const gx = 14, gy = 34, gs = 210, cs = gs / M;
    txt(svg, { x: gx, y: 22, fs: 12, fill: P.mu }, `window ${M}×${M}`);
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
      const isQ = q[0] === i && q[1] === j, isK = k[0] === i && k[1] === j;
      svgEl("rect", { x: gx + j * cs, y: gy + i * cs, width: cs, height: cs, fill: isQ ? P.a : isK ? P.h : P.su, "fill-opacity": isQ || isK ? 0.55 : 1, stroke: P.li }, svg);
      if (isQ || isK) txt(svg, { x: gx + j * cs + cs / 2, y: gy + i * cs + cs / 2 + 5, "text-anchor": "middle", fs: 14, fw: 700, fill: P.ink }, isQ && isK ? "QK" : isQ ? "Q" : "K");
    }
    svgEl("rect", { x: gx, y: gy, width: gs, height: gs, fill: "none", stroke: P.ink, "stroke-width": 1.5 }, svg);
    if (q[0] !== k[0] || q[1] !== k[1]) svgEl("line", { x1: gx + (k[1] + 0.5) * cs, y1: gy + (k[0] + 0.5) * cs, x2: gx + (q[1] + 0.5) * cs, y2: gy + (q[0] + 0.5) * cs, stroke: P.ink, "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: gx, y: gy + gs + 20, fs: 11.5, fill: P.mu }, "Q query · K key · click to place");
    /* the (2M-1)^2 table */
    const n = 2 * M - 1, tx = 300, ty = 34, ts = 240, tc = ts / n;
    txt(svg, { x: tx, y: 22, fs: 12, fill: P.mu }, `bias table: ${n}×${n} = ${n * n} entries per head`);
    const rowUsed = new Set(); for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) rowUsed.add(idx(q, [i, j], M));
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const id = a * n + b, hit = id === R.i, used = rowUsed.has(id);
      svgEl("rect", { x: tx + b * tc, y: ty + a * tc, width: tc, height: tc, fill: hit ? P.g : used ? P.a : P.su, "fill-opacity": hit ? 0.75 : used ? 0.18 : 1, stroke: P.li, "stroke-width": 0.5 }, svg);
      if (n <= 7 || hit) txt(svg, { x: tx + b * tc + tc / 2, y: ty + a * tc + tc / 2 + 4, "text-anchor": "middle", fs: n <= 7 ? 11 : 9, fw: hit ? 700 : 400, fill: hit ? P.ink : P.mu }, String(id));
    }
    /* outline of the block the query reads */
    const r0 = q[0] - (M - 1) + M - 1, c0 = q[1] - (M - 1) + M - 1;
    svgEl("rect", { x: tx + c0 * tc, y: ty + r0 * tc, width: M * tc, height: M * tc, fill: "none", stroke: P.a, "stroke-width": 2 }, svg);
    svgEl("rect", { x: tx, y: ty, width: ts, height: ts, fill: "none", stroke: P.ink, "stroke-width": 1.5 }, svg);
    for (let a = 0; a < n; a += (n > 7 ? 3 : 1)) txt(svg, { x: tx - 4, y: ty + a * tc + tc / 2 + 4, "text-anchor": "end", fs: 10, fill: P.mu }, String(a - (M - 1)));
    for (let b = 0; b < n; b += (n > 7 ? 3 : 1)) txt(svg, { x: tx + b * tc + tc / 2, y: ty + ts + 14, "text-anchor": "middle", fs: 10, fill: P.mu }, String(b - (M - 1)));
    txt(svg, { x: tx + ts + 8, y: ty + ts / 2, fs: 11, fill: P.mu }, "rows: Δr");
    txt(svg, { x: tx + ts + 8, y: ty + ts / 2 + 15, fs: 11, fill: P.mu }, "columns: Δc");
    txt(svg, { x: tx, y: ty + ts + 38, fs: 11.5, fill: P.mu }, "green: this pair · outlined: all entries this query reads");
  }
  function renderV2(svg, P) {
    const M1 = 8, M2 = target, lx = 70, rx = 640, w = rx - lx;
    const line = (y, lo, hi, seenLo, seenHi, ticks, fmt, title) => {
      txt(svg, { x: 14, y: y - 30, fs: 12, fill: P.mu }, title);
      const X = v => lx + (v - lo) / (hi - lo) * w;
      svgEl("rect", { x: X(seenLo), y: y - 12, width: X(seenHi) - X(seenLo), height: 24, fill: P.a, "fill-opacity": 0.2 }, svg);
      svgEl("rect", { x: X(lo), y: y - 12, width: X(seenLo) - X(lo), height: 24, fill: P.b, "fill-opacity": 0.18 }, svg);
      svgEl("rect", { x: X(seenHi), y: y - 12, width: X(hi) - X(seenHi), height: 24, fill: P.b, "fill-opacity": 0.18 }, svg);
      svgEl("line", { x1: lx, x2: rx, y1: y, y2: y, stroke: P.ink, "stroke-width": 1.5 }, svg);
      ticks.forEach(t => { svgEl("line", { x1: X(t.v), x2: X(t.v), y1: y - 5, y2: y + 5, stroke: P.ink, "stroke-width": 1 }, svg); });
      [lo, seenLo, 0, seenHi, hi].forEach(v => txt(svg, { x: X(v), y: y + 24, "text-anchor": "middle", fs: 11, fill: P.ink }, fmt(v)));
    };
    const lin = []; for (let t = -(M2 - 1); t <= M2 - 1; t++) lin.push({ v: t });
    const lg = lin.map(t => ({ v: Math.sign(t.v) * Math.log(1 + Math.abs(t.v)) }));
    line(70, -(M2 - 1), M2 - 1, -(M1 - 1), M1 - 1, lin, v => String(v), `linear offsets: trained on ±${M1 - 1} (window 8), needed ±${M2 - 1} (window ${M2})`);
    const L2 = Math.log(M2), L1 = Math.log(M1);
    line(170, -L2, L2, -L1, L1, lg, v => v.toFixed(2), `log-spaced offsets sign(Δ)·ln(1+|Δ|): ticks at every integer offset`);
    txt(svg, { x: 14, y: 236, fs: 11.5, fill: P.mu }, "blue: offsets seen in pretraining · red: offsets the bias must extrapolate to");
    txt(svg, { x: 14, y: 254, fs: 11.5, fill: P.mu }, "Both lines span the same width, so the red share is the extrapolation each axis demands.");
  }
  function render() {
    const P = pal(), svg = $("#h105RbSvg"); svg.innerHTML = "";
    const R = compute();
    if (view === 0) {
      renderTable(svg, P, R);
      const sw = M === 7 ? " · Swin-T: 23,322 table entries in all" : "";
      $("#h105RbRes").innerHTML = resHTML([
        ["Offset (query − key)", `Δr = ${R.dr}, Δc = ${R.dc}`, `each in [−${M - 1}, ${M - 1}]: ${2 * M - 1} values per axis`],
        ["Table index", String(R.i), `(${R.dr} + ${M - 1}) · ${2 * M - 1} + (${R.dc} + ${M - 1})`],
        ["Table size per head", String(R.table), `(2M − 1)² for M = ${M}${sw}`],
        ["Bias matrix per window", comma(R.pairs), `M² × M² entries gathered from the table`]
      ]);
    } else {
      renderV2(svg, P);
      const M1 = 8, M2 = target, rl = (M2 - M1) / (M1 - 1), rg = (Math.log(M2) - Math.log(M1)) / Math.log(M1), d = V2[M2];
      $("#h105RbRes").innerHTML = resHTML([
        ["Extrapolation, linear axis", rl.toFixed(2) + "×", `range ±${M1 - 1} → ±${M2 - 1}`],
        ["Extrapolation, log axis", rg.toFixed(2) + "×", `range ±${Math.log(M1).toFixed(3)} → ±${Math.log(M2).toFixed(3)}`],
        [`Top-1 at window ${M2}, no fine-tuning`, `${d[2][0]}% log CPB`, `V1 table ${d[0][0]}% · linear CPB ${d[1][0]}% · at window 8: ${V2[8][0][0]} / ${V2[8][1][0]} / ${V2[8][2][0]}`],
        [`Top-1 at window ${M2}, fine-tuned`, `${d[2][1]}% log CPB`, `V1 table ${d[0][1]}% · linear CPB ${d[1][1]}%`]
      ]);
    }
    $("#h105RbCap").textContent = view === 0
      ? "Left: the window, with the query (Q) and key (K). Right: the (2M−1)² bias table of one head, rows indexed by Δr and columns by Δc (offsets of query minus key). The pair's entry is filled; the M² entries the query reads for all its keys are outlined."
      : "Swin-T pretrained at 256 pixels with window 8, then run with a larger window. Top: offsets on a linear axis, as Swin's table and a linear-spaced bias network see them. Bottom: the same offsets on Swin V2's log-spaced axis. The accuracies are Swin V2's table 1 (reported, not simulated).";
    $("#h105RbMc").hidden = view !== 0; $("#h105RbKc").hidden = view !== 0; $("#h105RbSl").hidden = view !== 0; $("#h105RbTc").hidden = view !== 1;
    return R;
  }
  function sync() {
    [["#h105RbQr", q, 0], ["#h105RbQc", q, 1], ["#h105RbKr", k, 0], ["#h105RbKcl", k, 1]].forEach(([id, arr, i]) => { const el = $(id); el.max = String(M - 1); arr[i] = Math.min(arr[i], M - 1); el.value = String(arr[i]); });
    $("#h105RbQo").textContent = `(${q[0]}, ${q[1]})`; $("#h105RbKo").textContent = `(${k[0]}, ${k[1]})`;
  }
  function init() {
    segInit("h105RbV", view, v => { view = v; render(); });
    segInit("h105RbM", M, v => { M = v; sync(); render(); });
    segInit("h105RbK", clickKey, v => { clickKey = v; });
    segInit("h105RbT", target, v => { target = v; render(); });
    [["#h105RbQr", q, 0], ["#h105RbQc", q, 1], ["#h105RbKr", k, 0], ["#h105RbKcl", k, 1]].forEach(([id, arr, i]) => $(id).addEventListener("input", () => { arr[i] = +$(id).value; sync(); render(); }));
    const svg = $("#h105RbSvg");
    svg.addEventListener("click", e => {
      if (view !== 0) return;
      const p = svgPt(svg, e), cs = 210 / M, c = Math.floor((p.x - 14) / cs), r = Math.floor((p.y - 34) / cs);
      if (c >= 0 && c < M && r >= 0 && r < M) { if (clickKey) k = [r, c]; else q = [r, c]; sync(); render(); }
    });
    sync(); render();
  }
  return { init, render, set(o) { if (o.M) M = o.M; if (o.q) q = o.q; if (o.k) k = o.k; if (o.view !== undefined) view = o.view; if (o.target) target = o.target; sync(); return render(); } };
})();

/* ================= attention cost against resolution ================= */
const Cx = (function () {
  const STRIDE = [4, 8, 16, 32], CH = [96, 192, 384, 768], RR = [8, 4, 2, 1], SKV = [4, 2, 1, 1];
  let view = 0, st = 0;
  function layer(res, s, M) {
    const h = ceil(res / STRIDE[s]), C = CH[s];
    return { h, C, global: attnLayer("global", h, h, C), window: attnLayer("window", h, h, C, { M: Math.min(M, h) }), sra: attnLayer("sra", h, h, C, { R: RR[s] }), pool: attnLayer("pool", h, h, C, { s: SKV[s] }), lsra: attnLayer("lsra", h, h, C) };
  }
  function back(res) {
    const g = vitdetNet(res, res, "global")[0], m = vitdetNet(res, res, "mix")[0], w = vitdetNet(res, res, "window")[0];
    return { h: g.h, global: g, mix: m, window: w };
  }
  function render() {
    const res = +$("#h105CxR").value, M = +$("#h105CxM").value; $("#h105CxRo").textContent = res; $("#h105CxMo").textContent = M;
    const P = pal(), svg = $("#h105CxSvg"); svg.innerHTML = "";
    const X0 = 74, X1 = 660, Y0 = 18, Y1 = 196, rlo = 224, rhi = 1600, elo = view === 0 ? 7 : 10, ehi = view === 0 ? 13 : 13;
    const sx = r => X0 + (X1 - X0) * (Math.log(r) - Math.log(rlo)) / (Math.log(rhi) - Math.log(rlo));
    const sy = v => Y1 - (Y1 - Y0) * (Math.log10(Math.max(v, 10 ** elo)) - elo) / (ehi - elo);
    svgEl("rect", { x: X0, y: Y0, width: X1 - X0, height: Y1 - Y0, fill: "none", stroke: P.li }, svg);
    const lab = { 7: "10 M", 8: "100 M", 9: "1 G", 10: "10 G", 11: "100 G", 12: "1 T", 13: "10 T" };
    for (let e = elo; e <= ehi; e++) { svgEl("line", { x1: X0, x2: X1, y1: sy(10 ** e), y2: sy(10 ** e), stroke: P.li, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(10 ** e) + 4, "text-anchor": "end", fs: 11, fill: P.mu }, lab[e]); }
    [224, 384, 512, 800, 1024, 1600].forEach(r => txt(svg, { x: sx(r), y: Y1 + 15, "text-anchor": "middle", fs: 11, fill: P.mu }, String(r)));
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle", fs: 11.5, fill: P.mu }, view === 0 ? "input side in pixels (log) · multiply-adds of one attention layer, projections included" : "input side in pixels (log) · multiply-adds of the ViT-B backbone (12 blocks)");
    const curves = view === 0
      ? [["global", P.b, "global"], ["pool", P.w, `pooling (key stride ${SKV[st]})`], ["sra", P.h, `spatial reduction (R = ${RR[st]})`], ["window", P.a, `window (M = ${M})`], ["lsra", P.g, "linear SRA (49 keys)"]]
      : [["global", P.b, "all 12 blocks global"], ["mix", P.h, "ViTDet: 8 window + 4 global"], ["window", P.a, "all 12 blocks window 14×14"]];
    const val = (r, key) => view === 0 ? tot(layer(r, st, M)[key]) : back(r)[key].macs;
    curves.forEach(([key, col, name], j) => {
      let d = ""; for (let i = 0; i <= 80; i++) { const r = rlo * Math.pow(rhi / rlo, i / 80); d += (i ? "L" : "M") + sx(r).toFixed(1) + "," + sy(val(r, key)).toFixed(1); }
      svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2.4 }, svg);
      svgEl("circle", { cx: sx(res), cy: sy(val(res, key)), r: 4.5, fill: col }, svg);
      txt(svg, { x: X0 + 10, y: Y0 + 16 + 15 * j, fs: 11.5, fill: col, fw: 600 }, name);
    });
    svgEl("line", { x1: sx(res), x2: sx(res), y1: Y0, y2: Y1, stroke: P.ink, "stroke-dasharray": "2 2" }, svg);
    let R;
    if (view === 0) {
      R = layer(res, st, M);
      const hd = 2;   /* FP16 bytes */
      $("#h105CxRes").innerHTML = resHTML([
        [`Stage ${st + 1} tokens`, comma(R.h * R.h), `${R.h}×${R.h} at stride ${STRIDE[st]}, C = ${R.C}`],
        ["Global", G3(tot(R.global)), `scores ${MB(R.global.score * hd)} per head (FP16)`],
        ["Window", G3(tot(R.window)), `${(tot(R.global) / tot(R.window)).toFixed(1)}× less than global · scores ${MB(R.window.score * hd)}`],
        ["Spatial reduction", G3(tot(R.sra)), `${comma(R.sra.keys)} keys per query · scores ${MB(R.sra.score * hd)}`],
        ["Pooling (MViTv2)", G3(tot(R.pool)), `${comma(R.pool.keys)} keys per query · scores ${MB(R.pool.score * hd)}`],
        ["Linear SRA", G3(tot(R.lsra)), `49 keys at any size · scores ${MB(R.lsra.score * hd)}`]
      ]);
      $("#h105CxCap").textContent = "One attention layer at the chosen stage, with Swin-T's widths (C = 96, 192, 384, 768) for every scheme so that only the attention pattern differs. Global: 4NC² + 2N²C. Window: 4NC² + 2M²NC on the map padded to a multiple of M. Spatial reduction with PVT's ratios (8, 4, 2, 1): query, output, reduction and key-value projections plus 2N·(N/R²)·C. Pooling with MViTv2's key-value strides (4, 2, 1, 1) and a 3×3 depthwise pooling. Linear SRA: keys from a 7×7 pooled map. Score memory: one head, FP16.";
    } else {
      R = back(res);
      $("#h105CxRes").innerHTML = resHTML([
        ["Tokens at stride 16", comma(R.h * R.h), `${R.h}×${R.h}; windows of 14×14 on a map padded to ${ceil(R.h / 14) * 14}×${ceil(R.h / 14) * 14}`],
        ["All global", G3(R.global.macs), `attention scores and sums ${(100 * R.global.att / R.global.macs).toFixed(0)}% · ${MB(R.global.score * 2)} per head per block`],
        ["ViTDet (8 window + 4 global)", G3(R.mix.macs), `attention ${(100 * R.mix.att / R.mix.macs).toFixed(0)}% · global blocks ${MB(R.h ** 4 * 2)} per head`],
        ["All window", G3(R.window.macs), `attention ${(100 * R.window.att / R.window.macs).toFixed(0)}% · ${MB(R.window.score * 2)} per head per block`]
      ]);
      $("#h105CxCap").textContent = "ViT-B (C = 768, 12 blocks, patch 16) as a detection backbone at the chosen square input: patch embedding, projections, attention and MLPs; neck and head not included. ViTDet's layout: global attention in blocks 2, 5, 8 and 11, 14×14 windows elsewhere (the Detectron2 configuration). Score memory: one head, FP16.";
    }
    $("#h105CxSc").hidden = view !== 0; $("#h105CxMc").hidden = view !== 0;
    return R;
  }
  function init() {
    segInit("h105CxV", view, v => { view = v; render(); });
    segInit("h105CxS", st, v => { st = v; render(); });
    ["#h105CxR", "#h105CxM"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render, set(o) { if (o.view !== undefined) view = o.view; if (o.st !== undefined) st = o.st; if (o.res) $("#h105CxR").value = o.res; if (o.M) $("#h105CxM").value = o.M; return render(); } };
})();

/* ================= backbone stage planner ================= */
const Sp = (function () {
  const INPUTS = [[224, 224], [512, 512], [800, 1333], [1024, 1024]];
  let net = 0, inp = 2;
  function compute() {
    const [H, W] = INPUTS[inp];
    const all = NETS.map(n => { const st = n.f(H, W); const macs = st.reduce((a, s) => a + s.macs, 0), att = st.reduce((a, s) => a + s.att, 0); return { name: n.name, st, macs, att }; });
    return { H, W, all, cur: all[net] };
  }
  function render() {
    const R = compute(), P = pal(), c = R.cur;
    const rows = c.st.map((s, i) => `<tr><td>${c.st.length === 1 ? "all" : i + 1}</td><td class="num">${s.stride}</td><td class="num">${s.h}×${s.w}</td><td class="num">${comma(s.h * s.w)}</td><td class="num">${s.C}</td><td class="num">${s.blocks}</td><td>${s.mix}</td><td class="num">${s.keys}</td><td class="num">${(s.macs / 1e9).toFixed(2)}</td><td class="num">${MB(s.h * s.w * s.C * 2)}</td><td class="num">${s.score ? MB(s.score * 2) : "—"}</td></tr>`).join("");
    const extra = c.name === "ViTDet-B" ? `<tr><td colspan="11" class="muted small">Strides 4, 8 and 32 come from the simple feature pyramid (lesson 6.6): transposed convolutions and pooling of the stride-16 map.</td></tr>` : "";
    $("#h105SpTab").innerHTML = `<thead><tr><th>Stage</th><th class="num">Stride</th><th class="num">Map</th><th class="num">Tokens</th><th class="num">Ch.</th><th class="num">Blocks</th><th>Token mixing</th><th class="num">Keys / query</th><th class="num">GMACs</th><th class="num">Map</th><th class="num">Scores</th></tr></thead><tbody>${rows}${extra}<tr class="tot"><td colspan="8">Total (${R.H}×${R.W})</td><td class="num">${(c.macs / 1e9).toFixed(2)}</td><td></td><td></td></tr></tbody>`;
    /* stacked bars for all five backbones */
    const svg = $("#h105SpSvg"); svg.innerHTML = "";
    const X0 = 96, X1 = 600, max = Math.max(...R.all.map(a => a.macs)), sc = (X1 - X0) / max, cols = { 4: P.a, 8: P.h, 16: P.g, 32: P.w };
    R.all.forEach((a, k) => {
      const y = 16 + k * 34; let x = X0;
      txt(svg, { x: X0 - 8, y: y + 15, "text-anchor": "end", fs: 12, fw: k === net ? 700 : 400, fill: k === net ? P.ink : P.mu }, a.name);
      a.st.forEach(s => { const wd = s.macs * sc; svgEl("rect", { x, y, width: Math.max(wd, 0.5), height: 22, fill: cols[s.stride], "fill-opacity": k === net ? 0.85 : 0.45, stroke: P.su, "stroke-width": 1 }, svg); x += wd; });
      txt(svg, { x: x + 6, y: y + 15, fs: 12, fill: P.ink }, `${(a.macs / 1e9).toFixed(1)} G`);
    });
    [4, 8, 16, 32].forEach((sd, i) => { svgEl("rect", { x: X0 + i * 110, y: 190, width: 12, height: 12, fill: cols[sd], "fill-opacity": 0.85 }, svg); txt(svg, { x: X0 + i * 110 + 18, y: 200, fs: 11.5, fill: P.mu }, `stride ${sd}`); });
    const big = c.st.reduce((m, s) => Math.max(m, s.score), 0);
    $("#h105SpRes").innerHTML = resHTML([
      ["Backbone multiply-adds", `${(c.macs / 1e9).toFixed(1)} G`, `at ${R.H}×${R.W}`],
      ["Attention scores and sums", c.att ? `${(100 * c.att / c.macs).toFixed(0)}%` : "0%", c.att ? `${(c.att / 1e9).toFixed(1)} G of the total` : "no attention"],
      ["Native strides for a detector", c.name === "ViTDet-B" ? "16" : "4, 8, 16, 32", c.name === "ViTDet-B" ? "others built by the simple pyramid (6.6)" : "C2 to C5 straight into an FPN"],
      ["Largest score matrix", big ? MB(big * 2) : "—", big ? "one head, one layer, FP16" : "convolutions keep no score matrix"]
    ]);
    return R;
  }
  function init() {
    segInit("h105SpB", net, v => { net = v; render(); });
    segInit("h105SpI", inp, v => { inp = v; render(); });
    render();
  }
  return { init, render, set(o) { if (o.net !== undefined) net = o.net; if (o.inp !== undefined) inp = o.inp; return render(); } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Why a hierarchy?", "Dense heads need maps at strides 4–32, and global attention at stride 4 is quadratic in 16× more tokens (65,536 at 1,024 px). Build a pyramid and restrict attention."],
  ["Window vs global cost", "Ω(MSA) = 4hwC² + 2(hw)²C; Ω(W-MSA) = 4hwC² + 2M²hwC. Attention terms differ by hw/M² (64 for 56×56, M = 7)."],
  ["Swin stages", "4×4 patches → C (96 for T); patch merging: concat 2×2 → LN → linear 4C → 2C. Strides 4/8/16/32. T 2-2-6-2, S/B/L 2-2-18-2; C 96/96/128/192; 32 ch per head; M = 7."],
  ["Shifted windows", "Every second block shifts the grid by ⌊M/2⌋. Without the shift: −1.1 top-1, −2.8 box AP, −2.8 mIoU (Swin-T)."],
  ["Cyclic shift", "Roll by M/2, partition into the same (H/M)² windows, mask (−100) pairs from different regions, roll back. H/M + W/M − 1 windows need a mask; padding would need (H/M + 1)²."],
  ["Relative position bias", "B̂ of (2M−1)² entries per head (169 for M = 7); idx = (Δr+M−1)(2M−1) + (Δc+M−1), Δ = query − key. +0.8 top-1 and +2.9 mIoU over absolute embeddings."],
  ["Swin V2", "Res-post-norm (LN at the end of each branch), scaled cosine attention (cos/τ, τ > 0.01), log-spaced continuous position bias (MLP over sign·log(1+|Δ|)). 3 B parameters."],
  ["PVT / SRA", "Keys and values from a map reduced by a kernel-R stride-R conv, R = 8/4/2/1: 49 keys per stage at 224 px; attention 2(hw)²C/R², still quadratic."],
  ["PVTv2 and MiT", "Overlapping patch embedding (7×7 s4, then 3×3 s2), 3×3 depthwise conv in the FFN, no position embedding; linear SRA pools keys to 7×7. MiT = SegFormer's encoder, MLP ratio 4."],
  ["MViTv2", "Pooling attention (Q stride 2 at stage starts; KV stride 4/2/1/1), decomposed relative positions R^h + R^w, residual pooling Z = Attn + Q."],
  ["Hiera", "MViTv2 minus relative positions, conv pooling, residual pooling; mask-unit attention in stages 1–2. MAE supplies the bias: same 85.6% at 2.4× the speed (L)."],
  ["ViTDet backbone", "Plain ViT, 14×14 windows, global attention in the last block of each quarter (2, 5, 8, 11 for B) or conv propagation; relative positions at fine-tuning. Windows only 52.9 → 4 global 54.6 AP (ViT-L)."]
];

/* ================= quiz ================= */
const QS = [
  { id: "table", type: "numeric", diff: 1,
    stem: "<p>Swin's relative position bias for a 7 × 7 window comes from a learned table over all relative offsets. How many entries does the table have per head?</p>",
    answer: 169, tol: 0, unit: "entries",
    mistakes: { 49: "That is the number of tokens in a window, not the number of offsets between them.", 2401: "That is the full M² × M² bias matrix, which is gathered from the table.", 196: "Offsets run from −6 to 6: 13 values per axis, not 14." },
    explain: "<p>Each offset lies in [−6, 6]: 13 values per axis, so (2M − 1)² = 169 entries per head.</p>" },
  { id: "shift", type: "single", diff: 1,
    stem: "<p>Why does Swin alternate regular and shifted window partitions?</p>",
    options: [
      ["To halve the cost of every second block", "Both partitions have the same number of windows (with the cyclic shift) and the same cost."],
      ["Without a shift, tokens in different windows never exchange information; shifting by half a window makes each new window straddle four old ones", "Correct. One regular and one shifted layer connect each window with its neighbours, and the receptive field grows with depth."],
      ["To downsample the feature map between stages", "That is patch merging, a separate layer between stages."],
      ["To supply position information", "Positions come from the relative position bias."]
    ], correct: [1],
    explain: "<p>Removing the shift cost Swin-T 1.1 points of ImageNet top-1, 2.8 box AP on COCO and 2.8 mIoU on ADE20K (table 4 of the paper).</p>" },
  { id: "merge", type: "single", diff: 1,
    stem: "<p>What does Swin's patch merging layer do between stages?</p>",
    options: [
      ["Average-pools 2 × 2 tokens and keeps C channels", "That would halve the resolution without doubling the channels, and it has no learned weights."],
      ["Concatenates each 2 × 2 group of tokens (4C numbers), applies LayerNorm and a linear layer to 2C: half the resolution, twice the channels", "Correct. It is a 2 × 2 convolution with stride 2 written as a reshape and a matrix multiply."],
      ["Merges tokens whose features are similar, as token merging does", "That is a different, content-dependent idea; Swin merges fixed spatial neighbours."],
      ["Shifts the window grid by half a window", "That is the shifted-window attention inside a stage."]
    ], correct: [1],
    explain: "<p>For C = 192 the layer maps 768 to 384 channels: 294,912 weights, exactly a 2 × 2 × 192 × 384 kernel.</p>" },
  { id: "why", type: "multi", diff: 1,
    stem: "<p>Why did hierarchical transformers replace the plain ViT as detection and segmentation backbones in 2021? Select all that apply.</p>",
    options: [
      ["They produce maps at strides 4 to 32 that plug into FPN, Mask R-CNN and UPerNet unchanged", "Correct. Dense heads were built around such pyramids."],
      ["Their attention cost grows linearly (Swin) or with a small constant (PVT) as the image grows", "Correct. Global attention at stride 4 on a 1,024-pixel input is 65,536 tokens squared."],
      ["They need no ImageNet pretraining", "They were ImageNet-pretrained like everything else at the time."],
      ["They use no attention at all", "They use attention, restricted to windows or reduced keys."],
      ["Their relative position biases or convolutional position terms cope with changing input sizes", "Correct. Detection inputs vary in size; absolute tables must be interpolated."]
    ], correct: [0, 1, 4],
    explain: "<p>ViTDet (2022) later showed a plain ViT can compete again with windows, four global blocks, a simple pyramid and MAE pretraining.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in order of their first arXiv version, earliest first.</p>",
    items: ["ViT", "PVT", "Swin Transformer", "Swin V2", "ViTDet", "Hiera"],
    start: [3, 0, 5, 2, 4, 1],
    explain: "<p>October 2020, February 2021, March 2021, November 2021, March 2022, June 2023.</p>" },
  { id: "ratio", type: "numeric", diff: 2,
    stem: "<p>Counting only the attention terms (scores and weighted sum), how many times cheaper is window attention than global attention on a 56 × 56 map with M = 7?</p>",
    answer: 64, tol: 0, unit: "×",
    mistakes: { 49: "The ratio is hw/M², the number of windows, not M².", 448: "That is hw/7: divide by M², not M.", 13.8: "That ratio includes the projections, which both schemes share; the question asks for the attention terms only." },
    explain: "<p>2(hw)²C / (2M²hwC) = hw/M² = 3,136/49 = 64. Including the shared 4hwC² projections, the whole layer is 13.8 times cheaper (2.00 G against 0.145 G at C = 96).</p>" },
  { id: "cyclic", type: "single", diff: 2,
    stem: "<p>What problem does Swin's cyclic shift with a mask solve?</p>",
    options: [
      ["It makes window attention global.", "Attention stays inside windows; the roll only changes which tokens share a window."],
      ["A shifted grid has more windows, many of them partial; rolling the map keeps the same number of full windows, so one batched kernel serves both layers, and the mask stops tokens that were not neighbours from attending to each other", "Correct. On a 56 × 56 map that is 64 windows instead of 81."],
      ["It replaces the relative position bias.", "The bias is still added; the mask is added on top of it."],
      ["It removes the need for padding when the map is not a multiple of M.", "That padding is a separate issue; the roll handles the shift, not the map size."]
    ], correct: [1],
    explain: "<p>Swin's table 5: 755 images per second with the cyclic shift, 670 with padding, 770 with no shift at all (Swin-T, V100).</p>" },
  { id: "index", type: "numeric", diff: 2,
    stem: "<p>Swin, M = 7. The query is at window position (row 5, column 1) and the key at (2, 6). Which entry of the 169-entry bias table does the pair read? Use Swin's convention: offset = query − key, index = (Δr + M − 1)(2M − 1) + (Δc + M − 1).</p>",
    answer: 118, tol: 0, unit: "",
    mistakes: { 50: "That is key − query: (−3 + 6)·13 + (5 + 6). The table would be read mirrored.", 127: "The row stride is 2M − 1 = 13, not 2M = 14.", 72: "Δr and Δc are swapped: (−5 + 6)·13 + (3 + 6) is not the convention." },
    explain: "<p>Δr = 5 − 2 = 3, Δc = 1 − 6 = −5. Index = (3 + 6)·13 + (−5 + 6) = 117 + 1 = 118.</p>" },
  { id: "pvtk", type: "numeric", diff: 2,
    stem: "<p>PVT's stage 1 works at stride 4 with spatial reduction ratio R = 8. How many keys does each query attend to for a 1,024 × 1,024 input?</p>",
    answer: 1024, tol: 0, unit: "keys",
    mistakes: { 49: "That is the count at 224 pixels (56/8 = 7, 7² = 49). The key count grows with the image.", 65536: "That is the number of queries; keys come from the map reduced by 8 in each direction.", 4096: "R divides each side: (256/8)² = 1,024, not 65,536/16." },
    explain: "<p>The stage-1 map is 256 × 256; reduced by 8 per side it is 32 × 32 = 1,024 keys. The attention term grows with the square of the image size, which is why PVTv2 added linear SRA with a fixed 7 × 7 key map.</p>" },
  { id: "mask", type: "code", diff: 2,
    stem: "<p>A re-implementation of Swin trains to clearly lower accuracy than the paper. The shifted block reads:</p><pre><code>x = torch.roll(x, shifts=(-s, -s), dims=(1, 2))\nwin = window_partition(x, M)\nout = window_attention(win, rel_bias, mask=None)\nx = window_reverse(out, M, H, W)\nx = torch.roll(x, shifts=(s, s), dims=(1, 2))</code></pre><p>What is wrong?</p>",
    options: [
      ["The roll directions are wrong", "Rolling by −s before and +s after is what the official code does."],
      ["No mask is passed, so in the last row and column of windows tokens attend to tokens that wrapped around from the opposite side of the image", "Correct. The mask must add −100 between tokens from different regions."],
      ["window_reverse must be called before attention", "Reverse undoes the partition after attention."],
      ["s should equal M", "A shift of M reproduces the regular grid; Swin uses ⌊M/2⌋."]
    ], correct: [1],
    explain: "<p>Without the mask the top of the image attends to the bottom and the left edge to the right edge inside the wrapped windows: 15 of the 64 windows at 56 × 56. The mask depends only on the map size and is computed once per stage.</p>" },
  { id: "flip", type: "code", diff: 3,
    stem: "<p>You port Swin to a new framework and load the official ImageNet weights. Top-1 drops from 81.3% to well below it before any fine-tuning. Training the port from scratch reaches the paper's accuracy. The index code:</p><pre><code>rel = coords[:, None, :] - coords[:, :, None]   # key - query\nrel[..., 0] += M - 1; rel[..., 1] += M - 1\nidx = rel[..., 0] * (2*M - 1) + rel[..., 1]</code></pre><p>What is the most likely cause?</p>",
    options: [
      ["The table needs bicubic interpolation", "Interpolation is only for a different window size; M is unchanged."],
      ["The offsets are key − query instead of query − key, so every pair reads the entry learned for the opposite direction; from scratch it does not matter because the table simply learns mirrored", "Correct. The index is still a valid bijection, which is why training from scratch works and the bug only shows with pretrained weights."],
      ["The index must use 2M instead of 2M − 1", "That would leave gaps and overflow the 169-entry table for M = 7."],
      ["The bias must be added after the softmax", "It is added to the logits before the softmax in both implementations."]
    ], correct: [1],
    explain: "<p>Swin computes coords_flatten[:, :, None] − coords_flatten[:, None, :], query minus key. The mirrored index swaps “a key two rows above” with “two rows below”. A quick test: load the weights and compare the bias matrix of one head with the official one.</p>" },
  { id: "v2", type: "single", diff: 3,
    stem: "<p>Swin V2 replaced dot-product attention with scaled cosine attention and the bias table with a log-spaced continuous position bias. Why?</p>",
    options: [
      ["To cut FLOPs at high resolution", "Neither change reduces FLOPs; the CPB network even adds a little."],
      ["In large models some attention logits grew huge and training became unstable; cosine similarity bounds the logits by 1/τ. And a table cannot extrapolate to a larger fine-tuning window, while a network over log-spaced offsets needs to extend its input range by only a third when the window doubles", "Correct. These, with res-post-norm, were the changes for scaling capacity and resolution."],
      ["Cosine attention makes window attention global", "The windows are unchanged."],
      ["To support video", "Video Swin is separate work; V2's changes target model size and resolution."]
    ], correct: [1],
    explain: "<p>Tested at window 16 without fine-tuning, Swin-T reached 77.2% with V1's interpolated table and 81.7% with log-spaced CPB (Swin V2, table 1).</p>" },
  { id: "glob", type: "single", diff: 3,
    stem: "<p>In ViTDet's ablation (ViT-L, Mask R-CNN), four global blocks placed as the first four blocks gave 52.9 box AP, the same as no global blocks, while four evenly spaced ones gave 54.6. What is the best explanation?</p>",
    options: [
      ["The first blocks have fewer parameters", "All ViT blocks have the same size."],
      ["Global mixing early happens on low-level features, and the 20 window blocks after it never exchange information across windows again; spaced-out global blocks refresh cross-window context throughout the depth", "Correct. Context has to be renewed as the representation becomes more semantic."],
      ["Global attention in early blocks is numerically unstable", "Nothing in the paper points to instability; the accuracy simply equals windows only."],
      ["The pretrained weights of the first blocks were trained with windows", "The ViT was pretrained with global attention in every block."]
    ], correct: [1],
    explain: "<p>Last four: 54.3; evenly spaced: 54.6; all 24 global: 55.1 at 3.34 times the training memory. Convolutional propagation (4 residual blocks) reached 54.8 at about 1.05 times the memory.</p>" },
  { id: "hiera", type: "multi", diff: 3,
    stem: "<p>Which statements about Hiera are true? Select all that apply.</p>",
    options: [
      ["It starts from MViTv2 and removes relative positions, convolutional pooling and residual pooling", "Correct. Hiera's table 1 removes them one by one."],
      ["Removing the modules keeps ImageNet accuracy only because MAE pretraining supplies the spatial bias they provided", "Correct. Supervised MViTv2-L had 85.3%; the stripped MAE-pretrained Hiera-L has 85.6%."],
      ["It uses shifted windows in every stage", "Stages 1 and 2 use mask-unit attention (local, no shift); stages 3 and 4 global attention."],
      ["Mask-unit attention keeps windows aligned with MAE's 32 × 32-pixel masking units", "Correct. Fixed windows would mix kept and deleted tokens after downsampling."],
      ["It is slower than MViTv2-L because it has no pooling", "Hiera-L ran at 531 images per second against MViTv2-L's 220."]
    ], correct: [0, 1, 3],
    explain: "<p>SAM 2 uses Hiera as its image encoder; its stride-4 and stride-8 maps feed the mask decoder (lesson 7.7).</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "swin", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the Swin Transformer: its stages, window attention, shifted windows with the cyclic shift, and relative position bias. Why did it suit detection and segmentation better than ViT?",
    model: `<ul>
<li><b>Stages:</b> 4 × 4 patches embedded to C channels (96 for Swin-T) give a stride-4 map; patch merging (concatenate 2 × 2, LayerNorm, linear 4C → 2C) halves the resolution and doubles the channels at strides 8, 16, 32. Swin-T depths 2-2-6-2, 32 channels per head.</li>
<li><b>Window attention:</b> self-attention inside non-overlapping 7 × 7 windows: cost 4hwC² + 2M²hwC, linear in the tokens; windows batch as one matmul.</li>
<li><b>Shifted windows:</b> every second block shifts the grid by ⌊M/2⌋ so windows straddle the previous ones and information crosses borders. Implemented by rolling the map, partitioning into the same windows, masking pairs from different original regions (−100), and rolling back: 64 windows instead of 81 at 56 × 56.</li>
<li><b>Relative position bias:</b> a (2M − 1)² table per head (169 entries), indexed by the query − key offset, added to the logits; translation-equivariant; +0.8 top-1, +1.5 box AP and +2.9 mIoU over absolute embeddings in the ablation.</li>
<li><b>Why for dense tasks:</b> a C2–C5-like pyramid that drops into FPN, Mask R-CNN and UPerNet; cost linear at detection sizes; Swin-T +4.2 box AP over ResNet-50 in Cascade Mask R-CNN at almost the same FLOPs.</li>
</ul>`,
    must: ["Stages with patch merging and the stride pyramid", "Window attention and its linear cost", "Shifted windows and why they are needed", "Fit for dense heads"],
    nice: ["Cyclic shift and mask details", "Relative position bias table size and index"],
    senior: ["Trade-offs against ViTDet-style plain backbones and ConvNeXt, including runtime cost of rolls and gathers"],
    flags: ["Says Swin uses global attention", "Cannot explain how windows exchange information", "Thinks the shift adds compute"],
    follow: ["How many windows need a mask on a 56 × 56 map?", "What changes in Swin V2 and why?", "How would you run Swin at 1,333 × 800?"] },
  { id: "cost", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the cost of global, window and spatial-reduction attention on an h × w map with C channels. Evaluate stage 1 of a Swin-T-sized model (C = 96) at 224 and 1,024 pixels, and say what the numbers mean for a backbone choice.",
    model: `<ul>
<li><b>Global:</b> Q, K, V, O projections 4NC²; scores N²C; weighted sum N²C → 4NC² + 2N²C, N = hw.</li>
<li><b>Window:</b> per window 4M²C² + 2M⁴C, times N/M² windows → 4NC² + 2M²NC. Attention ratio N/M².</li>
<li><b>SRA (ratio R):</b> 2NC² (query, output) + NC² (kernel-R stride-R conv) + 2(N/R²)C² (keys, values) + 2N²C/R² → still quadratic, constant 1/R².</li>
<li><b>224 px (N = 3,136):</b> global 2.00 G, window 0.145 G, SRA (R = 8) 0.12 G: all small; global's score matrix is 20 MB per head.</li>
<li><b>1,024 px (N = 65,536):</b> global 827 G with 8.6 GB of scores per head; window 3.1 G; SRA 14.7 G (1,024 keys per query). Global is impossible, SRA grows 16× per doubling of the side, windows grow 4×.</li>
<li><b>Meaning:</b> at classification sizes the choice barely matters; at detection sizes use windows (with shifts or a few global blocks) or a fixed-size key map (linear SRA).</li>
</ul>`,
    must: ["All three formulas with their terms", "Numbers at both sizes", "Scaling with image side"],
    nice: ["Score memory per head", "Linear SRA or pooling attention"],
    senior: ["Points out that with windows the dense layers dominate (M² < 2C), so FLOP savings must come from width"],
    flags: ["Treats windows as overlapping", "Wrong exponent on hw", "Forgets that SRA keys grow with the image"],
    follow: ["What does a global block cost in ViTDet-B at 1,024 px?", "How does MViTv2's pooling compare?", "Why does Swin-T still run slower than DeiT-S at 224?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A team fine-tunes an ImageNet-pretrained Swin-T for segmentation. At 512 × 512 it works. At 1,000 × 1,000 it first crashes with a shape error; after someone pads the input, it runs but predictions near the right and bottom borders are poor, and a version fine-tuned with window 14 instead of 7 is worse than window 7. Investigate.",
    model: `<ul>
<li><b>Shape error:</b> each stage's map must be divisible by M = 7 for the partition (and even for merging). 1,000 px gives 250 × 250 at stride 4, not a multiple of 7. Pad each stage's map to a multiple of M inside the block (as the detection code does) rather than resizing.</li>
<li><b>Borders:</b> zero-padded tokens enter the attention of border windows. Either mask padded keys or check that the implementation does; recompute the shifted-window mask for the padded size, not the 512 one. Check that padding is removed before the output.</li>
<li><b>Window 14:</b> the 13 × 13 bias table was interpolated to 27 × 27, so offsets 7 to 13 got rescaled values the model never learned (Swin V2's table 1 shows the drop). Keep M = 7, or fine-tune longer, or use a log-spaced continuous bias (Swin V2).</li>
<li><b>Tests:</b> roll → partition → reverse → roll back must reproduce the input; compare logits on a padded and unpadded image; visualize the mask for a corner window.</li>
<li><b>Inference:</b> sliding-window inference with overlap on crops the size of training, as SegFormer does on Cityscapes, avoids the train/test size gap.</li>
</ul>`,
    must: ["Divisibility by M per stage and padding", "Padded tokens and the mask", "Bias table interpolation at a new window size"],
    nice: ["Round-trip unit tests", "Sliding-window inference"],
    senior: ["Quantifies the window-size transfer problem with Swin V2's numbers and proposes CPB or keeping M"],
    flags: ["Resizes everything to 224", "Ignores the shift mask when the size changes", "Assumes relative bias extrapolates"],
    follow: ["How would ViTDet handle 1,000 px?", "What does the corner window's mask look like?", "Would ConvNeXt have these problems?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Choose a backbone for a satellite building-segmentation service: 2,048 × 2,048 tiles at 0.3 m per pixel, buildings from 5 to 500 pixels across, one GPU, 2 seconds per tile. Compare a plain ViT with ViTDet-style windows, Swin and a ConvNet.",
    model: `<ul>
<li><b>Tokens:</b> plain ViT-B/16 at 2,048 px: 16,384 tokens at stride 16; global attention in every block is far too expensive; windows plus 4 global blocks is possible, but 5-pixel buildings are a third of a patch, and stride-4 maps would come from upsampling.</li>
<li><b>Swin-T or similar:</b> native stride-4 features (262,144 tokens, linear cost with 7 × 7 windows), plugs into UPerNet or Mask2Former; long structures need context from depth or a few global or pooled layers.</li>
<li><b>ConvNeXt-T:</b> similar accuracy to Swin-T at equal FLOPs, simpler kernels and export; the fair baseline.</li>
<li><b>Pretraining:</b> remote-sensing self-supervised weights may matter more than the architecture; check what exists for each family.</li>
<li><b>Plan:</b> measure latency of each candidate at full tile size on the target GPU and runtime; if too slow, tile with overlap; evaluate small-building IoU and boundary F-score separately from large ones.</li>
</ul>`,
    must: ["Token and cost arithmetic at 2,048 px", "Need for native fine features for small objects", "A benchmark plan at equal latency"],
    nice: ["Domain pretraining", "Tiling and overlap"],
    senior: ["Separates architecture from pretraining and runtime effects; includes ConvNeXt"],
    flags: ["Plain ViT with global attention at full resolution", "No latency measurement", "Ignores 5-pixel objects"],
    follow: ["How would you merge tile borders?", "Which metric for building outlines?", "Would larger windows help?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 3,
    prompt: "Compare four ways to make a transformer backbone work for high-resolution dense prediction: Swin's shifted windows, PVT's spatial-reduction attention, MViTv2's pooling attention, and ViTDet's plain ViT with windows and a few global blocks. When would you pick each today?",
    model: `<ul>
<li><b>Swin:</b> local 7 × 7 windows, shifts for cross-window flow, linear cost, native stride-4 to 32 pyramid; mature tooling; per-FLOP slower at 224 because of rolls and narrow layers; bias table does not extrapolate (V2's CPB fixes it).</li>
<li><b>PVT / MiT:</b> global but coarse view in every layer; quadratic with 1/R²; cheap at crop sizes, expensive at very high resolution unless linear SRA; convolutional position (PVTv2, MiT) handles size changes well. Good for segmentation at crop sizes (SegFormer).</li>
<li><b>MViTv2:</b> pooled keys and queries, decomposed relative positions, residual pooling; beat windows on a plain ViT-B in detection (47.2 against 45.1 AP); strong for video. Hiera strips it down when MAE pretraining is available.</li>
<li><b>ViTDet:</b> keeps a plain ViT so the best pretrained weights (MAE, DINOv2, CLIP) can be used; windows plus 4 global blocks; pyramid built afterwards; best at large sizes (ViT-H 58.7 AP Cascade), weaker native fine detail.</li>
<li><b>Pick:</b> a plain ViT if strong plain-ViT pretraining exists and objects are not tiny; Swin, Hiera or ConvNeXt if native fine maps or mature dense tooling matter; MiT for segmentation at crop size; always measure latency on the target runtime.</li>
</ul>`,
    must: ["Correct mechanism and cost for each", "Reach: local versus global-but-coarse", "A selection rule tied to pretraining and object size"],
    nice: ["Numbers from the ablations", "Position-encoding behaviour under resolution change"],
    senior: ["Recognizes that pretraining and runtime often decide more than the attention pattern"],
    flags: ["Says SRA is linear", "Thinks ViTDet has a hierarchical backbone", "No mention of pretraining"],
    follow: ["What does Hiera change relative to MViTv2?", "How would you check that the runtime handles the cyclic shift well?", "Where does ConvNeXt fit?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l05",
  setup() {
    Win.init(); Rb.init(); Cx.init(); Sp.init();
    window.__h105 = { Win, Rb, Cx, Sp };
    Course.onTheme(() => { Win.render(); Rb.render(); Cx.render(); Sp.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
