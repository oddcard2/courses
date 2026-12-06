/* Lesson 7.7 · Promptable segmentation foundation models */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }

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
function imgURL(w, h, fn) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y), i = 4 * (y * w + x); im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c.length > 3 ? c[3] : 255; }
  g.putImageData(im, 0, 0); return cv.toDataURL();
}

/* ================= prompts and ambiguity ================= */
const Pr = (function () {
  const W = 64, H = 40, C = 6, X0 = 8, Y0 = 22;
  const inR = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  const shirt = inR(10, 12, 22, 25), logo = inR(14, 16, 18, 19), pocket = inR(42, 28, 50, 33), bag = inR(38, 22, 54, 36);
  const pants = (x, y) => y >= 26 && y <= 37 && ((x >= 11 && x <= 15) || (x >= 17 && x <= 21));
  const head = (x, y) => (x - 16) ** 2 + (y - 8) ** 2 <= 16;
  const REG = [
    { n: "logo", f: logo, score: 0.80 },
    { n: "shirt", f: shirt, score: 0.88 },
    { n: "person", f: (x, y) => head(x, y) || shirt(x, y) || pants(x, y), score: 0.95 },
    { n: "pocket", f: pocket, score: 0.88 },
    { n: "bag", f: bag, score: 0.95 }
  ];
  REG.forEach(r => { r.area = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (r.f(x, y)) r.area++; });
  const PRESETS = [
    [{ x: 16, y: 17, k: 1 }],
    [{ x: 16, y: 17, k: 1 }, { x: 11, y: 22, k: 0 }],
    [{ x: 16, y: 17, k: 1 }, { x: 12, y: 30, k: 1 }],
    [{ x: 45, y: 30, k: 1 }]
  ];
  let pts = PRESETS[0].slice(), kind = 1, outN = 3, setPreset = null;
  function sceneVar(x, y) {
    if (logo(x, y)) return "--surface";
    if (shirt(x, y)) return "--hot";
    if (head(x, y)) return "--hot-soft";
    if (pants(x, y)) return "--ink";
    if (pocket(x, y)) return "--good-soft";
    if (bag(x, y)) return "--good";
    return y < 30 ? "--sunk" : "--line";
  }
  function render() {
    const svg = $("#s77PrSvg"), cs = $("#s77PrCand"); svg.innerHTML = ""; cs.innerHTML = "";
    const pos = pts.filter(p => p.k), neg = pts.filter(p => !p.k);
    const cands = pos.length ? REG.filter(r => pos.every(p => r.f(p.x, p.y)) && !neg.some(p => r.f(p.x, p.y))).sort((a, b) => a.area - b.area) : [];
    const sel = cands.length ? cands.reduce((a, b) => b.score > a.score ? b : a) : null;
    const shown = outN === 3 ? cands.slice(0, 3) : (sel ? [sel] : []);
    const pal = {}; ["--surface", "--hot", "--hot-soft", "--ink", "--good-soft", "--good", "--sunk", "--line"].forEach(v => pal[v] = rgbOf(v));
    const ac = rgbOf("--accent"), ink = css("--ink"), surf = css("--surface");
    const url = imgURL(W, H, (x, y) => { const c = pal[sceneVar(x, y)]; return sel && sel.f(x, y) ? mix(c, ac, 0.6) : c; });
    txt(svg, { x: X0, y: 15, style: `fill:${ink}` }, pts.length ? `selected: ${sel ? sel.n : "no valid mask"}` : "click the scene to add a point");
    svgEl("image", { x: X0, y: Y0, width: W * C, height: H * C, href: url, style: "image-rendering:pixelated;cursor:crosshair", preserveAspectRatio: "none" }, svg);
    pts.forEach(p => {
      const cx = X0 + (p.x + 0.5) * C, cy = Y0 + (p.y + 0.5) * C;
      svgEl("circle", { cx, cy, r: 7, fill: css(p.k ? "--good" : "--bad"), stroke: surf, "stroke-width": 2 }, svg);
      txt(svg, { x: cx, y: cy + 4.5, "text-anchor": "middle", style: `fill:${surf};font-weight:700` }, p.k ? "+" : "−");
    });
    txt(cs, { x: 8, y: 14, style: `fill:${ink}` }, outN === 3 ? "candidates, smallest first (toy score)" : "single output");
    const sunk = rgbOf("--sunk");
    for (let k = 0; k < 3; k++) {
      const x = 8 + k * 132, y = 24, r = shown[k], on = r && r === sel;
      svgEl("rect", { x, y, width: 120, height: 75, fill: css("--sunk"), stroke: css(on ? "--accent" : "--line"), "stroke-width": on ? 3 : 1 }, cs);
      if (r) {
        const u = imgURL(W, H, (xx, yy) => r.f(xx, yy) ? ac : sunk);
        svgEl("image", { x: x + 1, y: y + 1, width: 118, height: 73, href: u, style: "image-rendering:pixelated", preserveAspectRatio: "none" }, cs);
        txt(cs, { x, y: y + 95, style: `fill:${ink};font-weight:${on ? 700 : 400}` }, r.n + (on ? " ✓" : ""));
        txt(cs, { x, y: y + 115, style: `fill:${css("--muted")}` }, `score ${r.score.toFixed(2)}`);
      } else txt(cs, { x: x + 60, y: y + 42, "text-anchor": "middle", style: `fill:${css("--muted")}` }, "—");
    }
    $("#s77PrRes").innerHTML = resHTML([
      ["Points", `${pos.length} + · ${neg.length} −`, "click the scene or pick a preset"],
      ["Valid candidates", String(cands.length), cands.map(c => c.n).join(", ") || "none"],
      ["Selected", sel ? sel.n : "—", sel ? `highest toy score ${sel.score.toFixed(2)}` : "no region satisfies all points"],
      ["Ambiguity", cands.length > 1 ? "yes" : cands.length ? "resolved" : "—", cands.length > 1 ? "several valid objects contain the prompt" : ""]
    ]);
  }
  function init() {
    segInit("s77PrK", kind, v => { kind = v; });
    segInit("s77PrO", outN, v => { outN = v; render(); });
    setPreset = segInit("s77PrP", 0, v => { pts = PRESETS[v].map(p => ({ ...p })); render(); });
    $("#s77PrR").addEventListener("click", () => { pts = []; setPreset(-1); render(); });
    const svg = $("#s77PrSvg");
    svg.addEventListener("click", e => {
      const p = svgPt(svg, e), x = Math.floor((p.x - X0) / C), y = Math.floor((p.y - Y0) / C);
      if (x < 0 || x >= W || y < 0 || y >= H) return;
      pts.push({ x, y, k: kind }); if (pts.length > 8) pts.shift(); setPreset(-1); render();
    });
    render();
  }
  return { init, render };
})();

/* ================= annotation budget ================= */
const Ab = (function () {
  const fmt = v => v >= 1e6 ? (v / 1e6).toFixed(2) + " M" : v >= 1e4 ? Math.round(v / 1e3) + " k" : comma(v);
  function render() {
    const N = Math.round(100 * Math.pow(10, +$("#s77AbI").value / 25)), m = +$("#s77AbM").value, cost = +$("#s77AbC").value, vr = +$("#s77AbV").value, fx = +$("#s77AbF").value / 100;
    $("#s77AbIo").textContent = comma(N); $("#s77AbMo").textContent = m; $("#s77AbCo").textContent = cost; $("#s77AbVo").textContent = vr; $("#s77AbFo").textContent = Math.round(fx * 100);
    const masks = N * m, auto = vr + fx * 14;
    const rows = [["Polygons (COCO rate, 79 s)", 79, "--bad"], ["SAM-assisted, start of stage 1 (34 s)", 34, "--muted"], ["SAM-assisted, end of stage 1 (14 s)", 14, "--accent"], [`Auto + verify + fix (${auto.toFixed(1)} s)`, auto, "--good"]];
    const svg = $("#s77AbSvg"); svg.innerHTML = "";
    const ink = css("--ink"), x0 = 10, x1 = 330, lo = 0, hi = 7, sx = h => x0 + (Math.log10(Math.max(h, 1)) - lo) / (hi - lo) * (x1 - x0);
    for (let e = lo; e <= hi; e++) {
      svgEl("line", { x1: sx(10 ** e), y1: 6, x2: sx(10 ** e), y2: 222, stroke: css("--line"), "stroke-width": 0.7 }, svg);
      txt(svg, { x: sx(10 ** e), y: 236, "text-anchor": "middle", style: `fill:${css("--muted")}` }, e === 0 ? "1" : "10" + "⁰¹²³⁴⁵⁶⁷⁸⁹"[e]);
    }
    rows.forEach(([l, r, c], i) => {
      const h = masks * r / 3600, y = 6 + i * 54;
      txt(svg, { x: x0, y: y + 13, style: `fill:${ink}` }, l);
      svgEl("rect", { x: x0, y: y + 19, width: Math.max(2, sx(h) - x0), height: 22, rx: 3, fill: css(c), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: Math.min(sx(h) + 6, 340), y: y + 35, style: `fill:${ink}` }, fmt(h) + " h");
    });
    txt(svg, { x: 410, y: 248, "text-anchor": "end", style: `fill:${css("--muted")}` }, "annotator-hours, log scale");
    const hp = masks * 79 / 3600, hs = masks * 14 / 3600, ha = masks * auto / 3600;
    $("#s77AbRes").innerHTML = resHTML([
      ["Masks", fmt(masks), `${comma(N)} images × ${m}`],
      ["Polygons", "$" + fmt(hp * cost), `${fmt(hp)} annotator-hours`],
      ["SAM-assisted (14 s)", "$" + fmt(hs * cost), `${fmt(hs)} h, ${(79 / 14).toFixed(1)}× fewer than polygons`],
      ["Auto + verify + fix", "$" + fmt(ha * cost), `${fmt(ha)} h; ${auto < 14 ? "cheaper" : "not cheaper"} than clicking every mask`],
      ["SA-1B at 14 s", "4.28 M h", "1.1 billion masks: why stage 3 was automatic"]
    ]);
  }
  function init() { ["#s77AbI", "#s77AbM", "#s77AbC", "#s77AbV", "#s77AbF"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= stability score explorer ================= */
const St = (function () {
  const G = 128, CX = 64, CY = 64;
  let shape = 0, noise = null;
  function makeNoise() {
    let a = 7; const rnd = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    const comps = []; for (let k = 0; k < 8; k++) { const th = rnd() * 2 * Math.PI, f = 0.25 + 0.3 * rnd(); comps.push([f * Math.cos(th), f * Math.sin(th), rnd() * 2 * Math.PI]); }
    const n = new Float32Array(G * G); let mx = 0;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let s = 0; comps.forEach(c => { s += Math.sin(c[0] * x + c[1] * y + c[2]); }); n[y * G + x] = s; mx = Math.max(mx, Math.abs(s)); }
    for (let i = 0; i < n.length; i++) n[i] *= 1.5 / mx;
    return n;
  }
  const rect = (x, y, x0, x1, hh, yc) => Math.min(hh - Math.abs(y - yc), x - x0, x1 - x);
  function logits(s, R) {
    if (!noise) noise = makeNoise();
    const z = new Float32Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const px = x + 0.5, py = y + 0.5; let v;
      if (shape === 0 || shape === 3) v = s * (R - Math.hypot(px - CX, py - CY)) + (shape === 3 ? noise[y * G + x] : 0);
      else if (shape === 1) { const cx = Math.max(R + 4, 40); v = s * Math.max(R - Math.hypot(px - cx, py - CY), rect(px, py, cx, 124, 1.5, CY)); }
      else { const r2 = R * 0.6, d = r2 + 5; v = Math.max(s * (r2 - Math.hypot(px - CX + d, py - CY)), s * (r2 - Math.hypot(px - CX - d, py - CY)), Math.min(0.4, s * rect(px, py, CX - d, CX + d, 3, CY))); }
      z[y * G + x] = v;
    }
    return z;
  }
  function paint(cv, fn) {
    const g = cv.getContext("2d"), im = g.createImageData(G, G);
    for (let i = 0; i < G * G; i++) { const c = fn(i), o = 4 * i; im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  function render() {
    const s = Math.pow(2, (+$("#s77StK").value - 10) / 5), R = +$("#s77StR").value, dl = +$("#s77StD").value / 4;
    $("#s77StKo").textContent = s < 1 ? s.toFixed(2) : s.toFixed(1); $("#s77StRo").textContent = R; $("#s77StDo").textContent = dl.toFixed(2);
    const z = logits(s, R);
    let inner = 0, outer = 0, zero = 0;
    for (let i = 0; i < z.length; i++) { if (z[i] > dl) inner++; if (z[i] > -dl) outer++; if (z[i] > 0) zero++; }
    const stab = outer ? inner / outer : 0;
    const acc = rgbOf("--accent"), hot = rgbOf("--hot"), surf = rgbOf("--surface"), sunk = rgbOf("--sunk");
    paint($("#s77StZ"), i => { const t = Math.tanh(Math.abs(z[i]) / 3); return z[i] > 0 ? mix(surf, acc, t) : mix(surf, hot, t); });
    paint($("#s77StM"), i => z[i] > dl ? acc : z[i] > -dl ? hot : sunk);
    // profile along the centre row
    const svg = $("#s77StP"); svg.innerHTML = "";
    const ink = css("--ink"), mut = css("--muted"), X0 = 40, X1 = 392, Y0 = 12, Y1 = 128, ZM = 6;
    const sx = x => X0 + x / (G - 1) * (X1 - X0), sy = v => Y0 + (ZM - Math.max(-ZM, Math.min(ZM, v))) / (2 * ZM) * (Y1 - Y0);
    svgEl("rect", { x: X0, y: sy(dl), width: X1 - X0, height: sy(-dl) - sy(dl), fill: css("--hot-soft") }, svg);
    [[0, "0"], [dl, "+δ"], [-dl, "−δ"]].forEach(([v, l], k) => {
      svgEl("line", { x1: X0, y1: sy(v), x2: X1, y2: sy(v), stroke: k ? css("--hot") : mut, "stroke-width": 1, "stroke-dasharray": k ? "4 3" : "" }, svg);
      txt(svg, { x: X0 - 4, y: sy(v) + 4, "text-anchor": "end", style: `fill:${k ? css("--hot") : mut}` }, l);
    });
    let d = ""; const row = Math.floor(CY);
    for (let x = 0; x < G; x++) d += (x ? "L" : "M") + sx(x).toFixed(1) + " " + sy(z[row * G + x]).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, svg);
    txt(svg, { x: X0, y: 146, style: `fill:${mut}` }, "logit along the centre row (clipped at ±6)");
    const keep = stab >= 0.95;
    $("#s77StRes").innerHTML = resHTML([
      ["|z > +δ|", comma(inner), "pixels in the strict mask"],
      ["|z > −δ|", comma(outer), "pixels in the loose mask"],
      ["Stability", stab.toFixed(3), keep ? "≥ 0.95: kept" : "< 0.95: dropped"],
      ["Mask at 0", comma(zero), `probabilities ${(1 / (1 + Math.exp(dl))).toFixed(3)} and ${(1 / (1 + Math.exp(-dl))).toFixed(3)}`]
    ]);
    return { stab, inner, outer };
  }
  function init() {
    segInit("s77StS", shape, v => { shape = v; render(); });
    ["#s77StK", "#s77StR", "#s77StD"].forEach(sel => $(sel).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= SAM 2 memory bank timeline ================= */
const Mm = (function () {
  const F = 48, NF = 4096;
  let nRec = 6, prompted = new Set([0]);
  function state() {
    const t = +$("#s77MmT").value, o = +$("#s77MmO").value, L = +$("#s77MmL").value;
    const hidden = f => f >= o && f < o + L;
    const cond = [...prompted].sort((a, b) => a - b);
    const rec = []; for (let k = 1; k <= nRec; k++) { const f = t - k; if (f >= 0 && !prompted.has(f)) rec.push(f); }
    const ptr = cond.filter(f => f <= t && f !== t);
    for (let k = 1; k < Math.min(F, 16); k++) { const f = t - k; if (f >= 0 && !prompted.has(f)) ptr.push(f); }
    return { t, o, L, hidden, cond, rec, ptr };
  }
  function render() {
    const S = state(), { t, hidden, cond, rec, ptr } = S;
    $("#s77MmTo").textContent = t; $("#s77MmOo").textContent = S.o; $("#s77MmLo").textContent = S.L;
    const grid = $("#s77MmGrid"), spatial = new Set([...cond, ...rec]), ptrs = new Set(ptr);
    [...grid.children].forEach((b, f) => {
      const cls = ["s77-f"];
      if (hidden(f)) cls.push("s77-f-h");
      if (f !== t && spatial.has(f)) cls.push("s77-f-r");
      else if (f !== t && ptrs.has(f)) cls.push("s77-f-o");
      if (prompted.has(f)) cls.push("s77-f-p");
      if (f === t) cls.push("s77-f-c");
      if (f > t) cls.push("s77-f-fut");
      b.className = cls.join(" ");
      b.setAttribute("aria-pressed", String(prompted.has(f)));
      const role = f === t ? "current frame" : spatial.has(f) ? "spatial memory" : ptrs.has(f) ? "object pointer only" : "not attended";
      b.setAttribute("aria-label", `Frame ${f}: ${prompted.has(f) ? "prompted, " : ""}${hidden(f) ? "object hidden, " : ""}${role}`);
    });
    const spat = [...spatial].filter(f => f !== t).sort((a, b) => a - b), pl = ptr.slice().sort((a, b) => a - b);
    const seeS = spat.filter(f => !hidden(f)), seeP = pl.filter(f => !hidden(f));
    const M = NF * spat.length + 4 * pl.length;
    const cost = 4 * ((4 * NF * 256 * 256 + 2 * NF * NF * 256) + (2 * NF * 256 * 256 + 2 * M * 64 * 256 + 2 * NF * M * 256) + 2 * NF * 256 * 2048);
    const rng = a => { if (!a.length) return "none"; const out = []; let s = a[0], p = a[0]; for (let i = 1; i <= a.length; i++) { if (a[i] === p + 1) { p = a[i]; continue; } out.push(s === p ? String(s) : `${s}–${p}`); s = p = a[i]; } return out.join(", "); };
    const cur = prompted.has(t) ? "this frame is prompted: its mask comes from the prompt" : hidden(t) ? "object hidden here: the occlusion head should give an empty mask" : "tracked from memory";
    $("#s77MmRes").innerHTML = resHTML([
      ["Spatial memories", `${spat.length} (${seeS.length} show it)`, `frames ${rng(spat)}; with the object: ${rng(seeS)}`],
      ["Object pointers", `${pl.length} (${seeP.length} show it)`, `frames ${rng(pl)}; with the object: ${rng(seeP)}`],
      ["Memory tokens", comma(M), `${spat.length} × 4,096 + ${pl.length} × 4; ≈ ${Math.round(cost / 1e9)} G MACs in memory attention`],
      ["Frame " + t, `${(t / 24).toFixed(2)} s`, cur]
    ]);
    return { spat, pl, seeS, seeP, M };
  }
  function init() {
    const grid = $("#s77MmGrid");
    for (let f = 0; f < F; f++) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = f;
      b.addEventListener("click", () => { if (f === 0) return; if (prompted.has(f)) prompted.delete(f); else prompted.add(f); render(); });
      grid.appendChild(b);
    }
    segInit("s77MmN", nRec, v => { nRec = v; render(); });
    ["#s77MmT", "#s77MmO", "#s77MmL"].forEach(s => $(s).addEventListener("input", render));
    $("#s77MmC").addEventListener("click", () => { prompted = new Set([0]); render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Promptable segmentation", "Image + prompt (points, box, mask) → a valid mask: a plausible object even when the prompt is ambiguous."],
  ["SAM's three parts", "MAE ViT-H/16 encoder (1,024² → 64 × 64 × 256, once per image) · prompt encoder (tokens; masks added densely) · 2-layer two-way decoder, 4× upsampling, dot-product masks."],
  ["Encoder vs decoder cost", "≈ 2,973 G MACs per image vs ≈ 1.8 G per prompt; decoder ≈ 50 ms in a browser on a CPU. Cache the embedding."],
  ["Ambiguity", "3 masks + predicted IoU per single prompt; train only the min-loss output; a 4th token gives one mask for multi-point or box prompts."],
  ["Training recipe", "Focal : Dice = 20 : 1, IoU head with MSE; 11 prompt iterations per mask (1 initial, 8 error-sampled points, 2 with no new point)."],
  ["Interactive metric", "NoC@90: mean simulated clicks to reach IoU 0.90, capped at 20. RITM: iterative error-based clicks + previous mask as input."],
  ["Data engine", "Assisted-manual 4.3 M masks (34 → 14 s) → semi-automatic +5.9 M (hard objects) → fully automatic: 1.1 B masks on 11 M images, 99.1% automatic."],
  ["Automatic generator defaults", "32 × 32 points, pred IoU ≥ 0.88, stability ≥ 0.95 at logit offset 1.0, box NMS 0.7 (ranked by predicted IoU)."],
  ["Stability score", "|z > +δ| / |z > −δ| (nested masks); disc: ((R − δ/s)/(R + δ/s))²; needs sR ≥ 78 for 0.95 at δ = 1."],
  ["SAM 2", "Hiera encoder + memory attention (4 blocks) + memory bank: 6 recent frames, all prompted frames, pointers from ≤ 16 frames; occlusion head; 43.8 fps (B+)."],
  ["SAM 3", "Noun phrase / exemplar → all instances. PE backbone shared by a DETR-style detector (200 queries) and a SAM 2-style tracker; score = presence × query."],
  ["Licences", "SAM, SAM 2: Apache 2.0 · SAM 3: Meta's SAM License · SA-1B: research only · SA-V: CC BY 4.0 · SA-Co: per subset."]
];

/* ================= questions ================= */
const QS = [
  { id: "task", type: "single", diff: 1,
    stem: "<p>SAM's task asks for a \"valid\" mask for any prompt. What does \"valid\" mean?</p>",
    options: [
      ["The mask must exactly match the single object the user had in mind", "With one click the model cannot know that; the task deliberately accepts any reasonable interpretation."],
      ["The mask must be a reasonable mask for at least one of the objects the prompt could refer to", "Correct. A click on a shirt can validly return the shirt, the person or a printed logo."],
      ["The mask must carry a class label from a fixed vocabulary", "SAM is class-agnostic; it returns no labels."],
      ["The mask must have a predicted IoU above 0.88", "That is a filter of the automatic generator, not the definition of the task."]
    ], correct: [1],
    explain: "<p>Allowing any plausible interpretation is what makes the task learnable from data where one click has several right answers; the three outputs then cover them.</p>" },
  { id: "three", type: "single", diff: 1,
    stem: "<p>Why does SAM return three masks for a single click?</p>",
    options: [
      ["To average them into one more accurate mask", "They are alternatives (subpart, part, whole), not samples to average; averaging would give the blur the design avoids."],
      ["Because one click is often ambiguous; three nested candidates with predicted IoUs cover the plausible answers", "Correct. The IoU head ranks them, or the user picks."],
      ["One mask per scale of the image encoder", "The encoder produces a single 64 × 64 embedding."],
      ["To provide one mask for each of the R, G and B channels", "Masks are not per channel."]
    ], correct: [1],
    explain: "<p>For multi-point or box prompts, which are rarely ambiguous, a fourth output token returns a single mask.</p>" },
  { id: "minloss", type: "single", diff: 3,
    stem: "<p>A colleague proposes training SAM's three outputs with the <i>average</i> of their losses instead of the minimum. Training data contains clicks on logos whose target is the logo half the time and the shirt half the time. What happens?</p>",
    options: [
      ["Nothing changes: the three outputs still specialize because they start from different initializations", "With the average, every output receives every target, so each is pulled to the same compromise; initialization differences are washed out."],
      ["Each output converges to the same blurred mask, with probability near 0.5 on shirt pixels outside the logo, matching neither target", "Correct. For one pixel the expected cross-entropy −½ log p − ½ log(1 − p) is minimized at p = 0.5."],
      ["Training diverges because the losses conflict", "Conflicting targets do not cause divergence; they cause a compromise solution."],
      ["The IoU head can no longer be trained", "The IoU head can still be trained; it would just learn that all three masks are mediocre."]
    ], correct: [1],
    explain: "<p>The minimum is a multiple-choice loss: each sample trains only the output that already fits it best, so outputs specialize (math deep-dive M1).</p>" },
  { id: "sa1b", type: "numeric", diff: 1,
    stem: "<p>SA-1B has about 1.1 billion masks on 11 million images. About how many masks per image is that?</p>",
    answer: 100, tol: 1, unit: "masks",
    mistakes: { 10: "Check the powers of ten: 1.1 × 10⁹ / 1.1 × 10⁷ = 10².", 1000: "Check the powers of ten: 10⁹ / 10⁷ = 100, not 1,000." },
    explain: "<p>About 100 masks per image, against fewer than 8 instances per image in COCO (2.5 million instances).</p>" },
  { id: "engine", type: "order", diff: 1,
    stem: "<p>Put the stages of SAM's data engine in order.</p>",
    items: ["Assisted-manual: annotators click, SAM proposes, annotators refine (4.3 M masks)", "Semi-automatic: confident masks pre-filled, annotators label the missed objects (+5.9 M)", "Fully automatic: 32 × 32 point grid, filtered by predicted IoU, stability and NMS (1.1 B)"],
    start: [2, 0, 1],
    explain: "<p>Human effort moves from correcting masks, to finding what the model missed, to nothing; the model is retrained between rounds (6 times in stage 1, 5 in stage 2).</p>" },
  { id: "stab", type: "numeric", diff: 2,
    stem: "<p>A disc of radius 10 px has logits that rise linearly across its edge with slope 2 logits per pixel. With SAM's default offset δ = 1, what is its stability score? Two decimals.</p>",
    answer: 0.82, tol: 0.01, unit: "",
    mistakes: { 0.9: "That is (9.5/10.5) without the square: the masks are discs, so their areas go with the radius squared.", 0.67: "That uses an offset of 1 pixel (slope 1); with slope 2 the boundaries move by δ/s = 0.5 px.", 0.95: "That is the keep threshold, not this disc's score." },
    explain: "<p>The boundaries move by δ/s = 0.5 px: stab = (9.5/10.5)² ≈ 0.819. It would be dropped. Passing needs sR ≥ 78, so slope 7.8 at this size.</p>" },
  { id: "stabwhy", type: "multi", diff: 2,
    stem: "<p>Which candidate masks are likely to fail the stability filter (IoU of the masks at logits +1 and −1 below 0.95)? Select all that apply.</p>",
    options: [
      ["A 3-pixel-wide cable whose logits rise 1 logit per pixel", "Correct. The strip loses 1 px on each side at +1 and gains 1 px at −1: stability ≈ 1/5."],
      ["A large car with a sharp edge (8 logits per pixel)", "Stable: the boundaries move by 1/8 px on an object hundreds of pixels across."],
      ["Two cups joined by a strip whose logits are about 0.4", "Correct. The strip is inside the −1 mask but outside the +1 mask: the extent is ambiguous."],
      ["A small object (radius 5 px) with a moderate edge slope of 4", "Correct. stab = (4.75/5.25)² ≈ 0.82: the same band costs a small object more."],
      ["Any mask with a predicted IoU above 0.88", "The predicted IoU is a separate filter; a confident mask can still be unstable."]
    ], correct: [0, 2, 3],
    explain: "<p>The uncertain band has a fixed width of 2δ/s pixels, so the filter is harder to pass for small or thin objects and impossible for masks whose extent depends on the threshold.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>An interactive labelling tool calls SAM like this and takes about half a second per click on a GPU. What is the fix?</p><pre><code>def on_click(image, points, labels):\n    predictor.set_image(image)        # runs the image encoder\n    masks, scores, _ = predictor.predict(\n        point_coords=points, point_labels=labels)\n    return masks[scores.argmax()]</code></pre>",
    options: [
      ["Switch to ViT-L to make the encoder smaller", "It would help a little, but the encoder would still run on every click."],
      ["Call set_image once when the image is opened and reuse the cached embedding; each click then runs only the prompt encoder and the decoder", "Correct. T(n) = T_E + n·T_D instead of n·(T_E + T_D)."],
      ["Resize the image to 256 × 256 before set_image", "SAM resizes to 1,024 anyway; a smaller input loses detail and does not remove the recomputation."],
      ["Return all three masks instead of the best one", "That changes the output, not the latency."]
    ], correct: [1],
    explain: "<p>Recomputing the embedding on every click is the most common performance bug in SAM tools. With MobileSAM's measurements, 5 clicks take 472 ms instead of 2,280 ms.</p>" },
  { id: "amort", type: "numeric", diff: 2,
    stem: "<p>The ViT-H encoder takes 452 ms per image and the decoder 4 ms per prompt. An annotator averages 20 clicks per image, and the embedding is cached. What is the average time per click, in ms? One decimal.</p>",
    answer: 26.6, tol: 0.2, unit: "ms",
    mistakes: { 4: "That ignores the encoder, which still runs once per image.", 456: "That runs the encoder on every click; the embedding is cached.", 22.6: "Add the decoder's 4 ms: (452 + 20 × 4) / 20." },
    explain: "<p>(452 + 20 × 4) / 20 = 532 / 20 = 26.6 ms. The encoder is still 85% of the time; with 1,024 automatic prompts it drops to 10%.</p>" },
  { id: "sam2mem", type: "multi", diff: 2,
    stem: "<p>With the released defaults, what does SAM 2's memory attention read when it processes frame t? Select all that apply.</p>",
    options: [
      ["Memories of the 6 most recent non-prompted frames", "Correct (num_maskmem = 7: the current frame plus 6)."],
      ["Memories of all frames the user prompted", "Correct (max_cond_frames_in_attn = −1)."],
      ["Object pointers from up to 16 frames", "Correct: prompted frames in the past plus up to 15 recent frames, 4 tokens each."],
      ["Optical flow between frame t − 1 and frame t", "SAM 2 uses no optical flow; motion is handled through attention to memories."],
      ["Memories of every frame since the start of the video", "No: memory is bounded, which keeps the cost per frame constant (M4)."]
    ], correct: [0, 1, 2],
    explain: "<p>The paper's ablation tested 4, 6 and 8 recent memories and chose 6. Each spatial memory is 4,096 tokens of 64 dimensions.</p>" },
  { id: "occl", type: "single", diff: 3,
    stem: "<p>In a 24 fps video, a car clicked on frame 0 is hidden behind a truck for 30 frames and then reappears. SAM 2 loses it. What best explains this and what is the cheapest fix?</p>",
    options: [
      ["The memory bank overflowed; increase num_maskmem to 64", "Raising the recent memory to 64 frames would cost about 35 G MACs per extra frame in memory attention, and the extra frames would still be mostly 'hidden'."],
      ["On reappearance, all recent memories and pointers are 'no object' frames, so only the frame-0 memory, 1.25 s old and seen from another angle, carries the car's appearance; a correction click on the reappearance frame adds a prompted frame that anchors the memory", "Correct. Prompted frames stay in memory for the whole video."],
      ["The occlusion head is disabled by default", "It is on (pred_obj_scores: true); it is what marked those frames as 'no object'."],
      ["SAM 2 cannot track objects that leave the view", "It can, through prompted-frame memories and the occlusion head; long occlusions are the hard case."]
    ], correct: [1],
    explain: "<p>Six recent frames are 0.25 s at 24 fps and pointers reach back 16 frames (0.67 s). After a 1.25 s occlusion neither holds a view of the car. Try it in the memory-bank widget.</p>" },
  { id: "presence", type: "single", diff: 3,
    stem: "<p>SAM 3's score for an object is p(presence) × p(query). Why does this reduce false positives on images where the phrase does not apply?</p>",
    options: [
      ["Multiplying two numbers below 1 always lowers scores, so fewer pass the threshold", "That would also suppress true positives; the point is which network part decides what."],
      ["One global token decides 'is the concept here?' with whole-image context; if it says no, every query's product falls below the threshold, so 200 local decisions no longer each have to reject the phrase", "Correct. By the chain rule p(q matches) = p(present) · p(q matches | present)."],
      ["The presence token replaces non-maximum suppression", "It does not de-duplicate; DETR-style one-to-one matching already avoids duplicates."],
      ["The presence token encodes the text prompt", "Text is encoded by the Perception Encoder's text encoder."]
    ], correct: [1],
    explain: "<p>The ablation's gain was in recognition: IL_MCC 0.77 → 0.82, cgF1 50.7 → 52.2.</p>" },
  { id: "hardneg", type: "single", diff: 3,
    stem: "<p>SAM 3's ablation: with 0 hard negatives per image, cgF1 28.3, IL_MCC 0.44, pmF1 62.4; with 30, cgF1 43.0, IL_MCC 0.68, pmF1 62.8. What is the right reading?</p>",
    options: [
      ["Hard negatives improve mask quality", "pmF1, the localization term, barely changed (62.4 → 62.8)."],
      ["Hard negatives teach the model to say 'absent': almost the whole gain is in the image-level recognition term", "Correct. cgF1 = pmF1 × IL_MCC, and IL_MCC rose from 0.44 to 0.68."],
      ["The gain comes from having more training images", "The number of images is the same; only the phrases asked about them changed."],
      ["cgF1 rose only because the threshold changed", "The evaluation threshold (0.5) is fixed."]
    ], correct: [1],
    explain: "<p>A model only learns to reject phrases if it is trained on phrases whose answer is 'none'. Check: 62.8 × 0.68 ≈ 42.7, close to the reported 43.0.</p>" },
  { id: "chrono", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Intelligent scissors", "GrabCut", "Deep Interactive Object Selection", "RITM", "SAM", "SAM 2", "SAM 3"],
    start: [4, 1, 6, 0, 3, 5, 2],
    explain: "<p>1995 → 2004 → 2016 → 2021 → 2023 → 2024 → 2025.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "sam", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain SAM end to end: the task, the architecture with its shapes, how it handles ambiguity, how it was trained and how SA-1B was built.",
    model: `<ul>
<li><b>Task:</b> promptable segmentation: any prompt (points, box, mask) → a valid mask, i.e. a plausible object even if the prompt is ambiguous. No classes, so every object is a training example, and it composes with other systems (detector boxes, point grids).</li>
<li><b>Architecture:</b> MAE ViT-H/16 encoder, 1,024 input → 64 × 64 × 256 embedding, windowed attention with 4 global blocks, ≈ 3 T MACs, run once per image. Prompt encoder: positional encoding + type embedding per point or box corner; mask prompts convolved down and added. Decoder: 2 two-way transformer layers, 4× upsampling, masks as dot products of per-token vectors with pixel features; IoU head. ≈ 50 ms per prompt in a browser.</li>
<li><b>Ambiguity:</b> 3 masks + predicted IoU; train only the minimum-loss output; a 4th token for multi-point/box prompts.</li>
<li><b>Training:</b> focal : Dice 20 : 1, IoU MSE, 11 simulated interaction rounds with error-sampled clicks and the previous mask fed back.</li>
<li><b>Data engine:</b> assisted-manual (4.3 M masks, 34 → 14 s) → semi-automatic (+5.9 M, harder objects) → automatic: 32 × 32 grid, predicted IoU ≥ 0.88, stability ≥ 0.95, NMS → 1.1 B masks on 11 M images, 94% of audited masks above 0.90 IoU with human corrections.</li>
<li><b>Limits:</b> no semantics, soft boundaries and thin structures, domain shift.</li>
</ul>`,
    must: ["Promptable task and validity", "Encoder/decoder split and why", "Three outputs with min loss", "Three data-engine stages"],
    nice: ["Shapes and cost numbers", "Simulated interactive training"],
    senior: ["Filters' bias against thin/small masks", "Composition with detectors and when a specialist wins"],
    flags: ["Says SAM outputs class labels", "Says SA-1B was labelled by hand", "Sums the three mask losses"],
    follow: ["Why a minimum and not an average?", "How would you adapt SAM to CT scans?", "What does the stability score measure?"] },
  { id: "math", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the stability score of a disc of radius R with edge slope s, say what it implies for small and thin objects, and estimate the cost of interactive against automatic use with an encoder time T_E and a decoder time T_D.",
    model: `<p><b>Stability:</b> masks M₊ = {z > δ} ⊆ M₋ = {z > −δ}, so IoU = |M₊|/|M₋|. With z = s·r near the edge, M₊ is the shape eroded by δ/s and M₋ dilated by δ/s. Disc: ((R − δ/s)/(R + δ/s))² ≈ 1 − 4δ/(sR). Passing 0.95 needs sR ≥ 78δ; R = 20 needs s ≥ 3.9, R = 5 needs 15.6. A strip of width w: (w − 2δ/s)/(w + 2δ/s), so a 3-px wire at s = 1 scores 0.2. The band has a fixed pixel width, so small and thin objects are filtered out more often.</p>
<p><b>Cost:</b> T(n) = T_E + n T_D. With T_E = 452 ms and T_D = 4 ms: 1 click 456 ms, 20 clicks 26.6 ms each, 1,024 grid prompts 4.4 ms each with the encoder only 10% of the time. Interactive use is encoder-bound (cache the embedding, shrink the encoder); automatic generation is decoder-bound (batch the prompts). In MACs: ≈ 2,973 G against ≈ 1.8 G.</p>`,
    must: ["Nested masks → area ratio", "Disc formula", "T_E + n·T_D"],
    nice: ["sR ≥ 78 threshold", "Thin-strip formula"],
    senior: ["Encoder-bound vs decoder-bound regimes", "Bias of the filter in the data"],
    flags: ["Defines stability via augmentations", "Recomputes the encoder per prompt"],
    follow: ["What happens if you lower δ to 0.5?", "Where should you optimize for a phone app?", "Why NMS on boxes?"] },
  { id: "sam3", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss the SAM 3 paper: what problem promptable concept segmentation adds over SAM 2, the architectural choices (shared backbone, detector and tracker, presence token), how the data engine scaled, and what the metric and ablations tell you.",
    model: `<ul>
<li><b>Task:</b> a noun phrase or exemplar boxes → masks and identities for all instances, in images and video. It adds open-vocabulary recognition and the ability to answer "none".</li>
<li><b>Architecture:</b> Perception Encoder (vision ≈ 450 M, text ≈ 300 M) shared by a DETR-style detector (fusion encoder, 6-block decoder, 200 queries, MaskFormer-style mask head) and a SAM 2-style tracker; ≈ 850 M parameters; 30 ms per image with 100+ objects on an H200. Detector and tracker are decoupled because detection wants identity-agnostic features and tracking identity-specific ones.</li>
<li><b>Presence token:</b> score = p(present) × p(query | present); +1.5 cgF1, IL_MCC 0.77 → 0.82.</li>
<li><b>Data engine:</b> NP proposals with hard negatives, SAM 3 mask proposals, AI verifiers (fine-tuned Llama 3.2) for mask quality and exhaustivity, humans correcting failures; 4 phases; SA-Co/HQ 5.2 M images, 4 M phrases, 52 M masks.</li>
<li><b>Metric and results:</b> cgF1 = pmF1 × IL_MCC; SA-Co/Gold 54.1 vs 24.6 for OWLv2, 74% of human 72.8; LVIS mask AP 48.5 vs 38.5. Hard negatives 0 → 30 raised cgF1 28.3 → 43.0, nearly all through IL_MCC.</li>
<li><b>Critique:</b> benchmark made by the same engine (style match), verifiers may share blind spots, 48.8 vs 48.5 inconsistency in the paper, custom licence.</li>
</ul>`,
    must: ["PCS vs single-object prompts", "Presence factorization", "Detector–tracker split on one backbone"],
    nice: ["cgF1 and why MCC", "AI verifiers"],
    senior: ["Hard-negative ablation interpretation", "Critique of benchmark and licence"],
    flags: ["Calls SAM 3 a text-conditioned SAM 2 only", "Cannot say why negatives matter"],
    follow: ["How would you evaluate SAM 3 on your product's vocabulary?", "When would detector + SAM still be preferable?", "How could the verifiers bias the data?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team built a pipeline: an open-vocabulary detector proposes boxes for 'crack', SAM turns them into masks, and the masks train a small production segmenter. In the field the segmenter misses thin cracks and paints over textured surfaces. Diagnose and fix.",
    model: `<ul>
<li><b>Separate the stages.</b> Measure the detector's box precision and recall on expert-labelled images, then SAM's mask IoU and boundary F given correct boxes. Errors multiply; you need to know which stage fails.</li>
<li><b>Teacher bias.</b> SAM is weak exactly on thin, low-contrast structures (soft stride-4 decoding, filters and data that under-represent them). Box prompts around a long diagonal crack include lots of texture, so SAM may segment the textured patch. The student learns these errors.</li>
<li><b>Detector errors.</b> Textures that look like cracks become boxes, hence confident wrong training masks: no negatives in the training set.</li>
<li><b>Fixes.</b> Human correction on a stratified sample; point prompts along cracks instead of boxes; fine-tune SAM's decoder (or SAM-HQ) on a few hundred expert crack masks; add hard negatives (textured surfaces without cracks); train the student with boundary- or topology-aware losses (7.3) and evaluate with boundary metrics.</li>
<li><b>Evaluation.</b> A held-out, expert-labelled field set; never evaluate against pseudo-labels.</li>
</ul>`,
    must: ["Audit pseudo-labels against expert masks", "Separate detector and SAM errors", "Human-labelled evaluation set"],
    nice: ["Point prompts or SAM-HQ for thin structures", "Hard negatives"],
    senior: ["Teacher-student error propagation", "Boundary metrics and a QA loop"],
    flags: ["Treats SAM masks as ground truth", "Only trains the student longer"],
    follow: ["How many expert masks do you need?", "How would you prompt SAM for cracks?", "How do you detect drift in the labels?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a labelling system that uses SAM-family models to produce 2 million instance masks with class labels for a retail product dataset in three months.",
    model: `<ul>
<li><b>Budget.</b> Polygons at 79 s/mask → about 44,000 hours: infeasible. Assisted clicking at 14 s → 7,800 hours. Automatic proposals plus verification at a few seconds plus fixes: measure the fix rate on a pilot; at 4 s + 20% × 14 s it is about 3,800 hours.</li>
<li><b>Pipeline.</b> Precompute embeddings server-side; proposals from SAM 3 concept prompts per category (or detector + SAM); annotators accept, correct with clicks, or reject; class from the prompt or the annotator; browser-side decoder for responsiveness.</li>
<li><b>Quality.</b> Gold set of expert masks seeded into queues; per-class and per-annotator agreement and correction rates; boundary metrics for reflective packaging and thin parts; provenance per mask (drawn, corrected, accepted).</li>
<li><b>Iteration.</b> Fine-tune the proposal model on corrected masks every few weeks (your own data engine); thresholds tuned so acceptance stays high without over-acceptance.</li>
<li><b>Risks and compliance.</b> Systematic biases (glossy packaging, transparent items), class confusion among near-identical products, licences of models and data (SAM 3's SAM License, research-only SA-1B), image rights.</li>
</ul>`,
    must: ["Budget arithmetic", "Model-in-the-loop pipeline with human review", "Gold set and QA metrics"],
    nice: ["Embedding caching and browser decoder", "Periodic fine-tuning"],
    senior: ["Provenance and licences", "Detecting over-acceptance"],
    flags: ["No human verification", "No budget estimate"],
    follow: ["How do you set the acceptance threshold?", "How do you detect annotators who accept everything?", "When do you stop fine-tuning the assistant?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m07-l07",
  setup() {
    Pr.init(); Ab.init(); St.init(); Mm.init();
    Course.onTheme(() => { Pr.render(); Ab.render(); St.render(); Mm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
