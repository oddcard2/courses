/* Lesson 4.5 · Transfer learning and fine-tuning */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(0) + " K" : String(Math.round(n));
const mb = (bytes) => bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + " GB" : bytes >= 1e6 ? (bytes / 1e6).toFixed(bytes >= 1e8 ? 0 : 1) + " MB" : (bytes / 1e3).toFixed(0) + " KB";
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= planner ================= */
const Plan = (function () {
  const STRATS = [
    { name: "Frozen features: k-NN or linear probe", col: "--good" },
    { name: "Train the head, then fine-tune the top stages", col: "--accent" },
    { name: "Full fine-tuning with layer-wise LR decay", col: "--hot" },
    { name: "Full fine-tuning; pretraining mostly speeds convergence", col: "--muted" },
    { name: "In-domain pretraining (or from scratch), then fine-tune", col: "--bad" }
  ];
  function strat(D, G, U) {
    if (D < 1.3) return G < 0.65 ? 0 : (U ? 4 : 0);
    if (D < 2.5) return G < 0.6 ? 1 : (U ? 4 : 2);
    if (D < 3.5) return G > 0.75 && U ? 4 : 2;
    return G < 0.5 ? 3 : 4;
  }
  function render() {
    const D = +$("#plD").value, G = +$("#plG").value, U = $("#plU").checked, R = $("#plR").checked, M = $("#plM").checked;
    const n = Math.round(Math.pow(10, D));
    $("#plDOut").textContent = n.toLocaleString("en-US");
    $("#plGOut").textContent = G < 0.25 ? "small (natural photos)" : G < 0.55 ? "moderate" : G < 0.8 ? "large" : "very large (non-photographic)";
    const svg = $("#svgPlan"); svg.innerHTML = "";
    const x0 = 40, x1 = 320, y0 = 10, y1 = 220, cols = 56, rows = 40;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const d = 4 * (i + 0.5) / cols, g = 1 - (j + 0.5) / rows, s = strat(d, g, U);
      svgEl("rect", { x: x0 + i * (x1 - x0) / cols, y: y0 + j * (y1 - y0) / rows, width: (x1 - x0) / cols + 0.5, height: (y1 - y0) / rows + 0.5, fill: css(STRATS[s].col), "fill-opacity": 0.28, "shape-rendering": "crispEdges" }, svg);
    }
    ["1", "10", "100", "1K", "10K"].forEach((l, k) => txt(svg, { x: x0 + k / 4 * (x1 - x0), y: y1 + 14, "text-anchor": "middle" }, l));
    txt(svg, { x: x1, y: y1 + 30, "text-anchor": "end" }, "labelled images per class");
    txt(svg, { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, "domain gap →");
    const mx = x0 + D / 4 * (x1 - x0), my = y0 + (1 - G) * (y1 - y0);
    svgEl("circle", { cx: mx, cy: my, r: 7, fill: css("--ink") }, svg);
    svgEl("circle", { cx: mx, cy: my, r: 3, fill: css("--surface") }, svg);
    const s = strat(D, G, U);
    const lr = s === 0 ? "train only the probe (logistic regression on cached features) and tune its L2 strength" : s === 1 ? "head at about 10× the backbone rate; backbone 1e-4 to 1e-5 (AdamW) or about 1e-3 (SGD); unfreeze the last stage after the head converges" : s === 2 ? "AdamW around 1e-4 with layer-wise decay ρ ≈ 0.65–0.8, short warmup, cosine schedule; early stopping on validation" : s === 3 ? "standard fine-tuning rates; training from scratch would match with a long schedule, so pretraining mainly saves compute" : "self-supervised pretraining (DINO- or MAE-style) on the unlabelled in-domain images, or from scratch with a long schedule if labels are plentiful; then fine-tune";
    const freeze = s === 0 ? "everything frozen" : s === 1 ? "freeze the stem and early stages" : "nothing frozen; lower rates for early layers";
    const bn = n < 50 ? "freeze BatchNorm statistics (batches are small and data is scarce)" : G > 0.5 ? "let BatchNorm statistics adapt (the domain differs), or at least re-estimate them" : "BN statistics can adapt if batches have 16 or more images; otherwise freeze";
    const aug = n < 100 ? "strong but label-preserving augmentation; few epochs" : "standard augmentation; RandAugment or Mixup for long fine-tuning runs";
    $("#plRec").innerHTML = `<div class="pl-title"><span class="pl-dot" style="background:var(${STRATS[s].col})"></span>${STRATS[s].name}</div>
      <ul class="pl-list">
        <li><b>Freezing:</b> ${freeze}.</li>
        <li><b>Learning rates:</b> ${lr}.</li>
        <li><b>BatchNorm:</b> ${bn}.</li>
        <li><b>Augmentation:</b> ${aug}.</li>
        ${R && s !== 0 ? "<li><b>Robustness:</b> linear probe first, then fine-tune (LP-FT); consider averaging pretrained and fine-tuned weights (WiSE-FT); keep an OOD validation split.</li>" : ""}
        ${R && s === 0 ? "<li><b>Robustness:</b> a frozen backbone does not distort features; keep an OOD validation split to confirm.</li>" : ""}
        ${M ? "<li><b>Many tasks:</b> keep one frozen backbone and train small parts per task (head, LoRA or adapters): megabytes per task instead of a full copy.</li>" : ""}
        ${U && s !== 4 ? "<li><b>Unlabelled data:</b> try pseudo-labelling, or in-domain self-supervised pretraining if the gap grows.</li>" : ""}
        <li><b>Baseline:</b> always compare with a linear probe of the same backbone.</li>
      </ul>`;
  }
  function init() { ["plD", "plG"].forEach(id => $("#" + id).addEventListener("input", render)); ["plU", "plR", "plM"].forEach(id => $("#" + id).addEventListener("change", render)); render(); }
  return { init, render };
})();

/* ================= layer-wise LR ================= */
const Lld = (function () {
  const NETS = [
    { layers: [["stem", 9536], ["stage 1", 215808], ["stage 2", 1219584], ["stage 3", 7098368], ["stage 4", 14964736], ["head", 2049000]] },
    { layers: [["embed", 742656]].concat(Array.from({ length: 12 }, (_, i) => [`block ${i + 1}`, 7087872])).concat([["head", 769000]]) }
  ];
  let net = 0, setPreset = null;
  function render() {
    const L = NETS[net].layers, nL = L.length;
    const fs = $("#llF"); fs.max = nL - 1; if (+fs.value > nL - 1) fs.value = nL - 1;
    const base = Math.pow(10, +$("#llLr").value), d = +$("#llD").value, F = +fs.value;
    $("#llLrOut").textContent = base.toExponential(0); $("#llDOut").textContent = d.toFixed(3); $("#llFOut").textContent = F;
    const svg = $("#svgLld"); svg.innerHTML = "";
    const x0 = 56, x1 = 664, y0 = 14, y1 = 190, lo = -11, hi = -1;
    const bw = (x1 - x0) / nL, Y = v => y1 - (Math.max(lo, Math.min(hi, Math.log10(v))) - lo) / (hi - lo) * (y1 - y0);
    for (let e = lo; e <= hi; e += 2) { svgEl("line", { x1: x0, y1: Y(10 ** e), x2: x1, y2: Y(10 ** e), stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 6, y: Y(10 ** e) + 4, "text-anchor": "end" }, `1e${e}`); }
    let trainable = 0, total = 0;
    L.forEach(([name, p], i) => {
      const frozen = i < F && i < nL - 1, lr = frozen ? 0 : base * Math.pow(d, nL - 1 - i);
      total += p; if (!frozen) trainable += p;
      const x = x0 + i * bw + bw * 0.15, w = bw * 0.7;
      if (frozen) svgEl("rect", { x, y: y1 - 14, width: w, height: 14, rx: 2, fill: css("--sunk"), stroke: css("--line") }, svg);
      else svgEl("rect", { x, y: Y(lr), width: w, height: Math.max(1, y1 - Y(lr)), rx: 2, fill: i === nL - 1 ? css("--hot") : css("--accent"), "fill-opacity": 0.85 }, svg);
      txt(svg, { x: x + w / 2, y: y1 + 14, "text-anchor": "middle", transform: nL > 8 ? `rotate(-35 ${x + w / 2} ${y1 + 14})` : "" }, nL > 8 ? name.replace("block ", "b") : name);
      if (!frozen && nL <= 8) txt(svg, { x: x + w / 2, y: Y(lr) - 4, "text-anchor": "middle" }, lr.toExponential(1));
      if (frozen && nL <= 8) txt(svg, { x: x + w / 2, y: y1 - 20, "text-anchor": "middle" }, "frozen");
    });
    const first = L.findIndex((_, i) => !(i < F && i < nL - 1));
    const ratio = Math.pow(d, nL - 1 - first);
    $("#llInfo").innerHTML = `trainable parameters <b>${big(trainable)}</b> of ${big(total)} (${(100 * trainable / total).toFixed(0)}%) · lowest trained layer (${L[first][0]}) learns at <b>${ratio < 0.01 ? ratio.toExponential(1) : ratio.toFixed(ratio < 0.1 ? 4 : 3)}</b> × the head's rate (1/${(1 / ratio).toLocaleString("en-US", { maximumFractionDigits: 1 / ratio < 10 ? 1 : 0 })})` + (F > 0 ? " · frozen layers need no gradients or optimizer state" : "");
  }
  function init() {
    segInit("llB", net, v => { net = v; render(); });
    setPreset = segInit("llP", 0.75, v => { $("#llD").value = v; render(); });
    ["llLr", "llF"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#llD").addEventListener("input", () => { setPreset(+$("#llD").value); render(); });
    render();
  }
  return { init, render };
})();

/* ================= LP-FT lab: two-layer linear network ================= */
const Lab = (function () {
  const D = 40, K = 8, M = 16, N = 100, NT = 1000, LR = 0.04, STEPS = 300, EVAL = 5;
  const NAMES = ["LP", "FT", "LP-FT"], COLS = ["--good", "--hot", "--accent"];
  let seed = 1, eps = 0.1, headZero = 0, S = null, raf = 0, running = false;

  function setup() {
    const g = gauss(rngU(seed * 101 + 7));
    const Bs = [];
    for (let i = 0; i < K; i++) { let r = Array.from({ length: D }, g); for (const q of Bs) { const dot = r.reduce((s, v, j) => s + v * q[j], 0); r = r.map((v, j) => v - dot * q[j]); } const nr = Math.hypot(...r); Bs.push(r.map(v => v / nr)); }
    let vs = Array.from({ length: K }, g); const nv = Math.hypot(...vs); vs = vs.map(v => v / nv * Math.sqrt(K));
    const E = Array.from({ length: K }, () => Array.from({ length: D }, g));
    const B0 = Bs.map((r, i) => r.map((v, j) => v + eps * E[i][j] / Math.sqrt(D)));
    const w = new Float64Array(D); for (let i = 0; i < K; i++) for (let j = 0; j < D; j++) w[j] += vs[i] * Bs[i][j];
    const gd = gauss(rngU(seed * 31 + 3));
    const mk = (ood) => { const x = new Float64Array(D); for (let j = 0; j < D; j++) x[j] = (j < M || ood) ? gd() : 0; return x; };
    const tgt = (x) => { let s = 0; for (let j = 0; j < D; j++) s += w[j] * x[j]; return s; };
    const train = Array.from({ length: N }, () => mk(false)), idt = Array.from({ length: NT }, () => mk(false)), oodt = Array.from({ length: NT }, () => mk(true));
    const y = train.map(tgt), yid = idt.map(tgt), yood = oodt.map(tgt);
    const gh = gauss(rngU(seed * 53 + 11));
    const v0 = Array.from({ length: K }, () => headZero ? 0 : gh() / Math.sqrt(K));
    /* exact linear probe: least squares for the head on the frozen features */
    const A = Array.from({ length: K }, () => new Float64Array(K + 1));
    train.forEach((x, s) => { const h = B0.map(r => { let a = 0; for (let j = 0; j < D; j++) a += r[j] * x[j]; return a; }); for (let i = 0; i < K; i++) { A[i][K] += h[i] * y[s]; for (let j = 0; j < K; j++) A[i][j] += h[i] * h[j]; } });
    for (let i = 0; i < K; i++) { let p = i; for (let r = i + 1; r < K; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < K; r++) if (r !== i) { const c = A[r][i] / A[i][i]; for (let j = i; j <= K; j++) A[r][j] -= c * A[i][j]; } }
    const vlp = A.map((r, i) => r[K] / r[i]);
    const model = (v, trainB) => ({ v: Float64Array.from(v), B: B0.map(r => Float64Array.from(r)), trainB, hist: [] });
    S = { B0, train, y, idt, yid, oodt, yood, step: 0, models: [model(vlp, false), model(v0, true), model(vlp, true)] };
    S.models.forEach(m => m.hist.push(evaluate(m)));
  }
  function acc(m, X, Y) { let ok = 0; for (let s = 0; s < X.length; s++) { const x = X[s]; let f = 0; for (let i = 0; i < K; i++) { let h = 0; const r = m.B[i]; for (let j = 0; j < D; j++) h += r[j] * x[j]; f += m.v[i] * h; } if ((f > 0) === (Y[s] > 0)) ok++; } return ok / X.length; }
  function change(m) { let a = 0, b = 0, a0 = 0, b0 = 0; for (let i = 0; i < K; i++) for (let j = 0; j < D; j++) { const q = (m.B[i][j] - S.B0[i][j]) ** 2, q0 = S.B0[i][j] ** 2; if (j < M) { a += q; a0 += q0; } else { b += q; b0 += q0; } } return [Math.sqrt(a / a0), Math.sqrt(b / b0)]; }
  function evaluate(m) { return [S.step, acc(m, S.idt, S.yid), acc(m, S.oodt, S.yood), ...change(m)]; }
  function step() {
    for (const m of S.models) {
      if (!m.trainB) continue;
      const gv = new Float64Array(K), gB = Array.from({ length: K }, () => new Float64Array(D)), h = new Float64Array(K);
      for (let s = 0; s < N; s++) {
        const x = S.train[s]; let f = 0;
        for (let i = 0; i < K; i++) { let a = 0; const r = m.B[i]; for (let j = 0; j < D; j++) a += r[j] * x[j]; h[i] = a; f += m.v[i] * a; }
        const e = (f - S.y[s]) / N;
        for (let i = 0; i < K; i++) { gv[i] += e * h[i]; const c = e * m.v[i], gr = gB[i]; for (let j = 0; j < M; j++) gr[j] += c * x[j]; }
      }
      for (let i = 0; i < K; i++) { m.v[i] -= LR * gv[i]; const r = m.B[i], gr = gB[i]; for (let j = 0; j < D; j++) r[j] -= LR * gr[j]; }
    }
    S.step++;
    if (S.step % EVAL === 0 || S.step === STEPS) S.models.forEach(m => m.hist.push(m.trainB ? evaluate(m) : [S.step, ...m.hist[0].slice(1)]));
  }

  function reset() { stop(); setup(); render(); }
  function frame() {
    const t0 = performance.now();
    while (S.step < STEPS && performance.now() - t0 < 14) step();
    render();
    if (S.step < STEPS) raf = requestAnimationFrame(frame); else { running = false; raf = 0; $("#lfRun").textContent = "Train again"; }
  }
  function run() { if (S.step >= STEPS) reset(); running = true; $("#lfRun").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#lfRun"); if (b) b.textContent = "Train"; }

  function path(svg, pts, X, Y, col, dash, wdt) { let d = ""; pts.forEach((p, k) => { d += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: col, "stroke-width": wdt, "stroke-dasharray": dash || "none", "stroke-linejoin": "round" }, svg); }
  function render() {
    const line = css("--line"), mut = css("--muted"), cols = COLS.map(c => css(c));
    /* accuracy chart */
    let svg = $("#svgLfAcc"); svg.innerHTML = "";
    const x0 = 40, x1 = 340, y0 = 24, y1 = 196, lo = 0.4, hi = 1;
    const X = (v) => x0 + v / STEPS * (x1 - x0), Y = (v) => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "test accuracy: OOD solid, ID dashed");
    [0.5, 0.6, 0.7, 0.8, 0.9, 1].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); });
    [0, 100, 200, 300].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1 + 14, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "gradient steps");
    S.models.forEach((m, i) => {
      path(svg, m.hist.map(h => [h[0], h[1]]), X, Y, cols[i], "5 3", i ? 1.3 : 3);
      path(svg, m.hist.map(h => [h[0], h[2]]), X, Y, cols[i], null, i ? 2.2 : 5);
    });
    /* feature change chart */
    svg = $("#svgLfChg"); svg.innerHTML = "";
    let top = 0.1; S.models.forEach(m => m.hist.forEach(h => { top = Math.max(top, h[3]); }));
    const stp = top <= 0.2 ? 0.05 : 0.1; top = Math.ceil(top / stp - 1e-9) * stp;
    const Yc = (v) => y1 - Math.min(v, top) / top * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "how far the features moved");
    for (let v = 0; v <= top + 1e-9; v += stp) { svgEl("line", { x1: x0, y1: Yc(v), x2: x1, y2: Yc(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Yc(v) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(v * 100) + "%"); }
    [0, 100, 200, 300].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1 + 14, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "gradient steps");
    [1, 2].forEach(i => {
      const m = S.models[i];
      path(svg, m.hist.map(h => [h[0], h[3]]), X, Yc, cols[i], null, 2.2);
      path(svg, m.hist.map(h => [h[0], h[4]]), X, Yc, cols[i], "2 3", 1.3);
    });
    txt(svg, { x: x1, y: Yc(top * 0.55), "text-anchor": "end", class: "rs-n" }, "dotted: change outside S, 0% for both");
    $("#lfLeg").innerHTML = NAMES.map((n, i) => `<span class="rs-key"><i style="border-top:3px solid ${cols[i]}"></i>${n}</span>`).join("") +
      `<span class="rs-key"><i style="border-top:2px dashed ${mut}"></i>ID accuracy</span>`;
    const pct = (v) => (100 * v).toFixed(1) + "%";
    const last = S.models.map(m => m.hist[m.hist.length - 1]);
    $("#lfRes").innerHTML = resHTML(last.map((h, i) => [
      NAMES[i] + " · OOD accuracy", pct(h[2]),
      `ID ${pct(h[1])} · features moved ${pct(h[3])} on S, ${pct(h[4])} off S` + (i === 0 ? " (frozen)" : S.step < STEPS ? ` · step ${S.step} of ${STEPS}` : "")
    ]));
  }
  function init() {
    $("#lfRun").addEventListener("click", () => { if (!running) run(); });
    $("#lfSeed").addEventListener("click", () => { seed++; reset(); run(); });
    segInit("lfEps", eps, v => { eps = v; reset(); run(); });
    segInit("lfHead", headZero, v => { headZero = v; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render: () => { if (S) render(); } };
})();

/* ================= PEFT parameter counter ================= */
const Peft = (function () {
  /* ResNet-50 (torchvision): convolutions in the 16 bottleneck blocks and 4 projection shortcuts */
  const RN = (function () {
    const stages = [[3, 64, 256], [4, 128, 512], [6, 256, 1024], [3, 512, 2048]];
    let cin = 64; const convs = [], outs = [];
    stages.forEach(([n, mid, out]) => { for (let b = 0; b < n; b++) { convs.push([cin, mid, 1], [mid, mid, 3], [mid, out, 1]); if (b === 0) convs.push([cin, out, 1]); outs.push(out); cin = out; } });
    return { convs, outs, backbone: 23508032, width: 2048 };
  })();
  const VIT = { backbone: 85798656, width: 768, blocks: 12 };
  let bb = 1, K = 100, r = 8, tgt = 0, m = 64;
  function counts() {
    const isV = bb === 1, net = isV ? VIT : RN, head = net.width * K + K;
    const lora = isV ? VIT.blocks * r * (tgt ? 4 * 1536 + 2 * (768 + 3072) : 2 * 1536) : RN.convs.reduce((s, [i, o, k]) => s + r * (o + i * k * k), 0);
    const adapt = isV ? 2 * VIT.blocks * (2 * 768 * m + 768 + m) : RN.outs.reduce((s, C) => s + 2 * C * m + C + m, 0);
    const rows = [
      ["Full fine-tuning", net.backbone + head, true, "none: same network"],
      ["Linear probe (head only)", head, false, "none"],
      [`LoRA, r = ${r}` + (isV ? (tgt ? ", all linear" : ", q and v") : ", all convs"), lora + head, false, "none once merged (one merged copy per task); unmerged: + r(d + k) per matrix"],
      [`Adapters, m = ${m}`, adapt + head, false, isV ? `24 extra layers: + ${comma(2 * 768 * m)} multiply-adds per token each` : `16 extra layers: + 2Cm multiply-adds per position each`]
    ];
    if (isV) rows.push(["VPT-deep, p = 50", 12 * 50 * 768 + head, false, "sequence 197 → 247 tokens (+25%)"]);
    return { rows, net };
  }
  function render() {
    const N = +$("#pfN").value; $("#pfNOut").textContent = N;
    $("#pfTWrap").hidden = bb !== 1;
    const { rows, net } = counts();
    const store = rows.map(([, p, full]) => 4 * (full ? N * p : net.backbone + N * p));
    $("#pfTable").innerHTML = `<thead><tr><th>Method</th><th class="num">Trainable per task</th><th class="num">% of backbone</th><th class="num">Storage, ${N} task${N > 1 ? "s" : ""}</th><th>Extra inference cost</th></tr></thead><tbody>` +
      rows.map(([name, p, , inf], i) => `<tr><td>${name}</td><td class="num">${comma(p)}</td><td class="num">${i === 0 ? "100% + head" : (100 * p / net.backbone).toFixed(p / net.backbone < 0.01 ? 2 : 1) + "%"}</td><td class="num">${mb(store[i])}</td><td>${inf}</td></tr>`).join("") + "</tbody>";
    const svg = $("#svgPf"); svg.innerHTML = "";
    const x0 = 132, x1 = 346, lo = 7, hi = 10.8, rh = 26, y0 = 22;
    const X = (b) => x0 + (Math.log10(b) - lo) / (hi - lo) * (x1 - x0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, `storage for ${N} task${N > 1 ? "s" : ""} (log scale)`);
    [1e7, 1e8, 1e9, 1e10].forEach(v => { svgEl("line", { x1: X(v), y1: y0, x2: X(v), y2: y0 + rows.length * rh, stroke: css("--line"), "stroke-width": 0.5 }, svg); txt(svg, { x: X(v), y: y0 + rows.length * rh + 12, "text-anchor": "middle", class: "rs-n" }, ["10 MB", "100 MB", "1 GB", "10 GB"][Math.round(Math.log10(v)) - 7]); });
    rows.forEach(([name], i) => {
      const y = y0 + i * rh;
      txt(svg, { x: x0 - 6, y: y + rh / 2 + 4, "text-anchor": "end", class: "rs-n" }, name.split(",")[0].replace(" (head only)", ""));
      svgEl("rect", { x: x0, y: y + 5, width: Math.max(2, X(store[i]) - x0), height: rh - 10, rx: 2, fill: css(i === 0 ? "--hot" : "--accent"), "fill-opacity": 0.85 }, svg);
    });
    svg.setAttribute("viewBox", `0 0 360 ${y0 + rows.length * rh + 18}`);
  }
  function init() {
    segInit("pfB", bb, v => { bb = v; render(); });
    segInit("pfK", K, v => { K = v; render(); });
    segInit("pfR", r, v => { r = v; render(); });
    segInit("pfT", tgt, v => { tgt = v; render(); });
    segInit("pfA", m, v => { m = v; render(); });
    $("#pfN").addEventListener("input", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["General → specific", "Layers 1–2 transfer almost perfectly; late layers are specific to the source classes. Fine-tune more layers as the domain gap grows."],
  ["Yosinski et al. 2014", "ImageNet split into two 500-class halves. Frozen middle layers hurt even on the same task (co-adaptation, n = 3–6). Transfer + fine-tuning (AnB⁺) beat baseB by 1.6–2.1 points."],
  ["Kornblith et al. 2019", "16 networks, 12 datasets: ImageNet top-1 vs transfer r = 0.99 (frozen features), 0.96 (fine-tuning), 0.55 (from scratch). Label smoothing, dropout, aux heads hurt frozen transfer."],
  ["He et al. 2019", "Mask R-CNN on COCO from scratch: 41.3 vs 41.1 AP at 6×, but 36.8 vs 40.3 at 2×. 10k images: 25.9 vs 26.0; 1k images: 3.5 vs 9.9."],
  ["Fine-tuning learning rates", "Backbone 10–100× lower than from scratch; head faster or trained first; short warmup. BiT: SGD 0.003, 500 steps below 20k images."],
  ["Layer-wise LR decay", "ηₗ = η·ρ^(L−l). MAE code: ρ = 0.65 (ViT-B), 0.75 (ViT-L/H). ViT-B embedding at ρ = 0.75: 0.75¹³ = 0.024 of the head's rate."],
  ["BatchNorm when fine-tuning", "Tiny batches, small shift: frozen BN. ≥ 16 images per batch, new domain: train-mode BN. Shift only in image statistics: re-estimate statistics (AdaBN)."],
  ["LP-FT (Kumar 2022)", "FT vs LP on 10 shifts: +2.2 ID, −6.9 OOD. LP-FT vs FT: +0.6 ID, +9.6 OOD. Gradients change features only on the training span; a random head makes them distort."],
  ["L2-SP and WiSE-FT", "L2-SP: penalize α/2‖w − w⁰‖² instead of ‖w‖². Short, low-LR fine-tuning ≈ L2-SP with α ≈ 1/(ηt). WiSE-FT: average zero-shot and fine-tuned weights."],
  ["BiT-HyperRule", "SGD 0.003, momentum 0.9, batch 512; 500 / 10k / 20k steps by dataset size; ÷10 at 30/60/90%; resize 448 crop 384; MixUp α = 0.1 for larger sets; no weight decay, no dropout. GN + WS instead of BN."],
  ["LoRA", "W = W₀ + (α/r)BA, B = 0 at start. r(d + k) parameters per matrix: ViT-B q, v at r = 8 → 294,912 (0.34%). Merge after training: no inference cost."],
  ["Adapters and VPT", "Adapter: d → m → d bottleneck with skip, 2md + d + m. VPT-deep: p tokens per layer, 12 × 50 × 768 = 0.46 M on ViT-B; beat full FT in 20 of 24 tasks."]
];

/* ================= questions ================= */
const QS = [
  { id: "gen", type: "single", diff: 1,
    stem: "<p>Which layers of an ImageNet CNN transfer best, unchanged, to a new natural-image task?</p>",
    options: [
      ["The last convolutional layers, because they are the most semantic", "They are the most specific to ImageNet's classes; Yosinski's AnB drops most there."],
      ["The first layers, which detect edges, colours and textures", "Correct. Layers 1 and 2 transferred almost perfectly in Yosinski et al."],
      ["Only the classifier", "The classifier is replaced: it is specific to the source classes by construction."],
      ["All layers transfer equally", "Specificity increases with depth."]
    ], correct: [1],
    explain: "<p>Features go from general to specific with depth. Fine-tune more of the network as the domain gap grows.</p>" },
  { id: "bnb", type: "single", diff: 3,
    stem: "<p>In Yosinski et al.'s BnB control, the first n layers of the network trained on B were copied and frozen, and the rest retrained on B. Accuracy dropped for n = 3 to 6, most at 4 and 5. Why?</p>",
    options: [
      ["Those layers are specific to task A.", "They were trained on B itself; specificity cannot explain a drop on the same task."],
      ["Neighbouring layers had co-adapted; retraining the upper layers from scratch could not recover their interaction with the frozen lower layers.", "Correct. The paper calls it fragile co-adaptation."],
      ["The learning rate was too high for the copied layers.", "The copied layers were frozen, so their learning rate was zero."],
      ["Middle layers carry no information.", "BnB⁺, which fine-tunes the same layers, shows no drop."]
    ], correct: [1],
    explain: "<p>With fine-tuning (BnB⁺) the drop disappears, because both halves can adjust to each other again. This control is what lets the paper separate co-adaptation from specificity.</p>" },
  { id: "boost", type: "single", diff: 1,
    stem: "<p>What did the AnB⁺ networks (first layers copied from the network trained on A, then all layers fine-tuned on B) show?</p>",
    options: [
      ["They were worse than training on B alone.", "The opposite."],
      ["They generalized better than baseB, by 1.6 points on average, and the boost persisted after long fine-tuning.", "Correct. BnB⁺, fine-tuned just as long, did not improve, so the gain came from task A's data."],
      ["They matched baseB exactly.", "They were better."],
      ["They only helped when one layer was copied.", "The boost was largest when more layers were transferred (2.1 points over n = 5 to 7)."]
    ], correct: [1],
    explain: "<p>Pretraining is both an initialization and an implicit prior, even when the target set is half of ImageNet.</p>" },
  { id: "kor", type: "numeric", diff: 1,
    stem: "<p>Kornblith et al. (2019) correlated ImageNet top-1 accuracy with transfer accuracy across 16 networks and 12 datasets. What was the correlation for <b>fine-tuning</b>? Two decimals.</p>",
    answer: 0.96, tol: 0.005, unit: "",
    mistakes: { 0.99: "That is the value for frozen features with logistic regression.", 0.55: "That is the value for training the same architectures from random weights." },
    explain: "<p>0.99 for frozen features, 0.96 for fine-tuning, 0.55 from scratch: most of the transfer benefit is in the weights, not the architecture.</p>" },
  { id: "small", type: "single", diff: 1,
    stem: "<p>You have 15 labelled images per class for a task that looks like ImageNet photos. What should you try first?</p>",
    options: [
      ["Train a ResNet-50 from scratch.", "Hopeless: He et al. could not make from-scratch training catch up even with 1,000 COCO images."],
      ["A linear probe (or k-NN) on frozen features of a strong pretrained backbone.", "Correct: few parameters to fit, fast, hard to overfit, and a baseline for anything else."],
      ["Full fine-tuning at learning rate 0.1.", "Large steps from a random head would damage the pretrained features, and 15 images per class cannot constrain millions of weights."],
      ["Fine-tune only the first layer.", "Edge detectors are already right for natural photos; the head is what must be learned."]
    ], correct: [1],
    explain: "<p>Then try training the top layers and compare on validation data.</p>" },
  { id: "llrd", type: "numeric", diff: 2,
    stem: "<p>A ViT-B (patch embedding, 12 blocks, head) is fine-tuned with layer-wise decay ρ = 0.75; the head gets the base rate and the patch embedding is 13 layers below it. What fraction of the base rate does the patch embedding get? Three decimals.</p>",
    answer: 0.024, tol: 0.001, unit: "",
    mistakes: { 0.032: "That is 0.75¹², one layer too few: the embedding is 13 layers below the head.", 0.75: "The decay compounds per layer: 0.75¹³.", 0.004: "That is 0.65¹³, MAE's ViT-B setting." },
    explain: "<p>0.75¹³ ≈ 0.024, about 1/42 of the head's rate.</p>" },
  { id: "bn", type: "single", diff: 2,
    stem: "<p>You fine-tune a pretrained ResNet on 300 medical images with batch size 4. What should you usually do with BatchNorm?</p>",
    options: [
      ["Leave it in training mode so it adapts.", "Statistics from 4 correlated images are noisy and biased: lesson 3.4 shows ImageNet error rising from 23.6% to 27.3% at 4 images per GPU."],
      ["Freeze the BN statistics (evaluation mode) and usually γ and β, or re-estimate the statistics on the new data without gradient steps.", "Correct. Frozen BN is a fixed affine map; re-estimating fixes a pure change in image statistics (M5)."],
      ["Remove the BN layers.", "That changes the function the pretrained weights compute."],
      ["Raise the BN momentum toward 1.", "The new statistics still come from tiny batches."]
    ], correct: [1],
    explain: "<p>With larger batches and a big domain change, train-mode BN can be better. Remember that <code>model.train()</code> undoes an earlier <code>.eval()</code> on BN layers.</p>" },
  { id: "rethink", type: "multi", diff: 2,
    stem: "<p>Which statements match He, Girshick and Dollár's \"Rethinking ImageNet Pre-training\"? Select all that apply.</p>",
    options: [
      ["With GroupNorm and a 6× schedule, Mask R-CNN from scratch matched the pretrained model on full COCO (41.3 against 41.1 box AP).", "True."],
      ["Pretraining speeds up convergence: at a 2× schedule it led 40.3 to 36.8.", "True."],
      ["With 10% of COCO, training from scratch overfit and never got close.", "False. It overfit with the default settings, but with tuned hyperparameters it reached 25.9 AP against 26.0."],
      ["With 1,000 COCO images, from scratch stayed far behind (3.5 against 9.9 AP).", "True. Very small data is where pretraining clearly wins."]
    ], correct: [0, 1, 3],
    explain: "<p>The lesson: pretraining is not required for final accuracy on large in-domain data, but it saves compute and matters with small data.</p>" },
  { id: "lpft", type: "single", diff: 3,
    stem: "<p>Why can full fine-tuning give worse out-of-distribution accuracy than a linear probe on the same backbone, according to Kumar et al. (2022)?</p>",
    options: [
      ["Fine-tuning always overfits the training set.", "It is better than the probe in distribution, by 2.2 points on average."],
      ["Gradients change the features only in directions spanned by the training inputs. Starting from a random head, head and those features co-adapt, while features in unseen directions stay as they were and no longer match the new head.", "Correct. LP-FT starts with a fitted head, so the features barely move."],
      ["Fine-tuning removes BatchNorm.", "Unrelated; the effect appears in a purely linear model."],
      ["The linear probe sees more data.", "Both use the same data."]
    ], correct: [1],
    explain: "<p>On ten shift benchmarks: FT −6.9 points OOD against LP; LP-FT +9.6 against FT.</p>" },
  { id: "zero", type: "single", diff: 3,
    stem: "<p>A colleague says: \"I initialize the new head to zero, so the backbone gradient starts at zero and fine-tuning cannot distort the features.\" What is wrong?</p>",
    options: [
      ["Nothing; a zero head is equivalent to LP-FT.", "In the lab, a zero head still ended 79–85% OOD against LP-FT's 95–98%."],
      ["Only the first step is protected. As the head grows, the backbone gets gradients, and in a two-layer network the quantity ‖v‖² − ‖B‖² is conserved under gradient flow, so the features must change by as much as the head grows.", "Correct. Only a head that is already right (the probe solution) has nowhere to travel."],
      ["A zero head cannot be trained at all.", "The head's own gradient is not zero: it is built from the features."],
      ["Zero initialization makes the loss explode.", "The initial output is zero, a finite loss."]
    ], correct: [1],
    explain: "<p>Kumar et al.'s bound depends on the head's alignment error, which is large for random and zero heads alike (M2).</p>" },
  { id: "lora", type: "numeric", diff: 2,
    stem: "<p>LoRA with rank r = 4 is applied to the query and value projections (768×768 each) of all 12 blocks of a ViT-B. How many trainable LoRA parameters is that?</p>",
    answer: 147456, tol: 0, unit: "parameters",
    mistakes: { 73728: "There are two matrices per block, query and value.", 36864: "Each matrix gets r(d + k) = 4 · 1,536 parameters, and there are 24 matrices.", 14155776: "That is the full 768×768 matrices; LoRA trains only the factors." },
    explain: "<p>Per matrix r(d + k) = 4 · (768 + 768) = 6,144; 24 matrices give 147,456, 0.17% of the backbone.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>The intent is to train only the new classifier first. The training loss does not move at all. Why?</p><pre><code>model = torchvision.models.resnet50(weights=\"IMAGENET1K_V2\")\nmodel.fc = nn.Linear(2048, num_classes)\nfor p in model.parameters():\n    p.requires_grad = False\nmodel.fc.requires_grad = True\nopt = torch.optim.AdamW(model.parameters(), lr=1e-3)</code></pre>",
    options: [
      ["AdamW cannot handle frozen parameters.", "It skips parameters whose gradient is None."],
      ["<code>model.fc.requires_grad = True</code> only sets a Python attribute on the module; fc's weight and bias still have <code>requires_grad=False</code>, so nothing trains. Use <code>model.fc.requires_grad_(True)</code>.", "Correct."],
      ["<code>\"IMAGENET1K_V2\"</code> is not a valid weight name.", "It is a valid torchvision weight name."],
      ["The learning rate is too low.", "Nothing would train at any learning rate."]
    ], correct: [1],
    explain: "<p>Also build the optimizer from trainable parameters only, and keep frozen BN layers in evaluation mode.</p>" },
  { id: "robust", type: "multi", diff: 3,
    stem: "<p>Your fine-tuned model is 2 points better in distribution than the linear probe but 8 points worse on images from a new hospital. Which changes are likely to recover OOD accuracy without losing the ID gain? Select all that apply.</p>",
    options: [
      ["LP-FT: train the probe first, then fine-tune from it.", "Yes: on average +9.6 OOD and +0.6 ID over FT in Kumar et al."],
      ["WiSE-FT: interpolate the pretrained and fine-tuned weights and pick the mix on a validation split.", "Yes: the mix keeps undistorted features from one end and the fit from the other."],
      ["L2-SP, or a lower learning rate and shorter schedule.", "Yes: both keep the weights near the pretrained solution (M1)."],
      ["A higher learning rate so the model fits faster.", "No: larger steps from a poorly fitted head distort the features more."]
    ], correct: [0, 1, 2],
    explain: "<p>Choose among them on a held-out OOD split (another hospital), not only on ID validation accuracy.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first (by first publication).</p>",
    items: ["DeCAF: off-the-shelf CNN features", "Yosinski et al.: how transferable are features?", "Rethinking ImageNet Pre-training", "BiT: Big Transfer", "LP-FT: fine-tuning distorts features"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>2013 → 2014 → 2018 (arXiv; ICCV 2019) → 2019 (arXiv; ECCV 2020) → 2022.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "plan", code: "S", label: "System design", diff: 2,
    prompt: "You have 2,000 labelled dermoscopy images across 7 classes (heavily imbalanced) and 50,000 unlabelled ones, and the model will be deployed in other clinics. Plan the model development, from backbone choice to fine-tuning details.",
    model: `<p><b>1. Baselines first (hours):</b> linear probes of 2–3 candidate backbones (ImageNet-supervised ConvNeXt or ResNet, DINOv2, a medical foundation model if licensed), with patient-level splits and class-balanced metrics (balanced accuracy, per-class recall, AUROC). Hold out one clinic as an OOD validation set.</p>
<p><b>2. Fine-tuning:</b> LP-FT: fit the head on frozen features, then fine-tune everything from it. AdamW, backbone around 1e-4 with layer-wise decay (ρ ≈ 0.7), short warmup, cosine, early stopping on the balanced validation metric. BatchNorm: with 32+ images per batch let statistics adapt (dermoscopy differs from ImageNet), otherwise freeze or re-estimate. Higher resolution (384–512) for small lesion details. Compare FT, LP-FT and WiSE-FT on the held-out clinic.</p>
<p><b>3. Augmentation:</b> flips and 90° rotations (no canonical orientation), conservative crops that keep the lesion, mild colour jitter (colour is diagnostic).</p>
<p><b>4. Imbalance:</b> class-balanced sampling or loss weights; per-class thresholds on validation (lesson 4.6).</p>
<p><b>5. Unlabelled data:</b> continued self-supervised pretraining on the 50,000 images, starting from the chosen backbone, then LP-FT; or pseudo-labelling with confidence thresholds. Compare with the plain run.</p>
<p><b>6. Evaluation:</b> patient-level splits, calibration (temperature scaling), subgroup analysis (skin tone, device), the external clinic as the final test.</p>`,
    must: ["Linear-probe baselines to choose the backbone", "Fine-tuning details: learning rates, head first or LP-FT, BatchNorm handling", "Uses the unlabelled data (SSL or pseudo-labels)"],
    nice: ["Domain-appropriate augmentation", "Imbalance handling and per-class metrics"],
    senior: ["An OOD split (another clinic) used to choose between FT, LP-FT and WiSE-FT", "Patient-level splits, subgroup analysis, calibration"],
    flags: ["Trains from scratch", "Image-level random split with several images per patient", "Only reports ID accuracy"],
    follow: ["How would you choose between SSL pretraining and pseudo-labelling?", "What if the external clinic's images look different?", "How would you choose the input resolution?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare linear probing, partial fine-tuning, full fine-tuning, LP-FT and parameter-efficient tuning. What does each cost and when would you choose it?",
    model: `<ul>
<li><b>Linear probe:</b> logistic regression on frozen features. Convex, seconds on cached features, no feature distortion, one backbone serves many tasks. Limited when the domain differs or the task needs features the backbone lacks. Choose for tiny data, many tasks, quick baselines, representation evaluation.</li>
<li><b>Partial fine-tuning</b> (head plus top stages, or the block that matches the shift): fewer free parameters, less memory, less overfitting on small data. Choose for hundreds to a few thousand images; tune early blocks for input-level shifts (surgical fine-tuning).</li>
<li><b>Full fine-tuning:</b> best ID accuracy with enough data; needs low base rates, LLRD, warmup, BatchNorm care; most memory; can distort features and lose OOD accuracy (Kumar et al.: −6.9 points against LP on average).</li>
<li><b>LP-FT:</b> one cheap extra phase; ID as good as FT (+0.6) and much better OOD (+9.6). Choose whenever robustness matters and the pretrained features are good.</li>
<li><b>PEFT (LoRA, adapters, VPT):</b> trains well under 5% of the parameters; megabytes per task; LoRA merges for free inference, adapters add layers, VPT lengthens the sequence. Choose for foundation-model backbones, many tasks, limited memory.</li>
</ul>
<p><b>Process:</b> start with a linear probe, move right only if the gain justifies the cost, and validate on a shifted split as well as ID.</p>`,
    must: ["Correct description of each", "Costs: compute, memory, storage, risk", "When to choose each"],
    nice: ["OOD robustness and LP-FT numbers", "Many-task serving argument"],
    senior: ["Deployment cost of each PEFT method, not only parameter count", "Explicit decision process with baselines and an OOD split"],
    flags: ["Says full fine-tuning is always best", "Ignores BatchNorm and learning-rate concerns"],
    follow: ["How does LoRA work, and why B = 0 at the start?", "Why can partial fine-tuning beat full fine-tuning on small data?", "How would you serve 100 tasks on one GPU?"] },
  { id: "worse", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Fine-tuning a pretrained model on your 5,000-image dataset gives worse validation accuracy than a linear probe on the same backbone. What could be wrong, and how do you find out?",
    model: `<p>Fine-tuning should at least match the probe in distribution; worse results point to an optimization or setup problem.</p>
<ul>
<li><b>Learning rate too high</b> for the backbone: features damaged in the first epochs (loss spikes, large early-layer weight changes). Fix: 10–100× lower backbone rate, head first or faster, warmup, layer-wise decay.</li>
<li><b>Preprocessing mismatch:</b> wrong normalization constants, BGR against RGB, very different resolution, different resize and crop from the probe's pipeline.</li>
<li><b>BatchNorm:</b> small batches updating running statistics; evaluation in training mode; <code>model.train()</code> re-enabling frozen BN layers.</li>
<li><b>Overfitting:</b> too many epochs, no augmentation; validation curve turns up early. Fix: early stopping, augmentation, fewer trainable layers, L2-SP.</li>
<li><b>Freezing and optimizer bugs:</b> optimizer built before unfreezing; parameters missing from it; weight decay on BN and biases.</li>
<li><b>Label noise</b> that a fully trainable model memorizes and a probe cannot.</li>
</ul>
<p><b>Diagnose:</b> start from LP-FT (head initialized from the probe) and check that the first fine-tuning steps do not raise validation loss; track per-layer relative weight change; diff the two preprocessing pipelines on the same image.</p>`,
    must: ["Learning rate or head initialization", "Preprocessing or BatchNorm mismatch", "Overfitting check with curves"],
    nice: ["LP-FT as both fix and diagnostic", "Optimizer and freezing bugs"],
    senior: ["Per-layer weight-change diagnostic", "Label-noise memorization"],
    flags: ["Concludes fine-tuning just does not work for this data", "Only adds dropout"],
    follow: ["How do you pick the backbone learning rate quickly?", "What does it mean if the early layers change most?", "How would you detect a normalization mismatch?"] },
  { id: "derive", code: "M", label: "Derivation", diff: 3,
    prompt: "In a two-layer linear network f(x) = vᵀBx trained by gradient descent, show that fine-tuning never changes the features of the part of an input outside the span of the training data, and use it to explain why plain fine-tuning can hurt OOD accuracy while LP-FT does not.",
    model: `<p><b>Gradient.</b> With squared loss and error \\(e_i\\), \\(\\nabla_B L = \\frac1n\\sum_i e_i\\, v\\, x_i^\\top\\). Each term's rows are multiples of \\(x_i^\\top\\), which lies in the training span \\(S\\). With \\(P_\\perp\\) the projection onto \\(S^\\perp\\), \\(\\nabla_B L\\,P_\\perp = 0\\), so \\(B_t P_\\perp = B_0 P_\\perp\\) for every step.</p>
<p><b>OOD error.</b> For \\(x = x_S + x_\\perp\\) and good features \\(B_0 \\approx B_*\\): \\(f(x) - y = (v^\\top B_t - v_*^\\top B_*)x_S + (v - v_*)^\\top B_0 x_\\perp\\). Training drives the first term to zero; the second depends only on how far the final head is from \\(v_*\\).</p>
<p><b>Why FT moves the head.</b> From a random (or zero) head, head and features co-adapt; many pairs fit the data on \\(S\\), and the one reached has \\(v\\) far from \\(v_*\\) with \\(B\\) on \\(S\\) bent to compensate. Under gradient flow \\(vv^\\top - BB^\\top\\) is conserved, so how far the head travels sets how much the features on \\(S\\) change.</p>
<p><b>LP and LP-FT.</b> LP keeps \\(B_0\\) and fits \\(v\\); with good features \\(v_{LP} \\approx v_*\\), so the second term is small. LP-FT starts there: small residuals, small gradients, little feature change, head stays near \\(v_*\\). ID it can still fix what LP could not.</p>
<p><b>Evidence.</b> Kumar et al.: FT −6.9 OOD against LP, LP-FT +9.6 over FT on 10 shifts; LP-FT changed Living-17 features about 17–19 times less.</p>`,
    must: ["Gradient of B is a sum of v xᵢᵀ terms, so B is unchanged on S⊥", "Decomposes OOD error into the head mismatch on old features", "Explains why LP-FT keeps the head near v*"],
    nice: ["Conservation of vvᵀ − BBᵀ", "Why a zero head is not enough"],
    senior: ["Says when the effect is small (poor features, small shift, diverse training data)", "Quotes the empirical numbers"],
    flags: ["Claims fine-tuning changes all directions equally", "Confuses feature distortion with overfitting"],
    follow: ["What happens with a nonlinear network?", "Why does WiSE-FT help in the same picture?", "How would you measure feature distortion on a real model?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "He et al. (2019) report that ImageNet pretraining does not improve final COCO accuracy. Kornblith et al. (2019) report that better ImageNet models transfer better, with r = 0.96 for fine-tuning. Do these conflict? What would you conclude for your own project?",
    model: `<p><b>What each measured.</b> He et al.: one large target (118,000 COCO images), detection and segmentation, from-scratch training run up to 6× the standard schedule with normalization suited to small batches; final AP matched (41.3 against 41.1), pretraining led clearly at shorter schedules (40.3 against 36.8 at 2×) and with little data (9.9 against 3.5 AP at 1,000 images). Kornblith et al.: 12 classification datasets, mostly much smaller; they compare <i>pretrained models with each other</i>, and the correlation says that better ImageNet weights give better fine-tuned results. From random weights, the same architectures correlated only at r = 0.55.</p>
<p><b>Reconciling.</b> Different questions. Kornblith ranks pretrained models; He asks whether pretraining is needed at all when the target is large and training is long. Kornblith also found fine-grained cases (Cars, Aircraft) where long from-scratch training nearly matched fine-tuning: consistent with He. Both agree that pretraining speeds up convergence a lot (Kornblith: about 17× fewer steps).</p>
<p><b>For my project:</b> with small or medium data, pretrain and pick the best backbone by probing; with a very large in-domain dataset, a large domain gap and compute to spare, test from-scratch or in-domain pretraining against fine-tuning, because the gain may be speed rather than accuracy. Measure at equal compute.</p>`,
    must: ["States both results with their setups", "Identifies that they answer different questions", "Mentions data size and schedule length"],
    nice: ["Fine-grained datasets as a bridge between the papers", "Convergence speed as the common finding"],
    senior: ["Proposes comparison at equal compute and on in-domain data", "Mentions normalization needed for from-scratch detection"],
    flags: ["Says pretraining is useless", "Ignores data size"],
    follow: ["What would change with a self-supervised backbone?", "Why did from-scratch detection need GroupNorm?", "How would you measure the domain gap before deciding?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m04-l05",
  setup() {
    Plan.init(); Lld.init(); Lab.init(); Peft.init();
    Course.onTheme(() => { Plan.render(); Lld.render(); Lab.render(); Peft.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
