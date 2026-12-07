/* Lesson 10.3 · Vision Transformer */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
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
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
function imgFrom(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
  ctx.putImageData(im, 0, 0); return cv.toDataURL();
}
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
/* diverging colour map from theme colours: +1 → --hot, 0 → --surface, −1 → --accent */
function divMap() { const pos = rgbOf("--hot"), neg = rgbOf("--accent"), mid = rgbOf("--surface"); return (t) => { const a = Math.min(1, Math.abs(t)); return mix(mid, t >= 0 ? pos : neg, a * 0.9); }; }

/* ================= ViT size calculator ================= */
const Vc = (function () {
  const CFG = { Ti: [192, 12, 3, 768], S: [384, 12, 6, 1536], B: [768, 12, 12, 3072], L: [1024, 24, 16, 4096], H: [1280, 32, 16, 5120] };
  const NAMES = ["Ti", "S", "B", "L", "H"];
  let mi = 2, P = 16;
  function compute(name, P, res) {
    const [d, L, h, m] = CFG[name], g = Math.floor(res / P), Np = g * g, N = Np + 1;
    const blk = 4 * d * d + 4 * d + 2 * d * m + m + d + 4 * d;
    const params = (3 * P * P * d + d) + d + N * d + L * blk + 2 * d + (d * 1000 + 1000);
    const embed = Np * 3 * P * P * d, lin = 4 * N * d * d + 2 * N * d * m, attn = 2 * N * N * d;
    const macs = embed + L * (lin + attn) + d * 1000;
    return { d, L, h, m, g, N, params, macs, linAll: embed + L * lin + d * 1000, attnAll: L * attn, attnShare: L * attn / macs, attnMem: L * h * N * N * 2 };
  }
  function render() {
    const res = +$("#vcR").value; $("#vcROut").textContent = res;
    const name = NAMES[mi], R = compute(name, P, res);
    const svg = $("#svgVc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), surf = css("--surface");
    /* a simple scene in theme colours, with the patch grid */
    const S = 200, X0 = 14, Y0 = 30;
    const sky = rgbOf("--accent-soft"), sun = rgbOf("--hot"), hill = rgbOf("--good"), ground = rgbOf("--good-soft");
    const pix = imgFrom(64, 64, (x, y) => { const u = x / 64, v = y / 64; const isSun = (u - 0.72) ** 2 + (v - 0.22) ** 2 < 0.012, isHill = v > 0.55 + 0.12 * Math.sin(6 * u);
      return isSun ? sun : isHill ? mix(hill, ground, Math.max(0, Math.min(1, (v - 0.55) * 1.5))) : mix(sky, rgbOf("--surface"), v * 0.6); });
    svgEl("image", { x: X0, y: Y0, width: S, height: S, href: pix, preserveAspectRatio: "none" }, svg);
    const step = S / R.g, sw = R.g > 40 ? 0.3 : 0.8;
    for (let k = 0; k <= R.g; k++) { const o = k * step; svgEl("line", { x1: X0 + o, x2: X0 + o, y1: Y0, y2: Y0 + S, stroke: surf, "stroke-width": sw, opacity: 0.85 }, svg); svgEl("line", { x1: X0, x2: X0 + S, y1: Y0 + o, y2: Y0 + o, stroke: surf, "stroke-width": sw, opacity: 0.85 }, svg); }
    txt(svg, { x: X0, y: 18, "font-size": 12, fill: mu }, `${res} px → ${R.g}×${R.g} patches of ${P}`);
    /* token sequence */
    const TX = 240, TY = 44;
    txt(svg, { x: TX, y: 18, "font-size": 12, fill: mu }, `[CLS] + ${comma(R.g * R.g)} tokens of ${3 * P * P} values → width ${R.d}`);
    const show = Math.min(13, R.g * R.g);
    svgEl("rect", { x: TX, y: TY, width: 22, height: 34, rx: 4, fill: hot, opacity: 0.85 }, svg);
    txt(svg, { x: TX + 11, y: TY + 21, "text-anchor": "middle", "font-size": 9, fill: surf }, "CLS");
    for (let k = 0; k < show; k++) { const x = TX + 26 + k * 26; svgEl("rect", { x, y: TY, width: 22, height: 34, rx: 4, fill: acc, opacity: 0.25 + 0.6 * (k % R.g) / Math.max(1, R.g - 1) }, svg); }
    txt(svg, { x: TX + 26 + show * 26, y: TY + 22, "font-size": 12, fill: mu }, "…");
    txt(svg, { x: TX, y: TY + 54, "font-size": 11, fill: mu }, "+ position embeddings → L blocks → head");
    /* cost bars */
    const BX = 240, BY = 128, BW = 300;
    const rows = [["params", R.params / 1e6, 700, " M", acc], ["GMACs", R.macs / 1e9, 2000, "", good], ["attn share", 100 * R.attnShare, 100, "%", hot]];
    rows.forEach(([lab, v, mx, u, col], k) => { const y = BY + 30 * k;
      txt(svg, { x: BX, y: y + 12, "font-size": 12, fill: ink }, lab);
      svgEl("rect", { x: BX + 80, y, width: BW, height: 16, fill: "none", stroke: line }, svg);
      svgEl("rect", { x: BX + 80, y, width: BW * Math.min(1, Math.log10(1 + v) / Math.log10(1 + mx)), height: 16, fill: col, opacity: 0.8 }, svg);
      txt(svg, { x: BX + 85 + BW, y: y + 12, "font-size": 12, fill: ink }, (v >= 100 ? v.toFixed(0) : v.toFixed(1)) + u); });
    txt(svg, { x: BX, y: BY + 104, "font-size": 11, fill: mu }, "bars on a log scale; attention share = N² terms / total");
    renderCurve(name);
    $("#vcRes").innerHTML = resCells([
      [`ViT-${name}/${P}: width · depth · heads`, `${R.d} · ${R.L} · ${R.h}`, `head width ${R.d / R.h}, MLP ${comma(R.m)}`],
      ["Tokens N", comma(R.N), `${R.g}² patches + CLS; 6d = ${comma(6 * R.d)}`],
      ["Parameters", (R.params / 1e6).toFixed(1) + " M", `position table ${comma(R.N * R.d)} of them`],
      ["Compute", (R.macs / 1e9).toFixed(R.macs < 1e10 ? 2 : 1) + " GMACs", `attention ${(100 * R.attnShare).toFixed(1)}% of it`],
      ["Attention matrices", R.attnMem >= 1e9 ? (R.attnMem / 1e9).toFixed(1) + " GB" : (R.attnMem / 1e6).toFixed(1) + " MB", "per image, FP16, all layers and heads"]
    ]);
    return R;
  }
  function renderCurve(name) {
    const svg = $("#svgVcCurve"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), good = css("--good"), hot = css("--hot");
    const x0 = 64, x1 = 640, y0 = 26, y1 = 190, r0 = 224, r1 = 1024;
    const pts = []; for (let r = r0; r <= r1; r += 16) { const R = compute(name, P, r); pts.push([r, R.linAll / 1e9, R.attnAll / 1e9]); }
    const top = Math.max(...pts.map(p => p[1] + p[2])) * 1.05;
    const X = (r) => x0 + (r - r0) / (r1 - r0) * (x1 - x0), Y = (v) => y1 - v / top * (y1 - y0);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, `ViT-${name}/${P}: GMACs per image against resolution`);
    [0, 0.25, 0.5, 0.75, 1].forEach(f => { const v = top * f; svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v >= 100 ? v.toFixed(0) : v.toFixed(1)); });
    [224, 384, 512, 768, 1024].forEach(r => txt(svg, { x: X(r), y: y1 + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, r));
    txt(svg, { x: x1, y: y1 + 32, "text-anchor": "end", "font-size": 11, fill: mu }, "resolution (px)");
    let dl = "M" + X(r0) + " " + Y(0), da = "";
    pts.forEach(p => dl += "L" + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1));
    dl += "L" + X(r1) + " " + Y(0) + "Z";
    pts.forEach((p, k) => da += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1] + p[2]).toFixed(1));
    for (let k = pts.length - 1; k >= 0; k--) da += "L" + X(pts[k][0]).toFixed(1) + " " + Y(pts[k][1]).toFixed(1);
    svgEl("path", { d: dl, fill: good, opacity: 0.45 }, svg);
    svgEl("path", { d: da + "Z", fill: hot, opacity: 0.55 }, svg);
    const d = Vc.cfg[name][0], rc = P * Math.sqrt(6 * d - 1);
    if (rc <= r1) { svgEl("line", { x1: X(rc), x2: X(rc), y1: y0, y2: y1, stroke: ink, "stroke-dasharray": "4 3" }, svg); txt(svg, { x: X(rc) - 4, y: y0 + 12, "text-anchor": "end", "font-size": 11, fill: ink }, `N = 6d at ${Math.round(rc)} px`); }
    else txt(svg, { x: x0 + 8, y: y0 + 12, "font-size": 11, fill: mu }, `N = 6d only at ${Math.round(rc)} px, beyond this chart`);
    const res = +$("#vcR").value; svgEl("line", { x1: X(res), x2: X(res), y1: y0, y2: y1, stroke: css("--accent"), "stroke-width": 2 }, svg);
    svgEl("rect", { x: x0 + 8, y: y1 - 40, width: 10, height: 10, fill: hot, opacity: 0.55 }, svg); txt(svg, { x: x0 + 22, y: y1 - 31, "font-size": 11, fill: ink }, "attention (N² terms)");
    svgEl("rect", { x: x0 + 8, y: y1 - 24, width: 10, height: 10, fill: good, opacity: 0.45 }, svg); txt(svg, { x: x0 + 22, y: y1 - 15, "font-size": 11, fill: ink }, "linear layers (∝ N)");
  }
  function init() {
    segInit("vcM", mi, v => { mi = v; render(); });
    segInit("vcP", P, v => { P = v; render(); });
    $("#vcR").addEventListener("input", render); render();
  }
  return { init, render, compute, cfg: CFG };
})();

/* ================= resizing the position embeddings ================= */
const Pi = (function () {
  const G0 = 14, D = 32;
  let mode = 0, view = 0, q = [4, 9], table;
  function pe2(r, c) { const v = new Float64Array(D), h = D / 2; for (let i = 0; i < h / 2; i++) { const w = Math.PI / G0 * (i + 1) * 0.5; v[2 * i] = Math.sin(w * r); v[2 * i + 1] = Math.cos(w * r); v[h + 2 * i] = Math.sin(w * c); v[h + 2 * i + 1] = Math.cos(w * c); } return v; }
  function build() { const g = gauss(rngU(14)); table = []; for (let r = 0; r < G0; r++) for (let c = 0; c < G0; c++) table.push(pe2(r, c).map(v => v + 0.12 * g())); }
  const cos = (a, b) => { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return s / Math.sqrt(na * nb); };
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function resize(G1, m) {
    const out = [];
    if (m === 0) { /* 2-D bilinear, half-pixel centres */
      for (let r = 0; r < G1; r++) for (let c = 0; c < G1; c++) { const y = Math.min(G0 - 1, Math.max(0, (r + 0.5) * G0 / G1 - 0.5)), x = Math.min(G0 - 1, Math.max(0, (c + 0.5) * G0 / G1 - 0.5));
        const y0 = Math.floor(y), x0 = Math.floor(x), y1 = Math.min(G0 - 1, y0 + 1), x1 = Math.min(G0 - 1, x0 + 1);
        out.push(lerp(lerp(table[y0 * G0 + x0], table[y0 * G0 + x1], x - x0), lerp(table[y1 * G0 + x0], table[y1 * G0 + x1], x - x0), y - y0)); } }
    else if (m === 1) { /* 1-D interpolation of the flattened sequence */
      const n0 = G0 * G0, n1 = G1 * G1; for (let k = 0; k < n1; k++) { const t = Math.min(n0 - 1, Math.max(0, (k + 0.5) * n0 / n1 - 0.5)), a = Math.floor(t), b = Math.min(n0 - 1, a + 1); out.push(lerp(table[a], table[b], t - a)); } }
    else { /* reuse the table in raster order, repeating it when there are more tokens */
      for (let k = 0; k < G1 * G1; k++) out.push(table[k % (G0 * G0)].slice()); }
    return out;
  }
  function fidelity(T, G1) { let s = 0; for (let r = 0; r < G1; r++) for (let c = 0; c < G1; c++) { const ideal = pe2((r + 0.5) * G0 / G1 - 0.5, (c + 0.5) * G0 / G1 - 0.5); s += cos(T[r * G1 + c], ideal); } return s / (G1 * G1); }
  function compute(G1, m) { const T = resize(G1, m); return { T, fid: fidelity(T, G1) }; }
  function mosaic(svg, ox, oy, S, Tab, G, dm) {
    /* similarity map of every k-th cell, drawn as a tile at its own position */
    const k = G <= 16 ? 2 : Math.ceil(G / 8), n = Math.ceil(G / k), tile = S / n;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const r = Math.min(G - 1, a * k), c = Math.min(G - 1, b * k), qv = Tab[r * G + c];
      svgEl("image", { x: ox + b * tile + 0.5, y: oy + a * tile + 0.5, width: tile - 1, height: tile - 1, href: imgFrom(G, G, (cc, rr) => dm(cos(qv, Tab[rr * G + cc]))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    }
  }
  function render() {
    const res = +$("#piR").value, G1 = Math.round(res / 16); $("#piROut").textContent = res;
    $("#piRowO").textContent = q[0]; $("#piColO").textContent = q[1];
    const R = compute(G1, mode), dm = divMap();
    const svg = $("#svgPi"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const S = 210, X0 = 20, X1 = 290, Y0 = 30;
    const q1 = [Math.min(G1 - 1, Math.floor((q[0] + 0.5) * G1 / G0)), Math.min(G1 - 1, Math.floor((q[1] + 0.5) * G1 / G0))];
    if (view === 0) {
      const qv = table[q[0] * G0 + q[1]], qv1 = R.T[q1[0] * G1 + q1[1]];
      svgEl("image", { x: X0, y: Y0, width: S, height: S, href: imgFrom(G0, G0, (c, r) => dm(cos(qv, table[r * G0 + c]))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      svgEl("image", { x: X1, y: Y0, width: S, height: S, href: imgFrom(G1, G1, (c, r) => dm(cos(qv1, R.T[r * G1 + c]))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      [[X0, G0, q], [X1, G1, q1]].forEach(([ox, G, qq]) => { const cs = S / G; svgEl("rect", { x: ox + qq[1] * cs, y: Y0 + qq[0] * cs, width: cs, height: cs, fill: "none", stroke: ink, "stroke-width": 2 }, svg); });
      txt(svg, { x: X0, y: 20, "font-size": 12, fill: mu }, `trained at 224: 14×14, cell (${q[0]}, ${q[1]})`);
      txt(svg, { x: X1, y: 20, "font-size": 12, fill: mu }, `resized for ${res}: ${G1}×${G1}, cell (${q1[0]}, ${q1[1]})`);
    } else {
      mosaic(svg, X0, Y0, S, table, G0, dm); mosaic(svg, X1, Y0, S, R.T, G1, dm);
      txt(svg, { x: X0, y: 20, "font-size": 12, fill: mu }, "trained at 224: every 2nd cell's map");
      txt(svg, { x: X1, y: 20, "font-size": 12, fill: mu }, `resized for ${res}: ${G1}×${G1}`);
    }
    [X0, X1].forEach(ox => svgEl("rect", { x: ox, y: Y0, width: S, height: S, fill: "none", stroke: line }, svg));
    const BX = 525, BW = 120;
    txt(svg, { x: BX, y: 44, "font-size": 12, fill: mu }, "fidelity");
    svgEl("rect", { x: BX, y: 54, width: BW, height: 14, fill: "none", stroke: line }, svg);
    svgEl("rect", { x: BX, y: 54, width: BW * Math.max(0, R.fid), height: 14, fill: R.fid > 0.8 ? css("--good") : css("--bad"), opacity: 0.85 }, svg);
    txt(svg, { x: BX, y: 90, "font-size": 13, fill: ink, "font-weight": 700 }, R.fid.toFixed(3));
    ["mean cosine similarity", "to the true 2-D encoding", "at each new position"].forEach((s, i) => txt(svg, { x: BX, y: 110 + 14 * i, "font-size": 11, fill: mu }, s));
    const pos = rgbOf("--hot"), neg = rgbOf("--accent");
    svgEl("image", { x: BX, y: 170, width: BW, height: 10, href: imgFrom(40, 1, (x) => dm(x / 19.5 - 1)), preserveAspectRatio: "none" }, svg);
    txt(svg, { x: BX, y: 194, "font-size": 11, fill: mu }, "−1"); txt(svg, { x: BX + BW / 2, y: 194, "text-anchor": "middle", "font-size": 11, fill: mu }, "0"); txt(svg, { x: BX + BW, y: 194, "text-anchor": "end", "font-size": 11, fill: mu }, "+1");
    txt(svg, { x: BX, y: 210, "font-size": 11, fill: mu }, "cosine similarity");
    void pos; void neg;
    const MODES = ["2-D bilinear interpolation", "1-D interpolation of the sequence", "reuse in raster order"];
    $("#piRes").innerHTML = resCells([
      ["New grid", `${G1} × ${G1}`, `${G1 * G1 + 1} tokens instead of ${G0 * G0 + 1}`],
      ["Method", MODES[mode], mode === 0 ? "what ViT and DeiT do" : "a common bug"],
      ["Fidelity", R.fid.toFixed(3), "1 = the 2-D structure is preserved"],
      ["Compute change", ((G1 * G1 + 1) / (G0 * G0 + 1)).toFixed(2) + "× tokens", "attention terms grow with the square"]
    ]);
    return R;
  }
  function init() {
    build();
    segInit("piM", mode, v => { mode = v; render(); });
    segInit("piV", view, v => { view = v; render(); });
    $("#piR").addEventListener("input", render);
    $("#piRow").addEventListener("input", () => { q = [+$("#piRow").value, q[1]]; render(); });
    $("#piCol").addEventListener("input", () => { q = [q[0], +$("#piCol").value]; render(); });
    const svg = $("#svgPi");
    svg.addEventListener("click", e => { if (view !== 0) return; const p = svgPt(svg, e), cs = 210 / G0, c = Math.floor((p.x - 20) / cs), r = Math.floor((p.y - 30) / cs); if (c >= 0 && c < G0 && r >= 0 && r < G0) { q = [r, c]; $("#piRow").value = r; $("#piCol").value = c; render(); } });
    render();
  }
  return { init, render, compute, build };
})();

/* ================= lab core: data, tiny ViT, ViT with conv stem, tiny CNN; hand-written forward and backward passes ================= */
/* deterministic elementary functions built from + − × ÷ and sqrt only, so every JavaScript engine gives bit-identical results */
const DM = (function () {
  const LN2_HI = 0.6931471803691238, LN2_LO = 1.9082149292705877e-10, INV_LN2 = 1.4426950408889634;
  const buf = new DataView(new ArrayBuffer(8));
  const EC = [1]; for (let i = 1; i <= 13; i++) EC.push(EC[i - 1] / i); /* 1/i! */
  const pow2 = (k) => { buf.setUint32(0, (k + 1023) << 20); buf.setUint32(4, 0); return buf.getFloat64(0); };
  function exp(x) {
    if (x > 700) x = 700; if (x < -700) return 0;
    const k = Math.round(x * INV_LN2), r = (x - k * LN2_HI) - k * LN2_LO;
    let s = EC[13]; for (let i = 12; i >= 0; i--) s = s * r + EC[i];
    return k > 1000 || k < -1000 ? s * pow2(k >> 1) * pow2(k - (k >> 1)) : s * pow2(k);
  }
  function log(x) {
    buf.setFloat64(0, x); const hi = buf.getUint32(0), e = ((hi >>> 20) & 0x7ff) - 1023;
    buf.setUint32(0, (hi & 0x800fffff) | (1023 << 20)); let m = buf.getFloat64(0), k = e;
    if (m > 1.4142135623730951) { m /= 2; k += 1; }
    const s = (m - 1) / (m + 1), s2 = s * s; let t = s, sum = 0;
    for (let i = 1; i <= 41; i += 2) { sum += t / i; t *= s2; }
    return 2 * sum + k * LN2_HI + k * LN2_LO;
  }
  const TWO_PI = 6.283185307179586, PI = 3.141592653589793;
  function sinr(x) { const x2 = x * x; let t = x, s = x; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i) * (2 * i + 1)); s += t; } return s; }
  function cosr(x) { const x2 = x * x; let t = 1, s = 1; for (let i = 1; i <= 13; i++) { t = -t * x2 / ((2 * i - 1) * (2 * i)); s += t; } return s; }
  const red = (x) => { x = x - TWO_PI * Math.floor(x / TWO_PI); return x > PI ? x - TWO_PI : x; };
  const sin = (x) => sinr(red(x)), cos = (x) => cosr(red(x));
  function tanh(x) { const a = x < 0 ? -x : x; if (a > 19) return x < 0 ? -1 : 1; const t = exp(-2 * a), v = (1 - t) / (1 + t); return x < 0 ? -v : v; }
  return { exp, log, sin, cos, tanh };
})();

function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * DM.log(x)); s = r * DM.sin(2 * Math.PI * y); return r * DM.cos(2 * Math.PI * y); }; }

const IMG = 12, PS = 4, G = IMG / PS, T = G * G, NC = 4;
const NOISE = 0.1;
/* four 3x3 motifs with 5 pixels each */
const MOTIFS = [
  [0,1,0, 1,1,1, 0,1,0],  /* plus */
  [1,0,1, 0,1,0, 1,0,1],  /* X */
  [1,1,1, 0,1,0, 0,1,0],  /* T */
  [1,0,0, 1,0,0, 1,1,1]   /* L */
];
function makeData(n, seed) {
  const u = rngU(seed), g = gauss(rngU(seed + 7777));
  const X = new Float64Array(n * IMG * IMG), Y = new Int32Array(n), POS = new Int32Array(2 * n);
  for (let s = 0; s < n; s++) {
    const off = s * IMG * IMG, y = Math.floor(u() * NC); Y[s] = y;
    for (let i = 0; i < IMG * IMG; i++) X[off + i] = NOISE * g();
    const r0 = Math.floor(u() * (IMG - 2)), c0 = Math.floor(u() * (IMG - 2)); POS[2 * s] = r0; POS[2 * s + 1] = c0;
    const M = MOTIFS[y];
    for (let i = 0; i < 9; i++) if (M[i]) X[off + (r0 + Math.floor(i / 3)) * IMG + c0 + i % 3] += 1;
  }
  return { X, Y, n, POS };
}

/* ---------- parameters ---------- */
function P(n, std, g) { const w = new Float64Array(n); if (std) for (let i = 0; i < n; i++) w[i] = std * g(); return { w, g: new Float64Array(n), m: new Float64Array(n), v: new Float64Array(n) }; }
function Pc(n, c) { const p = P(n, 0); p.w.fill(c); return p; }

/* ---------- ViT ---------- */
/* cfg: { d, depth, heads, mlp, stem: "patch" | "conv", c1 } */
function makeViT(cfg, seed) {
  const g = gauss(rngU(seed)), d = cfg.d, m = cfg.mlp;
  const net = { kind: "vit", cfg, params: [] };
  const add = (p) => { net.params.push(p); return p; };
  if (cfg.stem === "patch") { net.pe = add(P(d * PS * PS, Math.sqrt(1 / (PS * PS)), g)); net.peb = add(P(d, 0)); }
  else { const c1 = cfg.c1; net.s1 = add(P(c1 * 9, Math.sqrt(2 / 9), g)); net.s1b = add(P(c1, 0)); net.s2 = add(P(d * c1 * 9, Math.sqrt(1 / (c1 * 9)), g)); net.s2b = add(P(d, 0)); }
  net.pos = add(P(T * d, 0.1, g));
  net.blocks = [];
  for (let l = 0; l < cfg.depth; l++) {
    net.blocks.push({
      g1: add(Pc(d, 1)), b1: add(P(d, 0)),
      wqkv: add(P(3 * d * d, Math.sqrt(1 / d), g)), bqkv: add(P(3 * d, 0)),
      wo: add(P(d * d, Math.sqrt(1 / d) / Math.sqrt(2 * cfg.depth), g)), bo: add(P(d, 0)),
      g2: add(Pc(d, 1)), b2: add(P(d, 0)),
      w1: add(P(m * d, Math.sqrt(1 / d), g)), bb1: add(P(m, 0)),
      w2: add(P(d * m, Math.sqrt(1 / m) / Math.sqrt(2 * cfg.depth), g)), bb2: add(P(d, 0))
    });
  }
  net.gf = add(Pc(d, 1)); net.bf = add(P(d, 0));
  net.wh = add(P(NC * d, Math.sqrt(1 / d), g)); net.bh = add(P(NC, 0));
  net.nParams = net.params.reduce((t, p) => t + p.w.length, 0);
  return net;
}

/* Y[T x o] = X[T x i] W^T + b, W is o x i */
function linF(X, W, b, Tn, i, o, Y) { Y = Y || new Float64Array(Tn * o); for (let t = 0; t < Tn; t++) { const xo = t * i, yo = t * o; for (let a = 0; a < o; a++) { let s = b[a]; const wo = a * i; for (let k = 0; k < i; k++) s += W[wo + k] * X[xo + k]; Y[yo + a] = s; } } return Y; }
function linB(dY, X, W, gW, gb, Tn, i, o, dX) { if (dX) dX.fill(0); else dX = new Float64Array(Tn * i); for (let t = 0; t < Tn; t++) { const xo = t * i, yo = t * o; for (let a = 0; a < o; a++) { const dy = dY[yo + a]; if (dy === 0) continue; gb[a] += dy; const wo = a * i; for (let k = 0; k < i; k++) { gW[wo + k] += dy * X[xo + k]; dX[xo + k] += dy * W[wo + k]; } } } return dX; }
function lnF(X, gm, bt, Tn, d, c) { c = c || { Y: new Float64Array(Tn * d), xh: new Float64Array(Tn * d), rs: new Float64Array(Tn) }; const Y = c.Y, xh = c.xh, rs = c.rs; for (let t = 0; t < Tn; t++) { const o = t * d; let mu = 0; for (let k = 0; k < d; k++) mu += X[o + k]; mu /= d; let v = 0; for (let k = 0; k < d; k++) { const z = X[o + k] - mu; v += z * z; } v /= d; const r = 1 / Math.sqrt(v + 1e-5); rs[t] = r; for (let k = 0; k < d; k++) { const h = (X[o + k] - mu) * r; xh[o + k] = h; Y[o + k] = h * gm[k] + bt[k]; } } return c; }
function lnB(dY, c, gm, gg, gb, Tn, d, dX) { dX = dX || new Float64Array(Tn * d); for (let t = 0; t < Tn; t++) { const o = t * d; let s1 = 0, s2 = 0; for (let k = 0; k < d; k++) { const dh = dY[o + k] * gm[k]; gg[k] += dY[o + k] * c.xh[o + k]; gb[k] += dY[o + k]; s1 += dh; s2 += dh * c.xh[o + k]; } for (let k = 0; k < d; k++) { const dh = dY[o + k] * gm[k]; dX[o + k] = c.rs[t] * (dh - s1 / d - c.xh[o + k] * s2 / d); } } return dX; }
const GC = Math.sqrt(2 / Math.PI);
function gelu(x) { return 0.5 * x * (1 + DM.tanh(GC * (x + 0.044715 * x * x * x))); }
function geluD(x, th) { return 0.5 * (1 + th) + 0.5 * x * (1 - th * th) * GC * (1 + 3 * 0.044715 * x * x); }

/* conv: input C x H x W, kernel 3x3, stride s, pad 1 */
/* 3x3 convolution, padding 1, stride s, via im2col. X: C x H x Wd. cols (P x C*9) is kept for the backward pass. */
function im2col(X, C, H, Wd, s, Ho, Wo, cols) {
  const K = C * 9; cols.fill(0);
  for (let r = 0; r < Ho; r++) for (let q = 0; q < Wo; q++) { const po = (r * Wo + q) * K;
    for (let i = 0; i < 3; i++) { const y = r * s + i - 1; if (y < 0 || y >= H) continue;
      for (let j = 0; j < 3; j++) { const x = q * s + j - 1; if (x < 0 || x >= Wd) continue;
        for (let c = 0; c < C; c++) cols[po + c * 9 + i * 3 + j] = X[(c * H + y) * Wd + x]; } } }
}
function convF(X, W, b, C, H, Wd, O, s, Y, cols) {
  const Ho = Math.floor((H - 1) / s) + 1, Wo = Math.floor((Wd - 1) / s) + 1, P = Ho * Wo, K = C * 9; Y = Y || new Float64Array(O * P);
  im2col(X, C, H, Wd, s, Ho, Wo, cols);
  for (let o = 0; o < O; o++) { const wo = o * K, bo = b[o]; for (let p = 0; p < P; p++) { const po = p * K; let v = bo; for (let k = 0; k < K; k++) v += W[wo + k] * cols[po + k]; Y[o * P + p] = v; } }
  return { Y, Ho, Wo };
}
function convB(dY, X, W, gW, gb, C, H, Wd, O, s, Ho, Wo, dX, cols, dcols) {
  const P = Ho * Wo, K = C * 9;
  if (dX) dcols.fill(0);
  for (let o = 0; o < O; o++) { const wo = o * K; let sb = 0;
    for (let p = 0; p < P; p++) { const dy = dY[o * P + p]; if (dy === 0) continue; sb += dy; const po = p * K;
      for (let k = 0; k < K; k++) gW[wo + k] += dy * cols[po + k];
      if (dX) for (let k = 0; k < K; k++) dcols[po + k] += dy * W[wo + k]; }
    gb[o] += sb; }
  if (dX) { dX.fill(0);
    for (let r = 0; r < Ho; r++) for (let q = 0; q < Wo; q++) { const po = (r * Wo + q) * K;
      for (let i = 0; i < 3; i++) { const y = r * s + i - 1; if (y < 0 || y >= H) continue;
        for (let j = 0; j < 3; j++) { const x = q * s + j - 1; if (x < 0 || x >= Wd) continue;
          for (let c = 0; c < C; c++) dX[(c * H + y) * Wd + x] += dcols[po + c * 9 + i * 3 + j]; } } } }
  return dX;
}

function vitWS(net) {
  const cfg = net.cfg, d = cfg.d, H = cfg.heads, m = cfg.mlp, F = (n) => new Float64Array(n);
  const ln = () => ({ Y: F(T * d), xh: F(T * d), rs: F(T) });
  const w = { pt: F(T * PS * PS), z0: F(T * d), blocks: [], lf: ln(), pool: F(d), lo: F(NC),
    dpool: F(d), dlf: F(T * d), dz: F(T * d), dgu: F(T * m), du: F(T * m), dl2: F(T * d), dz1b: F(T * d), dz1: F(T * d), dO: F(T * d), dqkv: F(T * 3 * d), dA: F(T), dl1: F(T * d), dz0b: F(T * d), tmp: F(T * d) };
  for (let l = 0; l < cfg.depth; l++) w.blocks.push({ l1: ln(), qkv: F(T * 3 * d), A: F(H * T * T), o: F(T * d), ao: F(T * d), z1: F(T * d), l2: ln(), u: F(T * m), th: F(T * m), gu: F(T * m), f: F(T * d), z2: F(T * d) });
  if (cfg.stem === "conv") { w.dY = F(d * T); }
  return w;
}
function vitF(net, img) {
  const cfg = net.cfg, d = cfg.d, H = cfg.heads, dh = d / H, m = cfg.mlp, sc = 1 / Math.sqrt(dh);
  const c = net.ws || (net.ws = vitWS(net)); c.img = img;
  let z = c.z0;
  if (cfg.stem === "patch") {
    const pt = c.pt;
    for (let t = 0; t < T; t++) { const r0 = Math.floor(t / G) * PS, c0 = (t % G) * PS; for (let i = 0; i < PS; i++) for (let j = 0; j < PS; j++) pt[t * PS * PS + i * PS + j] = img[(r0 + i) * IMG + c0 + j]; }
    linF(pt, net.pe.w, net.peb.w, T, PS * PS, d, z);
  } else {
    const c1 = cfg.c1, h2 = IMG / 2;
    if (!c.a1) { c.a1 = new Float64Array(c1 * h2 * h2); c.h1 = new Float64Array(c1 * h2 * h2); c.sY = new Float64Array(d * T); c.dh1 = new Float64Array(c1 * h2 * h2); c.s1c = new Float64Array(h2 * h2 * 9); c.s2c = new Float64Array(T * c1 * 9); c.s2d = new Float64Array(T * c1 * 9); }
    convF(img, net.s1.w, net.s1b.w, 1, IMG, IMG, c1, 2, c.a1, c.s1c); reluTo(c.a1, c.h1);
    const b = convF(c.h1, net.s2.w, net.s2b.w, c1, h2, h2, d, 2, c.sY, c.s2c);
    for (let k = 0; k < d; k++) for (let t = 0; t < T; t++) z[t * d + k] = b.Y[k * T + t];
  }
  const pos = net.pos.w; for (let i = 0; i < T * d; i++) z[i] += pos[i];
  for (let l = 0; l < net.blocks.length; l++) {
    const B = net.blocks[l], bc = c.blocks[l]; bc.zin = z;
    lnF(z, B.g1.w, B.b1.w, T, d, bc.l1);
    const qkv = linF(bc.l1.Y, B.wqkv.w, B.bqkv.w, T, d, 3 * d, bc.qkv);
    const A = bc.A, o = bc.o, d3 = 3 * d;
    for (let h = 0; h < H; h++) { const hq = h * dh, hk = d + h * dh, hv = 2 * d + h * dh; for (let i = 0; i < T; i++) {
      let mx = -1e30; const ao = (h * T + i) * T, qo = i * d3 + hq;
      for (let j = 0; j < T; j++) { let s = 0; const ko = j * d3 + hk; for (let k = 0; k < dh; k++) s += qkv[qo + k] * qkv[ko + k]; s *= sc; A[ao + j] = s; if (s > mx) mx = s; }
      let sum = 0; for (let j = 0; j < T; j++) { const e = DM.exp(A[ao + j] - mx); A[ao + j] = e; sum += e; }
      const inv = 1 / sum; for (let j = 0; j < T; j++) A[ao + j] *= inv;
      const oo = i * d + hq; for (let k = 0; k < dh; k++) o[oo + k] = 0;
      for (let j = 0; j < T; j++) { const a = A[ao + j], vo = j * d3 + hv; for (let k = 0; k < dh; k++) o[oo + k] += a * qkv[vo + k]; }
    } }
    const ao = linF(o, B.wo.w, B.bo.w, T, d, d, bc.ao);
    const z1 = bc.z1; for (let i = 0; i < T * d; i++) z1[i] = z[i] + ao[i];
    lnF(z1, B.g2.w, B.b2.w, T, d, bc.l2);
    const u = linF(bc.l2.Y, B.w1.w, B.bb1.w, T, d, m, bc.u), gu = bc.gu, th = bc.th;
    for (let i = 0; i < T * m; i++) { const x = u[i]; th[i] = DM.tanh(GC * (x + 0.044715 * x * x * x)); gu[i] = 0.5 * x * (1 + th[i]); }
    const f = linF(gu, B.w2.w, B.bb2.w, T, m, d, bc.f);
    const z2 = bc.z2; for (let i = 0; i < T * d; i++) z2[i] = z1[i] + f[i];
    z = z2;
  }
  lnF(z, net.gf.w, net.bf.w, T, d, c.lf);
  const pool = c.pool; pool.fill(0); for (let t = 0; t < T; t++) for (let k = 0; k < d; k++) pool[k] += c.lf.Y[t * d + k] / T;
  linF(pool, net.wh.w, net.bh.w, 1, d, NC, c.lo);
  return c;
}
function vitB(net, c, dlo) {
  const cfg = net.cfg, d = cfg.d, H = cfg.heads, dh = d / H, m = cfg.mlp, sc = 1 / Math.sqrt(dh), d3 = 3 * d;
  const dpool = linB(dlo, c.pool, net.wh.w, net.wh.g, net.bh.g, 1, d, NC, c.dpool);
  const dlf = c.dlf; for (let t = 0; t < T; t++) for (let k = 0; k < d; k++) dlf[t * d + k] = dpool[k] / T;
  let dz = lnB(dlf, c.lf, net.gf.w, net.gf.g, net.bf.g, T, d, c.dz);
  for (let l = net.blocks.length - 1; l >= 0; l--) {
    const B = net.blocks[l], bc = c.blocks[l];
    const dgu = linB(dz, bc.gu, B.w2.w, B.w2.g, B.bb2.g, T, m, d, c.dgu);
    const du = c.du; for (let i = 0; i < T * m; i++) du[i] = dgu[i] * geluD(bc.u[i], bc.th[i]);
    const dl2 = linB(du, bc.l2.Y, B.w1.w, B.w1.g, B.bb1.g, T, d, m, c.dl2);
    const dz1b = lnB(dl2, bc.l2, B.g2.w, B.g2.g, B.b2.g, T, d, c.dz1b);
    const dz1 = c.dz1; for (let i = 0; i < T * d; i++) dz1[i] = dz[i] + dz1b[i];
    const dO = linB(dz1, bc.o, B.wo.w, B.wo.g, B.bo.g, T, d, d, c.dO);
    const qkv = bc.qkv, A = bc.A, dqkv = c.dqkv, dA = c.dA; dqkv.fill(0);
    for (let h = 0; h < H; h++) { const hq = h * dh, hk = d + h * dh, hv = 2 * d + h * dh; for (let i = 0; i < T; i++) {
      const ao = (h * T + i) * T, go = i * d + hq; let dot = 0;
      for (let j = 0; j < T; j++) { let s = 0; const vo = j * d3 + hv, a = A[ao + j]; for (let k = 0; k < dh; k++) { const g = dO[go + k]; s += g * qkv[vo + k]; dqkv[vo + k] += a * g; } dA[j] = s; dot += a * s; }
      const qo = i * d3 + hq;
      for (let j = 0; j < T; j++) { const ds = A[ao + j] * (dA[j] - dot) * sc; if (ds === 0) continue; const ko = j * d3 + hk; for (let k = 0; k < dh; k++) { dqkv[qo + k] += ds * qkv[ko + k]; dqkv[ko + k] += ds * qkv[qo + k]; } }
    } }
    const dl1 = linB(dqkv, bc.l1.Y, B.wqkv.w, B.wqkv.g, B.bqkv.g, T, d, 3 * d, c.dl1);
    const dz0b = lnB(dl1, bc.l1, B.g1.w, B.g1.g, B.b1.g, T, d, c.dz0b);
    for (let i = 0; i < T * d; i++) dz[i] = dz1[i] + dz0b[i];
  }
  const pg = net.pos.g; for (let i = 0; i < T * d; i++) pg[i] += dz[i];
  if (cfg.stem === "patch") linB(dz, c.pt, net.pe.w, net.pe.g, net.peb.g, T, PS * PS, d, c.tmp.length >= T * PS * PS ? null : null);
  else {
    const c1 = cfg.c1, dY = c.dY; for (let k = 0; k < d; k++) for (let t = 0; t < T; t++) dY[k * T + t] = dz[t * d + k];
    const h2 = IMG / 2, dh1 = convB(dY, c.h1, net.s2.w, net.s2.g, net.s2b.g, c1, h2, h2, d, 2, G, G, c.dh1, c.s2c, c.s2d);
    for (let i = 0; i < dh1.length; i++) if (c.a1[i] <= 0) dh1[i] = 0;
    convB(dh1, c.img, net.s1.w, net.s1.g, net.s1b.g, 1, IMG, IMG, c1, 2, h2, h2, null, c.s1c, null);
  }
}

/* ---------- CNN ---------- */
/* conv3x3(1->c1) s1, ReLU; conv3x3(c1->c2) s2, ReLU; conv3x3(c2->c3) s2, ReLU; GAP; linear */
function makeCNN(cfg, seed) {
  const g = gauss(rngU(seed)), [c1, c2, c3] = cfg.ch;
  const net = { kind: "cnn", cfg, params: [] }, add = (p) => { net.params.push(p); return p; };
  net.k1 = add(P(c1 * 9, Math.sqrt(2 / 9), g)); net.kb1 = add(P(c1, 0));
  net.k2 = add(P(c2 * c1 * 9, Math.sqrt(2 / (c1 * 9)), g)); net.kb2 = add(P(c2, 0));
  net.k3 = add(P(c3 * c2 * 9, Math.sqrt(2 / (c2 * 9)), g)); net.kb3 = add(P(c3, 0));
  net.wh = add(P(NC * c3, Math.sqrt(1 / c3), g)); net.bh = add(P(NC, 0));
  net.nParams = net.params.reduce((t, p) => t + p.w.length, 0);
  return net;
}
function cnnWS(net) {
  const [c1, c2, c3] = net.cfg.ch, H2 = Math.floor((IMG - 1) / 2) + 1, H3 = Math.floor((H2 - 1) / 2) + 1, F = (n) => new Float64Array(n);
  return { H2, H3, a1: F(c1 * IMG * IMG), h1: F(c1 * IMG * IMG), a2: F(c2 * H2 * H2), h2: F(c2 * H2 * H2), a3: F(c3 * H3 * H3), h3: F(c3 * H3 * H3), pool: F(c3), lo: F(NC),
    dpool: F(c3), d3: F(c3 * H3 * H3), dh2: F(c2 * H2 * H2), dh1: F(c1 * IMG * IMG),
    k1c: F(IMG * IMG * 9), k2c: F(H2 * H2 * c1 * 9), k2d: F(H2 * H2 * c1 * 9), k3c: F(H3 * H3 * c2 * 9), k3d: F(H3 * H3 * c2 * 9) };
}
function reluTo(A, Hh) { for (let i = 0; i < A.length; i++) Hh[i] = A[i] > 0 ? A[i] : 0; }
function cnnF(net, img) {
  const [c1, c2, c3] = net.cfg.ch, c = net.ws || (net.ws = cnnWS(net)); c.img = img;
  convF(img, net.k1.w, net.kb1.w, 1, IMG, IMG, c1, 1, c.a1, c.k1c); reluTo(c.a1, c.h1);
  convF(c.h1, net.k2.w, net.kb2.w, c1, IMG, IMG, c2, 2, c.a2, c.k2c); reluTo(c.a2, c.h2);
  convF(c.h2, net.k3.w, net.kb3.w, c2, c.H2, c.H2, c3, 2, c.a3, c.k3c); reluTo(c.a3, c.h3);
  const n3 = c.H3 * c.H3, pool = c.pool; for (let k = 0; k < c3; k++) { let s = 0; for (let i = 0; i < n3; i++) s += c.h3[k * n3 + i]; pool[k] = s / n3; }
  linF(pool, net.wh.w, net.bh.w, 1, c3, NC, c.lo);
  return c;
}
function cnnB(net, c, dlo) {
  const [c1, c2, c3] = net.cfg.ch;
  const dpool = linB(dlo, c.pool, net.wh.w, net.wh.g, net.bh.g, 1, c3, NC, c.dpool);
  const n3 = c.H3 * c.H3, d3 = c.d3;
  for (let k = 0; k < c3; k++) for (let i = 0; i < n3; i++) d3[k * n3 + i] = c.a3[k * n3 + i] > 0 ? dpool[k] / n3 : 0;
  const dh2 = convB(d3, c.h2, net.k3.w, net.k3.g, net.kb3.g, c2, c.H2, c.H2, c3, 2, c.H3, c.H3, c.dh2, c.k3c, c.k3d);
  for (let i = 0; i < dh2.length; i++) if (c.a2[i] <= 0) dh2[i] = 0;
  const dh1 = convB(dh2, c.h1, net.k2.w, net.k2.g, net.kb2.g, c1, IMG, IMG, c2, 2, c.H2, c.H2, c.dh1, c.k2c, c.k2d);
  for (let i = 0; i < dh1.length; i++) if (c.a1[i] <= 0) dh1[i] = 0;
  convB(dh1, c.img, net.k1.w, net.k1.g, net.kb1.g, 1, IMG, IMG, c1, 1, IMG, IMG, null, c.k1c, null);
}

/* ---------- training ---------- */
function fwd(net, img) { return net.kind === "vit" ? vitF(net, img) : cnnF(net, img); }
function bwd(net, c, dlo) { return net.kind === "vit" ? vitB(net, c, dlo) : cnnB(net, c, dlo); }
function lossGrad(lo, y) { let mx = -1e30; for (const v of lo) if (v > mx) mx = v; let s = 0; const p = new Float64Array(NC); for (let k = 0; k < NC; k++) { p[k] = DM.exp(lo[k] - mx); s += p[k]; } for (let k = 0; k < NC; k++) p[k] /= s; const loss = -DM.log(p[y] + 1e-12); p[y] -= 1; return { loss, d: p }; }
function adam(net, lr, t, wd) { const b1 = 0.9, b2 = 0.999; if (t === 1) { net.p1 = 1; net.p2 = 1; } net.p1 *= b1; net.p2 *= b2; const c1 = 1 - net.p1, c2 = 1 - net.p2; for (const p of net.params) { const w = p.w, g = p.g, m = p.m, v = p.v; const dec = (wd && w.length > 64) ? lr * wd : 0; for (let j = 0; j < w.length; j++) { m[j] = b1 * m[j] + (1 - b1) * g[j]; v[j] = b2 * v[j] + (1 - b2) * g[j] * g[j]; w[j] -= lr * (m[j] / c1) / (Math.sqrt(v[j] / c2) + 1e-8) + dec * w[j]; g[j] = 0; } } }
/* learning rate: linear warm-up over the first 5% of steps, then cosine decay */
function lrAt(s, ST, LR) { return LR * (s < ST * 0.05 ? s / (ST * 0.05) : 0.5 * (1 + DM.cos(Math.PI * (s - ST * 0.05) / (ST * 0.95)))); }
function img(D, i) { return D.X.subarray(i * IMG * IMG, (i + 1) * IMG * IMG); }
function accuracy(net, D, nmax) { let ok = 0; const n = Math.min(D.n, nmax || D.n); for (let i = 0; i < n; i++) { const lo = fwd(net, img(D, i)).lo; let b = 0; for (let k = 1; k < NC; k++) if (lo[k] > lo[b]) b = k; if (b === D.Y[i]) ok++; } return ok / n; }


/* ================= lab: training in the browser ================= */
const CFG_V = { d: 12, depth: 2, heads: 2, mlp: 24, stem: "patch" }, CFG_C = { d: 12, depth: 2, heads: 2, mlp: 24, stem: "conv", c1: 6 };
const makeNets = (sd) => [makeViT(CFG_V, sd * 31 + 1), makeViT(CFG_C, sd * 31 + 2), makeCNN({ ch: [6, 12, 20] }, sd * 31 + 3)];
const SHAPES = ["plus", "X", "T", "L"];
const TESTS = {};
const testSet = (sd) => TESTS[sd] || (TESTS[sd] = makeData(1000, 900 + sd));
const argmax = (lo) => { let b = 0; for (let k = 1; k < lo.length; k++) if (lo[k] > lo[b]) b = k; return b; };

const Lab = (function () {
  const SIZES = [100, 300, 1000, 3000], BS = 16, LR = 0.01, NAMES = ["ViT", "ViT + conv stem", "CNN"], VARS = ["--accent", "--good", "--hot"];
  /* ranges over seeds 1–5 measured in Node with this exact code */
  const BANDS = { 900: { 100: [[25.3, 34.8], [29.1, 42.4], [55.6, 66.8]], 300: [[34.5, 68.3], [62.1, 91.4], [95.4, 98.9]], 1000: [[60.8, 91.0], [91.1, 97.7], [98.3, 99.9]], 3000: [[81.8, 95.9], [85.7, 98.4], [99.6, 100.0]] },
                  3600: { 3000: [[95.8, 99.2], [98.9, 99.9], [99.6, 100.0]] } };
  let seed = 1, steps = 900, size = 3000, job = null, queue = [], raf = 0;
  const results = {};
  const api = { last: null };
  const key = (sd, st) => sd + "/" + st;

  function start(n) {
    job = { n, seed, steps, D: makeData(n, 100 * seed + 1), nets: makeNets(seed), u: rngU(seed * 977 + n), s: 0, t0: performance.now() };
  }
  function trainStep(j) {
    j.s++;
    const s = j.s, ST = j.steps, idx = [];
    for (let b = 0; b < BS; b++) idx.push(Math.floor(j.u() * j.n));
    const lr = lrAt(s, ST, LR);
    for (const net of j.nets) {
      for (const i of idx) { const c = fwd(net, img(j.D, i)); const g = lossGrad(c.lo, j.D.Y[i]); for (let k = 0; k < g.d.length; k++) g.d[k] /= BS; bwd(net, c, g.d); }
      adam(net, lr, s, 0);
    }
  }
  function finish() {
    const j = job, T = testSet(j.seed);
    const acc = j.nets.map(net => accuracy(net, T)), tr = j.nets.map(net => accuracy(net, j.D, 500));
    const k = key(j.seed, j.steps); (results[k] = results[k] || {})[j.n] = { acc, tr, sec: (performance.now() - j.t0) / 1000 };
    api.last = { nets: j.nets, n: j.n, seed: j.seed, steps: j.steps, acc };
    job = null;
    if (queue.length) start(queue.shift());
    Vad.refresh();
  }
  function frame() {
    const t0 = performance.now();
    if (job) { while (job.s < job.steps && performance.now() - t0 < 14) trainStep(job); if (job.s >= job.steps) finish(); }
    render();
    if (job) raf = requestAnimationFrame(frame); else { raf = 0; buttons(false); }
  }
  function run(list) { if (job) return; queue = list.slice(); start(queue.shift()); buttons(true); render(); raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; job = null; queue = []; buttons(false); }
  function buttons(busy) { const a = $("#vlRun"), b = $("#vlAll"); if (!a) return; a.disabled = busy; b.disabled = busy; a.textContent = busy ? "Training…" : "Train this size"; }

  function render() {
    const svg = $("#svgVlAcc"); if (!svg) return; svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), cols = VARS.map(v => css(v));
    const x0 = 46, x1 = 340, y0 = 22, y1 = 196, lo = 20, hi = 100;
    const X = (n) => x0 + 14 + (Math.log(n) - Math.log(100)) / (Math.log(3000) - Math.log(100)) * (x1 - x0 - 28), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, `test accuracy · seed ${seed} · ${steps.toLocaleString("en-US")} steps`);
    [20, 40, 60, 80, 100].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v + "%"); });
    svgEl("line", { x1: x0, x2: x1, y1: Y(25), y2: Y(25), stroke: mu, "stroke-dasharray": "3 3" }, svg);
    txt(svg, { x: x1, y: Y(25) - 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, "chance 25%");
    SIZES.forEach(n => txt(svg, { x: X(n), y: y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, n.toLocaleString("en-US")));
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end", "font-size": 11, fill: mu }, "training images (log scale)");
    const bands = BANDS[steps] || {};
    Object.keys(bands).forEach(n => bands[n].forEach((r, m) => { const x = X(+n) + (m - 1) * 8; svgEl("rect", { x: x - 3, y: Y(r[1]), width: 6, height: Math.max(1.5, Y(r[0]) - Y(r[1])), fill: cols[m], opacity: 0.22 }, svg); }));
    const R = results[key(seed, steps)] || {};
    for (let m = 0; m < 3; m++) {
      const pts = SIZES.filter(n => R[n]).map(n => [X(n) + (m - 1) * 8, Y(100 * R[n].acc[m])]);
      if (pts.length > 1) svgEl("path", { d: pts.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(""), fill: "none", stroke: cols[m], "stroke-width": 2 }, svg);
      pts.forEach(p => svgEl("circle", { cx: p[0], cy: p[1], r: 3.5, fill: cols[m] }, svg));
    }
    if (job && job.seed === seed && job.steps === steps) { const x = X(job.n); svgEl("rect", { x: x - 14, y: y0, width: 28, height: y1 - y0, fill: css("--accent-soft"), opacity: 0.5 }, svg); }
    /* status and results */
    const st = $("#vlStat");
    if (job) st.textContent = `Training ${job.n.toLocaleString("en-US")} images (seed ${job.seed}, ${job.steps.toLocaleString("en-US")} steps): step ${job.s} of ${job.steps}, ${((performance.now() - job.t0) / 1000).toFixed(1)} s` + (queue.length ? ` · then ${queue.map(n => n.toLocaleString("en-US")).join(", ")}` : "");
    else if (api.last) { const r = (results[key(api.last.seed, api.last.steps)] || {})[api.last.n]; st.textContent = `Last run: ${api.last.n.toLocaleString("en-US")} images, seed ${api.last.seed}, ${api.last.steps.toLocaleString("en-US")} steps, ${r ? r.sec.toFixed(1) : "?"} s for all three models.`; }
    else st.textContent = "Not trained yet. Choose a size and press Train, or train all four sizes.";
    const cur = R[size], pct = (v) => (100 * v).toFixed(1) + "%";
    const nP = [2956, 3472, 2984];
    $("#vlRes").innerHTML = resCells(NAMES.map((nm, m) => [`${nm} · ${nP[m].toLocaleString("en-US")} params`, cur ? pct(cur.acc[m]) : "–", cur ? `test at ${size.toLocaleString("en-US")} images · train ${pct(cur.tr[m])}` : `not trained at ${size.toLocaleString("en-US")} images`]));
  }
  function renderData() {
    const svg = $("#svgVlData"); if (!svg) return; svg.innerHTML = "";
    const mu = css("--muted"), ink = css("--ink"), surf = css("--surface");
    const bg = rgbOf("--sunk"), fg = rgbOf("--ink"), T0 = testSet(1);
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "test images, one per shape, with the 4×4 patch grid");
    const S = 150, pos = [[14, 30], [194, 30], [14, 222 - 30 - S + 30], [194, 222 - 30 - S + 30]];
    const found = [];
    for (let i = 0; i < T0.n && found.length < 4; i++) if (!found.some(f => T0.Y[f] === T0.Y[i]) && T0.Y[i] === found.length) found.push(i);
    found.forEach((i, k) => {
      const [ox, oy0] = pos[k], oy = k < 2 ? 22 : 128, S2 = 92;
      const im = img(T0, i);
      svgEl("image", { x: ox, y: oy, width: S2, height: S2, href: imgFrom(IMG, IMG, (x, y) => mix(bg, fg, Math.max(0, Math.min(1, im[y * IMG + x])))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      for (let g = 0; g <= G; g++) { const o = g * S2 / G; svgEl("line", { x1: ox + o, x2: ox + o, y1: oy, y2: oy + S2, stroke: css("--accent"), "stroke-width": 1 }, svg); svgEl("line", { x1: ox, x2: ox + S2, y1: oy + o, y2: oy + o, stroke: css("--accent"), "stroke-width": 1 }, svg); }
      txt(svg, { x: ox + S2 + 8, y: oy + 50, "font-size": 12, fill: ink }, SHAPES[T0.Y[i]]);
      void oy0; void surf;
    });
    txt(svg, { x: 4, y: 236, "font-size": 10.5, fill: mu }, "12×12 px, σ = 0.1 noise; each 4×4 cell is one ViT token");
  }
  function legend() {
    $("#vlLeg").innerHTML = NAMES.map((nm, m) => `<span class="rs-key"><i style="border-top:3px solid ${css(VARS[m])}"></i>${nm}</span>`).join("") + `<span class="rs-key"><i style="border-top:8px solid ${css("--muted")};opacity:.3;width:8px"></i>range over seeds 1–5 (measured)</span>`;
  }
  function init() {
    segInit("vlN", size, v => { size = v; render(); });
    segInit("vlS", steps, v => { steps = v; render(); });
    segInit("vlSeed", seed, v => { seed = v; render(); });
    $("#vlRun").addEventListener("click", () => run([size]));
    $("#vlAll").addEventListener("click", () => run(SIZES));
    Course.onCleanup(stop);
    legend(); renderData(); render();
  }
  api.init = init; api.render = () => { legend(); renderData(); render(); };
  return api;
})();

/* ================= mean attention distance on the lab's ViTs ================= */
const Vad = (function () {
  let mi = 0, hi = 0, qi = 4, imgI = 0, untrained = null, stats = [null, null], src = null;
  const dist = (i, j) => Math.hypot((Math.floor(i / G) - Math.floor(j / G)) * PS, (i % G - j % G) * PS);
  let UNI = 0; for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) UNI += dist(i, j) / T / T;
  const shapeTokens = (D, s) => { const r0 = D.POS[2 * s], c0 = D.POS[2 * s + 1], mt = new Set(); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) mt.add(Math.floor((r0 + a) / PS) * G + Math.floor((c0 + b) / PS)); return mt; };
  function measure(net, D) {
    const dI = [0, 0, 0, 0], sh = [0, 0, 0, 0], ef = [0, 0, 0, 0]; let base = 0; const n = 300;
    for (let s = 0; s < n; s++) {
      const c = fwd(net, img(D, s)), mt = shapeTokens(D, s); base += mt.size / T / n;
      for (let l = 0; l < 2; l++) { const A = c.blocks[l].A; for (let h = 0; h < 2; h++) { const k = l * 2 + h; for (let i = 0; i < T; i++) { let m = 0, e = 0; for (let j = 0; j < T; j++) { const a = A[(h * T + i) * T + j]; m += a * dist(i, j); if (mt.has(j)) sh[k] += a / T / n; if (a > 0) e -= a * Math.log(a); } dI[k] += m / T / n; ef[k] += Math.exp(e) / T / n; } } }
    }
    return { dist: dI, share: sh, eff: ef, base };
  }
  function current() {
    if (Lab.last) return Lab.last;
    if (!untrained) untrained = { nets: makeNets(1), seed: 1, untrained: true };
    return untrained;
  }
  function refresh() { src = current(); const D = testSet(src.seed); stats = [measure(src.nets[0], D), measure(src.nets[1], D)]; render(); }
  function render() {
    if (!src) return;
    const S = stats[mi], net = src.nets[mi], D = testSet(src.seed);
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), acc = css("--accent"), hot = css("--hot");
    /* bars */
    let svg = $("#svgVadBars"); svg.innerHTML = "";
    const labs = ["L1·h1", "L1·h2", "L2·h1", "L2·h2"], x0 = 112, bw = 48, gap = 12;
    const rows = [["distance (px)", S.dist, 0, 8, UNI, (v) => v.toFixed(2)], ["on the shape", S.share, 0, 1, S.base, (v) => Math.round(100 * v) + "%"], ["effective tokens", S.eff, 0, 9, 9, (v) => v.toFixed(1)]];
    rows.forEach(([name, vals, lo, hi2, ref, f], r) => {
      const yb = 64 + r * 66, h = 42;
      txt(svg, { x: 4, y: yb - h / 2 + 4, "font-size": 11.5, fill: ink }, name);
      svgEl("line", { x1: x0 - 4, x2: x0 + 4 * (bw + gap), y1: yb, y2: yb, stroke: line }, svg);
      vals.forEach((v, k) => { const x = x0 + k * (bw + gap), hh = (v - lo) / (hi2 - lo) * h; svgEl("rect", { x, y: yb - hh, width: bw, height: hh, fill: k === hi ? hot : acc, opacity: k === hi ? 0.9 : 0.55 }, svg); txt(svg, { x: x + bw / 2, y: yb - hh - 3, "text-anchor": "middle", "font-size": 10.5, fill: ink }, f(v)); });
      const yr = yb - (ref - lo) / (hi2 - lo) * h; svgEl("line", { x1: x0 - 4, x2: x0 + 4 * (bw + gap) - gap + 4, y1: yr, y2: yr, stroke: mu, "stroke-dasharray": "4 3" }, svg);
    });
    labs.forEach((l, k) => txt(svg, { x: x0 + k * (bw + gap) + bw / 2, y: 240, "text-anchor": "middle", "font-size": 11, fill: mu }, l));
    txt(svg, { x: 4, y: 14, "font-size": 11, fill: mu }, `dashed: uniform attention (${UNI.toFixed(2)} px; ${Math.round(100 * S.base)}% on the shape; 9 tokens)`);
    /* attention map */
    svg = $("#svgVadMap"); svg.innerHTML = "";
    const s = imgI % D.n, c = fwd(net, img(D, s)), A = c.blocks[Math.floor(hi / 2)].A, h = hi % 2, im = img(D, s);
    const bg = rgbOf("--sunk"), fg = rgbOf("--ink"), ox = 20, oy = 26, SZ = 180, cs = SZ / G;
    svgEl("image", { x: ox, y: oy, width: SZ, height: SZ, href: imgFrom(IMG, IMG, (x, y) => mix(bg, fg, Math.max(0, Math.min(1, im[y * IMG + x])))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    let mx = 0; for (let j = 0; j < T; j++) mx = Math.max(mx, A[(h * T + qi) * T + j]);
    for (let j = 0; j < T; j++) { const a = A[(h * T + qi) * T + j], x = ox + (j % G) * cs, y = oy + Math.floor(j / G) * cs;
      svgEl("rect", { x, y, width: cs, height: cs, fill: hot, opacity: 0.6 * a / (mx || 1), stroke: line }, svg);
      txt(svg, { x: x + cs - 4, y: y + cs - 5, "text-anchor": "end", "font-size": 11, fill: ink, "font-weight": 600 }, Math.round(100 * a) + "%"); }
    svgEl("rect", { x: ox + (qi % G) * cs + 1.5, y: oy + Math.floor(qi / G) * cs + 1.5, width: cs - 3, height: cs - 3, fill: "none", stroke: acc, "stroke-width": 3 }, svg);
    const pred = argmax(fwd(net, img(D, s)).lo);
    txt(svg, { x: ox, y: 16, "font-size": 11.5, fill: ink }, `test image ${s + 1}: ${SHAPES[D.Y[s]]} · predicted ${SHAPES[pred]}`);
    txt(svg, { x: ox + SZ + 12, y: oy + 14, "font-size": 11, fill: mu }, "blue box:"); txt(svg, { x: ox + SZ + 12, y: oy + 28, "font-size": 11, fill: mu }, "query token");
    txt(svg, { x: ox + SZ + 12, y: oy + 50, "font-size": 11, fill: mu }, "shade, %:"); txt(svg, { x: ox + SZ + 12, y: oy + 64, "font-size": 11, fill: mu }, "its attention");
    txt(svg, { x: ox + SZ + 12, y: oy + 86, "font-size": 11, fill: mu }, `layer ${Math.floor(hi / 2) + 1}, head ${h + 1}`);
    txt(svg, { x: ox, y: oy + SZ + 20, "font-size": 11, fill: mu }, "click a cell to make it the query");
    const desc = src.untrained ? "Untrained models (seed 1 initialization). Train the lab above, then come back." : `Models from the last lab run: ${src.n.toLocaleString("en-US")} images, seed ${src.seed}, ${src.steps.toLocaleString("en-US")} steps; test accuracy ${(100 * src.acc[mi]).toFixed(1)}%.`;
    $("#vadOut").textContent = `${desc} ${["ViT", "ViT + conv stem"][mi]}, ${labs[hi]}: mean distance ${S.dist[hi].toFixed(2)} px, ${Math.round(100 * S.share[hi])}% on the shape, ${S.eff[hi].toFixed(1)} effective tokens.`;
  }
  function init() {
    const sel = $("#vadQ"); for (let i = 0; i < T; i++) { const o = document.createElement("option"); o.value = i; o.textContent = `row ${Math.floor(i / G) + 1}, column ${i % G + 1}`; sel.appendChild(o); }
    sel.value = qi; sel.addEventListener("change", () => { qi = +sel.value; render(); });
    segInit("vadM", mi, v => { mi = v; render(); });
    segInit("vadH", hi, v => { hi = v; render(); });
    $("#vadNext").addEventListener("click", () => { imgI++; render(); });
    const svg = $("#svgVadMap");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), cs = 180 / G, c = Math.floor((p.x - 20) / cs), r = Math.floor((p.y - 26) / cs); if (c >= 0 && c < G && r >= 0 && r < G) { qi = r * G + c; sel.value = qi; render(); } });
    refresh();
  }
  return { init, render, refresh };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["ViT in one line", "Cut the image into P×P patches, embed each linearly, prepend [CLS], add learned position embeddings, run a pre-LN Transformer encoder, classify from [CLS] (or the average of the patch tokens)."],
  ["Token count", "N = (H/P)(W/P) + 1: 197 at 224 px with P = 16, 577 at 384 px, 785 at 224 px with P = 8. Pixels as tokens would be 50,176."],
  ["Patch embedding", "A convolution with kernel P, stride P and d filters (3P²d weights: 589,824 for ViT-B/16)."],
  ["Sizes", "B 768/12/12, L 1,024/24/16, H 1,280/32/16 (width/depth/heads), MLP 4d; Ti 192/12/3 and S 384/12/6 come from DeiT."],
  ["ViT-B/16 at 224 px", "86.6 M parameters, 17.6 GMACs, attention 4.1% of the compute. At 384 px: 86.9 M, 55.5 GMACs, 11.1%."],
  ["When attention dominates", "Per block 2N²d against 12Nd² multiply-adds: equal at N = 6d (4,608 tokens for ViT-B, about 1,086 px at /16)."],
  ["Data scale (Table 5)", "Pretrained on ImageNet / 21k / JFT-300M, fine-tuned ImageNet top-1: ViT-B/16 77.9 / 84.0 / 84.2; ViT-L/16 76.5 / 85.2 / 87.1. Bigger is worse on 1.3 M images."],
  ["Inductive bias", "CNN: locality, weight sharing (translation equivariance), hierarchy in every layer. ViT: only the patch cut, the per-token MLP and the 2-D resize of position embeddings; attention is global from layer 1."],
  ["New resolution", "Keep the patch size; split off [CLS]; reshape the position table to its grid; interpolate in 2-D; flatten; fine-tune. 1-D interpolation silently scrambles rows."],
  ["[CLS] or GAP; 1-D or 2-D positions", "Equal accuracy once each gets its own learning rate. Any position embedding gives ~3 points over none; 1-D, 2-D and relative differ by ~0.2."],
  ["Convolutional stem", "A few stride-2 3×3 convs instead of the 16×16 patchify (one block removed): +1–2 points, much less optimizer and learning-rate sensitivity (Xiao et al., 2021)."],
  ["ViT-22B's three changes", "QK-norm (LayerNorm on q and k: stops logit growth and one-hot attention), parallel attention and MLP blocks, no QKV or LayerNorm biases."],
  ["Registers", "Large ViTs repurpose ~2% of background tokens for global computation (≈10× norm). A few extra learned tokens, discarded at the output, remove the artifacts."],
  ["FlexiViT and NaViT", "FlexiViT: random patch size 8–48 per step, PI-resized kernel: one model, any compute. NaViT: pack images of any size and aspect ratio into one sequence with masked attention."]
];

/* ================= questions ================= */
const QS = [
  { id: "tokens", type: "numeric", diff: 1,
    stem: "<p>A ViT with 16×16 patches and a [CLS] token processes a 384×384 image. How many tokens enter the encoder?</p>",
    answer: 577, tol: 0.1, unit: "tokens",
    mistakes: { 576: "That counts the patches only; add the [CLS] token.", 197: "That is the count at 224×224: 14² + 1.", 1025: "That would be 32 patches per side, i.e. 512 px or 12 px patches. Here 384/16 = 24 per side." },
    explain: "<p>(384/16)² + 1 = 24² + 1 = 577, almost three times the 197 tokens at 224 px. The weights do not change; only the position table must be resized.</p>" },
  { id: "conv", type: "single", diff: 1,
    stem: "<p>ViT flattens each P×P×3 patch and applies one shared linear map to width d. Which layer computes exactly this?</p>",
    options: [
      ["A 1×1 convolution with d filters", "A 1×1 convolution mixes channels of one pixel; it never combines neighbouring pixels, so it cannot see a patch."],
      ["A P×P convolution with stride P and d filters", "Correct. Stride equal to kernel size tiles the image into non-overlapping patches, and each filter is one row of the linear map."],
      ["Average pooling with stride P followed by a linear layer", "Pooling would average the pixels of a patch first and lose everything but the patch's mean colour."],
      ["A P×P convolution with stride 1", "Stride 1 gives overlapping windows at every pixel: about P² times more tokens."]
    ], correct: [1],
    explain: "<p>Implementations write <code>nn.Conv2d(3, d, kernel_size=P, stride=P)</code>. For ViT-B/16 that is 589,824 weights.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Transformer for translation", "Image Transformer (local attention over pixels)", "ViT", "DeiT", "ViT-22B with QK-norm", "Vision Transformers Need Registers"],
    start: [2, 5, 0, 4, 1, 3],
    explain: "<p>2017 → 2018 → October 2020 → December 2020 → February 2023 → September 2023 (ICLR 2024).</p>" },
  { id: "bigger", type: "single", diff: 1,
    stem: "<p>Pretrained on ImageNet-1k alone, ViT-L/16 scored 76.5% and ViT-B/16 77.9%. Pretrained on JFT-300M, they scored 87.1% and 84.2%. What explains the reversal?</p>",
    options: [
      ["ViT-L has a bug in its position embeddings", "Same architecture family and code; the reversal follows the data size."],
      ["With 1.3 M images, the larger model's extra capacity goes into fitting the training set, because ViT's weak prior rules out few solutions; with 300 M images, the data constrain it and the capacity pays off", "Correct. Overfitting with little data, better use of capacity with a lot."],
      ["ViT-L uses 14×14 patches", "ViT-L/16 uses 16×16 patches, like ViT-B/16."],
      ["JFT-300M images have a higher resolution", "All models were pretrained at 224 px and fine-tuned at 384 px."]
    ], correct: [1],
    explain: "<p>The ViT paper's Table 5. On ImageNet-21k the two are within about 1 point; only JFT shows the full benefit of size.</p>" },
  { id: "six", type: "numeric", diff: 2,
    stem: "<p>Per block, a ViT spends about 12Nd² multiply-adds on projections and the MLP and 2N²d on the attention products. For ViT-S (d = 384), at how many tokens N are the two equal?</p>",
    answer: 2304, tol: 1, unit: "tokens",
    mistakes: { 4608: "That is 6d for ViT-B (d = 768).", 384: "Setting N = d ignores the factor 6 from 12/2.", 64: "That is the head width; the threshold does not depend on the number of heads." },
    explain: "<p>2N²d = 12Nd² gives N = 6d = 2,304. At 16×16 patches that is a square image of about 16·√2,304 = 768 px. Smaller models reach the threshold at lower resolutions.</p>" },
  { id: "posparams", type: "numeric", diff: 2,
    stem: "<p>You fine-tune ViT-B/16 (with [CLS]) at 384 px instead of 224 px. By how many parameters does the model grow?</p>",
    answer: 291840, tol: 1, unit: "parameters",
    mistakes: { 443136: "That is the whole new position table (577 × 768); the question asks for the growth.", 442368: "That is 576 × 768, the new patch positions without [CLS], not the growth.", 0: "The weights do not depend on N, but the position table does: one vector per token." },
    explain: "<p>Only the position table depends on the token count: (577 − 197) × 768 = 380 × 768 = 291,840. The model goes from 86,567,656 to 86,859,496 parameters, while compute goes from 17.6 to 55.5 GMACs.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This ViT-B/16, pretrained at 224 px and fine-tuned at 384 px, scores far worse than expected. What is the bug?</p><pre><code>pos = ckpt['pos_embed']                 # 1 × 197 × 768 (224 px)\nnew_n = (384 // 16) ** 2 + 1            # 577\npos = F.interpolate(pos.transpose(1, 2), size=new_n,\n                    mode='linear').transpose(1, 2)\nmodel.pos_embed.data.copy_(pos)</code></pre>",
    options: [
      ["The [CLS] token is missing", "It is included, which is part of the problem: it is interpolated together with the patch positions."],
      ["The table is interpolated as a 1-D sequence (with [CLS] mixed in), which scrambles the 2-D grid; split off [CLS], reshape to 14×14, interpolate in 2-D to 24×24, flatten and concatenate", "Correct. 1-D interpolation blends row ends with the next rows' starts and lets rows drift."],
      ["Bicubic should be used instead of linear", "A minor choice; with the 1-D layout, any kernel gives the same scrambled rows."],
      ["Position embeddings should be frozen during fine-tuning", "Unrelated; freezing a wrong table would not fix it."]
    ], correct: [1],
    explain: "<p>The resize widget measures it: fidelity 0.99 for 2-D interpolation against 0.59 for the 1-D version at 384 px. The code runs without error, so the bug shows only as poor accuracy.</p>" },
  { id: "bias", type: "multi", diff: 2,
    stem: "<p>Which statements about ViT's inductive bias are correct? Select all that apply.</p>",
    options: [
      ["The MLP blocks are local and translation-equivariant", "Correct. They act on each token separately with shared weights; the ViT paper names them as ViT's local, equivariant part."],
      ["Shifting the image by a whole patch only moves the tokens (up to their position embeddings); shifting by 5 pixels changes the tokens themselves", "Correct. Equivariance holds only for shifts that are multiples of the patch size."],
      ["Position embeddings are 2-D by construction, so ViT knows which patches are neighbours", "Wrong. They are indexed 1-D; the 2-D structure is learned from data (and imposed only when resizing)."],
      ["Self-attention can mix any two patches from the first layer on", "Correct. There is no locality constraint in attention."],
      ["Attention layers cannot express a convolution, which is why ViT needs more data", "Wrong. Cordonnier et al. proved multi-head attention with relative positions can express any convolution; the issue is learning it from data, not expressing it."]
    ], correct: [0, 1, 3],
    explain: "<p>ViT keeps the patch cut, the per-token MLP and the position-embedding resize. Everything else about images must be learned, which costs data.</p>" },
  { id: "lab", type: "single", diff: 2,
    stem: "<p>In the lab at 3,000 images and 900 steps, seed 1, the plain ViT reaches 90.6% test and about 95% training accuracy; with 3,600 steps it reaches about 99%. What does that tell you about the 900-step run?</p>",
    options: [
      ["The ViT was overfitting the 3,000 images", "Overfitting means training accuracy well above test accuracy, typically near 100%. Here training accuracy is only 95%."],
      ["The ViT was still underfitting: the run was limited by compute, not by data", "Correct. Training accuracy below 100% and a large gain from longer training mean the model had not finished learning."],
      ["The CNN's advantage is permanent at this size", "Longer training brings the ViT to 95.8–99.2% over five seeds, close to the CNN."],
      ["The conv-stem variant has too many parameters", "Unrelated; the question is about the plain ViT."]
    ], correct: [1],
    explain: "<p>At 100 images all models reach 100% training accuracy and the ViT's test accuracy is low: that is the overfitting regime. At 3,000 images the limit is compute. The ViT paper's Figure 5 makes the same point at scale: ViT needs data and compute.</p>" },
  { id: "mad", type: "single", diff: 3,
    stem: "<p>On the lab's trained ViT, every head's mean attention distance is within a few tenths of a pixel of the uniform-attention value (5.81 px), yet its first-layer heads attend to only about 2 effective tokens. How is that possible?</p>",
    options: [
      ["The measurement is wrong: sharp heads must have small distances", "Sharp only means few tokens; those tokens can be far away."],
      ["The heads attend to the tokens containing the shape, whose position is random and independent of the query, so averaged over images the distance equals that between two random cells", "Correct. Content-based attention to a randomly placed object has the same average distance as uniform attention."],
      ["The model failed to train", "It reaches about 91% test accuracy and its first-layer heads put 78–91% of their attention on the shape tokens."],
      ["With 9 tokens all distances are equal", "Distances between cell centres range from 0 to 11.3 px."]
    ], correct: [1],
    explain: "<p>Mean attention distance measures where attention goes relative to the query, not how focused it is. The ViT paper's local early heads reflect natural images, where neighbouring patches are informative; the toy task has one informative location.</p>" },
  { id: "qknorm", type: "single", diff: 3,
    stem: "<p>Training of very large ViTs (around 8 B parameters) diverged after a few thousand steps. What did ViT-22B's QK normalization fix, and how?</p>",
    options: [
      ["Exploding MLP activations, by normalizing the MLP output", "QK-norm acts on queries and keys, not on the MLP."],
      ["Attention logits growing so large that softmax became nearly one-hot (near-zero entropy); LayerNorm on q and k bounds their scale and so the logits", "Correct. The logits scale with the norms of q and k, which LayerNorm fixes up to a learned gain."],
      ["Position embeddings drifting at high resolution, by normalizing them", "Unrelated to the divergence."],
      ["Too small gradients in early layers, by scaling the residual branch", "That is what LayerScale or initialization schemes address (lesson 10.4), not QK-norm."]
    ], correct: [1],
    explain: "<p>A nearly one-hot softmax has a nearly zero Jacobian, so heads stop learning and small logit changes cause loss spikes. QK-norm has since become common in large transformers.</p>" },
  { id: "registers", type: "single", diff: 3,
    stem: "<p>A DINOv2 ViT-g shows a few very bright, isolated tokens on background sky in its attention maps. What are they, and what is the standard fix?</p>",
    options: [
      ["Adversarial noise in the images; use input denoising", "They appear on clean images, in specific uniform regions, and only in large, long-trained models."],
      ["Tokens of low-information patches that the model repurposed for global computation (about 10× higher norm, about 2% of tokens); add a few register tokens whose outputs are discarded", "Correct. With registers the model stores global information there and the artifacts disappear."],
      ["A bug in position-embedding interpolation; use 2-D interpolation", "Interpolation bugs scramble all positions, not a few background tokens."],
      ["Overconfident [CLS] attention; use label smoothing", "The artifacts are in patch tokens and appear also in self-supervised models without labels."]
    ], correct: [1],
    explain: "<p>Darcet et al. (ICLR 2024): the artifacts appear in ViT-L and larger, after about a third of training, from the middle layers on. One register already removes them; the paper used four. Object discovery with DINOv2 rose from 35.3 to 55.4 CorLoc on VOC 2007.</p>" },
  { id: "flexi", type: "multi", diff: 3,
    stem: "<p>FlexiViT trains one model with patch sizes from 8 to 48. Which statements about resizing its patch-embedding kernel are correct? Select all that apply.</p>",
    options: [
      ["Resizing the kernel bilinearly together with the patch changes the token's magnitude (about 4× when both double in size)", "Correct. ⟨Bx, Bw⟩ is roughly the number of pixels times larger."],
      ["PI-resize chooses the new kernel w' = (Bᵀ)⁺w so that ⟨Bx, w'⟩ = ⟨x, w⟩", "Correct. That is the pseudo-inverse solution."],
      ["When the patch size grows, PI-resize reproduces the original tokens exactly", "Correct. Upsampling B has full column rank, so the equation has an exact solution."],
      ["The position embeddings need no resizing because they are relative", "Wrong. FlexiViT learns a 7×7 grid of absolute position embeddings and resizes it to each patch grid."]
    ], correct: [0, 1, 2],
    explain: "<p>One FlexiViT-B matched ViT-B/16 and ViT-B/30 at their own patch sizes and outperformed them at others, so compute can be chosen at deployment.</p>" },
  { id: "share384", type: "numeric", diff: 3,
    stem: "<p>ViT-B/16 (d = 768) at 384 px has N = 577 tokens. What share of one block's multiply-adds goes to the two N×N attention products? (percent, one decimal)</p>",
    answer: 11.1, tol: 0.1, unit: "%",
    mistakes: { 4.1: "That is the share at 224 px (N = 197).", 12.5: "That divides by 12Nd² only; the total is 12Nd² + 2N²d.", 50: "The two parts are equal only at N = 6d = 4,608." },
    explain: "<p>2N²d / (12Nd² + 2N²d) = N / (6d + N) = 577 / (4,608 + 577) = 11.1%. Per block: 4.084 G for the linear layers, 0.511 G for attention.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "arch", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk through the Vision Transformer from pixels to class scores, with tensor shapes for ViT-B/16 at 224 px. Then explain where its inductive bias differs from a CNN's and what that means in practice.",
    model: `<ul>
<li><b>Patchify:</b> 3×224×224 → 196 patches of 16×16×3 = 768 values; a linear map (a 16×16 stride-16 convolution) to d = 768 → 196×768.</li>
<li><b>Tokens:</b> prepend [CLS] → 197×768; add learned 1-D position embeddings (197×768).</li>
<li><b>Encoder:</b> 12 pre-LN blocks: multi-head attention (12 heads of 64) and an MLP 768 → 3,072 → 768 with GELU, each with a residual; output 197×768.</li>
<li><b>Head:</b> LayerNorm on [CLS] → linear 768 → 1,000. GAP over patch tokens works equally with its own learning rate.</li>
<li><b>Inductive bias:</b> a CNN has locality, weight sharing (translation equivariance) and a hierarchy in every layer. ViT keeps only the patch cut, the per-token MLP and the 2-D resize of position embeddings. Attention is global from layer 1; equivariance holds only for whole-patch shifts.</li>
<li><b>In practice:</b> ViT overfits small data (ImageNet-1k: L/16 worse than B/16) and wins with large pretraining (JFT-300M: 87.1 against 84.2); use pretrained weights, strong recipes, or a conv stem.</li>
</ul>`,
    must: ["Correct shapes and token count (197)", "Patch embedding as a strided convolution", "What CNNs build in that ViT does not"],
    nice: ["Parameter and FLOP counts (86.6 M, 17.6 GMACs)", "Equivariance only on the patch grid"],
    senior: ["Data-scale evidence from the paper (Table 5)", "How the gap is closed: pretraining, recipe, conv stem, distillation"],
    flags: ["Says ViT uses convolutions throughout", "Thinks position embeddings are 2-D by construction"],
    follow: ["What changes at 384 px?", "Why pre-LN?", "When would you add a convolutional stem?"] },
  { id: "cost", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the parameter count and multiply-adds of ViT-B/16 at 224 px. Then derive the token count at which attention dominates the compute, and what that means for a 1,024 px input.",
    model: `<ul>
<li><b>Block:</b> 4d² + 4d (Q, K, V, O) + 8d² + 5d (MLP) + 4d (two LayerNorms) = 12d² + 13d = 7,087,872; × 12 = 85.05 M.</li>
<li><b>Rest:</b> patch embedding 590,592, [CLS] 768, positions 197 × 768 = 151,296, final LN 1,536, head 769,000 → 86,567,656 ≈ 86.6 M.</li>
<li><b>MACs:</b> per block 12Nd² + 2N²d = 1.394 G + 0.060 G; × 12 plus embedding and head ≈ 17.56 G; attention 4.1%.</li>
<li><b>Threshold:</b> 2N²d = 12Nd² ⇒ N = 6d = 4,608 for ViT-B; about 1,086 px at /16.</li>
<li><b>1,024 px:</b> N = 4,097, 660 GMACs, attention 47%; attention matrices 4.8 GB per image in FP16 if stored (FlashAttention avoids storing them); beyond this, windowed or hierarchical attention.</li>
</ul>`,
    must: ["12d² + 13d per block", "12Nd² + 2N²d per block", "N = 6d threshold"],
    nice: ["Exact totals 86.6 M and 17.6 G", "Resolution scaling: linear terms ∝ N, attention ∝ N²"],
    senior: ["Memory against FLOPs (FlashAttention)", "Smaller models cross the threshold at lower resolution (Ti: 1,152 tokens)"],
    flags: ["Says attention dominates at 224 px", "Forgets the MLP ratio of 4"],
    follow: ["Does the number of heads change the attention FLOPs?", "What does ViT-Ti look like at 224 px?", "How would token merging change the threshold?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A ViT-S/16 trained from scratch on a 100 k-image industrial inspection dataset reaches 70% accuracy, while a ResNet-50 reaches 85%. Training accuracy of the ViT is 99%. What do you conclude, and what do you try?",
    model: `<ul>
<li><b>Diagnosis:</b> 99% train against 70% test is overfitting: with 100 k images, ViT's weak prior leaves too many solutions. This is the data-hunger the ViT paper and the lab show, not a bug.</li>
<li><b>Biggest lever:</b> start from pretrained weights (ImageNet-21k, DINOv2, MAE, CLIP/SigLIP) and fine-tune with layer-wise learning-rate decay (lesson 4.5).</li>
<li><b>Recipe:</b> DeiT-style augmentation (RandAugment, Mixup/CutMix, random erasing), stochastic depth, label smoothing, AdamW with warm-up (lessons 4.x, 10.4).</li>
<li><b>Architecture:</b> a convolutional stem, a hybrid or hierarchical backbone, smaller patches if defects are small.</li>
<li><b>Distillation:</b> distil from the ResNet (DeiT's hard distillation, lesson 10.4).</li>
<li><b>Decision:</b> if none of this is affordable, the ResNet or a ConvNeXt is the right model for this data size.</li>
</ul>`,
    must: ["Reads train/test gap as overfitting from weak prior", "Pretrained weights first", "Augmentation and regularization recipe"],
    nice: ["Conv stem or hybrid", "Distillation from the CNN"],
    senior: ["Compares at equal data and recipe before blaming the architecture", "Pragmatic choice of a CNN when constraints demand it"],
    flags: ["Trains longer without regularization", "Changes the learning rate only"],
    follow: ["What if training accuracy were also 70%?", "Which pretrained checkpoint, and why?", "How would you check the patch size suits the defects?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Your team wants to move a document-page classifier (scanned pages, 1,600×1,200, small print matters) from a CNN to a ViT backbone. Plan it: tokens, resolution, pretraining, cost and evaluation.",
    model: `<ul>
<li><b>Tokens:</b> at P = 16, a full page is 100 × 75 = 7,500 tokens, above ViT-B's 6d = 4,608: attention dominates and global attention is costly. Downscaling to 224 px makes text unreadable.</li>
<li><b>Options:</b> windowed attention with a few global blocks (ViTDet style), a hierarchical backbone (lesson 10.5), NaViT-style native aspect ratio with a token budget, or tiles with a second-stage aggregator.</li>
<li><b>Resolution strategy:</b> pretrain or start from a checkpoint at lower resolution, fine-tune at the target with 2-D position-embedding interpolation (or sin-cos embeddings); evaluate at the fine-tuning resolution.</li>
<li><b>Pretraining:</b> document-domain self-supervised pretraining (MAE on unlabelled pages) or a document-specific checkpoint; generic ImageNet weights transfer less well to print.</li>
<li><b>Cost:</b> FlashAttention, mixed precision, activation checkpointing; measure latency per page on target hardware against the CNN.</li>
<li><b>Evaluation:</b> per-class accuracy, robustness to scan quality and rotation, comparison at equal latency, an A/B rollout.</li>
</ul>`,
    must: ["Token arithmetic for the page", "A strategy to keep detail without global attention at full resolution", "Pretraining choice"],
    nice: ["2-D interpolation or sin-cos embeddings", "Equal-latency comparison with the CNN"],
    senior: ["Migration plan with A/B testing", "Variable aspect ratios (NaViT) or tiling trade-offs"],
    flags: ["Resizes pages to 224 px", "Ignores attention memory"],
    follow: ["What does Swin change here?", "How do you handle pages of different aspect ratios in one batch?", "Would you use a vision–language model instead?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "The ViT paper concludes that 'large scale training trumps inductive bias'. Discuss what its experiments support, what they do not, and how later work (DeiT, conv stems, ConvNeXt, registers) qualifies the claim.",
    model: `<ul>
<li><b>Supported:</b> with JFT-300M pretraining, ViT-H/14 beat BiT-L (88.55 against 87.54 on ImageNet) at about a quarter of the pretraining compute; on JFT subsets, ViT overtakes ResNets from about 90 M images; ViTs reach the same transfer accuracy with 2–4× less compute.</li>
<li><b>Not supported:</b> that inductive bias is useless. At small data the bias wins (ImageNet-1k column; the lab). The comparison mixed architecture with recipe, and the ImageNet-1k ViT recipe was mild.</li>
<li><b>DeiT:</b> a strong recipe and a CNN teacher make ViT competitive on ImageNet-1k alone: data can be partly replaced by regularization and distillation.</li>
<li><b>Conv stems:</b> adding a little convolutional bias back improves accuracy and optimization stability at all scales tested.</li>
<li><b>ConvNeXt and later CNN scaling:</b> modernized CNNs match ViTs at equal recipe and compute; much of the gap was the recipe.</li>
<li><b>Registers, QK-norm:</b> ViTs at scale have their own failure modes that need architectural fixes.</li>
<li><b>Fair summary:</b> weak priors scale well when data and compute are plentiful; useful priors still help when they are not, and in the stem.</li>
</ul>`,
    must: ["States the evidence (Table 2, Figure 3–5)", "Names the small-data regime where bias wins", "Mentions recipe confounding"],
    nice: ["DeiT and conv stem as qualifications", "ConvNeXt's controlled comparison"],
    senior: ["Distinguishes expressivity (Cordonnier) from sample efficiency", "Frames priors as a substitute for data, with a crossover point"],
    flags: ["Claims attention is simply better than convolution", "Ignores pretraining compute"],
    follow: ["Where would you add inductive bias back if data were scarce?", "Is self-supervised pretraining a form of inductive bias?", "How would you design an experiment that separates recipe from architecture?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l03",
  setup() {
    Vc.init(); Pi.init(); Lab.init(); Vad.init();
    Course.onTheme(() => { Vc.render(); Pi.render(); Lab.render(); Vad.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
