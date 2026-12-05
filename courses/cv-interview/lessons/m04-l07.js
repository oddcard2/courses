/* Lesson 4.7 · Training at scale */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const GB = (b) => b / 1e9;
const fmtGB = (b) => { const g = GB(b); return g >= 100 ? g.toFixed(0) + " GB" : g >= 10 ? g.toFixed(1) + " GB" : g >= 1 ? g.toFixed(2) + " GB" : (g * 1000).toFixed(0) + " MB"; };

/* standard normal CDF (Abramowitz–Stegun 7.1.26, |error| < 1.5e-7) */
function Phi(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
function tail(x) { return x > 5 ? Math.exp(-x * x / 2) / (x * Math.sqrt(2 * Math.PI)) : 1 - Phi(x); } /* upper tail, accurate far out */

/* ================= critical batch size (McCandlish model) ================= */
const Cb = (function () {
  let bn = 15000, setPre = null;
  const ratioTxt = (v) => v >= 100 ? v.toFixed(0) + "×" : v >= 10 ? v.toFixed(1) + "×" : v.toFixed(2) + "×";
  const sigRound = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
  function render() {
    const B = Math.pow(2, +$("#cbB").value);
    $("#cbNOut").textContent = comma(bn); $("#cbBOut").textContent = comma(B);
    const S = (b) => 1 + bn / b, E = (b) => 1 + b / bn, LR = (b) => 1 / (1 + bn / b);
    const svg = $("#svgCb"); svg.innerHTML = "";
    const x0 = 56, x1 = 600, y0 = 22, y1 = 238, lx0 = 5, lx1 = 20, ly0 = -3, ly1 = 3;
    const X = (b) => x0 + (Math.log2(b) - lx0) / (lx1 - lx0) * (x1 - x0);
    const Y = (v) => y1 - (Math.max(ly0, Math.min(ly1, Math.log10(v))) - ly0) / (ly1 - ly0) * (y1 - y0);
    const line = css("--line"), mut = css("--muted"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), ink = css("--ink");
    [0.001, 0.01, 0.1, 1, 10, 100, 1000].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": v === 1 ? 1 : 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v >= 1 ? v + "×" : String(v)); });
    for (let e = 5; e <= 20; e += 3) txt(svg, { x: X(Math.pow(2, e)), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, comma(Math.pow(2, e)));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle", class: "rs-n" }, "batch size B (log scale)");
    txt(svg, { x: 4, y: 12, class: "rs-t" }, "relative to minimum (steps, data) or maximum (learning rate)");
    const bx = X(Math.max(32, Math.min(Math.pow(2, 20), bn)));
    svgEl("line", { x1: bx, y1: y0, x2: bx, y2: y1, stroke: mut, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: bx + 4, y: y0 + 10, class: "rs-n" }, "B = B_noise");
    const curve = (f, col, dash) => { let d = ""; for (let e = lx0; e <= lx1 + 1e-9; e += 0.05) { const b = Math.pow(2, e); d += (d ? "L" : "M") + X(b).toFixed(1) + " " + Y(f(b)).toFixed(1); } svgEl("path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "none" }, svg); };
    curve(S, acc); curve(E, hot); curve(LR, good, "5 4");
    [[S, acc], [E, hot], [LR, good]].forEach(([f, col]) => svgEl("circle", { cx: X(B), cy: Y(f(B)), r: 4.5, fill: col, stroke: css("--bg"), "stroke-width": 1.5 }, svg));
    svgEl("line", { x1: X(B), y1: y0, x2: X(B), y2: y1, stroke: ink, "stroke-width": 0.6, "stroke-opacity": 0.5 }, svg);
    const labs = [["steps S/S_min", S, acc], ["data E/E_min", E, hot], ["lr: best / max", LR, good]];
    const clampB = (b) => Math.max(Math.pow(2, lx0 + 0.3), Math.min(Math.pow(2, lx1 - 0.3), b));
    const bs = clampB(bn / 6), bl = clampB(bn / 24);
    txt(svg, { x: X(bs) + 6, y: Y(S(bs)) - 6, class: "rs-n", style: "fill:" + acc }, "steps");
    txt(svg, { x: X(bl) + 6, y: Y(LR(bl)) + 16, class: "rs-n", style: "fill:" + good }, "lr");
    txt(svg, { x: x1 + 6, y: Math.max(y0 + 8, Y(E(Math.pow(2, lx1))) + 4), class: "rs-n", style: "fill:" + hot }, "data");
    $("#cbLeg").innerHTML = labs.map(([l, , col], i) => `<span class="rs-key"><i style="border-top:2px ${i === 2 ? "dashed" : "solid"} ${col}"></i>${l}</span>`).join("");
    const s2 = S(2 * B), e2 = E(2 * B);
    $("#cbRes").innerHTML = resCells([
      ["Steps needed", ratioTxt(S(B)), "times the minimum (infinite batch)"],
      ["Training data needed", ratioTxt(E(B)), "times the minimum (batch 1)"],
      ["Best learning rate", (100 * LR(B)).toFixed(0) + "%", "of its large-batch maximum"],
      ["Doubling B from here", `steps −${(100 * (1 - s2 / S(B))).toFixed(0)}%`, `data +${(100 * (e2 / E(B) - 1)).toFixed(0)}% · B/B_noise = ${(B / bn).toPrecision(2)}`]
    ]);
  }
  function setBn(v) { bn = v; $("#cbN").value = Math.round(40 * Math.log10(v)); render(); }
  function init() {
    setPre = segInit("cbPre", bn, v => setBn(v));
    $("#cbN").addEventListener("input", () => { bn = sigRound(Math.pow(10, +$("#cbN").value / 40)); setPre(null); render(); });
    $("#cbB").addEventListener("input", render);
    setBn(bn);
  }
  return { init, render };
})();

/* ================= number formats and loss scaling ================= */
const Fp = (function () {
  const SIG = 4;
  const FMT = [
    { name: "FP16", zero: -24, sub: -14, over: Math.log2(65504), maxTxt: "65,504", bits: 11, inf: true },
    { name: "BF16", zero: -133, sub: -126, over: Math.log2(3.39e38), maxTxt: "3.4·10³⁸", bits: 8, inf: true },
    { name: "E5M2", zero: -16, sub: -14, over: Math.log2(57344), maxTxt: "57,344", bits: 3, inf: true },
    { name: "E4M3", zero: -9, sub: -6, over: Math.log2(448), maxTxt: "448", bits: 4, inf: false }
  ];
  let fmt = 0;
  const pct = (p) => p < 1e-12 ? "≈ 0%" : p < 1e-4 ? (p * 100).toExponential(1) + "%" : p < 0.001 ? (100 * p).toFixed(3) + "%" : (100 * p).toFixed(1) + "%";
  function render() {
    const mu = +$("#fpMu").value, s = +$("#fpS").value, m = mu + s, F = FMT[fmt];
    $("#fpMuOut").textContent = `2^${mu} ≈ ${Math.pow(2, mu).toExponential(1)}`;
    $("#fpSOut").textContent = `2^${s} = ${Math.pow(2, s).toLocaleString("en-US")}`;
    const pZero = Phi((F.zero - m) / SIG), pSub = Phi((F.sub - m) / SIG) - pZero, pOver = tail((F.over - m) / SIG), pNorm = 1 - pZero - pSub - pOver;
    const svg = $("#svgFp"); svg.innerHTML = "";
    const lo = -50, hi = 22, x0 = 40, x1 = 664, y0 = 30, y1 = 190;
    const X = v => x0 + (v - lo) / (hi - lo) * (x1 - x0);
    const dens = v => Math.exp(-0.5 * ((v - m) / SIG) ** 2), Y = d => y1 - d * (y1 - y0);
    const regions = [
      [lo, F.zero, css("--bad"), "flushed to 0"],
      [F.zero, F.sub, css("--hot"), "subnormal"],
      [F.sub, F.over, css("--good"), "normal"],
      [F.over, hi, css("--bad"), F.inf ? "inf / NaN" : "NaN or clamped"]
    ];
    regions.forEach(([a, b, c, lab]) => {
      const A = Math.max(lo, a), B = Math.min(hi, b); if (B <= A) return;
      svgEl("rect", { x: X(A), y: y0 - 18, width: X(B) - X(A), height: y1 - y0 + 18, fill: c, "fill-opacity": 0.08 }, svg);
      let d = `M${X(A).toFixed(1)} ${y1}`;
      for (let v = A; v <= B + 1e-9; v += 0.25) d += `L${X(v).toFixed(1)} ${Y(dens(v)).toFixed(1)}`;
      d += `L${X(B).toFixed(1)} ${y1}Z`;
      svgEl("path", { d, fill: c, "fill-opacity": 0.45 }, svg);
      if (X(B) - X(A) > 56) txt(svg, { x: (X(A) + X(B)) / 2, y: y0 - 6, "text-anchor": "middle", style: "fill:" + c }, lab);
    });
    let d = ""; for (let v = lo; v <= hi; v += 0.25) d += (v === lo ? "M" : "L") + X(v).toFixed(1) + " " + Y(dens(v)).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: css("--ink"), "stroke-width": 1.4 }, svg);
    svgEl("line", { x1: x0, y1, x2: x1, y2: y1, stroke: css("--line") }, svg);
    for (let v = -50; v <= 20; v += 10) { svgEl("line", { x1: X(v), y1: y1, x2: X(v), y2: y1 + 4, stroke: css("--muted") }, svg); txt(svg, { x: X(v), y: y1 + 17, "text-anchor": "middle" }, `2^${v}`); }
    [[F.zero, "2^" + F.zero], [F.sub, "2^" + F.sub], [F.over, F.maxTxt]].forEach(([v, l]) => {
      if (v < lo || v > hi) return;
      svgEl("line", { x1: X(v), y1: y0 - 18, x2: X(v), y2: y1, stroke: css("--muted"), "stroke-dasharray": "3 3" }, svg);
      txt(svg, { x: X(v) + 3, y: y1 - 6 }, l);
    });
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 36, "text-anchor": "middle" }, "|gradient| × S (log scale)");
    if (s > 0) {
      const ya = y0 + 26;
      svgEl("line", { x1: X(mu), y1: ya, x2: X(m) - 6, y2: ya, stroke: css("--accent"), "stroke-width": 2 }, svg);
      svgEl("path", { d: `M${X(m)} ${ya}l-8 -5v10z`, fill: css("--accent") }, svg);
      txt(svg, { x: (X(mu) + X(m)) / 2, y: ya - 6, "text-anchor": "middle", style: "fill:" + css("--accent") }, `× 2^${s}`);
    }
    const N = 25.6e6, pStep = 1 - Math.exp(-N * pOver);
    $("#fpRes").innerHTML = resCells([
      ["Lost (flushed to 0)", pct(pZero), `below 2^${F.zero}`],
      ["Subnormal", pct(pSub), `2^${F.zero} to 2^${F.sub}: fewer significant bits`],
      ["Normal", pct(pNorm), `full ${F.bits}-bit precision`],
      ["Overflow", pct(pOver), `above ${F.maxTxt}`],
      fmt >= 2 ? ["One scale for all tensors?", pZero + pOver > 0.01 ? "not enough" : "works here", "FP8 training gives every tensor its own scale factor"]
        : ["Step skipped?", pStep < 0.001 ? "no" : pStep > 0.999 ? "almost surely" : (100 * pStep).toFixed(pStep < 0.01 ? 1 : 0) + "% chance", "with 25.6 M gradients (ResNet-50), one overflow skips the step"]
    ]);
  }
  function init() {
    segInit("fpF", fmt, v => { fmt = v; render(); });
    ["fpMu", "fpS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= memory and communication planner ================= */
const Mem = (function () {
  const MODELS = [
    { name: "ResNet-50", P: 25.6e6, act16: 28e6 * 2, ck: 0.2 + 1 / 8 },
    { name: "ViT-B/16", P: 86.6e6, s: 197, h: 768, a: 12, L: 12 },
    { name: "ViT-L/16", P: 304e6, s: 197, h: 1024, a: 16, L: 24 },
    { name: "ViT-g/14", P: 1.01e9, s: 257, h: 1408, a: 16, L: 40 }
  ];
  MODELS.forEach(M => {
    if (M.s) {
      const per = M.s * M.h * (34 + 5 * M.a * M.s / M.h);
      M.act16 = per * M.L;
      M.ck = (2 / (34 + 5 * M.a * M.s / M.h)) + 1 / M.L;   /* keep layer inputs + one layer recomputed at a time */
    }
  });
  const GPU = [24e9, 40e9, 80e9], BW = [12.5e9, 50e9, 300e9], OVER = 1.5e9;
  const st = { m: 0, p: 1, o: 0, z: 0, g: 2, i: 1 };
  function render() {
    const M = MODELS[st.m], N = Math.pow(2, +$("#mmN").value), b = Math.pow(2, +$("#mmB").value), k = +$("#mmA").value, ck = $("#mmC").checked;
    $("#mmNOut").textContent = N; $("#mmBOut").textContent = b; $("#mmAOut").textContent = k;
    const mixed = st.p === 1, adam = st.o === 1, mom = adam ? 2 : 1;
    const wB = (mixed ? 2 : 4) * M.P, gB = (mixed ? 2 : 4) * M.P, oB = ((mixed ? 4 : 0) + 4 * mom) * M.P;
    const z = st.z;
    const W = z >= 3 ? wB / N : wB, G = z >= 2 ? gB / N : gB, O = z >= 1 ? oB / N : oB;
    const actPer = M.act16 * (mixed ? 1 : 2) * (ck ? M.ck : 1);
    const A = actPer * b;
    const total = W + G + O + A + OVER, cap = GPU[st.g];
    const svg = $("#svgMem"); svg.innerHTML = "";
    const x0 = 20, x1 = 660, scale = Math.max(cap, total) * 1.04, X = v => x0 + v / scale * (x1 - x0);
    const parts = [["weights", W, css("--accent")], ["gradients", G, css("--good")], ["optimizer + master", O, css("--hot")], ["activations", A, css("--bad")], ["overhead", OVER, css("--muted")]];
    let acc = 0;
    parts.forEach(([, v, c]) => { if (v > 0) svgEl("rect", { x: X(acc), y: 30, width: Math.max(0.5, X(acc + v) - X(acc)), height: 34, fill: c, "fill-opacity": 0.8 }, svg); acc += v; });
    svgEl("line", { x1: X(cap), y1: 18, x2: X(cap), y2: 76, stroke: css("--ink"), "stroke-width": 2, "stroke-dasharray": "5 3" }, svg);
    const capRight = X(cap) > x1 - 120;
    txt(svg, { x: X(cap) + (capRight ? -5 : 5), y: 16, "text-anchor": capRight ? "end" : "start", class: "ks-t" }, `GPU memory ${GB(cap)} GB`);
    txt(svg, { x: x0, y: 16, class: "ks-t" }, `Per GPU: ${fmtGB(total)}`);
    parts.forEach(([lab, v, c], i) => {
      const lx = x0 + (i % 3) * 215, ly = 98 + Math.floor(i / 3) * 22;
      svgEl("rect", { x: lx, y: ly - 10, width: 12, height: 12, rx: 2, fill: c, "fill-opacity": 0.8 }, svg);
      txt(svg, { x: lx + 18, y: ly }, `${lab} ${fmtGB(v)}`);
    });
    const Bg = b * k * N;
    const gradBytes = (mixed ? 2 : 4) * M.P;
    const vol = N === 1 ? 0 : z >= 3 ? (2 * k + 1) * (N - 1) / N * wB : 2 * (N - 1) / N * gradBytes;
    const tComm = vol / BW[st.i];
    const fits = total <= cap;
    let advice;
    if (!fits) {
      if (A > W + G + O) advice = ck ? "activations dominate: lower the micro-batch and accumulate" : "activations dominate: turn on checkpointing or lower the micro-batch";
      else advice = z < 3 ? "model states dominate: shard them (ZeRO/FSDP) or use more GPUs" : "model states dominate even sharded: more GPUs or tensor/pipeline parallelism";
    } else advice = `${fmtGB(cap - total)} free`;
    const lrTxt = adam ? `from a recipe tuned at B = 1,024: linear ×${(Bg / 1024).toFixed(2)}, square root ×${Math.sqrt(Bg / 1024).toFixed(2)}, then sweep` : `η = 0.1 × B/256 = ${(0.1 * Bg / 256).toFixed(Bg >= 2560 ? 1 : 3)}`;
    $("#mmRes").innerHTML = resCells([
      ["Memory per GPU", fmtGB(total), fits ? `fits in ${GB(cap)} GB · ${advice}` : `does not fit in ${GB(cap)} GB · ${advice}`],
      ["Model states", fmtGB(W + G + O), `${((wB + gB + oB) / M.P).toFixed(0)} bytes/parameter${z ? `, sharded over ${N} GPUs` : ""}`],
      ["Activations", fmtGB(A), `${fmtGB(actPer)} per image${ck ? " with checkpointing (≈ +33% compute)" : ""}`],
      ["Global batch", comma(Bg), `${b} × ${k} accumulation × ${N} GPU${N > 1 ? "s" : ""}`],
      [adam ? "AdamW learning rate" : "SGD learning rate", adam ? "rescale" : (0.1 * Bg / 256).toPrecision(3), lrTxt + (!adam && Bg > 8192 ? " · above ~8K the linear rule broke down for ResNet-50" : " · warm up over the first epochs")],
      ["Communication per step", N === 1 ? "none" : fmtGB(vol), N === 1 ? "single GPU" : `≈ ${(tComm * 1000).toFixed(tComm < 0.01 ? 1 : 0)} ms at ${BW[st.i] / 1e9} GB/s${z >= 3 ? " (weight all-gathers every micro-batch + reduce-scatter)" : " (ring all-reduce, once per step)"}`]
    ]);
  }
  function init() {
    segInit("mmM", st.m, v => { st.m = v; render(); });
    segInit("mmP", st.p, v => { st.p = v; render(); });
    segInit("mmO", st.o, v => { st.o = v; render(); });
    segInit("mmZ", st.z, v => { st.z = v; render(); });
    segInit("mmG", st.g, v => { st.g = v; render(); });
    segInit("mmI", st.i, v => { st.i = v; render(); });
    ["mmN", "mmB", "mmA"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mmC").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= input pipeline throughput ================= */
const Ip = (function () {
  const IMG = [{ n: "500×375", ms: 2.5 }, { n: "1000×750", ms: 6.4 }, { n: "2000×1500", ms: 26 }, { n: "4000×3000", ms: 100 }];
  const GPUS = [{ n: "V100 mixed", r: 1200 }, { n: "A100 TF32", r: 938 }, { n: "A100 mixed", r: 2470 }];
  const st = { img: 0, gpu: 2 };
  function render() {
    const cores = +$("#ipC").value, nG = +$("#ipN").value, extra = +$("#ipX").value;
    $("#ipCOut").textContent = cores; $("#ipNOut").textContent = nG; $("#ipXOut").textContent = extra + " ms";
    const ms = IMG[st.img].ms + extra, perCore = 1000 / ms, demand = nG * GPUS[st.gpu].r;
    const supply = cores * perCore, got = Math.min(supply, demand), need = demand / perCore;
    const svg = $("#svgIp"); svg.innerHTML = "";
    const x0 = 64, x1 = 600, y0 = 26, y1 = 226, cMax = 128, yMax = demand * 1.6;
    const X = (c) => x0 + c / cMax * (x1 - x0), Y = (v) => y1 - Math.min(v, yMax) / yMax * (y1 - y0);
    const line = css("--line"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), mut = css("--muted");
    const step = yMax > 40000 ? 10000 : yMax > 16000 ? 5000 : yMax > 6000 ? 2000 : yMax > 2500 ? 1000 : 500;
    for (let v = 0; v <= yMax; v += step) { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, comma(v)); }
    [0, 16, 32, 48, 64, 80, 96, 112, 128].forEach(c => txt(svg, { x: X(c), y: y1 + 15, "text-anchor": "middle", class: "rs-n" }, c));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle", class: "rs-n" }, "CPU cores for data loading");
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "images per second");
    svgEl("line", { x1: X(0), y1: Y(0), x2: X(cMax), y2: Y(cMax * perCore), stroke: hot, "stroke-width": 2 }, svg);
    if (cMax * perCore > yMax) { /* line clipped by Y(): redraw only the visible part */ svg.lastChild.setAttribute("x2", X(Math.min(cMax, yMax / perCore))); svg.lastChild.setAttribute("y2", Y(Math.min(yMax, cMax * perCore))); }
    svgEl("line", { x1: X(0), y1: Y(demand), x2: X(cMax), y2: Y(demand), stroke: acc, "stroke-width": 2, "stroke-dasharray": "6 4" }, svg);
    let d = ""; for (let c = 0; c <= cMax; c += 0.5) d += (d ? "L" : "M") + X(c).toFixed(1) + " " + Y(Math.min(c * perCore, demand)).toFixed(1);
    svgEl("path", { d, fill: "none", stroke: good, "stroke-width": 4, "stroke-opacity": 0.45 }, svg);
    if (need <= cMax) { svgEl("line", { x1: X(need), y1: Y(demand), x2: X(need), y2: y1, stroke: mut, "stroke-dasharray": "3 3" }, svg); txt(svg, { x: X(need) + 4, y: y1 - 6, class: "rs-n" }, `${need.toFixed(0)} cores`); }
    svgEl("circle", { cx: X(cores), cy: Y(got), r: 5, fill: good, stroke: css("--bg"), "stroke-width": 1.5 }, svg);
    $("#ipLeg").innerHTML = [["CPU supply", hot, "solid"], ["GPU demand", acc, "dashed"], ["achieved", good, "solid"]].map(([l, c, s]) => `<span class="rs-key"><i style="border-top:2px ${s} ${c}"></i>${l}</span>`).join("");
    $("#ipRes").innerHTML = resCells([
      ["CPU cost per image", ms.toFixed(1) + " ms", `${perCore.toFixed(0)} images/s per core`],
      ["GPUs could train", comma(demand) + " img/s", `${nG} × ${comma(GPUS[st.gpu].r)} (${GPUS[st.gpu].n})`],
      ["CPUs deliver", comma(supply) + " img/s", `${cores} cores`],
      ["GPU busy", (100 * got / demand).toFixed(0) + "%", supply >= demand ? "input pipeline keeps up" : "GPUs wait for data the rest of the time"],
      ["Cores needed", need.toFixed(1), need > 128 ? "more than this server has: shrink, cache or decode on GPU" : `${(need / nG).toFixed(1)} per GPU`]
    ]);
  }
  function init() {
    segInit("ipImg", st.img, v => { st.img = v; render(); });
    segInit("ipGpu", st.gpu, v => { st.gpu = v; render(); });
    ["ipC", "ipN", "ipX"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Linear scaling rule", "Batch × k → learning rate × k, with gradual warmup. Goyal: η = 0.1 · B/256 for ResNet-50 SGD. Batch 8,192: 23.74% vs 23.60% top-1 error; 1 hour on 256 P100s instead of 29 on 8."],
  ["Warmup ablation (8K)", "No warmup 24.84%; constant low rate then jump 25.88%; gradual over 5 epochs 23.74%. √k scaling 26.22%; no scaling 41.67%."],
  ["Goyal pitfalls", "Normalize loss by global batch kn; loss scaling ≠ rate scaling with weight decay; momentum correction η_{t+1}/η_t; one global shuffle; BN per GPU (32); zero-γ last BN."],
  ["Noise scale", "B_noise = tr(Σ)/|G|²: batch where gradient noise equals the signal. Best lr = lr_max/(1 + B_noise/B): linear for small B, flat for large B."],
  ["Steps vs data", "S = S_min(1 + B_noise/B), E = E_min(1 + B/B_noise); (S/S_min − 1)(E/E_min − 1) = 1. At B_crit both are 2×. ImageNet B_crit ≈ 1K at start, ≈ 15K averaged."],
  ["LARS", "Local lr = η_trust ‖w‖/(‖∇w‖ + β‖w‖), η_trust = 0.001: each layer moves the same fraction of its norm. AlexNet ratios 5.76 (conv1) vs 1,345 (fc6). ResNet-50 at 32K: 72.3% vs 73.0%."],
  ["LAMB", "Trust ratio on the Adam update r + λx. BERT in 76 min on 1,024 TPU v3 chips; LARS failed on BERT at 32K. ResNet-50 16K: 76.66%."],
  ["Generalization gap", "Keskar: large batches → sharp minima (fixed epochs). Hoffer: it is too few steps; √ rate + ghost BN (128) + train longer closes it. Shallue: no degradation once tuned."],
  ["FP16 recipe", "Range 2⁻²⁴ … 65,504, 10 mantissa bits. FP32 master weights (updates < 2⁻¹¹·w vanish), loss scaling, FP32 accumulation and reductions. GradScaler: start 2¹⁶, halve + skip on inf, double after 2,000."],
  ["BF16 and FP8", "BF16: FP32's range, 7 mantissa bits, no loss scaling. FP8: E4M3 (max 448) for weights/activations, E5M2 (max 57,344) for gradients, per-tensor scales."],
  ["Memory", "Mixed-precision Adam: 16 bytes/param. ZeRO-1: 4Ψ + 12Ψ/N; ZeRO-2: 2Ψ + 14Ψ/N; ZeRO-3: 16Ψ/N (1.5× comm). Checkpointing: √L memory, ≈ +33% compute."],
  ["Ring all-reduce", "Reduce-scatter + all-gather: 2(N − 1)/N · S bytes per GPU, nearly constant in N. ResNet-50 FP16, 8 GPUs: 89 MB per step."],
  ["Input pipeline", "Decode ≈ 6 ms per megapixel per core; full ImageNet-size pipeline ≈ 2.5 ms. 8 A100s at 2,470 img/s need ≈ 49 cores. GPU-Util = time any kernel ran, not how busy."],
  ["Determinism", "Seeds + worker seeding + cudnn.benchmark=False + use_deterministic_algorithms(True) + CUBLAS_WORKSPACE_CONFIG. Any single noise source: ≈ 0.2–0.26 pt std (ResNet-14, CIFAR-10)."]
];

/* ================= questions ================= */
const QS = [
  { id: "lin", type: "numeric", diff: 1,
    stem: "<p>A ResNet-50 recipe uses learning rate 0.1 for batch 256 (SGD). You train on 64 GPUs with 32 images each. What learning rate does the linear scaling rule give?</p>",
    answer: 0.8, tol: 0.001, unit: "",
    mistakes: { 0.1: "That ignores the larger batch: the global batch is 64 × 32 = 2,048, 8 times larger.", 0.283: "That is the square-root rule (0.1 × √8). Goyal et al. used linear scaling for SGD.", 6.4: "That multiplies by the number of GPUs. Scale by the global batch over the reference batch: 2,048/256 = 8." },
    explain: "<p>Global batch 2,048 = 8 × 256, so η = 0.1 × 8 = 0.8, reached after a gradual warmup.</p>" },
  { id: "warm", type: "single", diff: 1,
    stem: "<p>Goyal et al. compared three starts for batch 8,192: no warmup (24.84% error), 5 epochs at a constant low rate followed by a jump to 3.2 (25.88%), and a gradual ramp to 3.2 (23.74%). What explains this?</p>",
    options: [
      ["Warmup lets BatchNorm statistics settle before the real training.", "BN running statistics settle in a few hundred steps at any rate; that was not the issue."],
      ["The linear rule assumes the gradient changes little over the steps it replaces. Early on it changes fast, so the full rate overshoots; a sudden jump does the same later. A gradual ramp lets the weights reach regions that tolerate the large rate.", "Correct. The constant warmup's jump caused an error spike that training never recovered from."],
      ["Large batches have more gradient noise at the start.", "Large batches have less noise, not more."],
      ["Warmup is only needed for Adam.", "Goyal et al. used SGD with momentum."]
    ], correct: [1],
    explain: "<p>The ramp went from 0.1 to 3.2 over about 780 steps, raising the rate by about 0.004 per step.</p>" },
  { id: "goyal", type: "multi", diff: 3,
    stem: "<p>Which statements match the implementation details of Goyal et al. (2017)? Select all that apply.</p>",
    options: [
      ["Scaling the cross-entropy loss is not equivalent to scaling the learning rate when weight decay is part of the loss.", "Correct: scaling the loss changes the balance with the decay term."],
      ["Each worker's loss should be normalized by the global batch kn, not by its own n.", "Correct: the all-reduce sums the workers' gradients."],
      ["BatchNorm statistics were computed over the full 8,192-image batch.", "No: each worker used its own 32 images, keeping the BN batch of the baseline."],
      ["If the momentum buffer stores the rate inside it, changing the rate requires rescaling the buffer (momentum correction).", "Correct, by η_{t+1}/η_t."],
      ["Each worker should shuffle its own fixed shard of the data.", "No: one shuffle of the whole dataset per epoch, divided among workers."]
    ], correct: [0, 1, 3],
    explain: "<p>These details are why naive large-batch implementations often fail to reproduce the result.</p>" },
  { id: "bcrit", type: "numeric", diff: 2,
    stem: "<p>In the model of McCandlish et al., a task has noise scale B<sub>noise</sub> = 4,000. You train with batch 16,000. How many times the minimum number of training examples E<sub>min</sub> do you need?</p>",
    answer: 5, tol: 0.01, unit: "× E_min",
    mistakes: { 4: "You used B/B_noise alone. The formula is E/E_min = 1 + B/B_noise.", 1.25: "That is the number of steps relative to S_min, 1 + B_noise/B.", 2: "Both are doubled only at B = B_noise." },
    explain: "<p>E/E<sub>min</sub> = 1 + 16,000/4,000 = 5. Steps are 1 + 4,000/16,000 = 1.25 times their minimum: you pay 5 times the data to get within 25% of the fewest possible steps.</p>" },
  { id: "lars", type: "numeric", diff: 1,
    stem: "<p>A layer has weight norm 6.4 and gradient norm 0.005. With LARS's trust coefficient 0.001 and no weight decay, what is its local learning rate (before the global schedule is applied)?</p>",
    answer: 1.28, tol: 0.005, unit: "",
    mistakes: { 1280: "Multiply the ratio by the trust coefficient 0.001.", 0.00078: "That is the inverse ratio: LARS uses ‖w‖/‖∇w‖, not ‖∇w‖/‖w‖.", 0.0064: "Divide by the gradient norm: 0.001 × 6.4 / 0.005." },
    explain: "<p>0.001 × 6.4 / 0.005 = 1.28. For AlexNet's first convolution (0.098 and 0.017) it is 0.0058: about 220 times smaller, which no single global rate could serve.</p>" },
  { id: "gap", type: "multi", diff: 3,
    stem: "<p>Which statements about the large-batch generalization gap are supported by the evidence? Select all that apply.</p>",
    options: [
      ["Keskar et al. compared batches of 256 and 10% of the data at the same number of epochs, so the large batches took far fewer steps.", "True, and that is the main criticism of the comparison."],
      ["Hoffer et al. closed the gap by matching the number of steps, together with a scaled rate and ghost BatchNorm.", "True: ResNet-44 on CIFAR-10 went from 86.10% to 93.07%, above the small-batch 92.83%."],
      ["Shallue et al. found that large batches always generalize worse, even with tuned hyperparameters.", "False: they found no evidence of degradation once tuned, though extra regularization can matter."],
      ["Sharpness measures can be changed by rescaling ReLU layers without changing the function, so sharpness alone cannot explain generalization.", "True: the argument of Dinh et al. (2017)."],
      ["The gap disappears at any batch size if the learning rate is scaled linearly.", "False: beyond the critical batch size and the stability limit, scaling the rate stops working."]
    ], correct: [0, 1, 3],
    explain: "<p>The practical reading: fewer updates and untuned rates caused most of the early gap. Large batches remove SGD noise, so some extra regularization may be needed.</p>" },
  { id: "under", type: "single", diff: 2,
    stem: "<p>An activation gradient has magnitude 1 × 10⁻⁸. What happens to it in FP16, and what does a loss scale of 1,024 do?</p>",
    options: [
      ["It is stored exactly; loss scaling is unnecessary.", "It is below FP16's smallest subnormal, 2⁻²⁴ ≈ 6 × 10⁻⁸."],
      ["It becomes zero. Scaled by 1,024 it is about 1 × 10⁻⁵, a representable subnormal; the weight gradients are divided by 1,024 again in FP32 before the update.", "Correct."],
      ["It overflows to infinity.", "Small values underflow; they do not overflow."],
      ["Loss scaling changes the optimum, so the gradient becomes biased.", "Scaling and unscaling by the same power of two is exact wherever nothing under- or overflowed."]
    ], correct: [1],
    explain: "<p>1.02 × 10⁻⁵ is below 2⁻¹⁴ ≈ 6.1 × 10⁻⁵, so it is subnormal with reduced precision. A scale of 65,536 would make it a normal number.</p>" },
  { id: "mem16", type: "numeric", diff: 1,
    stem: "<p>A 1-billion-parameter model is trained with mixed precision and Adam on one GPU. How many GB do weights, gradients and optimizer states take, before activations? (1 GB = 10⁹ bytes.)</p>",
    answer: 16, tol: 0.1, unit: "GB",
    mistakes: { 2: "That is only the 16-bit weights.", 4: "That is the FP32 weights alone, or 16-bit weights plus gradients.", 12: "That is only the FP32 master copy and the two moments; add 2 + 2 bytes for 16-bit weights and gradients.", 8: "Adam keeps two FP32 moments plus an FP32 master copy, plus 16-bit weights and gradients: 16 bytes." },
    explain: "<p>2 + 2 + 4 + 4 + 4 = 16 bytes per parameter → 16 GB. ZeRO-3 over 8 GPUs brings it to 2 GB each.</p>" },
  { id: "ring", type: "numeric", diff: 2,
    stem: "<p>8 GPUs all-reduce a 100 MB gradient with a ring all-reduce. How many MB does each GPU send per step?</p>",
    answer: 175, tol: 0.5, unit: "MB",
    mistakes: { 200: "That is the limit 2S for many GPUs. With N = 8 the factor is 2 · 7/8 = 1.75.", 700: "That is the naive scheme, sending the full gradient to each of the 7 others.", 87.5: "That is only one half (the reduce-scatter). The all-gather sends as much again.", 100: "Reduce-scatter and all-gather each send (N − 1)/N · S: twice 87.5 MB." },
    explain: "<p>2(N − 1)/N · S = 2 × 7/8 × 100 = 175 MB, almost independent of N.</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>Training with FP16 autocast barely makes progress: the loss falls far more slowly than in FP32. What is the bug?</p><pre><code>scaler = torch.amp.GradScaler(\"cuda\")\nfor x, y in loader:\n    optimizer.zero_grad()\n    with torch.autocast(\"cuda\", dtype=torch.float16):\n        loss = criterion(model(x), y)\n    scaler.scale(loss).backward()\n    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)\n    scaler.step(optimizer)\n    scaler.update()</code></pre>",
    options: [
      ["The loss should be computed outside autocast.", "Autocast already runs the loss in FP32 where needed."],
      ["The gradients are clipped while still multiplied by the loss scale (about 65,536), so their norm is always cut to 1, and then divided by the scale: the effective gradient norm is about 1/65,536. Call <code>scaler.unscale_(optimizer)</code> before clipping.", "Correct."],
      ["<code>zero_grad</code> must come after <code>backward</code>.", "It is correctly called before the backward pass."],
      ["GradScaler cannot be combined with gradient clipping.", "It can, after <code>unscale_</code>."]
    ], correct: [1],
    explain: "<p>After <code>unscale_</code>, <code>scaler.step</code> does not unscale again, and it still skips steps whose gradients contain inf or NaN.</p>" },
  { id: "cores", type: "numeric", diff: 2,
    stem: "<p>Eight GPUs can each train at 2,470 images per second. Decoding and augmenting one image costs 2.5 ms of one CPU core. How many CPU cores must work on data loading to keep all GPUs busy? (Assume perfect scaling.)</p>",
    answer: 49.4, tol: 1, unit: "cores",
    mistakes: { 6.2: "That is enough for one GPU: 2,470 × 0.0025. There are eight.", 400: "One core handles 1,000/2.5 = 400 images per second; you need 19,760 per second in total.", 8: "One core per GPU handles only 400 images per second." },
    explain: "<p>Demand: 8 × 2,470 = 19,760 images per second. Each core: 400 images per second. 19,760 / 400 ≈ 49 cores, before Python overhead and heavier augmentation.</p>" },
  { id: "accum", type: "single", diff: 2,
    stem: "<p>A detector trains with 2 images per GPU on 8 GPUs and 4 accumulation steps (effective batch 64). Compared with a true batch of 64, what differs?</p>",
    options: [
      ["Nothing: accumulation is exactly equivalent.", "Only for losses that are averages over independent samples."],
      ["BatchNorm still normalizes with the statistics of 2 images per GPU, which are very noisy; use synchronized BN, GroupNorm or frozen BN.", "Correct. In MegDet, BN over 2 images gave 31.0 mmAP against 37.0 over 16."],
      ["The gradients are 4 times larger.", "Each micro-batch loss is divided by 4 (or the sum is averaged)."],
      ["The learning rate must be divided by 4.", "The effective batch is 64; scale the rate for 64."]
    ], correct: [1],
    explain: "<p>Accumulation reproduces the averaged gradient, not computations that couple samples inside a batch, such as BN statistics or in-batch negatives.</p>" },
  { id: "determ", type: "single", diff: 3,
    stem: "<p>You fix every seed, but two runs of the same code on the same GPU differ in the sixth digit of the loss after the first step, and by 0.3 points of accuracy at the end. What is the most likely explanation?</p>",
    options: [
      ["A bug: with fixed seeds, GPU training is always bit-for-bit reproducible.", "Not by default: some kernels add in a non-deterministic order, and cuDNN may choose different algorithms."],
      ["Non-deterministic kernels (atomic additions in a varying order, algorithm selection with cudnn.benchmark) change the last bits; training is chaotic, so the runs drift apart to about the usual seed-to-seed spread.", "Correct. Summers and Dinneen found that cuDNN's non-determinism alone gave about the same accuracy spread as changing the seed."],
      ["The data loader's workers were not seeded.", "That would change the data from the first batch, but the first-step difference is in the sixth digit, typical of rounding order."],
      ["The GPU is faulty.", "Unlikely; this is expected behaviour without deterministic settings."]
    ], correct: [1],
    explain: "<p>Set <code>cudnn.benchmark = False</code> and <code>torch.use_deterministic_algorithms(True)</code> (plus <code>CUBLAS_WORKSPACE_CONFIG</code>) when you need identical runs, at some speed cost (about 15% in Summers and Dinneen's measurement). For reporting, run several seeds instead.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["DistBelief: asynchronous training with parameter servers", "Activation checkpointing (sublinear memory)", "ImageNet in 1 hour: linear scaling and warmup", "Gradient noise scale and the critical batch size", "LAMB: BERT in 76 minutes"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>2012 → 2016 → June 2017 → December 2018 → April 2019.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "plan", code: "S", label: "System design", diff: 3,
    prompt: "You must pretrain a ViT-L/16 on 100 million images using 64 GPUs (8 servers of 8, 80 GB each). Walk through how you would set up training: parallelism, precision, batch size and learning rate, memory, input pipeline and monitoring.",
    model: `<p><b>Memory and parallelism.</b> ViT-L has about 304 M parameters: 16 bytes each with mixed-precision AdamW is about 4.9 GB, which fits on every GPU, so DDP is enough; ZeRO-2/FSDP is an easy saving if memory gets tight. Activations at 224 px are about 0.24 GB per image in 16 bits, so 64 images per GPU take about 15 GB; checkpointing only if resolution or token count grows.</p>
<p><b>Precision.</b> BF16 autocast (no loss scaling), FP32 master weights and reductions, fused AdamW. FP16 with dynamic loss scaling only if the hardware lacks BF16.</p>
<p><b>Batch and learning rate.</b> Global batch around 4,096 (64 GPUs × 64). Tune the rate on a smaller run, scale it (square root or linear, then a short sweep), linear warmup of several thousand steps, cosine decay, weight decay about 0.05 excluding norms and biases, gradient clipping. Measure the gradient noise scale from per-GPU and global gradient norms: if 4,096 is far above it, a smaller batch on fewer GPUs is cheaper. If curves at large batch diverge, try LAMB.</p>
<p><b>Communication.</b> About 0.6 GB of BF16 gradients per step, all-reduced in buckets overlapped with the backward pass; NVLink inside a server, InfiniBand between servers. Check scaling efficiency from 8 to 64 GPUs.</p>
<p><b>Input pipeline.</b> 64 GPUs at roughly 1,000 to 2,000 images per second each need tens of thousands of decoded images per second: store resized images in large shards (tar or record files), stream from object storage, decode on the GPU (DALI) or use enough CPU workers, and log data-wait time per step. A synthetic-data run gives the ceiling.</p>
<p><b>Reliability.</b> Frequent sharded checkpoints, automatic restart on node failure, resumable data order.</p>
<p><b>Monitoring.</b> Loss, gradient norm, learning rate, update-to-weight ratio, throughput per GPU, data-wait time, and a linear-probe or validation metric every N steps; a small-scale reference run to compare curves.</p>`,
    must: ["Memory estimate (model states and activations)", "Precision choice with reasons", "Batch size and learning-rate scaling with warmup"],
    nice: ["Communication and overlap", "Input pipeline sized against GPU throughput"],
    senior: ["Noise-scale or small-scale validation before launch", "Fault tolerance and monitoring"],
    flags: ["Uses tensor or pipeline parallelism for a 300 M model without reason", "Keeps the learning rate unchanged when the batch grows 64 times", "Ignores data loading"],
    follow: ["What changes if you train at 518 px?", "How would you detect that the input pipeline is the bottleneck?", "One server is 20% slower: what happens to synchronous training, and what do you do?"] },
  { id: "nan", code: "D", label: "Debug scenario", diff: 2,
    prompt: "FP16 mixed-precision training of a segmentation model runs fine for a few thousand steps, then the loss becomes NaN. How do you debug it?",
    model: `<ul>
<li><b>Read the scaler.</b> Log the loss scale and skipped steps. Dynamic scaling skips steps with inf gradients; a scale collapsing towards 1 signals persistent overflow. If the loss itself is NaN in the forward pass, scaling cannot help.</li>
<li><b>Find where it starts.</b> Hooks that check activations and gradients for inf/NaN per layer (or anomaly detection on a short replay); find the first layer that produces them.</li>
<li><b>Typical FP16 culprits.</b> Activations above 65,504 (large logits, unnormalized sums), exp or log of extreme values in a custom loss computed in FP16, division by small numbers (Dice denominator, a normalization epsilon too small for FP16), softmax not in FP32. Fix: run those operations in FP32, raise epsilons, clamp logits.</li>
<li><b>Optimization problems that FP16 exposes.</b> Rate too high after warmup, missing gradient clipping, clipping before unscaling, exploding weight norms on layers without weight decay.</li>
<li><b>Data.</b> A corrupt image or label, or an all-ignore mask giving 0/0 in a mean loss.</li>
<li><b>Separate causes.</b> Resume from the last good checkpoint in BF16 or FP32. If it trains, the problem is range; if not, it is optimization or data.</li>
</ul>`,
    must: ["Check the loss scaler and skipped steps", "Localize the first inf/NaN layer", "Move FP16-sensitive operations to FP32"],
    nice: ["Data corruption and 0/0 losses", "Learning rate and clipping checks"],
    senior: ["BF16/FP32 replay from a checkpoint to separate causes", "Clipping-before-unscale bug"],
    flags: ["Lowers the learning rate without diagnosing", "Turns off mixed precision for good without finding the cause"],
    follow: ["How does dynamic loss scaling choose the scale?", "Why is softmax kept in FP32?", "How would you write a Dice loss that is safe in FP16?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the linear scaling rule for SGD, explain when it fails, and connect it to the gradient noise scale.",
    model: `<p>k SGD steps with batch n and rate \\(\\eta\\):</p>
<p>\\[ w_{t+k} = w_t - \\eta\\,\\frac1n \\sum_{j \\lt k} \\sum_{x \\in B_j} \\nabla \\ell(x, w_{t+j}). \\]</p>
<p>One step with the union of the batches (size kn) and rate \\(\\hat\\eta\\):</p>
<p>\\[ \\hat w_{t+1} = w_t - \\hat\\eta\\,\\frac{1}{kn} \\sum_{j} \\sum_{x \\in B_j} \\nabla \\ell(x, w_t). \\]</p>
<p>If \\(\\nabla \\ell(x, w_{t+j}) \\approx \\nabla \\ell(x, w_t)\\), they match for \\(\\hat\\eta = k\\eta\\).</p>
<p><b>Noise scale.</b> On a local quadratic, a step \\(\\varepsilon\\) along a batch gradient lowers the expected loss by \\(\\varepsilon\\lvert G\\rvert^2 - \\tfrac12\\varepsilon^2(G^\\top HG + \\operatorname{tr}(H\\Sigma)/B)\\). The best step is \\(\\varepsilon_{\\max}/(1 + B_{\\text{noise}}/B)\\): linear in B while \\(B \\ll B_{\\text{noise}}\\) (the linear rule), saturating above it. Steps needed: \\(S_{\\min}(1 + B_{\\text{noise}}/B)\\); examples: \\(E_{\\min}(1 + B/B_{\\text{noise}})\\).</p>
<p><b>Failures.</b></p>
<ul>
<li><b>Early training:</b> gradients change fast, so the approximation fails and the large rate overshoots: gradual warmup.</li>
<li><b>Stability:</b> \\(\\hat\\eta\\) must stay below about \\(2/\\lambda_{\\max}\\) whatever the batch.</li>
<li><b>Above the noise scale:</b> no noise left to average away, so larger batches barely cut steps (ResNet-50 degraded beyond about 8K in Goyal's setup).</li>
<li><b>Layers differ:</b> \\(\\lVert w\\rVert/\\lVert\\nabla w\\rVert\\) varies by more than 200× across AlexNet's layers: LARS/LAMB.</li>
<li><b>Adaptive optimizers:</b> Adam rescales gradients, so square-root scaling is often a better start; no rule held universally in Shallue et al.</li>
</ul>`,
    must: ["k small steps against one large step", "The assumption that gradients barely change", "Failure early (warmup) and at large batch"],
    nice: ["Noise-scale derivation of the optimal rate", "Curvature stability bound"],
    senior: ["Steps–data trade-off and the critical batch size", "LARS/LAMB and the Adam caveat"],
    flags: ["States the rule without justification", "Claims it holds for any batch size"],
    follow: ["Why might Adam prefer square-root scaling?", "How would you choose the warmup length?", "How do you estimate the noise scale during training?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare data parallelism, ZeRO/FSDP, tensor parallelism, pipeline parallelism, gradient accumulation and activation checkpointing. What problem does each solve, and what does it cost?",
    model: `<ul>
<li><b>Data parallelism (DDP):</b> replicate the model, split the batch; solves throughput. Cost: one all-reduce per step, \\(2(N-1)/N \\cdot S\\) bytes per GPU, overlapped with the backward pass; full model states on every GPU; a larger global batch that needs rate scaling.</li>
<li><b>ZeRO/FSDP:</b> shard optimizer states, then gradients, then weights across the data-parallel GPUs; solves model-state memory. Cost: none extra for stages 1–2 (reduce-scatter + all-gather = all-reduce); stage 3 about 1.5× the traffic, sensitivity to latency with many small layers, more complex checkpoints.</li>
<li><b>Tensor parallelism:</b> split each layer's matrices; solves layers too big for one GPU and cuts activation memory per GPU. Cost: communication inside every layer, so it needs fast links within a server, typically up to 8-way.</li>
<li><b>Pipeline parallelism:</b> consecutive layers on different GPUs, micro-batches streamed through; solves very deep models across servers with modest bandwidth. Cost: idle "bubble" \\((K-1)/(M+K-1)\\), stored activations per micro-batch, balancing stages.</li>
<li><b>Gradient accumulation:</b> a larger effective batch without more memory; solves batch-size targets on few GPUs. Cost: k times more time per step; not equivalent for BatchNorm statistics or in-batch negatives.</li>
<li><b>Activation checkpointing:</b> recompute activations in the backward pass; solves activation memory (high resolution, long sequences, 3D). Cost: about 33% more compute.</li>
</ul>
<p><b>Typical vision practice:</b> DDP plus mixed precision for CNNs and ViT-B/L; checkpointing for high resolution; FSDP for billion-parameter backbones; tensor and pipeline parallelism mainly for the largest multimodal models.</p>`,
    must: ["The problem each solves", "The main cost of each", "Accumulation caveat (BN or negatives)"],
    nice: ["Communication patterns (all-reduce, gather, activations)", "Pipeline bubble formula"],
    senior: ["A combination strategy by model size", "Interconnect constraints within and between servers"],
    flags: ["Says ZeRO changes the math of training", "Says accumulation is always equivalent to a big batch"],
    follow: ["How does FSDP overlap communication with computation?", "How big is the bubble with 4 stages and 16 micro-batches?", "When would you choose tensor over pipeline parallelism?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Keskar et al. (2017) report that large batches converge to sharp minima and generalize worse. Goyal et al. (2017) train ResNet-50 at batch 8,192 with no loss of accuracy, and Shallue et al. (2018) find no evidence that tuned large batches generalize worse. Reconcile these results.",
    model: `<p><b>What each measured.</b> Keskar: batch 256 against 10% of the training set, Adam, the same number of epochs, small networks; similar training accuracy, worse test accuracy (for example 80.04% against 77.26% on a CIFAR-10 network), with sharper minima by their measure. Goyal: ResNet-50 on ImageNet, SGD with linearly scaled rate and gradual warmup, BN per GPU at 32 images: 23.74% against 23.60% error at batch 8,192, worse beyond (24.79% at 16K). Shallue: about 450 workloads, hyperparameters re-tuned at every batch size, measuring steps to a target out-of-sample error.</p>
<p><b>Reconciling.</b></p>
<ul>
<li><b>Steps, not batch.</b> At fixed epochs, a large batch takes far fewer updates. Hoffer et al. matched the steps (with a square-root rate and ghost BN) and closed the gap entirely, so much of Keskar's gap was undertraining.</li>
<li><b>Tuning.</b> A rate tuned for batch 256 is wrong for batch 8,192; Goyal's ablation shows 41.67% error without scaling, 26.22% with square-root scaling, 23.74% with linear.</li>
<li><b>Regime.</b> Goyal's 8K is below ImageNet's average critical batch (about 15K in McCandlish et al.), where scaling is efficient; Keskar's "10% of the data" is in the regime where extra samples barely help, so at fixed epochs the run simply makes too little progress.</li>
<li><b>Sharpness as a cause is weak:</b> it can be changed by rescaling ReLU layers without changing the function (Dinh et al., 2017).</li>
<li><b>The residual truth:</b> large batches remove SGD noise, an implicit regularizer, so they can need extra regularization; Shallue noted this too.</li>
</ul>
<p><b>How to settle it for your problem:</b> fix a target validation metric, tune the rate and warmup at each batch size, give each run enough steps, keep the BN group fixed, run several seeds, and plot steps-to-target against batch size.</p>`,
    must: ["States the setups of at least two papers", "Fewer updates at fixed epochs as the main confound", "Hyperparameters must be re-tuned per batch size"],
    nice: ["Hoffer's three fixes with numbers", "Critical batch size as the regime boundary"],
    senior: ["Critique of sharpness measures (reparametrization)", "Proposes a controlled steps-to-target experiment"],
    flags: ["Says large batches always generalize worse", "Says linear scaling works at any batch"],
    follow: ["What is ghost BatchNorm and why does it help?", "What would you add if a large batch overfits?", "How does SAM relate to this debate?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l07",
  setup() {
    Cb.init(); Fp.init(); Mem.init(); Ip.init();
    Course.onTheme(() => { Cb.render(); Fp.render(); Mem.render(); Ip.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
