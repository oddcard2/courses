/* Lesson 4.3 · The normalization family */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
const rng = (seed) => gauss(rngU(seed));

/* ================= axes visualizer ================= */
const Ax = (function () {
  const C = 8;
  let G = 2, ref = [0, 2], timer = 0;
  const shares = (m, n, c, rn, rc) => {
    if (m === 0) return c === rc;
    if (m === 1) return n === rn;
    if (m === 2) return n === rn && c === rc;
    return n === rn && Math.floor(c * G / C) === Math.floor(rc * G / C);
  };
  function render() {
    const N = +$("#axN").value, HW = +$("#axHW").value;
    $("#axNOut").textContent = N; $("#axHWOut").textContent = `${HW}×${HW}`;
    if (ref[0] >= N) ref[0] = N - 1;
    const svg = $("#svgAx"); svg.innerHTML = "";
    const narrow = (svg.parentElement.clientWidth || 680) < 520;
    const names = ["BatchNorm", "LayerNorm", "InstanceNorm", `GroupNorm (G = ${G})`];
    const counts = [N * HW * HW, C * HW * HW, HW * HW, (C / G) * HW * HW];
    const cw = 30, rh = Math.min(16, 96 / N), ph = 140;
    svg.setAttribute("viewBox", narrow ? `0 0 360 ${4 * ph}` : "0 0 680 290");
    const hot = css("--hot"), acc = css("--accent"), sunk = css("--sunk"), line = css("--line");
    names.forEach((nm, m) => {
      const px = (narrow ? 24 : 20 + (m % 2) * 330), py = 24 + (narrow ? m : Math.floor(m / 2)) * ph;
      txt(svg, { x: px, y: py - 8, class: "ks-t" }, nm);
      txt(svg, { x: px + C * cw + 8, y: py + 12, class: "ks-t" }, comma(counts[m]));
      txt(svg, { x: px + C * cw + 8, y: py + 26, class: "rs-n" }, "values/stat");
      for (let n = 0; n < N; n++) for (let c = 0; c < C; c++) {
        const on = shares(m, n, c, ref[0], ref[1]), me = n === ref[0] && c === ref[1];
        const r = svgEl("rect", { x: px + c * cw, y: py + n * rh, width: cw - 2, height: rh - 2, rx: 2, fill: me ? hot : on ? acc : sunk, "fill-opacity": me ? 1 : on ? 0.75 : 1, stroke: line, "stroke-width": 0.6, class: "l43-cell" }, svg);
        if (m === 0) { r.setAttribute("tabindex", "0"); r.setAttribute("role", "button"); r.setAttribute("aria-label", `Select example ${n + 1}, channel ${c + 1}`); }
        const pick = () => { ref = [n, c]; render(); const k = $(`#svgAx rect[aria-label="Select example ${n + 1}, channel ${c + 1}"]`); if (k) k.focus(); };
        r.addEventListener("click", pick);
        r.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      }
      txt(svg, { x: px, y: py + N * rh + 12, class: "rs-n" }, "channels →");
      txt(svg, { x: px - 6, y: py + 9, "text-anchor": "end", class: "rs-n" }, "N");
    });
    $("#axInfo").innerHTML = `selected: example <b>${ref[0] + 1}</b>, channel <b>${ref[1] + 1}</b> · values per mean and variance: BN <b>${comma(counts[0])}</b> (grows with the batch), LN <b>${comma(counts[1])}</b>, IN <b>${comma(counts[2])}</b>, GN <b>${comma(counts[3])}</b>` +
      (G === 1 ? " · G = 1: GroupNorm = LayerNorm" : G === C ? " · G = C: GroupNorm = InstanceNorm" : "") +
      (N === 1 ? " · N = 1: BatchNorm's set = InstanceNorm's set" : "") + (HW === 1 ? " · 1×1 map: InstanceNorm has one value per statistic, so every output is 0" : "");
  }
  function onResize() { clearTimeout(timer); timer = setTimeout(render, 150); }
  function init() {
    segInit("axG", G, v => { G = v; render(); });
    ["axN", "axHW"].forEach(id => $("#" + id).addEventListener("input", render));
    window.addEventListener("resize", onResize);
    Course.onCleanup(() => { window.removeEventListener("resize", onResize); clearTimeout(timer); });
    render();
  }
  return { init, render };
})();

/* ================= measured invariances ================= */
const Nb = (function () {
  const C = 8, P = 16;
  let N = 4, G = 2, seed = 1;
  function image(r) {
    const b = r(), k = Math.exp(0.3 * r()), off = []; for (let c = 0; c < C; c++) off.push(r());
    const x = new Float64Array(C * P);
    for (let c = 0; c < C; c++) for (let p = 0; p < P; p++) x[c * P + p] = k * (off[c] + r()) + b;
    return x;
  }
  const stats = (vals) => { const m = vals.reduce((a, v) => a + v, 0) / vals.length, v = vals.reduce((a, x) => a + (x - m) ** 2, 0) / vals.length; return [m, Math.sqrt(v + 1e-5)]; };
  function apply(method, batch, evalStats) {
    const x0 = batch[0], out = new Float64Array(C * P);
    if (method === "bn") {
      for (let c = 0; c < C; c++) { const vals = []; batch.forEach(im => { for (let p = 0; p < P; p++) vals.push(im[c * P + p]); }); const [m, s] = stats(vals); for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    } else if (method === "bne") {
      for (let c = 0; c < C; c++) { const [m, s] = evalStats[c]; for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    } else if (method === "rms") {
      let q = 0; for (let i = 0; i < C * P; i++) q += x0[i] * x0[i];
      const r = Math.sqrt(q / (C * P) + 1e-5); for (let i = 0; i < C * P; i++) out[i] = x0[i] / r;
    } else {
      const g = method === "ln" ? 1 : method === "in" ? C : G, cpg = C / g;
      for (let gi = 0; gi < g; gi++) { const vals = []; for (let c = gi * cpg; c < (gi + 1) * cpg; c++) for (let p = 0; p < P; p++) vals.push(x0[c * P + p]); const [m, s] = stats(vals); for (let c = gi * cpg; c < (gi + 1) * cpg; c++) for (let p = 0; p < P; p++) out[c * P + p] = (x0[c * P + p] - m) / s; }
    }
    return out;
  }
  const maxDiff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d; };
  const fmt = (d) => d < 5e-3 ? `<span class="l43-zero">0</span>` : d.toFixed(2);
  function render() {
    const r = rng(seed * 101 + N), batch = []; for (let i = 0; i < N; i++) batch.push(image(r));
    const r2 = rng(seed * 733 + 7), batch2 = [batch[0]]; for (let i = 1; i < N; i++) batch2.push(image(r2));
    const r3 = rng(555), pop = []; for (let i = 0; i < 500; i++) pop.push(image(r3));
    const evalStats = []; for (let c = 0; c < C; c++) { const vals = []; pop.forEach(im => { for (let p = 0; p < P; p++) vals.push(im[c * P + p]); }); evalStats.push(stats(vals)); }
    const scl = Float64Array.from(batch[0], v => 3 * v);
    const sft = Float64Array.from(batch[0], v => v + 2);
    const chan = Float64Array.from(batch[0], (v, i) => i < P ? 3 * v + 2 : v);
    const rows = [["bn", "BatchNorm (training)", `${N * P}`], ["bne", "BatchNorm (eval)", "fixed"], ["ln", "LayerNorm", `${C * P}`], ["rms", "RMSNorm", `${C * P}`], ["in", "InstanceNorm", `${P}`], ["gn", `GroupNorm (G = ${G})`, `${(C / G) * P}`]];
    $("#nbTable").innerHTML = `<thead><tr><th>Method</th><th class="num">Batch-mates replaced</th><th class="num">Whole image × 3</th><th class="num">Whole image + 2</th><th class="num">Channel 1 × 3 + 2</th><th class="num">Values per stat</th></tr></thead><tbody>` +
      rows.map(([m, name, cnt]) => {
        const base = apply(m, batch, evalStats);
        const rest = batch.slice(1);
        const d1 = maxDiff(base, apply(m, batch2, evalStats));
        const d2 = maxDiff(base, apply(m, [scl, ...rest], evalStats));
        const d3 = maxDiff(base, apply(m, [sft, ...rest], evalStats));
        const d4 = maxDiff(base, apply(m, [chan, ...rest], evalStats));
        return `<tr><td>${name}</td><td class="num">${fmt(d1)}</td><td class="num">${fmt(d2)}</td><td class="num">${fmt(d3)}</td><td class="num">${fmt(d4)}</td><td class="num">${cnt}</td></tr>`;
      }).join("") + `</tbody>`;
  }
  function init() {
    segInit("nbN", N, v => { N = v; render(); });
    segInit("nbG", G, v => { G = v; render(); });
    $("#nbSeed").addEventListener("click", () => { seed++; render(); });
    render();
  }
  return { init, render };
})();

/* ================= group-count sweep ================= */
const Gs = (function () {
  const C = 32, NI = 400, GS = [1, 2, 4, 8, 16, 32];
  let HW = 196, B = 2, G = 1, seed = 1, cache = {};
  function chi2(g, df) { if (df <= 0) return 0; if (df <= 60) { let s = 0; for (let i = 0; i < df; i++) { const z = g(); s += z * z; } return s; } const z = g(), t = 1 - 2 / (9 * df) + z * Math.sqrt(2 / (9 * df)); return df * t * t * t; }
  /* per (image, channel): x̄ = a + m_c + v + ē and the within-channel sum of squares, sampled exactly from their distributions */
  function simulate() {
    const key = HW + ":" + seed; if (cache[key]) return cache[key];
    const g = rng(seed * 977 + HW), m = []; for (let c = 0; c < C; c++) m.push(g());
    const imgs = [];
    for (let n = 0; n < NI; n++) {
      const a = g(), v = [], eb = [], ss = [], xb = [];
      for (let c = 0; c < C; c++) { v.push(g()); eb.push(g() / Math.sqrt(HW)); ss.push(chi2(g, HW - 1)); xb.push(a + m[c] + v[c] + eb[c]); }
      imgs.push({ v, eb, ss, xb });
    }
    const res = { gn: GS.map(Gv => measure(imgs, Gv)), bn: {} };
    [2, 8, 32].forEach(Bv => {
      let s = 0, k = 0;
      for (let st = 0; st + Bv <= NI; st += Bv) for (let c = 0; c < C; c++) { let mu = 0; for (let i = st; i < st + Bv; i++) mu += imgs[i].xb[c]; mu /= Bv; s += (mu - m[c]) ** 2; k++; }
      res.bn[Bv] = Math.sqrt(s / k);
    });
    cache[key] = res; return res;
  }
  function measure(imgs, Gv) {
    const k = C / Gv, Y = [], E = [];
    imgs.forEach(im => {
      const y = new Array(C);
      for (let gi = 0; gi < Gv; gi++) {
        let mu = 0, eg = 0; for (let c = gi * k; c < (gi + 1) * k; c++) { mu += im.xb[c]; eg += im.eb[c]; } mu /= k;
        let ss = 0; for (let c = gi * k; c < (gi + 1) * k; c++) ss += im.ss[c] + HW * (im.xb[c] - mu) ** 2;
        const sd = Math.sqrt(ss / (k * HW) + 1e-5);
        for (let c = gi * k; c < (gi + 1) * k; c++) y[c] = (im.xb[c] - mu) / sd;
        E.push(eg / k);
      }
      Y.push(y);
    });
    let r2 = 0;
    for (let c = 0; c < C; c++) {
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
      imgs.forEach((im, n) => { const x = im.v[c], y = Y[n][c]; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; });
      const n = imgs.length, cxy = sxy / n - sx * sy / n / n, cxx = sxx / n - sx * sx / n / n, cyy = syy / n - sy * sy / n / n;
      r2 += cyy > 1e-12 ? cxy * cxy / (cxx * cyy) : 0;
    }
    const noise = Math.sqrt(E.reduce((s, e) => s + e * e, 0) / E.length);
    return { r2: r2 / C, noise };
  }
  function render() {
    const R = simulate(), sel = GS.indexOf(G), acc = css("--accent"), mut = css("--muted"), hot = css("--hot"), line = css("--line");
    /* left: information kept */
    let svg = $("#svgGsA"); svg.innerHTML = "";
    const x0 = 44, x1 = 330, y0 = 30, y1 = 190, bw = (x1 - x0) / GS.length;
    const Y = (v) => y1 - v * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "channel information kept (R²)");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v.toFixed(2)); });
    GS.forEach((Gv, i) => {
      const v = R.gn[i].r2, x = x0 + i * bw;
      svgEl("rect", { x: x + bw * 0.18, y: Y(v), width: bw * 0.64, height: Math.max(0.5, Y(0) - Y(v)), fill: i === sel ? acc : mut, "fill-opacity": i === sel ? 1 : 0.5 }, svg);
      const th = 1 - Gv / C;
      svgEl("line", { x1: x + bw * 0.08, y1: Y(th), x2: x + bw * 0.92, y2: Y(th), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: x + bw / 2, y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, Gv);
    });
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "groups G (1 = LN, 32 = IN)");
    /* right: noise, log scale */
    svg = $("#svgGsB"); svg.innerHTML = "";
    const lo = Math.log10(0.002), hi = Math.log10(3), L = (v) => y1 - (Math.log10(Math.max(v, 0.002)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 14, class: "rs-t" }, "error of the subtracted mean");
    [0.003, 0.01, 0.03, 0.1, 0.3, 1].forEach(v => { svgEl("line", { x1: x0, y1: L(v), x2: x1, y2: L(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: L(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    const bnv = R.bn[B];
    svgEl("line", { x1: x0, y1: L(bnv), x2: x1, y2: L(bnv), stroke: hot, "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    txt(svg, { x: x1, y: L(bnv) - 6, "text-anchor": "end", class: "rs-n" }, `BatchNorm, B = ${B}: ${bnv.toFixed(2)}`);
    GS.forEach((Gv, i) => {
      const x = x0 + i * bw + bw / 2, v = R.gn[i].noise;
      svgEl("circle", { cx: x, cy: L(v), r: i === sel ? 6 : 4.5, fill: i === sel ? acc : mut, "fill-opacity": i === sel ? 1 : 0.6 }, svg);
      txt(svg, { x, y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, Gv);
    });
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, "groups G");
    const s = R.gn[sel], k = C / G;
    $("#gsRes").innerHTML = resHTML([
      [`G = ${G}: values per statistic`, comma(k * HW), `${k} channel${k > 1 ? "s" : ""} × ${HW === 1 ? "1 position" : comma(HW) + " positions"}` + (G === 1 ? " (LayerNorm)" : G === C ? " (InstanceNorm)" : "")],
      ["Channel information kept", s.r2.toFixed(2), `mean subtraction alone predicts ${(1 - G / C).toFixed(2)} on large maps`],
      ["Error of the group mean", s.noise.toFixed(3), "pixel noise only; identical in training and inference"],
      [`BatchNorm's batch mean, B = ${B}`, bnv.toFixed(2), (bnv >= s.noise ? `${(bnv / s.noise).toFixed(bnv / s.noise < 10 ? 1 : 0)}× larger than GroupNorm's` : `${(s.noise / bnv).toFixed(1)}× smaller than GroupNorm's`) + ", and replaced by running averages at inference"]
    ]);
  }
  function init() {
    segInit("gsHW", HW, v => { HW = v; render(); });
    segInit("gsB", B, v => { B = v; render(); });
    segInit("gsG", G, v => { G = v; render(); });
    $("#gsSeed").addEventListener("click", () => { seed++; cache = {}; render(); });
    render();
  }
  return { init, render };
})();

/* ================= adaptive gradient clipping explorer ================= */
const Agc = (function () {
  const U = 24, H = 1.6, EPS = 1e-3, GMAX = 0.05, LAMS = [0.0025, 0.005, 0.01, 0.02, 0.04, 0.08, 0.16];
  const SPIKE = [4, 11, 19], SMALL = 7, ZERO = 16;
  let scen = 0, mode = 3;
  const base = (function () {
    const u = rngU(4321), g = gauss(rngU(1234)), w = [], gr = [];
    for (let i = 0; i < U; i++) { const wn = Math.exp(0.35 * g()); w.push(wn); gr.push(wn * Math.exp(Math.log(0.001) + u() * Math.log(8))); }
    return { w, gr };
  })();
  function data() {
    const w = base.w.slice(), gr = base.gr.slice();
    if (scen === 1) SPIKE.forEach(i => { gr[i] *= 60; });
    if (scen === 2) { w[SMALL] = 0.004; gr[SMALL] = 0.002; w[ZERO] = 0; gr[ZERO] = 0.003; }
    return { w, gr };
  }
  const special = (i) => (scen === 1 && SPIKE.includes(i)) || (scen === 2 && (i === SMALL || i === ZERO));
  function render() {
    const lam = LAMS[+$("#acL").value]; $("#acLOut").textContent = lam;
    const { w, gr } = data();
    const tot = Math.sqrt(gr.reduce((s, v) => s + v * v, 0)), wtot = Math.max(EPS, Math.sqrt(w.reduce((s, v) => s + v * v, 0)));
    const c = gr.map((gi, i) => {
      if (mode === 1) return Math.min(1, GMAX / tot);
      if (mode === 2) return Math.min(1, lam * wtot / tot);
      if (mode === 3) return Math.min(1, lam * Math.max(w[i], EPS) / gi);
      return 1;
    });
    const before = gr.map((gi, i) => gi / Math.max(w[i], EPS)), after = before.map((r, i) => r * c[i]);
    const svg = $("#svgAc"); svg.innerHTML = "";
    const narrow = (svg.parentElement.clientWidth || 680) < 520, W = narrow ? 400 : 680;
    svg.setAttribute("viewBox", `0 0 ${W} 260`);
    const x0 = 44, x1 = W - 8, y0 = 22, y1 = 222, lo = -5, hi = 1, bw = (x1 - x0) / U;
    const Y = (v) => y1 - (Math.log10(Math.max(v, 1e-5)) - lo) / (hi - lo) * (y1 - y0);
    const acc = css("--accent"), mut = css("--muted"), hot = css("--hot"), line = css("--line"), bad = css("--bad");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "‖Gᵢ‖ / ‖Wᵢ‖*  per unit");
    for (let e = lo; e <= hi; e++) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end", class: "rs-n" }, e === 0 ? "1" : e === 1 ? "10" : "1e" + e); }
    for (let i = 0; i < U; i++) {
      const x = x0 + i * bw;
      svgEl("rect", { x: x + bw * 0.1, y: Y(before[i]), width: bw * 0.38, height: y1 - Y(before[i]), fill: mut, "fill-opacity": 0.45 }, svg);
      svgEl("rect", { x: x + bw * 0.52, y: Y(after[i]), width: bw * 0.38, height: y1 - Y(after[i]), fill: special(i) ? bad : acc }, svg);
      if (i % (narrow ? 4 : 2) === 0 || special(i)) txt(svg, { x: x + bw / 2, y: y1 + 13, "text-anchor": "middle", class: "rs-n" }, i + 1);
    }
    if (mode >= 2) { svgEl("line", { x1: x0, y1: Y(lam), x2: x1, y2: Y(lam), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "6 4" }, svg); txt(svg, { x: x1, y: Y(lam) - 5, "text-anchor": "end", class: "rs-n" }, `λ = ${lam}`); }
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end", class: "rs-n" }, narrow ? "unit; red = unusual in this scenario" : "unit (output filter); red = unusual units in this scenario");
    const clipped = c.filter(v => v < 1 - 1e-12).length;
    const live = [...Array(U).keys()].filter(i => w[i] > 0);
    let jmax = live[0]; live.forEach(i => { if (after[i] > after[jmax]) jmax = i; });
    const healthy = [...Array(U).keys()].filter(i => !special(i)), kept = healthy.reduce((s, i) => s + c[i], 0) / healthy.length;
    const totAfter = Math.sqrt(gr.reduce((s, gi, i) => s + (gi * c[i]) ** 2, 0));
    const pct = (v) => (100 * v >= 10 ? (100 * v).toFixed(0) : (100 * v).toFixed(1)) + "%";
    const rows = [
      ["Units clipped", `${clipped} of ${U}`, mode === 0 ? "no clipping" : mode === 1 ? (clipped ? "global clipping scales every unit" : "total norm is under 0.05") : mode === 2 ? (clipped ? "one ratio for the layer: every unit is scaled" : "layer ratio is under λ") : "each unit is checked against its own weights"],
      ["Largest relative change per step", pct(H * after[jmax]), `unit ${jmax + 1}, learning rate 1.6` + (mode === 3 ? ` · cap h·λ = ${pct(H * lam)}` : "")],
      ["Normal units' updates kept", pct(kept), "average of cᵢ over the units that are not unusual"],
      ["Total gradient norm", `${tot.toFixed(3)} → ${totAfter.toFixed(3)}`, "before → after clipping"]
    ];
    if (scen === 2) rows.push(["Unit 17 (weights all zero)", `‖G‖ ${gr[ZERO].toExponential(1)} → ${(gr[ZERO] * c[ZERO]).toExponential(1)}`, mode === 3 ? "capped at λ·ε, not at 0, so it can start to grow" : "its relative change is undefined; only per-unit AGC bounds it"]);
    $("#acRes").innerHTML = resHTML(rows);
  }
  function init() {
    segInit("acS", scen, v => { scen = v; render(); });
    segInit("acM", mode, v => { mode = v; render(); });
    $("#acL").addEventListener("input", render);
    let t = 0; const onResize = () => { clearTimeout(t); t = setTimeout(render, 150); };
    window.addEventListener("resize", onResize);
    Course.onCleanup(() => { window.removeEventListener("resize", onResize); clearTimeout(t); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["The four sets on N×C×H×W", "BN: per channel over N, H, W. LN: per image over C, H, W. IN: per image and channel over H, W. GN: per image over C/G channels and H, W (G = 1 → LN, G = C → IN)."],
  ["Batch independence", "Only BN (training) mixes examples, so only BN needs running averages, changes between train and eval, and depends on batch size. N = 1 makes BN's set equal IN's."],
  ["Invariances", "Each method ignores an affine change (a·x + b) of each of its sets: LN per image, GN per group, IN per channel per image, BN per channel over the whole batch."],
  ["Why IN removes style", "Per-channel mean and std of an image's features encode style and contrast (AdaIN). IN sets them to 0 and 1: good for stylization, bad for recognition (28.4% vs BN 23.6%)."],
  ["GN paper numbers", "ResNet-50, 32/GPU: BN 23.6, GN 24.1, LN 25.3, IN 28.4. GN flat 24.0–24.2 from 32 down to 2/GPU, where BN is 34.7. COCO FPN: frozen BN 38.6 → GN 40.3 box AP."],
  ["Choosing G", "G = 32 default; accuracy flat for 4–64 channels per group, worse at 1–2 (IN-like) and at G = 1 (LN). Narrow layers: fix channels per group. C must divide by G."],
  ["Three LayerNorms", "Transformer: per token over D. ConvNeXt: per pixel over C. GN paper's LN: per image over C·H·W = GroupNorm(1, C). nn.LayerNorm([C,H,W]) learns 2CHW affine params."],
  ["RMSNorm", "x / RMS(x) · γ. RMS² = σ² + μ². Scale-invariant, not shift-invariant; no β; one reduction. 7–64% faster in its paper, accuracy comparable to LN."],
  ["Pre-LN vs post-LN", "Post-LN: LN(x + F(x)), large gradients near the output at init, needs warmup. Pre-LN: x + F(LN(x)), clean identity path, trains without warmup. ViT uses pre-LN."],
  ["Weight Standardization", "Ŵ = (W − μ)/σ per output filter over its fan-in. Zero-mean filters kill the mean shift; gradient is projected (smoother). ResNet-50: GN 24.81 → GN+WS 23.72 at 1/GPU; BN 24.30."],
  ["What BN provides (NFNets)", "1) downscales residual branches at init; 2) removes mean shift; 3) regularizes via batch noise; 4) allows large-batch, large-LR training. NF replacements: α/β scaling, Scaled WS, explicit regularization, AGC."],
  ["AGC", "Per unit: if ‖Gᵢ‖/max(‖Wᵢ‖, 10⁻³) > λ, scale Gᵢ to λ·‖Wᵢ‖*. Caps relative change per step at h·λ. λ = 0.01 at batch 1024–4096; classifier not clipped."],
  ["Choosing in practice", "≥16/device: BN. Small batches: frozen BN, SyncBN or GN+WS. 3D medical: IN/GN. Style: IN/AdaIN. Transformers: LN/RMSNorm. Edge: foldable BN. No batch at all: NFNet recipe."]
];

/* ================= questions ================= */
const QS = [
  { id: "gnax", type: "single", diff: 1,
    stem: "<p>Over which elements does GroupNorm compute each mean and variance for an N×C×H×W tensor?</p>",
    options: [
      ["One channel, over all images and positions of the batch", "That is BatchNorm's set, and it depends on the batch."],
      ["One image, a group of C/G consecutive channels, all H×W positions", "Correct. With G = 1 this is LayerNorm, with G = C InstanceNorm."],
      ["One image, one channel, all positions", "That is InstanceNorm, the special case G = C."],
      ["One position, all channels, one image", "That is per-pixel LayerNorm as in ConvNeXt, not GroupNorm."]
    ], correct: [1],
    explain: "<p>GN interpolates between LayerNorm (G = 1) and InstanceNorm (G = C), and never looks at other images.</p>" },
  { id: "gncount", type: "numeric", diff: 1,
    stem: "<p>A GroupNorm layer has C = 256 channels, G = 32 groups and a 14×14 feature map. From how many values is each mean computed?</p>",
    answer: 1568, tol: 0, unit: "values",
    mistakes: { 196: "That is InstanceNorm's count (one channel). A group has 256/32 = 8 channels.", 50176: "That is LayerNorm's count (all 256 channels).", 6272: "That uses 32 channels per group. There are 32 groups of 8 channels: 8 · 196.", 8: "That counts channels, not values: each channel contributes 196 positions." },
    explain: "<p>(256/32) · 14 · 14 = 8 · 196 = 1,568 values per statistic, from one image.</p>" },
  { id: "code", type: "code", diff: 1,
    stem: "<p>This line raises an error when the model is built. Why?</p><pre><code>norm = nn.GroupNorm(num_groups=32, num_channels=48)</code></pre>",
    options: [
      ["GroupNorm needs a batch size argument.", "It never uses the batch."],
      ["48 channels cannot be split into 32 equal groups; num_channels must be divisible by num_groups.", "Correct. Use 16 groups of 3, 8 of 6, or fix channels per group and derive G."],
      ["num_groups must be 1 for fewer than 64 channels.", "Any divisor of the channel count works."],
      ["GroupNorm only works on 3D inputs.", "It works on any N×C×… tensor."]
    ], correct: [1],
    explain: "<p>For narrow layers, pick the number of channels per group (for example 8 or 16) rather than a fixed G, so no group degenerates to 1–2 channels.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Batch Normalization", "Layer Normalization", "AdaIN", "Group Normalization", "Weight Standardization", "NFNets with adaptive gradient clipping", "ConvNeXt with LayerNorm"],
    start: [3, 6, 0, 5, 2, 4, 1],
    explain: "<p>2015 → 2016 → 2017 → 2018 → 2019 → 2021 → 2022.</p>" },
  { id: "rms", type: "single", diff: 1,
    stem: "<p>How does RMSNorm differ from LayerNorm?</p>",
    options: [
      ["It normalizes over the batch instead of the features.", "No: like LN, it works on each token's features."],
      ["It does not subtract the mean and has no β; it divides by the root mean square of the features.", "Correct. It keeps scale invariance and loses shift invariance."],
      ["It uses the median instead of the mean.", "No."],
      ["It normalizes the weights instead of the activations.", "That is weight normalization or Weight Standardization."]
    ], correct: [1],
    explain: "<p>RMS² = σ² + μ², so RMSNorm equals LayerNorm when the mean is zero. It needs one reduction instead of two.</p>" },
  { id: "style", type: "single", diff: 2,
    stem: "<p>Why does InstanceNorm help fast neural style transfer?</p>",
    options: [
      ["It is faster to compute than BatchNorm.", "Speed was not the reason; the cost is similar."],
      ["It removes each content image's per-channel feature mean and spread, which carry much of its style and contrast, so the network does not have to undo them.", "Correct. AdaIN then sets these statistics to a style image's."],
      ["It enlarges the receptive field.", "Normalization does not change which pixels a unit sees."],
      ["It has fewer parameters than BatchNorm.", "Both have one γ and β per channel."]
    ], correct: [1],
    explain: "<p>The same removal that helps stylization hurts recognition, where a channel's mean over the image is evidence.</p>" },
  { id: "infer", type: "single", diff: 2,
    stem: "<p>Why do mobile CNNs usually keep BatchNorm rather than GroupNorm?</p>",
    options: [
      ["GroupNorm is less accurate at every batch size.", "It is within about 0.5 points at normal batch sizes and better at small ones."],
      ["At inference BatchNorm is a fixed affine map that folds into the preceding convolution at zero cost; GroupNorm must compute statistics from every input.", "Correct. That is an extra pass over the activations and a data-dependent division that is awkward to quantize."],
      ["GroupNorm needs more parameters.", "Both have 2C parameters."],
      ["GroupNorm cannot run with batch size 1.", "It works at any batch size; that is its strength."]
    ], correct: [1],
    explain: "<p>Inference cost matters as much as training behavior for deployment. Measure latency on the device.</p>" },
  { id: "tf", type: "single", diff: 2,
    stem: "<p>Why do transformers use LayerNorm rather than BatchNorm?</p>",
    options: [
      ["BatchNorm cannot be applied to vectors.", "It can: it would normalize each feature over the batch."],
      ["Per-token statistics do not depend on batch size, sequence length, padding or other examples, and are identical in training and inference; batch statistics over tokens fluctuate strongly.", "Correct."],
      ["LayerNorm has more parameters, so it is more expressive.", "Both learn per-feature γ and β."],
      ["BatchNorm prevents attention from being computed.", "Not literally; it is just a poor fit."]
    ], correct: [1],
    explain: "<p>The same reasons made LayerNorm the choice for recurrent networks in 2016.</p>" },
  { id: "lnparams", type: "code", diff: 2,
    stem: "<p>Both modules normalize a 256×14×14 feature map per image over all its values. How many learnable parameters does each have?</p><pre><code>a = nn.LayerNorm([256, 14, 14])\nb = nn.GroupNorm(1, 256)</code></pre>",
    options: [
      ["a: 512, b: 512", "a learns one γ and β per element of its normalized shape, not per channel."],
      ["a: 100,352, b: 512", "Correct. a: 2 · 256 · 196 = 100,352 elementwise affine parameters, tied to the 14×14 size; b: one γ and β per channel."],
      ["a: 100,352, b: 2", "GroupNorm's affine parameters are per channel, not per group."],
      ["a: 2, b: 512", "LayerNorm's affine parameters have the normalized shape."]
    ], correct: [1],
    explain: "<p>The statistics are the same; the affine part differs. For a per-image LayerNorm with per-channel γ, β on feature maps, use GroupNorm(1, C).</p>" },
  { id: "med", type: "single", diff: 3,
    stem: "<p>A 3D CT model must estimate tissue density, where absolute intensity in Hounsfield units is the signal. Inputs are clipped and z-scored with statistics pooled over the whole dataset. Why might InstanceNorm in every layer still be a poor choice?</p>",
    options: [
      ["It cannot be used with 3D convolutions.", "It can; nnU-Net uses it in 3D."],
      ["It removes each feature map's mean and spread per patch and channel, so absolute-intensity information preserved by the input normalization can be normalized away inside the network.", "Correct. Consider GroupNorm, or check that intensity survives to the head."],
      ["It needs large batches.", "It never uses the batch."],
      ["It doubles memory use.", "Its memory cost is like any other normalizer's."]
    ], correct: [1],
    explain: "<p>Global input normalization keeps HU comparable between patients; per-channel normalization inside the network removes each feature map's level again. Normalization encodes invariances: make sure they match the task.</p>" },
  { id: "convnext", type: "single", diff: 3,
    stem: "<p>ConvNeXt uses a <code>channels_first</code> LayerNorm on N×C×H×W maps. Over which values is each of its means computed, and what does that imply?</p>",
    options: [
      ["All C·H·W values of one image: it is GroupNorm(1, C).", "That is the GroupNorm paper's LN, not ConvNeXt's."],
      ["The C channel values of one pixel of one image: each pixel's feature vector is normalized like a transformer token.", "Correct. It removes the level and contrast of each pixel's feature vector; differences between pixels survive only in the pattern across channels."],
      ["One channel over all images: it is BatchNorm with a different name.", "It never uses the batch."],
      ["The H·W values of one channel: it is InstanceNorm.", "That would remove each channel's per-image mean, which ConvNeXt does not."]
    ], correct: [1],
    explain: "<p>Its code takes the mean over dimension 1 only. \"LayerNorm\" means per token in transformers, per pixel in ConvNeXt and per image in the GroupNorm paper.</p>" },
  { id: "agcnum", type: "numeric", diff: 3,
    stem: "<p>Adaptive gradient clipping with λ = 0.01. One unit has weight norm ‖Wᵢ‖ = 0.5 and gradient norm ‖Gᵢ‖ = 0.02. What is the norm of its gradient after clipping?</p>",
    answer: 0.005, tol: 0.0001, unit: "",
    mistakes: { 0.02: "The ratio 0.02/0.5 = 0.04 exceeds λ = 0.01, so the gradient is clipped.", 0.0002: "That is λ·‖G‖. The cap is λ times the weight norm: 0.01 · 0.5.", 0.01: "That is λ itself. The cap is λ·‖Wᵢ‖ = 0.005.", 0.04: "That is the ratio ‖G‖/‖W‖ before clipping." },
    explain: "<p>Ratio 0.04 &gt; 0.01, so Gᵢ is rescaled to norm λ·‖Wᵢ‖ = 0.005, keeping its direction. With learning rate 1.6 the relative change is capped at 1.6% instead of 6.4%.</p>" },
  { id: "ws", type: "multi", diff: 3,
    stem: "<p>Which statements about Weight Standardization are true? Select all that apply.</p>",
    options: [
      ["Every standardized filter sums to zero, so an input component shared by all its fan-in values (such as the positive mean of ReLU outputs) does not reach the output.", "True. This removes the mean shift."],
      ["The gradient with respect to the raw weights is the gradient with respect to the standardized weights with two directions projected out, divided by σ.", "True. The directions are 'shift all weights' and 'scale all weights' (M3)."],
      ["WS removes the need for any activation normalization in the original paper's setting.", "False. The original WS is used with BN or GN after the convolution; NF-ResNets needed Scaled WS, a gain and branch scaling to go without."],
      ["WS helped GroupNorm more than BatchNorm on ImageNet in the WS paper.", "True: 1.09 points for GN (1/GPU) against 0.54 for BN (64/GPU). BN already centres each channel."],
      ["WS depends on the batch size.", "False. It only touches the weights."]
    ], correct: [0, 1, 3],
    explain: "<p>WS restores per-channel centering that GN and LN lack, which is why GN + WS matched BN with large batches.</p>" },
  { id: "eps", type: "single", diff: 3,
    stem: "<p>Why does adaptive gradient clipping use max(‖Wᵢ‖, ε) with ε = 10⁻³ instead of ‖Wᵢ‖?</p>",
    options: [
      ["To avoid a division by zero in the gradient norm.", "The division is by the weight norm, and the issue is not only numerical: see the correct option."],
      ["A zero-initialized unit would have its gradient clipped to zero at every step and could never move; the floor lets it grow slowly.", "Correct. With ‖Wᵢ‖ = 0 the cap would be λ·0 = 0."],
      ["To make clipping stronger for large weights.", "The floor only matters for tiny weights."],
      ["To exclude the final classifier from clipping.", "The classifier is excluded separately."]
    ], correct: [1],
    explain: "<p>Zero-initialized parameters are common (for example the last layer of a residual branch). The floor caps their gradient at λ·ε instead of 0.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "det", code: "S", label: "System design", diff: 2,
    prompt: "You are training a detector from scratch (no ImageNet weights) at 1024×1024 resolution; only 2 images fit per GPU on 8 GPUs. How do you handle normalization in the backbone, neck and heads?",
    model: `<p><b>Problem:</b> per-GPU BatchNorm would normalize over 2 images: the batch mean's error is dominated by image-level variation and does not shrink with resolution, and inference would use different statistics. Frozen BN is not an option without pretrained statistics.</p>
<p><b>Options:</b></p>
<ul>
<li><b>GroupNorm (G = 32) with Weight Standardization</b> in the backbone: batch-independent, identical in training and inference; GN + WS matched BN with large batches on ImageNet and added about 1 box AP over GN on COCO. GN alone already gave 39.5 box AP from scratch with ResNet-50 (41.0 with ResNet-101).</li>
<li><b>SyncBN</b>: statistics from all 16 images. Workable, but two all-reduces per BN layer per step, results tied to the GPU count, and 16 images is still small.</li>
<li><b>Heads and neck:</b> GN, standard in FCOS-style heads, independent of how many images and FPN levels share a batch.</li>
</ul>
<p><b>Choice:</b> GN + WS in the backbone, GN in neck and heads. From scratch needs a longer schedule (the GN paper used 270k iterations, three times the usual), warmup, and possibly gradient clipping.</p>
<p><b>Checks:</b> outputs identical for an image alone and in a batch; per-head loss curves; and inference cost: GN cannot be folded, so measure latency on the target if deployment is constrained.</p>`,
    must: ["Rejects per-GPU BN at 2 images and explains why", "Proposes GN (with WS) and/or SyncBN with reasons", "Handles heads/neck and mentions the longer from-scratch schedule"],
    nice: ["GN paper's from-scratch numbers", "SyncBN's communication cost"],
    senior: ["Inference cost of GN against folded BN; batch-independence test"],
    flags: ["Uses gradient accumulation to fix BN statistics", "Suggests frozen BN without pretrained weights"],
    follow: ["What does SyncBN cost per step?", "How would you deploy the GN model on an edge device?", "Why does WS help GN more than BN?"] },
  { id: "cmp", code: "X", label: "Compare & contrast", diff: 1,
    prompt: "Compare BatchNorm, LayerNorm, InstanceNorm and GroupNorm: the sets they normalize over, batch dependence, what each removes, and where each is used.",
    model: `<ul>
<li><b>BN:</b> per channel over (N, H, W). Batch-dependent in training, running averages at inference (a fixed affine map, foldable). Removes nothing per image; its batch noise regularizes. Best for CNNs with ≥ 16 images per device (23.6% ResNet-50 error in the GN paper).</li>
<li><b>LN:</b> per image over (C, H, W), or per token over D features in transformers. Removes each example's global level and contrast. Default in transformers; weaker in classic ResNets (25.3%) because all channels share one scale.</li>
<li><b>IN:</b> per image and channel over (H, W). Removes each channel's mean and spread per image: style and contrast, but also "how much of this feature is present". Style transfer, image generation, nnU-Net; poor for recognition (28.4%).</li>
<li><b>GN:</b> per image over groups of C/G channels and (H, W); G = 32. Between LN and IN. Batch-independent, 24.1% at any batch size; detection, segmentation, video, small batches.</li>
</ul>
<p><b>Shared:</b> one formula with different sets; each is invariant to an affine change of its sets; all learn per-channel γ, β. Only BN couples examples and needs care at inference, in fine-tuning and in distributed training; only BN is free at inference.</p>`,
    must: ["Correct sets for all four", "Batch dependence only for BN", "A typical use for each"],
    nice: ["What each removes (invariances)", "GN paper numbers"],
    senior: ["Inference cost (fold vs compute) and the G = 1 / G = C special cases"],
    flags: ["Swaps LN and IN axes", "Says LN uses running statistics"],
    follow: ["What happens to BN with batch size 1?", "Why is IN bad for classification?", "How does LN in a ViT differ from LN in ConvNeXt?"] },
  { id: "tfln", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why did transformers adopt LayerNorm instead of BatchNorm, and why could ConvNeXt switch a CNN to LayerNorm without losing accuracy when the same switch hurts a classic ResNet?",
    model: `<p><b>Transformers:</b> tokens come in sequences of varying length with padding; BN would compute statistics across tokens of different examples and positions, which fluctuate strongly (PowerNorm, 2020, measured this in language transformers), depend on batch composition, and need running averages for batch-size-1 decoding. LN normalizes each token on its own: identical in training and inference, independent of batch and length. Pre-LN placement keeps a clean identity path and avoids the large output-side gradients that force warmup in post-LN.</p>
<p><b>ConvNeXt:</b> the switch came last, after the architecture and recipe had moved toward transformers: patchify stem, depthwise 7×7 convolutions, inverted bottlenecks, GELU, fewer normalization layers, AdamW with long schedules, strong augmentation and stochastic depth. In that setting, BN's specific benefits (regularizing batch noise, centering every channel) were provided by other components, and LN gave 81.5% against 81.4%. The paper notes that putting LN into the original ResNet gives worse results.</p>
<p><b>Lesson:</b> a normalizer's advantage is tied to the recipe. Also note that ConvNeXt's LN is per pixel over channels, not per image.</p>`,
    must: ["Variable-length sequences and unstable batch statistics for BN in transformers", "LN's per-token independence and train/test consistency", "ConvNeXt: architecture and recipe changes made LN viable"],
    nice: ["Pre-LN vs post-LN and warmup", "ConvNeXt numbers (81.4 → 81.5)"],
    senior: ["Identifies that ConvNeXt's LN is per pixel, and that BN's benefits were replaced by other components"],
    flags: ["Claims BN cannot be applied to vectors", "Ignores the training recipe"],
    follow: ["What is pre-norm vs post-norm?", "Would LN work in a MobileNet for deployment?", "What is layer scale?"] },
  { id: "swap", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A colleague fine-tunes an ImageNet-pretrained ResNet-50 for segmentation with 2 images per GPU. To avoid small-batch BatchNorm, they replaced every BatchNorm2d with GroupNorm(32, C) and kept the pretrained convolution weights. Training is stable but mIoU is 4 points below a frozen-BN baseline. What went wrong, and what would you do?",
    model: `<p><b>Cause:</b> the pretrained convolutions were trained together with BatchNorm. Their outputs have per-channel means and scales that BN's running statistics and γ, β corrected. Replacing BN with freshly initialized GN (γ = 1, β = 0) changes the function of every layer: GN normalizes per image and per group, so channel offsets within a group are no longer removed, and the scales that BN's γ had learned are reset. The network starts far from the pretrained solution and fine-tuning on a small dataset cannot recover it, so much of the pretraining is lost.</p>
<p><b>Check:</b> evaluate the swapped network on ImageNet before fine-tuning: its accuracy will have collapsed far below the pretrained model's, confirming that the swap, not the fine-tuning, destroyed the features.</p>
<p><b>Fixes, in order of preference:</b></p>
<ul>
<li>Keep BN and freeze it (statistics and γ, β): the standard solution for detection and segmentation with pretrained backbones.</li>
<li>Use SyncBN if there are enough GPUs to pool a reasonable batch.</li>
<li>If GN is required (batch independence, deployment constraints), start from a backbone pretrained with GN, ideally GN + WS (BiT's weights), not a BN checkpoint.</li>
<li>GN in the new decoder and heads only is fine: they are trained from scratch anyway.</li>
</ul>`,
    must: ["Pretrained weights are calibrated to BN; swapping the normalizer changes the function", "Frozen BN or SyncBN as the fix with BN weights", "GN-pretrained weights if GN is required"],
    nice: ["Diagnostic: evaluate the swapped model before fine-tuning", "GN in new heads is fine"],
    senior: ["Explains concretely what changes: per-group instead of per-channel centering, reset γ/β"],
    flags: ["Blames the learning rate only", "Suggests larger batches via gradient accumulation"],
    follow: ["Could you convert BN to GN by initializing γ and β cleverly?", "When would you unfreeze BN?", "What does BiT gain from GN + WS for transfer?"] },
  { id: "nfnet", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss the NFNets paper (Brock et al., 2021): what did it claim BatchNorm provides, how did it replace each benefit, and what should a practitioner take away?",
    model: `<p><b>Claim:</b> BatchNorm has real costs (memory and compute, a train/inference gap, broken independence between examples), and its benefits can be listed: (1) it downscales the residual branch at initialization; (2) it eliminates mean shift; (3) it regularizes through batch noise; (4) it allows large-batch, large-learning-rate training by smoothing the loss.</p>
<p><b>Replacements:</b> (1) residual blocks h + α·f(h/β), with β the analytically tracked standard deviation and α ≈ 0.2; (2) Scaled Weight Standardization with a ReLU gain √(2/(1−1/π)) ≈ 1.71, making each layer variance-preserving with zero-mean filters; (3) explicit regularization and strong augmentation; (4) adaptive gradient clipping: per output unit, clip the gradient when ‖Gᵢ‖/max(‖Wᵢ‖, 10⁻³) &gt; λ, with λ = 0.01 at batch 4,096 and smaller λ for larger batches; the classifier is not clipped.</p>
<p><b>Results:</b> NFNet-F1 matched EfficientNet-B7's 84.7% top-1 while training 8.7× faster; F6 with SAM reached 86.5%; 89.2% after JFT-300M pretraining.</p>
<p><b>Take-aways:</b> BatchNorm's effects are understood well enough to be replaced one by one; AGC is a useful tool beyond NFNets (it bounds relative updates); but normalizer-free training is a careful recipe, not a drop-in change. Batch-independent alternatives such as GN + WS or LN are often simpler when batch independence is the only goal.</p>`,
    must: ["Lists BN's benefits (at least three of the four)", "Explains AGC with the unit-wise ratio", "Mentions Scaled WS for the mean shift"],
    nice: ["Residual α/β scaling", "Headline results"],
    senior: ["Critical take: recipe complexity vs simpler batch-independent options; AGC's relation to LARS"],
    flags: ["Says NFNets prove normalization is useless", "Describes AGC as global norm clipping"],
    follow: ["Why is the classifier not clipped?", "Why does λ shrink with batch size?", "How does AGC differ from LARS?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l03",
  setup() {
    Ax.init(); Nb.init(); Gs.init(); Agc.init();
    Course.onTheme(() => { Ax.render(); Gs.render(); Agc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
