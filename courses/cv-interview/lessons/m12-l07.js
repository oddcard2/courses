/* Lesson 12.7 · Adapting, compressing and securing multimodal models */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (style) t.setAttribute("style", style); return t; };
const pct = (v) => (100 * v).toFixed(0) + "%";
const hm = (a, b) => (a + b > 0 ? 2 * a * b / (a + b) : 0);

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

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= fine-tuning memory planner ================= */
const Mem = (function () {
  const MODELS = [
    { name: "LLaVA-1.5-7B", L: 32, d: 4096, f: 11008, V: 32000, enc: true, dv: 1024, Lv: 24, tv: 577 },
    { name: "LLaVA-1.5-13B", L: 40, d: 5120, f: 13824, V: 32000, enc: true, dv: 1024, Lv: 24, tv: 577 },
    { name: "65 B language model", L: 80, d: 8192, f: 22016, V: 32000, enc: false }];
  let mi = 0, meth = 0, r = 16, tgt = 0, bs = 1;
  function counts(m) {
    const lin = m.L * (4 * m.d * m.d + 3 * m.d * m.f), emb = 2 * m.V * m.d, norms = m.L * 2 * m.d + m.d;
    let encP = 0, proj = 0;
    if (m.enc) {
      const d = m.dv, layer = 4 * d * d + 4 * d + 2 * d * 4 * d + 4 * d + d + 4 * d;
      encP = m.Lv * layer + 3 * 14 * 14 * d + m.tv * d + d + 4 * d;
      proj = m.dv * m.d + m.d + m.d * m.d + m.d;
    }
    return { lin, emb, norms, llm: lin + emb + norms, encP, proj };
  }
  /* bytes: trainable 16 (BF16 weight + grad, FP32 master + 2 Adam moments), QLoRA's trainable 12 (no FP32 master);
     frozen 2 (BF16); QLoRA's frozen linear weights 4.127 bits */
  function plan(mi, meth, r, tgt, bs, seq, trainEnc, ck) {
    const m = MODELS[mi], c = counts(m), GB = 1e9;
    const loraPer = tgt === 0 ? 2 * r * (2 * m.d) : r * (4 * 2 * m.d + 3 * (m.d + m.f));
    const lora = meth === 0 ? 0 : m.L * loraPer;
    let trainable, frozenB;
    if (meth === 0) { trainable = c.llm + c.proj + (trainEnc ? c.encP : 0); frozenB = (trainEnc ? 0 : c.encP) * 2; }
    else {
      trainable = lora + c.proj + (trainEnc ? c.encP : 0);
      const llmFrozen = meth === 2 ? c.lin * 4.127 / 8 + (c.emb + c.norms) * 2 : c.llm * 2;
      frozenB = llmFrozen + (trainEnc ? 0 : c.encP) * 2;
    }
    const wTrain = trainable * 2, grads = trainable * 2, opt = trainable * (meth === 2 ? 8 : 12);
    const s = seq + (m.enc ? 576 : 0);
    const actLLM = ck ? bs * (2 * s * m.d * m.L + 34 * s * m.d) : bs * 34 * s * m.d * m.L;
    const actEnc = (m.enc && trainEnc) ? (ck ? bs * (2 * m.tv * m.dv * m.Lv + 34 * m.tv * m.dv) : bs * 34 * m.tv * m.dv * m.Lv) : 0;
    const weights = (frozenB + wTrain) / GB;
    return { trainable, lora, frozenParams: (meth === 0 ? 0 : c.llm) + (trainEnc ? 0 : c.encP), weights, grads: grads / GB, opt: opt / GB, act: (actLLM + actEnc) / GB, total: weights + (grads + opt + actLLM + actEnc) / GB, c, s };
  }
  const fmtP = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " B" : (n / 1e6).toFixed(1) + " M";
  const fmtG = (g) => g >= 100 ? g.toFixed(0) + " GB" : g >= 10 ? g.toFixed(1) + " GB" : g.toFixed(2) + " GB";
  function render() {
    const seq = +$("#am7MemSeq").value; $("#am7MemSeqO").textContent = seq;
    const enc = $("#am7MemEnc"), m = MODELS[mi];
    enc.disabled = !m.enc;
    const ck = $("#am7MemCk").checked, te = m.enc && enc.checked;
    ["am7MemR", "am7MemTgt"].forEach(id => $("#" + id).classList.toggle("am7-off", meth === 0));
    const p = plan(mi, meth, r, tgt, bs, seq, te, ck);
    const svg = $("#am7MemSvg"); svg.innerHTML = "";
    const parts = [["weights", p.weights, "--accent"], ["gradients", p.grads, "--hot"], ["optimizer state", p.opt, "--bad"], ["activations", p.act, "--good"]];
    const lim = [24, 48, 80], maxG = Math.max(100, p.total * 1.05), x0 = 70, x1 = 540, y = 70, h = 46;
    const sx = (g) => x0 + (x1 - x0) * Math.min(g, maxG) / maxG;
    let xa = x0;
    parts.forEach(([lab, g, col]) => { const w = sx(g) - x0; if (w > 0.2) svgEl("rect", { x: xa, y, width: w, height: h, fill: css(col), "fill-opacity": 0.8 }, svg); xa += w; });
    txt(svg, { x: x0 - 6, y: y + h / 2 + 4, "text-anchor": "end" }, "GPU", "font-weight:600");
    lim.forEach(g => { if (g <= maxG) { const x = sx(g); svgEl("line", { x1: x, y1: y - 14, x2: x, y2: y + h + 8, stroke: css("--ink"), "stroke-dasharray": "4 3" }, svg); txt(svg, { x, y: y - 18, "text-anchor": "middle" }, g + " GB"); } });
    for (let t = 0; t <= 4; t++) { const g = maxG * t / 4, x = sx(g); txt(svg, { x, y: y + h + 24, "text-anchor": "middle", class: "ks-t" }, g >= 100 ? g.toFixed(0) : g.toFixed(0)); }
    txt(svg, { x: (x0 + x1) / 2, y: y + h + 40, "text-anchor": "middle", class: "ks-t" }, "GB (10⁹ bytes)");
    parts.forEach(([lab, g, col], k) => { const lx = 12 + k * 136; svgEl("rect", { x: lx, y: 172, width: 12, height: 12, fill: css(col), "fill-opacity": 0.8 }, svg); txt(svg, { x: lx + 17, y: 182 }, lab); txt(svg, { x: lx + 17, y: 200, class: "ks-t" }, fmtG(g)); });
    txt(svg, { x: 12, y: 222 }, `${m.name} · total ${fmtG(p.total)}` + (p.total > maxG ? " (bar clipped)" : ""), "font-weight:600");
    const fits = p.total <= 24 ? "fits a 24 GB card" : p.total <= 48 ? "fits a 48 GB card" : p.total <= 80 ? "fits one 80 GB GPU" : `needs about ${Math.ceil(p.total / 80)} × 80 GB, sharded`;
    $("#am7MemRes").innerHTML = resHTML([
      ["Trainable parameters", fmtP(p.trainable), meth === 0 ? "whole language model + projector" + (te ? " + encoder" : "") : `LoRA ${fmtP(p.lora)} + projector ${fmtP(p.c.proj)}` + (te ? " + encoder" : "")],
      ["Weights", fmtG(p.weights), meth === 2 ? "4-bit linear layers, 16-bit rest" : "16-bit"],
      ["Gradients + optimizer", fmtG(p.grads + p.opt), (meth === 2 ? "12" : "16") + " bytes per trainable parameter"],
      ["Activations", fmtG(p.act), `batch ${bs} × ${p.s} tokens` + (ck ? ", checkpointed" : "")],
      ["Total (estimate)", fmtG(p.total), fits]]);
  }
  function init() {
    segInit("am7MemModel", mi, v => { mi = +v; render(); });
    segInit("am7MemMeth", meth, v => { meth = +v; render(); });
    segInit("am7MemR", r, v => { r = +v; render(); });
    segInit("am7MemTgt", tgt, v => { tgt = +v; render(); });
    segInit("am7MemBs", bs, v => { bs = +v; render(); });
    $("#am7MemSeq").addEventListener("input", render);
    ["am7MemEnc", "am7MemCk"].forEach(id => $("#" + id).addEventListener("change", render));
    render();
  }
  return { init, render, plan, counts };
})();

/* ================= prompt learning on toy CLIP features ================= */
const Pl = (function () {
  const E = 8, H = 24, D = 16, C = 10, M = 4, SCALE = 20, LR = 0.02, STEPS = 300, EVERY = 10, NTEST = 100;
  const BASE = [0, 1, 2, 3, 4], NOVEL = [5, 6, 7, 8, 9], DRAWS = [11, 12, 13];
  let shots = 16, draw = 0, world = null, data = null, hist = [], ctx = null, step = 0, raf = 0, opt = null;
  const norm = (v) => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
  function makeWorld() {
    const u = rngU(7), g = gauss(u);
    const mat = (r, c, s) => Array.from({ length: r }, () => Array.from({ length: c }, () => g() * s));
    const U = mat(H, E, 1 / Math.sqrt(E)), V = Array.from({ length: 16 }, () => mat(H, E, 0.6 / Math.sqrt(E))), O = mat(D, H, 1 / Math.sqrt(H));
    const words = mat(C, E, 1);
    const ctxTrue = mat(16, E, 0.6), ctxHand = ctxTrue.map(r => r.map(v => v + g() * 0.6));
    const off = mat(C, D, 1.0 / Math.sqrt(D));
    return { U, V, O, words, ctxTrue, ctxHand, off, noise: 0.8 };
  }
  function textEnc(W, cx, c) {
    const pre = new Array(H).fill(0);
    for (let h = 0; h < H; h++) { let s = 0; for (let e = 0; e < E; e++) s += W.U[h][e] * W.words[c][e]; for (let m = 0; m < M; m++) for (let e = 0; e < E; e++) s += W.V[m][h][e] * cx[m][e]; pre[h] = s; }
    const hh = pre.map(Math.tanh), z = new Array(D).fill(0);
    for (let d = 0; d < D; d++) { let s = 0; for (let h = 0; h < H; h++) s += W.O[d][h] * hh[h]; z[d] = s; }
    const n = Math.hypot(...z); return { t: z.map(x => x / n), n, hh };
  }
  function makeData(W, nshots, seed) {
    const u = rngU(seed), g = gauss(u), centers = [];
    for (let c = 0; c < C; c++) { const t = textEnc(W, W.ctxTrue, c).t; centers.push(norm(t.map((v, i) => v + W.off[c][i]))); }
    const samp = (c) => norm(centers[c].map(v => v + g() * W.noise / 4));
    const train = [], test = [];
    for (let c = 0; c < C; c++) { for (let k = 0; k < nshots; k++) train.push([samp(c), c]); for (let k = 0; k < NTEST; k++) test.push([samp(c), c]); }
    return { train, test };
  }
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  function accWith(T, set, classes) {
    let ok = 0, n = 0;
    for (const [x, c] of set) { if (!classes.includes(c)) continue; n++; let best = -1e9, bi = -1; T.forEach((t, j) => { const s = dot(t, x); if (s > best) { best = s; bi = classes[j]; } }); if (bi === c) ok++; }
    return ok / n;
  }
  const textSet = (W, cx, classes, lam) => classes.map(c => { const a = textEnc(W, cx, c).t; if (lam === 1) return a; const b = textEnc(W, W.ctxHand, c).t; return norm(a.map((v, i) => lam * v + (1 - lam) * b[i])); });
  const evalAcc = (W, cx, set, classes, lam = 1) => accWith(textSet(W, cx, classes, lam), set, classes);
  function evalTip(W, train, set, classes, alpha, beta) {
    const T = classes.map(c => textEnc(W, W.ctxHand, c).t); let ok = 0, n = 0;
    for (const [x, c] of set) {
      if (!classes.includes(c)) continue; n++;
      const lg = T.map(t => SCALE * dot(t, x));
      for (const [k, ck] of train) { const j = classes.indexOf(ck); if (j < 0) continue; lg[j] += alpha * Math.exp(-beta * (1 - dot(k, x))); }
      if (classes[lg.indexOf(Math.max(...lg))] === c) ok++;
    }
    return ok / n;
  }
  function grad(W, cx, set, classes) {
    const enc = classes.map(c => textEnc(W, cx, c)), gT = enc.map(() => new Array(D).fill(0)); let n = 0;
    for (const [x, c] of set) {
      const k = classes.indexOf(c); if (k < 0) continue; n++;
      const lg = enc.map(e => SCALE * dot(e.t, x)), mx = Math.max(...lg), ex = lg.map(v => Math.exp(v - mx)), Z = ex.reduce((a, b) => a + b);
      ex.forEach((e, j) => { const p = e / Z - (j === k ? 1 : 0); for (let i = 0; i < D; i++) gT[j][i] += p * SCALE * x[i]; });
    }
    const G = Array.from({ length: M }, () => new Array(E).fill(0));
    enc.forEach((e, j) => {
      const gt = gT[j].map(v => v / n), dt = dot(gt, e.t), gz = gt.map((v, i) => (v - dt * e.t[i]) / e.n);
      const gh = new Array(H).fill(0); for (let d = 0; d < D; d++) for (let h = 0; h < H; h++) gh[h] += W.O[d][h] * gz[d];
      const gp = gh.map((v, h) => v * (1 - e.hh[h] * e.hh[h]));
      for (let m = 0; m < M; m++) for (let h = 0; h < H; h++) for (let i = 0; i < E; i++) G[m][i] += W.V[m][h][i] * gp[h];
    });
    return G;
  }
  function adamStep(W, cx, st, s) {
    const G = grad(W, cx, data.train, BASE);
    for (let m = 0; m < M; m++) for (let i = 0; i < E; i++) {
      st.m[m][i] = 0.9 * st.m[m][i] + 0.1 * G[m][i]; st.v[m][i] = 0.999 * st.v[m][i] + 0.001 * G[m][i] ** 2;
      const mh = st.m[m][i] / (1 - 0.9 ** (s + 1)), vh = st.v[m][i] / (1 - 0.999 ** (s + 1));
      cx[m][i] -= LR * mh / (Math.sqrt(vh) + 1e-8);
    }
  }
  function snapshot(lam) { hist.push([step, evalAcc(world, ctx, data.test, BASE, lam), evalAcc(world, ctx, data.test, NOVEL, lam)]); }
  /* whole run without animation, for checks: returns the history */
  function runAll(nshots, d, lam) {
    world = world || makeWorld(); data = makeData(world, nshots, DRAWS[d]);
    ctx = world.ctxHand.slice(0, M).map(r => r.slice()); opt = { m: ctx.map(r => r.map(() => 0)), v: ctx.map(r => r.map(() => 0)) };
    hist = []; step = 0; snapshot(lam);
    while (step < STEPS) { adamStep(world, ctx, opt, step); step++; if (step % EVERY === 0) snapshot(lam); }
    return { hist, tip: evalTip(world, data.train, data.test, BASE, 3, 5.5), hand: [evalAcc(world, world.ctxHand, data.test, BASE), evalAcc(world, world.ctxHand, data.test, NOVEL)] };
  }
  let base0 = null;
  function reset() {
    cancelAnimationFrame(raf); raf = 0;
    world = world || makeWorld(); data = makeData(world, shots, DRAWS[draw]);
    ctx = world.ctxHand.slice(0, M).map(r => r.slice()); opt = { m: ctx.map(r => r.map(() => 0)), v: ctx.map(r => r.map(() => 0)) };
    hist = []; step = 0;
    base0 = { hand: [evalAcc(world, world.ctxHand, data.test, BASE), evalAcc(world, world.ctxHand, data.test, NOVEL)], tip: evalTip(world, data.train, data.test, BASE, 3, 5.5) };
    snapshot($("#am7PlMix").checked ? 0.5 : 1);
    render();
  }
  function trainAnim() {
    reset();
    const lam = $("#am7PlMix").checked ? 0.5 : 1;
    const btn = $("#am7PlTrain"); btn.disabled = true;
    const frame = () => {
      for (let k = 0; k < 30 && step < STEPS; k++) { adamStep(world, ctx, opt, step); step++; if (step % EVERY === 0) snapshot(lam); }
      render();
      if (step < STEPS) raf = requestAnimationFrame(frame); else { raf = 0; btn.disabled = false; }
    };
    raf = requestAnimationFrame(frame);
  }
  function render() {
    const svg = $("#am7PlSvg"); svg.innerHTML = "";
    const x0 = 46, x1 = 500, y0 = 20, y1 = 190;
    const sx = (s) => x0 + (x1 - x0) * s / STEPS, sy = (a) => y1 - (y1 - y0) * a;
    for (let a = 0; a <= 1.001; a += 0.25) { svgEl("line", { x1: x0, y1: sy(a), x2: x1, y2: sy(a), stroke: css("--line") }, svg); txt(svg, { x: x0 - 6, y: sy(a) + 4, "text-anchor": "end", class: "ks-t" }, (a * 100).toFixed(0) + "%"); }
    for (let s = 0; s <= STEPS; s += 100) txt(svg, { x: sx(s), y: y1 + 16, "text-anchor": "middle", class: "ks-t" }, s);
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle", class: "ks-t" }, "training steps");
    const cols = [css("--accent"), css("--hot")];
    if (base0) [0, 1].forEach(k => svgEl("line", { x1: x0, y1: sy(base0.hand[k]), x2: x1, y2: sy(base0.hand[k]), stroke: cols[k], "stroke-dasharray": "5 4", "stroke-width": 1.5 }, svg));
    [1, 2].forEach((k, j) => { if (hist.length > 1) { svgEl("polyline", { points: hist.map(h => sx(h[0]) + "," + sy(h[k])).join(" "), fill: "none", stroke: cols[j], "stroke-width": 2.5 }, svg); } const h = hist[hist.length - 1]; if (h) svgEl("circle", { cx: sx(h[0]), cy: sy(h[k]), r: 4, fill: cols[j] }, svg); });
    [["base classes (trained on)", cols[0]], ["new classes (never seen)", cols[1]], ["dashed: written prompt", css("--muted")]].forEach(([l, c], k) => { svgEl("rect", { x: x0 + k * 160, y: 2, width: 12, height: 4, fill: c }, svg); txt(svg, { x: x0 + 16 + k * 160, y: 10, class: "ks-t" }, l); });
    const h = hist[hist.length - 1], lam = $("#am7PlMix").checked;
    const rows = [["Written prompt", `${pct(base0.hand[0])} / ${pct(base0.hand[1])}`, `base / new · H = ${hm(...base0.hand).toFixed(2)}`],
      [lam ? "Learned, averaged with written" : "CoOp (learned context)", `${pct(h[1])} / ${pct(h[2])}`, `after ${h[0]} steps · H = ${hm(h[1], h[2]).toFixed(2)}`],
      ["Tip-Adapter (no training)", `${pct(base0.tip)} / ${pct(base0.hand[1])}`, "new = written prompt: no new-class images in the cache"]];
    $("#am7PlRes").innerHTML = resHTML(rows);
  }
  function init() {
    segInit("am7PlShots", shots, v => { shots = +v; reset(); });
    segInit("am7PlDraw", draw, v => { draw = +v; reset(); });
    $("#am7PlMix").addEventListener("change", reset);
    $("#am7PlTrain").addEventListener("click", trainAnim);
    Course.onCleanup(() => { cancelAnimationFrame(raf); raf = 0; });
    reset();
  }
  return { init, render, runAll };
})();

/*__PART2__*/

Course.lesson({
  id: "m12-l07",
  setup() {
    Mem.init(); Pl.init(); Oq.init(); Tb.init();
    Course.onTheme(() => { Mem.render(); Pl.render(); Oq.render(); Tb.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
