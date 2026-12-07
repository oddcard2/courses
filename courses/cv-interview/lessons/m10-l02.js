/* Lesson 10.2 · Attention inside CNNs */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (v) => v >= 1e12 ? (v / 1e12).toFixed(2) + " T" : v >= 1e9 ? (v / 1e9).toFixed(2) + " G" : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + " M" : v >= 1e3 ? (v / 1e3).toFixed(1) + " K" : String(Math.round(v));
const bytes = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + " GB" : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e8 ? 0 : 1) + " MB" : (b / 1e3).toFixed(1) + " KB";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
/* SVG text: colours go in an inline style, because the engine's `svg.diag text` rule overrides a fill attribute */
const txt = (svg, attrs, s, fill, size) => {
  const a = Object.assign({}, attrs), st = [];
  if (fill) st.push("fill:" + fill);
  if (size) st.push("font-size:" + size + "px");
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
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
const mix = (a, b, t) => [0, 1, 2].map(k => Math.round(a[k] * (1 - t) + b[k] * t));
const rgbStr = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
function imgURL(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); return cv.toDataURL();
}
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= 1. what a non-local block attends to ================= */
const Nl = (function () {
  const S = 24, N = S * S;
  /* objects: [type, row0, col0, size]; type 0 = red, 1 = blue */
  const OBJ = [[0, 2, 2, 3], [0, 17, 19, 3], [0, 3, 18, 3], [1, 15, 3, 4], [1, 9, 11, 3]];
  const U = [1.5, 0.5, -0.5]; /* fixed key-only scorer: a salience that favours red objects, then blue, then background */
  const PRESETS = [3 * S + 3, 2 * S + 2, 10 * S + 12, 21 * S + 10];
  const FIXED = [16 * S + 4, 21 * S + 10, 18 * S + 20]; /* queries 2-4: blue object, background, second red object */
  const NAMES = ["red object", "blue object", "background"];
  let F = null, typ = null, q1 = PRESETS[0];
  function build() {
    const g = gauss(rngU(5)); F = []; typ = new Int8Array(N).fill(-1);
    OBJ.forEach(([t, r0, c0, sz]) => { for (let r = r0; r < r0 + sz; r++) for (let c = c0; c < c0 + sz; c++) typ[r * S + c] = t; });
    for (let i = 0; i < N; i++) { const t = typ[i]; F.push([(t === 0 ? 1 : 0) + 0.15 * g(), (t === 1 ? 1 : 0) + 0.15 * g(), (t < 0 ? 1 : 0) + 0.15 * g()]); }
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function weights(qi, tau, b, gc) {
    const z = new Float64Array(N); let mx = -Infinity;
    for (let j = 0; j < N; j++) { const u = dot(U, F[j]); z[j] = (gc ? u : dot(F[qi], F[j]) + b * u) / tau; if (z[j] > mx) mx = z[j]; }
    let s = 0; for (let j = 0; j < N; j++) { z[j] = Math.exp(z[j] - mx); s += z[j]; }
    for (let j = 0; j < N; j++) z[j] /= s; return z;
  }
  function cosd(a, b) { let ab = 0, aa = 0, bb = 0; for (let j = 0; j < a.length; j++) { ab += a[j] * b[j]; aa += a[j] * a[j]; bb += b[j] * b[j]; } return 1 - ab / Math.sqrt(aa * bb); }
  /* average cosine distance over pairs of 64 queries on an 8 x 8 grid: GCNet's measure */
  function meanDist(tau, b, gc) {
    const qs = []; for (let a = 0; a < 8; a++) for (let c = 0; c < 8; c++) qs.push((1 + 3 * a) * S + 1 + 3 * c);
    const maps = qs.map(q => weights(q, tau, b, gc));
    let sm = 0, sf = 0, n = 0;
    for (let x = 0; x < qs.length; x++) for (let y = x + 1; y < qs.length; y++) { sm += cosd(maps[x], maps[y]); sf += cosd(F[qs[x]], F[qs[y]]); n++; }
    return { att: sm / n, inp: sf / n };
  }
  function compute(qi, tau, b, gc) {
    const w = weights(qi, tau, b, gc), t = typ[qi]; let same = 0, far = 0;
    const qr = Math.floor(qi / S), qc = qi % S;
    for (let j = 0; j < N; j++) { if (typ[j] === t) { same += w[j]; if (w[j] > 0.5 / N) far = Math.max(far, Math.max(Math.abs(Math.floor(j / S) - qr), Math.abs(j % S - qc))); } }
    return { w, same, far, t, frac: typ.filter(v => v === t).length / N };
  }
  function params() { return { tau: +$("#nlT").value, b: +$("#nlB").value, gc: $("#nlGc").checked }; }
  function render() {
    if (!F) build();
    const { tau, b, gc } = params();
    $("#nlTOut").textContent = tau.toFixed(2); $("#nlBOut").textContent = b.toFixed(2);
    $("#nlB").disabled = gc;
    const qs = [q1].concat(FIXED);
    const R = qs.map(q => compute(q, tau, b, gc));
    const svg = $("#svgNl"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const cRed = rgbOf("--bad"), cBlue = rgbOf("--accent"), cBg = rgbOf("--line"), cSurf = rgbOf("--surface"), cHot = rgbOf("--hot"), cAcc = rgbOf("--accent");
    const P = 8, X0 = 8, Y0 = 24;
    svgEl("image", { x: X0, y: Y0, width: S * P, height: S * P, href: imgURL(S, S, (c, r) => { const t = typ[r * S + c]; return t === 0 ? cRed : t === 1 ? cBlue : cBg; }), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    svgEl("rect", { x: X0, y: Y0, width: S * P, height: S * P, fill: "none", stroke: line }, svg);
    txt(svg, { x: X0, y: 15 }, "feature map: click to move query 1", mu, 11);
    qs.forEach((q, k) => { const r = Math.floor(q / S), c = q % S;
      svgEl("rect", { x: X0 + c * P, y: Y0 + r * P, width: P, height: P, fill: "none", stroke: ink, "stroke-width": k ? 1.5 : 2.5 }, svg);
      txt(svg, { x: X0 + c * P + P / 2, y: Y0 + r * P - 2, "text-anchor": "middle" }, String(k + 1), ink, 10); });
    { const r = Math.floor(q1 / S), c = q1 % S, L = 2;
      svgEl("rect", { x: X0 + (c - L) * P, y: Y0 + (r - L) * P, width: (2 * L + 1) * P, height: (2 * L + 1) * P, fill: "none", stroke: css("--good"), "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg); }
    const SP = 5, MW = S * SP, MX = 218, MY = 24;
    R.forEach((res, k) => {
      const ox = MX + (k % 2) * (MW + 14), oy = MY + Math.floor(k / 2) * (MW + 24);
      const mx = Math.max(...res.w);
      svgEl("image", { x: ox, y: oy, width: MW, height: MW, href: imgURL(S, S, (c, r) => mix(cSurf, cHot, Math.pow(res.w[r * S + c] / mx, 0.6))), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      svgEl("rect", { x: ox, y: oy, width: MW, height: MW, fill: "none", stroke: line }, svg);
      const q = qs[k], r = Math.floor(q / S), c = q % S;
      svgEl("rect", { x: ox + c * SP - 1, y: oy + r * SP - 1, width: SP + 2, height: SP + 2, fill: "none", stroke: ink, "stroke-width": 1.5 }, svg);
      txt(svg, { x: ox, y: oy + MW + 12 }, `query ${k + 1}: ${NAMES[res.t < 0 ? 2 : res.t]}`, mu, 10);
    });
    txt(svg, { x: MX, y: 15 }, gc ? "one shared map (pairwise term dropped)" : "attention map of each query", mu, 11);
    /* cosine distance matrix */
    const CX = 512, CY = 44, CS = 38;
    txt(svg, { x: CX - 18, y: 15 }, "cosine distance", mu, 11);
    txt(svg, { x: CX - 18, y: 29 }, "between the maps", mu, 11);
    for (let a = 0; a < 4; a++) {
      txt(svg, { x: CX - 8, y: CY + a * CS + CS / 2 + 4, "text-anchor": "middle" }, String(a + 1), mu, 10);
      txt(svg, { x: CX + a * CS + CS / 2, y: CY - 4, "text-anchor": "middle" }, String(a + 1), mu, 10);
      for (let c = 0; c < 4; c++) {
        const d = a === c ? 0 : cosd(R[a].w, R[c].w);
        svgEl("rect", { x: CX + c * CS, y: CY + a * CS, width: CS - 2, height: CS - 2, fill: rgbStr(mix(cSurf, cAcc, Math.min(1, d))), stroke: line }, svg);
        txt(svg, { x: CX + c * CS + CS / 2 - 1, y: CY + a * CS + CS / 2 + 3, "text-anchor": "middle" }, d.toFixed(2), d > 0.55 ? css("--accent-ink") : ink, 10);
      }
    }
    txt(svg, { x: CX - 18, y: CY + 4 * CS + 16 }, "0 = identical maps", mu, 10);
    txt(svg, { x: CX - 18, y: CY + 4 * CS + 30 }, "GCNet, COCO: 0.02", mu, 10);
    const M = meanDist(tau, b, gc), r0 = R[0], lab = NAMES[r0.t < 0 ? 2 : r0.t];
    $("#nlRes").innerHTML = resHTML([
      ["Query 1", lab, `row ${Math.floor(q1 / S)}, column ${q1 % S}`],
      ["Its weight on the same kind", (100 * r0.same).toFixed(0) + "%", `${lab} pixels cover ${(100 * r0.frac).toFixed(0)}% of the map`],
      ["Farthest match it attends to", r0.far + " px", `stacked 3×3 convs need ${r0.far} layers to reach it`],
      ["Mean distance between maps", M.att.toFixed(3), `64 queries on a grid; input features: ${M.inp.toFixed(3)}`]
    ]);
    return { R, M };
  }
  function init() {
    build();
    segInit("nlQ", 0, v => { q1 = PRESETS[v]; render(); });
    ["#nlT", "#nlB"].forEach(s => $(s).addEventListener("input", render));
    $("#nlGc").addEventListener("change", render);
    const svg = $("#svgNl");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), P = 8; const c = Math.floor((p.x - 8) / P), r = Math.floor((p.y - 24) / P);
      if (c >= 0 && c < S && r >= 0 && r < S) { q1 = r * S + c; render(); } });
    render();
  }
  return { init, render, compute, meanDist, setQ(v) { q1 = v; }, S };
})();

/* ================= 2. reach after one and two layers ================= */
const Rch = (function () {
  const NAMES = ["3×3 convolution", "local 7×7 attention", "criss-cross attention", "axial attention", "global attention"];
  let pat = 2, layers = 2, side = 28, q = null;
  /* positions that p reads from in layer l (1 or 2) */
  function nbr(p, l, S) {
    const r = Math.floor(p / S), c = p % S, out = [];
    if (pat === 0 || pat === 1) { const h = pat === 0 ? 1 : 3; for (let i = Math.max(0, r - h); i <= Math.min(S - 1, r + h); i++) for (let j = Math.max(0, c - h); j <= Math.min(S - 1, c + h); j++) out.push(i * S + j); }
    else if (pat === 2) { for (let j = 0; j < S; j++) out.push(r * S + j); for (let i = 0; i < S; i++) if (i !== r) out.push(i * S + c); }
    else if (pat === 3) { if (l === 1) for (let j = 0; j < S; j++) out.push(r * S + j); else for (let i = 0; i < S; i++) out.push(i * S + c); }
    else for (let i = 0; i < S * S; i++) out.push(i);
    return out;
  }
  function compute(S, qp, L) {
    const N = S * S, routes = new Float64Array(N);
    if (L === 1) nbr(qp, 1, S).forEach(j => { routes[j] = 1; });
    else nbr(qp, 2, S).forEach(k => nbr(k, 1, S).forEach(j => { routes[j] += 1; }));
    let reached = 0, mn = Infinity, mx = 0;
    for (let j = 0; j < N; j++) if (routes[j] > 0) { reached++; mn = Math.min(mn, routes[j]); mx = Math.max(mx, routes[j]); }
    const k2 = pat === 0 ? 9 : 49, per = [N * k2, N * k2, N * (2 * S - 1), N * S, N * N][pat];
    /* routes to the far corner from the query */
    const qr = Math.floor(qp / S), qc = qp % S, fr = qr < S / 2 ? S - 1 : 0, fc = qc < S / 2 ? S - 1 : 0;
    return { routes, reached, N, mn, mx, per, far: routes[fr * S + fc] };
  }
  function render() {
    const S = side; if (q === null || q >= S * S) q = Math.floor(S / 2) * S + Math.floor(S / 2);
    const R = compute(S, q, layers);
    const svg = $("#svgRch"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const cS = rgbOf("--sunk"), cSoft = rgbOf("--accent-soft"), cA = rgbOf("--accent");
    const G = 280, P = G / S, X0 = 10, Y0 = 10;
    const lmx = Math.log(R.mx + 1);
    svgEl("image", { x: X0, y: Y0, width: G, height: G, href: imgURL(S, S, (c, r) => { const v = R.routes[r * S + c]; if (!v) return cS; if (layers === 1) return cA; return mix(cSoft, cA, R.mx > 1 ? 0.25 + 0.75 * Math.log(v + 1) / lmx : 1); }), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    if (S <= 28) for (let i = 1; i < S; i++) { svgEl("line", { x1: X0 + i * P, x2: X0 + i * P, y1: Y0, y2: Y0 + G, stroke: css("--surface"), "stroke-width": 0.5 }, svg); svgEl("line", { y1: Y0 + i * P, y2: Y0 + i * P, x1: X0, x2: X0 + G, stroke: css("--surface"), "stroke-width": 0.5 }, svg); }
    svgEl("rect", { x: X0, y: Y0, width: G, height: G, fill: "none", stroke: line }, svg);
    const qr = Math.floor(q / S), qc = q % S;
    svgEl("rect", { x: X0 + qc * P - 1, y: Y0 + qr * P - 1, width: P + 2, height: P + 2, fill: "none", stroke: ink, "stroke-width": 2 }, svg);
    const LX = 315; let y = 26;
    txt(svg, { x: LX, y }, `${NAMES[pat]}, ${layers} layer${layers > 1 ? "s" : ""}, ${S}×${S} map`, ink, 12); y += 26;
    const key = layers === 1 ? [[cA, "reached in one layer"], [cS, "not reached"]] : [[cA, "reached by many routes"], [mix(cSoft, cA, 0.25), "reached by one route"], [cS, "not reached"]];
    key.forEach(([c, l]) => { svgEl("rect", { x: LX, y: y - 10, width: 12, height: 12, fill: rgbStr(c), stroke: line }, svg); txt(svg, { x: LX + 20, y }, l, mu, 11); y += 20; });
    svgEl("rect", { x: LX, y: y - 10, width: 12, height: 12, fill: "none", stroke: ink, "stroke-width": 2 }, svg); txt(svg, { x: LX + 20, y }, "query (click a cell to move it)", mu, 11); y += 30;
    const lines = layers === 1 ? [`reaches ${comma(R.reached)} of ${comma(R.N)} positions`] :
      [`reaches ${comma(R.reached)} of ${comma(R.N)} positions`, `routes per reached position: ${comma(R.mn)} to ${comma(R.mx)}`, `routes from the far corner: ${comma(R.far)}`];
    lines.forEach(l => { txt(svg, { x: LX, y }, l, ink, 11); y += 18; });
    $("#rchRes").innerHTML = resHTML([
      ["Reached", (100 * R.reached / R.N).toFixed(R.reached === R.N ? 0 : 1) + "%", `${comma(R.reached)} of ${comma(R.N)} positions`],
      ["Pairs per layer", big(R.per), pat === 0 ? "fixed weights: 9 per position" : pat === 4 ? "N² query–key scores" : pat === 2 ? "N(H + W − 1) scores" : pat === 3 ? "N·W (row), then N·H (column)" : "N·k² scores (fewer at borders)"],
      ["Global attention would score", big(R.N * R.N), "pairs per layer, for comparison"],
      [layers === 2 ? "Routes to the far corner" : "Keys per query", layers === 2 ? comma(R.far) : comma(nbr(q, 1, S).length), layers === 2 ? "intermediate positions carrying its information" : "positions read by the query"]
    ]);
    return R;
  }
  function init() {
    segInit("rchP", pat, v => { pat = v; render(); });
    segInit("rchL", layers, v => { layers = v; render(); });
    segInit("rchS", side, v => { const r = q === null ? 0.5 : Math.floor(q / side) / side, c = q === null ? 0.5 : (q % side) / side; side = v; q = Math.floor(r * v) * v + Math.floor(c * v); render(); });
    segInit("rchQ", 0, v => { const S = side; q = v === 0 ? Math.floor(S / 2) * S + Math.floor(S / 2) : v === 1 ? 0 : Math.floor(S / 2) * S; render(); });
    const svg = $("#svgRch");
    svg.addEventListener("click", e => { const p = svgPt(svg, e), P = 280 / side; const c = Math.floor((p.x - 10) / P), r = Math.floor((p.y - 10) / P);
      if (c >= 0 && c < side && r >= 0 && r < side) { q = r * side + c; render(); } });
    render();
  }
  return { init, render, compute, set(p, l, s, qq) { pat = p; layers = l; side = s; q = qq; } };
})();

/* ================= 3. cost of global context per stage ================= */
const STAGES = [["res2", 4, 256, 3], ["res3", 8, 512, 4], ["res4", 16, 1024, 6], ["res5", 32, 2048, 3]];
const Ec = (function () {
  let st = 2;
  const VARS = [
    ["block", "bottleneck block", "--muted"], ["nl", "non-local", "--bad"], ["nlPool", "non-local, pooled keys", "--hot"],
    ["cc", "criss-cross ×2", "--accent"], ["ax", "axial (row + column)", "--good"], ["loc", "local k×k", "--ink"], ["gc", "GC block", "--line"]
  ];
  function compute(res, s, k) {
    const [name, stride, C] = STAGES[s], side = Math.ceil(res / stride), N = side * side, d = C / 2, proj = 4 * N * C * d;
    return {
      name, side, N, C,
      block: { mac: N * (C * C / 4 + 9 * (C / 4) * (C / 4) + C / 4 * C), mem: 0, pairs: 0 },
      nl: { mac: proj + 2 * N * N * d, mem: N * N * 2, pairs: N * N, attn: 2 * N * N * d },
      nlPool: { mac: proj + 2 * N * Math.ceil(side / 2) ** 2 * d, mem: N * Math.ceil(side / 2) ** 2 * 2, pairs: N * Math.ceil(side / 2) ** 2 },
      cc: { mac: 2 * (proj + 2 * N * (2 * side - 1) * d), mem: 2 * N * (2 * side - 1) * 2, pairs: 2 * N * (2 * side - 1) },
      ax: { mac: 2 * proj + 2 * N * 2 * side * d, mem: 2 * N * side * 2, pairs: 2 * N * side },
      loc: { mac: proj + 2 * N * k * k * d, mem: N * k * k * 2, pairs: N * k * k },
      gc: { mac: 2 * N * C + 2 * C * C / 16, mem: N * 2, pairs: N }
    };
  }
  function render() {
    const res = +$("#ecR").value, k = +$("#ecK").value; $("#ecROut").textContent = res; $("#ecKOut").textContent = k;
    const R = compute(res, st, k);
    const svg = $("#svgEc"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 62, X1 = 672, Y0 = 52, Y1 = 214, lo = 5, hi = 12;
    const sy = v => Y1 - (Y1 - Y0) * (Math.log10(Math.max(v, 10 ** lo)) - lo) / (hi - lo);
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: X0, x2: X1, y1: sy(10 ** e), y2: sy(10 ** e), stroke: line, "stroke-dasharray": "2 3" }, svg); txt(svg, { x: X0 - 6, y: sy(10 ** e) + 4, "text-anchor": "end" }, ["100 K", "1 M", "10 M", "100 M", "1 G", "10 G", "100 G", "1 T"][e - lo], mu, 10); }
    const gw = (X1 - X0) / 4, bw = 17;
    STAGES.forEach((S, i) => { const r = compute(res, i, k), x = X0 + i * gw + 8;
      VARS.forEach(([key, , cv], j) => { const v = r[key].mac;
        svgEl("rect", { x: x + j * (bw + 2), y: sy(v), width: bw, height: Y1 - sy(v), fill: css(cv), stroke: key === "gc" ? css("--muted") : "none", opacity: i === st ? 1 : 0.4 }, svg); });
      txt(svg, { x: X0 + i * gw + gw / 2, y: Y1 + 15, "text-anchor": "middle", "font-weight": i === st ? 700 : 400 }, `${S[0]}: ${r.side}×${r.side}, C ${S[2]}`, i === st ? ink : mu, 11); });
    VARS.forEach(([, l, cv], j) => { const col = j % 4, row = Math.floor(j / 4), lx = X0 + col * 152, ly = 14 + row * 17;
      svgEl("rect", { x: lx, y: ly - 9, width: 10, height: 10, fill: css(cv), stroke: j === 6 ? css("--muted") : "none" }, svg); txt(svg, { x: lx + 15, y: ly }, l.replace("k×k", `${k}×${k}`), mu, 11); });
    txt(svg, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle" }, "multiply-adds per image (log scale); the selected stage is solid", mu, 11);
    const b = R.block.mac;
    $("#ecTab").innerHTML = `<thead><tr><th>${R.name}: ${R.side}×${R.side} = ${comma(R.N)} positions</th><th class="num">MACs</th><th class="num">× block</th><th class="num">query–key pairs</th><th class="num">attention weights</th></tr></thead><tbody>` +
      VARS.map(([key, l]) => { const v = R[key]; return `<tr><td>${l.replace("k×k", `${k}×${k}`)}</td><td class="num">${big(v.mac)}</td><td class="num">${(v.mac / b).toFixed(v.mac / b < 0.1 ? 4 : 2)}</td><td class="num">${key === "block" ? "–" : big(v.pairs)}</td><td class="num">${key === "block" ? "–" : bytes(v.mem)}</td></tr>`; }).join("") + "</tbody>";
    return R;
  }
  function init() { segInit("ecS", st, v => { st = v; render(); }); ["#ecR", "#ecK"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render, compute, setStage(v) { st = v; } };
})();

/* ================= 4. hybrid layout planner ================= */
const Hyb = (function () {
  let from = 4, kind = 0;
  const HEADS = 4, K = 7;
  /* ResNet-50 (torchvision layout); stages 1-4 = res2-res5. In attention stages the 3x3 conv on width w becomes MHSA on w channels. */
  function net(res, attnFrom, local) {
    const s1 = Math.ceil(res / 2), s2 = Math.ceil(s1 / 2);
    let macs = s1 * s1 * 7 * 7 * 3 * 64, params = 7 * 7 * 3 * 64 + 2 * 64, mem = 0, maxMem = 0, attn = 0;
    const per = [];
    let cin = 64, side = s2;
    STAGES.forEach(([name, stride, C, nb], si) => {
      const w = C / 4, useAttn = attnFrom > 0 && si + 1 >= attnFrom;
      let sm = 0, sa = 0, smem = 0;
      for (let b = 0; b < nb; b++) {
        const sOut = (b === 0 && si > 0) ? Math.ceil(side / 2) : side, Nin = side * side, Nout = sOut * sOut;
        sm += Nin * cin * w; params += cin * w + 2 * w;
        if (useAttn) {
          const ctx = local ? Math.min(Nout, K * K) : Nout, a = 2 * Nout * ctx * w;
          sm += 3 * Nout * w * w + a; sa += a; params += 3 * w * w + 2 * w;
          const m = HEADS * Nout * ctx * 2; smem += m; maxMem = Math.max(maxMem, m);
        } else { sm += Nout * 9 * w * w; params += 9 * w * w + 2 * w; }
        sm += Nout * w * C; params += w * C + 2 * C;
        if (b === 0) { sm += Nout * cin * C; params += cin * C + 2 * C; }
        cin = C; side = sOut;
      }
      per.push({ name, stage: si + 1, stride, side, N: side * side, C, macs: sm, attn: sa, mem: smem, attnStage: useAttn });
      macs += sm; mem += smem; attn += sa;
    });
    macs += 2048 * 1000; params += 2048 * 1000 + 1000;
    return { macs, params, mem, maxMem, attn, per, stem: s1 * s1 * 7 * 7 * 3 * 64 };
  }
  function render() {
    const A = [224, 512].map(r => net(r, from, kind === 1)), B = [224, 512].map(r => net(r, 0, false));
    const svg = $("#svgHyb"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), cC = css("--muted"), cA = css("--hot");
    [0, 1].forEach(p => {
      const ox = 10 + p * 340, W = 240, LX = ox + 76;
      const maxv = Math.max(...A[p].per.map(s => s.macs), ...B[p].per.map(s => s.macs));
      txt(svg, { x: ox, y: 16 }, `${[224, 512][p]} px input · MACs per stage`, ink, 12);
      A[p].per.forEach((s, i) => {
        const y = 32 + i * 46, wc = W * (s.macs - s.attn) / maxv, wa = W * s.attn / maxv, wb = W * B[p].per[i].macs / maxv;
        txt(svg, { x: ox, y: y + 13 }, `stage ${s.stage}`, s.attnStage ? cA : mu, 11);
        txt(svg, { x: ox, y: y + 27 }, `${s.side}×${s.side}`, mu, 10);
        svgEl("rect", { x: LX, y, width: Math.max(wc, 0.5), height: 18, fill: cC }, svg);
        if (wa > 0) svgEl("rect", { x: LX + wc, y, width: Math.max(wa, 1), height: 18, fill: cA }, svg);
        svgEl("rect", { x: LX, y: y + 21, width: wb, height: 4, fill: line }, svg);
        txt(svg, { x: Math.min(LX + wc + wa + 4, ox + 300), y: y + 13 }, big(s.macs), ink, 10);
      });
    });
    [[cC, "convolution and projections"], [cA, "attention scores and mixing"], [line, "all-convolution ResNet-50 (thin bar)"]].forEach(([c, l], j) => {
      svgEl("rect", { x: 10 + j * 215, y: 226, width: 10, height: 10, fill: c }, svg); txt(svg, { x: 25 + j * 215, y: 235 }, l, mu, 10); });
    $("#hybTab").innerHTML = `<thead><tr><th>Stage</th><th class="num">stride</th><th>blocks</th><th class="num">tokens 224 / 512</th><th class="num">MACs 224</th><th class="num">MACs 512</th><th class="num">attn. weights 512</th></tr></thead><tbody>` +
      A[0].per.map((s, i) => { const t = A[1].per[i]; return `<tr><td>stage ${s.stage} (${s.name})</td><td class="num">${s.stride}</td><td>${s.attnStage ? (kind ? "local 7×7 attention" : "global attention") : "convolution"}</td><td class="num">${comma(s.N)} / ${comma(t.N)}</td><td class="num">${big(s.macs)}</td><td class="num">${big(t.macs)}</td><td class="num">${t.attnStage ? bytes(t.mem) : "–"}</td></tr>`; }).join("") +
      `<tr class="tot"><td>whole network</td><td></td><td></td><td></td><td class="num">${big(A[0].macs)}</td><td class="num">${big(A[1].macs)}</td><td class="num">${A[1].mem ? bytes(A[1].mem) : "–"}</td></tr></tbody>`;
    $("#hybRes").innerHTML = resHTML([
      ["MACs at 224 px", big(A[0].macs), `${(A[0].macs / B[0].macs).toFixed(2)}× ResNet-50 (${big(B[0].macs)})`],
      ["MACs at 512 px", big(A[1].macs), `${(A[1].macs / B[1].macs).toFixed(2)}× ResNet-50 (${big(B[1].macs)})`],
      ["Parameters", (A[0].params / 1e6).toFixed(1) + " M", `ResNet-50: ${(B[0].params / 1e6).toFixed(1)} M (position embeddings not counted)`],
      ["Attention weights, 512 px", A[1].mem ? bytes(A[1].mem) : "none", A[1].mem ? `per image; ${bytes(A[1].mem * 32)} for a batch of 32; largest block ${bytes(A[1].maxMem)}` : "no attention blocks"]
    ]);
    return { A, B };
  }
  function init() { segInit("hybF", from, v => { from = v; render(); }); segInit("hybK", kind, v => { kind = v; render(); }); render(); }
  return { init, render, net, set(f, k) { from = f; kind = k; } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Gate against attention", "Gate (SE, CBAM): y_i = s ⊙ x_i, rescales features where they are, O(NC). Attention: y_i = Σ_j a_ij v_j, moves information between positions, O(N²C)."],
  ["Non-local operation", "y_i = (1/C(x)) Σ_j f(x_i, x_j) g(x_j); block z = BN_γ(W_z y) + x with γ = 0 at init. Embedded Gaussian f = exp(θᵀφ) gives softmax self-attention (no √d, one head)."],
  ["Non-local ablations", "Four pairwise forms within 0.4 points (72.5–72.9% vs 71.8%). One block in res2–res4 similar; res5 least (72.3%). 5 blocks R50 73.8% beat plain R101 73.1%."],
  ["Non-local cost", "2NC² projections (C/2 embeddings) + N²C pairwise. Pairwise > projections when N > 2C. At 224 px: res4 2.1 blocks, res2 13.4 blocks."],
  ["Criss-cross (CCNet)", "Attend to own row and column: H + W − 1 keys. Two passes (shared weights) reach every position. vs non-local: 16.5 vs 108 GFLOPs, 127 vs 1,411 MB (769 px)."],
  ["Axial attention", "Row attention, then column attention: N(H + W) pairs for two layers, full reach, one route per far position. Axial-DeepLab: 78.1% ImageNet with 12.5 M params."],
  ["DANet", "Position module (non-local over N positions) + channel module (C×C softmax of channel similarities, mixes channels). Both residual with α, β starting at 0. Cityscapes test 81.5%."],
  ["GCNet", "Trained non-local maps nearly query-independent (cosine distance 0.02 on COCO). One softmax-pooled context + SE bottleneck with LN, added. +2.2 box AP on COCO for 0.2 GFLOPs."],
  ["OCRNet mechanism", "K soft class regions → K region tokens; each pixel cross-attends to them: O(NK) instead of O(N²). 128×128 map, K = 19: 862× fewer pairs."],
  ["Stand-alone self-attention", "Local 7×7 attention with relative positions replaced all 3×3 convs: ResNet-50 77.6% vs 76.9%, 12% fewer FLOPs, 29% fewer params, but slower in wall-clock. Conv stem stays."],
  ["BoTNet", "MHSA (4 heads, relative positions) replaces the 3×3 convs of the last three blocks. COCO Mask R-CNN +1.5 box AP; ImageNet BoT50 77.0% vs 76.8%: global attention pays at high resolution."],
  ["CoAtNet", "softmax(x_iᵀx_j + w_{i−j}): attention with a convolution-like relative bias. Layout C-C-T-T transfers best. CoAtNet-0: 81.6% at 4.2 GFLOPs."],
  ["Mobile hybrids", "MobileViT, EfficientFormer, FastViT, EfficientViT: convolution at high resolution, attention on small maps or linear. MobileViT-XS 7.2 ms vs EfficientFormer-L1 1.6 ms on iPhone 12 despite fewer MACs."]
];

/* ================= questions ================= */
const QS = [
  { id: "gatemix", type: "single", diff: 1,
    stem: "<p>A feature is present only at position 40 of a feature map. Which block can make it appear in the output at position 7?</p>",
    options: [
      ["An SE block", "SE multiplies each channel by one gate at every position. Where the input is 0, the output stays 0, whatever the gate."],
      ["A CBAM spatial gate", "It multiplies each position by a number; it cannot copy anything from another position."],
      ["A non-local block", "Correct. Its output at 7 is a weighted sum of values from all positions, including 40."],
      ["A 3×3 convolution", "Only if 40 is within one pixel of 7; on a map wider than 3 pixels, 7 and 40 are not neighbours."]
    ], correct: [2],
    explain: "<p>Gates rescale features in place; attention moves information between positions. That is also why gates cost O(NC) and attention O(N²C).</p>" },
  { id: "pairs", type: "numeric", diff: 1,
    stem: "<p>A feature map has 64 × 64 positions. How many entries does one head's global attention matrix have?</p>",
    answer: 16777216, tol: 0.5, unit: "",
    mistakes: { 4096: "That is the number of positions N; the matrix is N × N.", 8192: "That is 2N; the matrix has N² entries." },
    explain: "<p>N = 4,096, N² = 16,777,216 entries: 33.6 MB per head and image in FP16, kept for the backward pass.</p>" },
  { id: "egauss", type: "single", diff: 1,
    stem: "<p>The embedded Gaussian non-local block computes y_i = Σ_j f(x_i, x_j) g(x_j) / Σ_j f(x_i, x_j) with f = exp(θ(x_i)ᵀφ(x_j)). What is this?</p>",
    options: [
      ["A 1×1 convolution", "Only θ, φ and g are 1×1 convolutions; the sum over j mixes all positions."],
      ["Single-head softmax self-attention without the 1/√d scale", "Correct. The normalized exponential is a softmax over j, θ and φ give queries and keys, g gives values."],
      ["Global average pooling followed by an MLP", "That is an SE-style squeeze and excitation."],
      ["Non-local means denoising on the raw image", "It generalizes non-local means, but works on learned embeddings of deep features with a dot product, not on patches with a distance."]
    ], correct: [1],
    explain: "<p>Wang et al. showed the Transformer's self-attention is one instance of their non-local operation; the block adds W_z, a zero-initialized BN and a residual connection.</p>" },
  { id: "ocr", type: "single", diff: 1,
    stem: "<p>In OCRNet's head, what do the pixels attend to?</p>",
    options: [
      ["Every other pixel of the stride-8 map", "That is a non-local block or DANet's position module: O(N²)."],
      ["K region tokens, one per class, each a softmax-weighted average of pixel features over a soft predicted region", "Correct. It is cross-attention from N pixel queries to K region keys and values: O(NK)."],
      ["The pixels in their own row and column", "That is criss-cross attention."],
      ["A single global context vector", "That is GCNet."]
    ], correct: [1],
    explain: "<p>With a 128×128 map and K = 19, that is 311 thousand pairs instead of 268 million. The results are in lesson 7.4.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of first publication, earliest first.</p>",
    items: ["Non-local means denoising", "Squeeze-and-excitation networks", "Non-local neural networks", "GCNet and stand-alone self-attention", "BoTNet and CoAtNet", "EfficientFormer"],
    start: [4, 2, 0, 5, 1, 3],
    explain: "<p>2005 → 2017 → 2018 (CVPR; arXiv Nov. 2017) → 2019 → 2021 → 2022.</p>" },
  { id: "zinit", type: "single", diff: 2,
    stem: "<p>Why does the non-local block initialize the scale γ of the batch norm after W_z to zero?</p>",
    options: [
      ["To make the softmax uniform at the start", "γ acts after the attention; it does not change the weights."],
      ["So the block outputs exactly its input at the start, and inserting it does not disturb the pretrained network", "Correct. z = 0 + x; γ grows only as far as the loss rewards the new branch."],
      ["Because batch norm cannot be trained otherwise", "BN trains fine with γ = 1; the choice is about the pretrained network."],
      ["To reduce the cost of the pairwise term", "The pairwise term is computed whatever γ is."]
    ], correct: [1],
    explain: "<p>The same idea appears as zero-γ in ResNets (3.5), DANet's α and β starting at 0, and LayerScale (10.4).</p>" },
  { id: "cckeys", type: "numeric", diff: 2,
    stem: "<p>Criss-cross attention on a 97 × 97 map. How many keys does each query attend to in one pass?</p>",
    answer: 193, tol: 0.1, unit: "keys",
    mistakes: { 194: "The query's own position is in both its row and its column; count it once: H + W − 1.", 97: "That is one axis only (axial attention's one layer).", 9409: "That is global attention: all N positions." },
    explain: "<p>H + W − 1 = 97 + 97 − 1 = 193, against 9,409 for global attention. Two passes reach every position.</p>" },
  { id: "gcobs", type: "single", diff: 2,
    stem: "<p>GCNet measured an average cosine distance of 0.020 between the attention maps of different query positions in a trained embedded Gaussian non-local block (COCO), against 0.402 between the input features. What does it mean?</p>",
    options: [
      ["The block was not trained properly", "The block improved AP; it just learned something simpler than intended."],
      ["Almost every query attends to the same positions, so one shared map and one context vector give nearly the same result much more cheaply", "Correct. GCNet's simplified block matched the non-local block (38.1 against 38.0 box AP) at almost no cost."],
      ["Each query attends only to itself", "Then the maps would differ completely (distance near 1)."],
      ["The input features are all the same", "Their distance, 0.402, shows they differ; the maps do not."]
    ], correct: [1],
    explain: "<p>The logit θᵀφ contains a term that depends only on the key; when it dominates, the map is a salience map shared by all queries.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>Inserted into a pretrained ResNet, this block ruins validation accuracy at step 0, before any fine-tuning. What is the most likely fix?</p><pre><code>class NonLocal(nn.Module):\n    def __init__(self, C):\n        super().__init__()\n        self.theta = nn.Conv2d(C, C // 2, 1)\n        self.phi   = nn.Conv2d(C, C // 2, 1)\n        self.g     = nn.Conv2d(C, C // 2, 1)\n        self.out   = nn.Conv2d(C // 2, C, 1)\n        self.bn    = nn.BatchNorm2d(C)      # weight = 1 by default\n    def forward(self, x):\n        y = attend(self.theta(x), self.phi(x), self.g(x))\n        return self.bn(self.out(y)) + x</code></pre>",
    options: [
      ["Remove the residual connection", "Without it, the pretrained features are replaced entirely; worse."],
      ["Initialize self.bn.weight to zero, so the block starts as the identity", "Correct. With γ = 1 the BN outputs unit-variance random features, as large as the signal, into a network that never saw them."],
      ["Share weights between theta and phi", "Not required, and it does not address the perturbation at step 0."],
      ["Use C channels instead of C // 2", "The half-width embedding is the paper's standard choice; it does not cause this."]
    ], correct: [1],
    explain: "<p><code>nn.init.zeros_(self.bn.weight)</code> is what the paper does. Zeroing the weights of <code>self.out</code> has the same effect at initialization.</p>" },
  { id: "speed", type: "multi", diff: 2,
    stem: "<p>Stand-alone local self-attention had 12% fewer FLOPs than ResNet-50 but was slower in wall-clock time. Which reasons apply? Select all that apply.</p>",
    options: [
      ["Each query gathers its own k×k keys and values and uses its own weights, so the window part does about one multiply-add per value read: memory-bound", "Correct (M4)."],
      ["Convolutions had years of tuned kernels (cuDNN, Winograd, tensor cores); local attention had none", "Correct; the paper names the lack of optimized kernels."],
      ["Softmax and the per-query weights add extra memory passes", "Correct."],
      ["Local attention has more parameters than convolution", "It has fewer (18.0 M against 25.6 M), and parameters do not set the speed here."]
    ], correct: [0, 1, 2],
    explain: "<p>FLOPs are not latency. Swin later grouped positions into non-overlapping windows so that the window part became dense batched matrix multiplies (lesson 10.5).</p>" },
  { id: "reach", type: "multi", diff: 3,
    stem: "<p>Which make every output position depend on every input position within at most two layers (or passes)? Select all that apply.</p>",
    options: [
      ["Two criss-cross passes with shared weights", "Correct. Through (r_u, c_i) or (r_i, c_u)."],
      ["One row-attention layer followed by one column-attention layer (axial)", "Correct. Through (r_u, c_i), one route."],
      ["Two local 7×7 attention layers", "No: they reach a 13×13 neighbourhood."],
      ["One GC block", "Correct, a trick: its context vector pools every position, so every output depends on every input, but every position receives the same context. Reach without query-specific selection."]
    ], correct: [0, 1, 3],
    explain: "<p>Reach is not bandwidth: criss-cross and axial reach everything through one or two intermediate positions; GC reaches everything with one shared vector; only global attention weighs every pair jointly.</p>" },
  { id: "ccratio", type: "numeric", diff: 3,
    stem: "<p>A 97 × 97 map. How many times fewer query–key pairs do two criss-cross passes compute than one global attention layer? (One decimal.)</p>",
    answer: 24.4, tol: 0.1, unit: "×",
    mistakes: { 48.7: "That is one pass; CCNet needs two to reach every position.", 48.5: "That is two axial layers, N(H + W): s/2.", 97: "That is the ratio N / side, not the pairs." },
    explain: "<p>Global: N² = 9,409² pairs. Two passes: 2·N·(H + W − 1) = 2·9,409·193. Ratio 9,409 / 386 = 24.4.</p>" },
  { id: "bot", type: "single", diff: 3,
    stem: "<p>BoTNet's attention in c5 added 1.5 box AP to Mask R-CNN at 1,024 px but only 0.2 points to ImageNet top-1 at 224 px. Which explanation fits best?</p>",
    options: [
      ["Attention only helps detection heads", "The attention is in the backbone, shared by both tasks."],
      ["At 224 px c5 is 7×7, where convolutions already see nearly everything; at 1,024 px it is 32×32, where global attention adds real reach", "Correct. Stride 1 in c5 (14×14 at 224 px) raised the ImageNet gain to 0.9 points."],
      ["ImageNet needs absolute position encodings", "BoTNet's ablation favoured relative positions."],
      ["The ImageNet model was undertrained", "BoT50 and ResNet-50 used the same standard recipe in that comparison."]
    ], correct: [1],
    explain: "<p>More positions, more for attention to do; and instance segmentation needs whole-object reasoning that a 7×7 classification map does not.</p>" },
  { id: "coat", type: "single", diff: 3,
    stem: "<p>CoAtNet compared C-C-C-C, C-C-C-T, C-C-T-T and C-T-T-T layouts. Why did it choose C-C-T-T?</p>",
    options: [
      ["It had the best ImageNet-1K accuracy when trained from scratch", "On ImageNet-1K, C-C-C-C ≈ C-C-C-T were at least as good; more convolution generalizes better on small data."],
      ["It matched C-T-T-T's capacity on JFT and transferred better (82.39% against 81.78% on ImageNet-1K at equal pre-training)", "Correct. It balances generalization (convolution) and capacity (attention)."],
      ["Attention at stride 4 was too slow to train", "S1 is convolution in every layout considered; the choice is about S2 and S3."],
      ["It has the fewest parameters", "Parameter count was not the criterion."]
    ], correct: [1],
    explain: "<p>Convolution early for weight sharing and cost, attention late for capacity and global reach: the same rule as SASA's placement ablation.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare an SE block, a GC block, a non-local block, two criss-cross passes and an OCR head on a stride-8 segmentation map. What does each let a position see, what does it cost, and when would you choose it?",
    model: `<ul>
<li><b>SE:</b> sigmoid gates per channel from the global mean; rescales features in place, moves nothing between positions. O(NC + C²/r). Cheap, almost always a small gain.</li>
<li><b>GC block:</b> one softmax-pooled context vector, SE-style bottleneck with LN, <i>added</i> to every position. Every position sees the same global summary. O(NC + C²/r). Choose when context is categorical; GCNet showed non-local blocks mostly learned this.</li>
<li><b>Non-local:</b> each position takes a weighted average over all N positions with query-dependent weights. O(NC² + N²C) MACs and N² memory per head. Affordable at stride 16–32; at stride 8 on a 1,024×2,048 image, 1.1×10⁹ pairs: no.</li>
<li><b>Criss-cross ×2:</b> row and column, twice: full reach in two passes at N(H+W−1) pairs each, but far information arrives through two intermediate positions. CCNet: 16.5 against 108 GFLOPs, 127 against 1,411 MB.</li>
<li><b>OCR:</b> cross-attention from N pixels to K class-region tokens: O(NK), object-level context, depends on a coarse prediction being roughly right.</li>
<li><b>Choice:</b> count N at the target resolution; GC or OCR for cheap context; criss-cross or axial for per-pixel global reach; full attention only on small maps; measure latency.</li>
</ul>`,
    must: ["Gate rescales, attention mixes", "Cost of each in N and C", "A choice rule tied to resolution"],
    nice: ["GCNet's cosine-distance finding", "Reach is not bandwidth for criss-cross"],
    senior: ["Memory of N² weights for training", "Latency measured on the target hardware"],
    flags: ["Calls SE spatial attention that moves information", "Treats every module as O(N)"],
    follow: ["How would you check whether your non-local block is query-dependent?", "Why does addition beat scaling in GCNet's ablation?", "What breaks in OCR if the coarse segmentation is poor?"] },
  { id: "deriv", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that the embedded Gaussian non-local operation is softmax self-attention. Derive its multiply-adds at a ResNet stage with C/2 embeddings, compare with a bottleneck block, and say at which N the pairwise term dominates. Then show that two criss-cross passes reach every position.",
    model: `<ul>
<li>y_i = Σ_j f g(x_j) / Σ_j f with f = exp(θ(x_i)ᵀφ(x_j)) ⇒ a_ij = softmax_j(θᵀφ), Y = softmax(QKᵀ)V with Q = XW_θᵀ, K = XW_φᵀ, V = XW_gᵀ; no 1/√d, one head.</li>
<li>MACs: θ, φ, g and W_z: 4·N·C·C/2 = 2NC²; scores and mixing: 2·N²·C/2 = N²C. Bottleneck: N(C²/4 + 9C²/16 + C²/4) = 17/16·NC². Ratio 16/17·(2 + N/C).</li>
<li>Pairwise > projections when N > 2C. At 224 px: res4 N = 196, C = 1,024 → 2.1 blocks; res2 N = 3,136, C = 256 → 13.4 blocks.</li>
<li>Criss-cross: for u = (r_u, c_u) and i = (r_i, c_i), k = (r_u, c_i) is in u's row and i's column; pass 1 moves u into k, pass 2 moves k into i. Pairs per pass N(H + W − 1).</li>
</ul>`,
    must: ["Softmax identification", "2NC² + N²C", "Two-pass reach argument"],
    nice: ["Ratio formula with 16/17", "Numbers at two stages"],
    senior: ["Memory N² per head as the real limit", "Two routes, diluted information"],
    flags: ["Forgets the normalization", "Counts cost as linear in N"],
    follow: ["How does pooling the keys by 2 change the cost?", "What happens to the ratio when the input side doubles?", "What does axial attention's single route imply?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A colleague added non-local blocks after every stage of a segmentation network trained at 1,024 × 2,048. Training ran out of memory; after cutting the batch to 2 and removing the res2 block it trains, but mIoU is 0.5 points below the baseline. What happened, and what would you do?",
    model: `<ul>
<li><b>Memory:</b> res2 at stride 4 has 256 × 512 = 131,072 positions, N² = 1.7×10¹⁰ weights per head: 34 GB in FP16. Even stride 8 has 32,768 positions, 2.1 GB per head and image.</li>
<li><b>Accuracy:</b> batch 2 ruins BatchNorm statistics (use SyncBN or GroupNorm); blocks not zero-initialized perturb the pretrained features; a lower learning rate for the backbone may be missing.</li>
<li><b>Check usage:</b> compute the cosine distance between query maps; if near zero, the blocks compute global context and a GC block does the same at almost no cost.</li>
<li><b>Fixes:</b> attention only at stride 16–32 or pooled keys; criss-cross or OCR at stride 8; zero-init γ; SyncBN; restore the batch; ablate one placement at a time and measure memory and latency.</li>
</ul>`,
    must: ["N² memory arithmetic at each stride", "BN with a tiny batch", "Cheaper alternatives at stride 8"],
    nice: ["Zero-initialization", "Query-dependence check"],
    senior: ["Ablation plan with memory and latency per change", "Fused attention kernels as a memory fix, and their limits"],
    flags: ["Blames the optimizer", "Only proposes lowering the resolution"],
    follow: ["What does FlashAttention change here, and what not?", "How do you pick between OCR and criss-cross?", "Would a hierarchical transformer backbone be simpler?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a semantic segmentation model for a phone app (512 × 512 input, under 15 ms on the phone's NPU) where context matters: distinguishing a wall from a ceiling depends on the whole room. Where, if anywhere, would you use attention?",
    model: `<ul>
<li><b>Positions:</b> at 512 px, stride 8 = 4,096, stride 16 = 1,024, stride 32 = 256 positions.</li>
<li><b>Backbone:</b> convolutional or a measured mobile hybrid (EfficientFormer, FastViT): convolution at strides 4–8, attention only at stride 32 (65 K pairs), possibly 16 if it fits.</li>
<li><b>Context head:</b> a GC block or a small OCR-style head (K region tokens) at stride 8 or 16: O(NK); avoid N² at stride 8 (16.8 M pairs, 34 MB per head in FP16).</li>
<li><b>Operators:</b> prefer conv-BN over LayerNorm-linear, avoid reshapes, check the runtime fuses softmax attention; consider ReLU linear attention (EfficientViT) if softmax is slow.</li>
<li><b>Process:</b> measure latency on the device for each option; compare mIoU with and without the context module; check query dependence.</li>
</ul>`,
    must: ["Token counts per stride", "Attention only on small maps or cheap context", "Measured latency on device"],
    nice: ["Mobile hybrid examples with numbers", "OCR or GC for context"],
    senior: ["Operator-level latency reasoning", "Fallback plan if attention is slow on the NPU"],
    flags: ["Global attention at stride 4–8 on a phone", "Uses FLOPs as the latency estimate"],
    follow: ["MobileViT has fewer MACs than EfficientFormer-L1; why is it slower?", "How would you test whether context helps the wall/ceiling confusion?", "What if the NPU lacks a softmax kernel?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "GCNet argues that non-local blocks learn query-independent attention, so a global context block suffices. Discuss what the evidence shows, what it does not, and how you would test it on your own task.",
    model: `<ul>
<li><b>Evidence:</b> cosine distance between query maps 0.020 (embedded Gaussian, COCO) against 0.402 between input features; 0.004 on Kinetics. A simplified, query-independent block matched the non-local block (38.1 against 38.0 box AP) at almost no cost; GC blocks gained 2.2 box AP for 0.2 GFLOPs.</li>
<li><b>Mechanism:</b> θᵀφ contains a key-only term (b_θᵀW_φx_j); if it dominates, maps become salience maps. Disentangled non-local blocks (Yin et al.) separated pairwise and unary terms and found they learn different things.</li>
<li><b>Limits:</b> a few blocks inserted into CNNs, on detection and video classification; the CNN already gives local, query-specific processing. Transformers without convolutions learn query-dependent maps; segmentation papers (CCNet, DANet) gained from position attention.</li>
<li><b>Test:</b> train both on the task; measure cosine distance of query maps on validation; compare accuracy, cost and latency of NL, GC and disentangled variants with several seeds.</li>
</ul>`,
    must: ["Cosine-distance evidence with numbers", "Simplified block matches non-local", "Scope limits of the claim"],
    nice: ["Key-only term explanation", "Disentangled non-local"],
    senior: ["Concrete test plan with seeds and latency", "Why the conclusion differs for pure transformers"],
    flags: ["Concludes attention is useless", "Accepts the result without asking about the setting"],
    follow: ["Why does addition beat multiplication in the GC ablation?", "Would you expect the same for a stride-8 segmentation head?", "How does this relate to attention sinks or register tokens in ViTs?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m10-l02",
  setup() {
    Nl.init(); Rch.init(); Ec.init(); Hyb.init();
    Course.onTheme(() => { Nl.render(); Rch.render(); Ec.render(); Hyb.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
window.__m10l02 = { Nl, Rch, Ec, Hyb };
})();
