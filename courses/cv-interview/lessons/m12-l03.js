/* Lesson 12.3 · Open-vocabulary detection */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };

/* CORE START: pure computations, also run by the checks in Node */
const CORE = (function () {
  /* ---- region–text classifier: a toy embedding space ---- */
  const DIMS = ["common", "animal", "canine", "feline", "stripes", "cup", "seat", "soft", "wheels", "pedals", "engine", "red", "young", "nA", "nB"];
  const C0 = 0.8;                              /* every embedding shares a common direction, as CLIP embeddings do */
  const vec = (o) => DIMS.map(k => k === "common" ? C0 : (o[k] || 0));
  const WORDS = {
    "dog": vec({ animal: .8, canine: .55 }), "puppy": vec({ animal: .7, canine: .5, young: .5 }),
    "cat": vec({ animal: .8, feline: .55 }), "zebra": vec({ animal: .45, stripes: .85 }),
    "cup": vec({ cup: .95 }), "red cup": vec({ cup: .75, red: .6 }),
    "chair": vec({ seat: .95 }), "sofa": vec({ seat: .6, soft: .7 }),
    "bicycle": vec({ wheels: .65, pedals: .7 }), "car": vec({ wheels: .6, engine: .75 })
  };
  const WORD_LIST = Object.keys(WORDS);
  const REGIONS = [
    { name: "Dog", box: [40, 128, 140, 92], e: vec({ animal: .75, canine: .45, feline: .12, red: .05, nA: .35, nB: .1 }) },
    { name: "Dog's head", box: [124, 136, 46, 44], e: vec({ animal: .55, canine: .30, feline: .15, young: .1, nA: .25, nB: .35 }) },
    { name: "Cup", box: [210, 138, 32, 30], e: vec({ cup: .75, red: .40, nA: .3, nB: .1 }) },
    { name: "Chair", box: [280, 108, 56, 112], e: vec({ seat: .80, soft: .1, nA: .1, nB: .35 }) },
    { name: "Bicycle", box: [348, 136, 104, 78], e: vec({ wheels: .6, pedals: .55, nA: .3, nB: .25 }) },
    { name: "Table and cup", box: [192, 136, 78, 84], e: vec({ cup: .35, seat: .35, red: .15, nA: .3, nB: .3 }) },
    { name: "Wall patch", box: [200, 30, 90, 60], e: vec({ red: .05, nA: .25, nB: .15 }) },
    { name: "Floor patch", box: [60, 226, 110, 28], e: vec({ seat: .08, nA: .15, nB: .3 }) }
  ];
  const BG = vec({ nA: .2, nB: .2 }); BG[0] = 1;   /* the learned background embedding */
  const SIG_C = 0.85;                               /* sigmoid mode: bias b = -0.85 / tau, so p = 0.5 at cosine 0.85 */
  const norm = (a) => { const n = Math.hypot.apply(null, a); return a.map(x => x / n); };
  const cos = (a, b) => { const A = norm(a), B = norm(b); let s = 0; for (let i = 0; i < A.length; i++) s += A[i] * B[i]; return s; };
  /* mode 0: softmax over the typed words; 1: softmax over words + background; 2: independent sigmoid per word */
  function classify(region, vocab, mode, tau) {
    const sims = vocab.map(w => cos(region.e, WORDS[w]));
    const bg = cos(region.e, BG);
    let probs, pbg = 0;
    if (mode === 2) probs = sims.map(s => 1 / (1 + Math.exp(-(s - SIG_C) / tau)));
    else {
      const z = sims.map(s => s / tau); if (mode === 1) z.push(bg / tau);
      const m = Math.max.apply(null, z), ex = z.map(v => Math.exp(v - m)), S = ex.reduce((a, b) => a + b, 0);
      probs = ex.slice(0, vocab.length).map(v => v / S); if (mode === 1) pbg = ex[vocab.length] / S;
    }
    let best = -1; probs.forEach((p, i) => { if (best < 0 || p > probs[best]) best = i; });
    return { sims, bg, probs, pbg, best, label: best >= 0 ? vocab[best] : null, p: best >= 0 ? probs[best] : 0 };
  }

  /* ---- late against early fusion: multiply-accumulate counts ---- */
  const FU = (function () {
    const d = 256, dff = 2048, Q = 900, LE = 6, LD = 6, TMAX = 256, TPC = 6.4, D2 = d * d;
    const ENC_TOK = 3.75 * D2 + 2 * d * dff;                    /* deformable self-attention + FFN, per image token and layer */
    const BERT_TOK = 12 * (4 * 768 * 768 + 2 * 768 * 3072);     /* BERT-base, per text token */
    const levels = (h, w) => [8, 16, 32, 64].map(s => Math.ceil(h / s) * Math.ceil(w / s));
    const backbone = (h, w) => 4.5e9 * h * w / (224 * 224);     /* Swin-T: 4.5 GMACs at 224 px, linear in pixels */
    function cost(K, h, w, perPrompt, p5) {
      const lv = levels(h, w), N = lv.reduce((a, b) => a + b, 0), N5 = lv[2];
      const passes = Math.ceil(K / perPrompt);
      const T = Math.min(TMAX, Math.ceil(TPC * Math.min(K, perPrompt)));
      const bb = backbone(h, w);
      const encImg = LE * N * ENC_TOK;
      const decLate = LD * (N * D2 + Q * (2.75 * D2 + 4 * D2 + 2 * d * dff) + 2 * Q * Q * d);
      const lateHead = Q * K * d;
      const late = bb + encImg + N * d + decLate + lateHead;
      const Nf = p5 ? N5 : N;
      const fuseLayer = Nf * ENC_TOK + 3 * Nf * D2 + 3 * T * D2 + 3 * Nf * T * d + T * 4 * D2 + 2 * T * T * d + 2 * T * d * dff;
      const once = p5 ? LE * (N - N5) * ENC_TOK + LD * (N - N5) * D2 : 0;
      const decEarly = LD * (Nf * D2 + Q * (2.75 * D2 + 4 * D2 + 2 * d * dff + 2 * D2) + 2 * Q * Q * d + 2 * T * D2 + 2 * Q * T * d);
      const perPass = LE * fuseLayer + N * T * d + decEarly + Q * T * d;
      const early = bb + once + passes * perPass;
      const text = K * TPC * BERT_TOK;
      return { N, N5, passes, T, bb, late, early, perPass, lateHead, text, ratio: early / late };
    }
    return { cost, levels, TPC };
  })();

  /* ---- per-prompt threshold calibration: simulated scores ---- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { return () => { let x = 0; while (x === 0) x = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u()); }; }
  const PROMPTS = [
    { name: "person", pos: [120, 0.72, 0.10], neg: [160, 0.30, 0.10] },
    { name: "dog", pos: [40, 0.60, 0.12], neg: [80, 0.25, 0.10] },
    { name: "gramophone", pos: [12, 0.33, 0.07], neg: [30, 0.15, 0.06] },
    { name: "red umbrella", pos: [20, 0.50, 0.10], neg: [40, 0.38, 0.09] },
    { name: "unicorn", pos: [0, 0, 0], neg: [50, 0.38, 0.09] }
  ];
  function sample(seed, mult) {
    const u = rng(seed), g = gauss(u), clip = (x) => Math.min(0.99, Math.max(0.01, x));
    return PROMPTS.map(p => ({
      name: p.name,
      pos: Array.from({ length: p.pos[0] * mult }, () => clip(p.pos[1] + p.pos[2] * g())),
      neg: Array.from({ length: p.neg[0] * mult }, () => clip(p.neg[1] + p.neg[2] * g()))
    }));
  }
  const VAL = sample(11, 3), TEST = sample(29, 1);   /* the validation set is three times the test set */
  function counts(s, t) {
    const tp = s.pos.filter(x => x >= t).length, fp = s.neg.filter(x => x >= t).length, fn = s.pos.length - tp;
    return { tp, fp, fn };
  }
  /* smallest threshold (0.01 grid) whose validation precision reaches the target; for a prompt that never reaches it, just above its highest validation score */
  function pickThreshold(s, target) {
    for (let k = 1; k <= 99; k++) {
      const t = k / 100, c = counts(s, t);
      if (c.tp + c.fp > 0 && c.tp / (c.tp + c.fp) >= target) return t;
    }
    const mx = Math.max.apply(null, s.pos.concat(s.neg));
    return Math.min(1, Math.ceil(mx * 100 + 1e-9) / 100 + 0.01);
  }
  function evaluate(perPrompt, globalT, target) {
    const rows = TEST.map((s, i) => {
      const t = perPrompt ? pickThreshold(VAL[i], target) : globalT;
      const c = counts(s, t);
      return { name: s.name, t, tp: c.tp, fp: c.fp, fn: c.fn,
        P: c.tp + c.fp ? c.tp / (c.tp + c.fp) : null, R: s.pos.length ? c.tp / s.pos.length : null };
    });
    const T = rows.reduce((a, r) => ({ tp: a.tp + r.tp, fp: a.fp + r.fp, fn: a.fn + r.fn }), { tp: 0, fp: 0, fn: 0 });
    return { rows, P: T.tp / Math.max(1, T.tp + T.fp), R: T.tp / Math.max(1, T.tp + T.fn), fp: T.fp };
  }

  return { WORDS, WORD_LIST, REGIONS, BG, cos, classify, FU, PROMPTS, VAL, TEST, counts, pickThreshold, evaluate };
})();
/* CORE END */

/* ================= region–text classifier ================= */
const Rt = (function () {
  const TAUS = [0.01, 0.02, 0.03, 0.05, 0.07, 0.1, 0.2];
  const MODES = ["softmax over the words", "softmax over words + background", "sigmoid per word"];
  let mode = 1, vocab = ["dog", "cup", "chair", "bicycle"];
  function drawScene(svg) {
    const ink = css("--ink"), muted = css("--muted"), line = css("--line");
    svgEl("rect", { x: 0, y: 0, width: 470, height: 200, fill: css("--surface") }, svg);
    svgEl("rect", { x: 0, y: 200, width: 470, height: 60, fill: css("--sunk") }, svg);
    svgEl("line", { x1: 0, y1: 200, x2: 470, y2: 200, stroke: line }, svg);
    /* dog */
    const hot = css("--hot");
    svgEl("ellipse", { cx: 92, cy: 178, rx: 46, ry: 22, fill: hot }, svg);
    svgEl("circle", { cx: 146, cy: 158, r: 17, fill: hot }, svg);
    svgEl("ellipse", { cx: 140, cy: 146, rx: 6, ry: 11, fill: hot, transform: "rotate(-25 140 146)" }, svg);
    [62, 78, 108, 124].forEach(x => svgEl("rect", { x: x - 4, y: 190, width: 8, height: 26, rx: 3, fill: hot }, svg));
    svgEl("path", { d: "M47 172 Q30 150 40 140", fill: "none", stroke: hot, "stroke-width": 5, "stroke-linecap": "round" }, svg);
    svgEl("circle", { cx: 152, cy: 154, r: 2.2, fill: ink }, svg);
    /* table and red cup */
    svgEl("rect", { x: 194, y: 166, width: 74, height: 7, fill: muted }, svg);
    [198, 258].forEach(x => svgEl("rect", { x, y: 173, width: 6, height: 45, fill: muted }, svg));
    const bad = css("--bad");
    svgEl("rect", { x: 216, y: 142, width: 20, height: 24, rx: 3, fill: bad }, svg);
    svgEl("path", { d: "M236 148 q9 0 9 7 q0 7 -9 7", fill: "none", stroke: bad, "stroke-width": 3 }, svg);
    /* chair */
    const w3 = css("--w3");
    svgEl("rect", { x: 286, y: 112, width: 8, height: 104, fill: w3 }, svg);
    svgEl("rect", { x: 286, y: 160, width: 46, height: 8, fill: w3 }, svg);
    svgEl("rect", { x: 324, y: 168, width: 7, height: 48, fill: w3 }, svg);
    /* bicycle */
    const acc = css("--accent");
    [[372, 190], [430, 190]].forEach(([x, y]) => svgEl("circle", { cx: x, cy: y, r: 20, fill: "none", stroke: acc, "stroke-width": 4 }, svg));
    svgEl("path", { d: "M372 190 L392 160 L418 160 L430 190 M392 160 L402 190 L418 160 M402 190 L372 190 M388 152 L398 152 M418 160 L414 148 L424 146", fill: "none", stroke: acc, "stroke-width": 3, "stroke-linejoin": "round" }, svg);
  }
  function render() {
    const tau = TAUS[+$("#ovdRtTau").value], thr = +$("#ovdRtThr").value;
    $("#ovdRtTauo").textContent = tau.toFixed(2);
    $("#ovdRtThro").textContent = thr.toFixed(2);
    const svg = $("#ovdRtSvg"); svg.innerHTML = "";
    drawScene(svg);
    const acc = css("--accent"), muted = css("--muted"), surf = css("--surface");
    const res = CORE.REGIONS.map(r => ({ r, c: vocab.length ? CORE.classify(r, vocab, mode, tau) : null }));
    let kept = 0;
    res.forEach(({ r, c }) => {
      const [x, y, w, h] = r.box, on = c && c.p >= thr && (mode !== 1 || c.p > c.pbg);
      svgEl("rect", { x, y, width: w, height: h, fill: "none", stroke: on ? acc : muted, "stroke-width": on ? 2.5 : 1, "stroke-dasharray": on ? "" : "4 4", opacity: on ? 1 : 0.6 }, svg);
      if (on) {
        kept++;
        const label = `${c.label} ${c.p.toFixed(2)}`, lw = 7.2 * label.length + 8;
        svgEl("rect", { x, y: y - 17, width: lw, height: 17, fill: acc }, svg);
        txt(svg, { x: x + 4, y: y - 4.5 }, label, `fill:${surf};font:600 12px var(--font-mono)`);
      }
    });
    const rows = res.map(({ r, c }) => {
      if (!c) return `<tr><td>${r.name}</td><td colspan="4" class="muted">no words chosen</td></tr>`;
      const on = c.p >= thr && (mode !== 1 || c.p > c.pbg);
      const sims = c.sims.map((s, i) => `${vocab[i]} ${s.toFixed(2)}`).join(", ");
      return `<tr class="${on ? "ovd-on" : ""}"><td>${r.name}</td><td>${c.label}</td><td class="num">${c.p.toFixed(2)}</td><td class="num">${mode === 1 ? c.pbg.toFixed(2) : "–"}</td><td class="small">${sims}; bg ${c.bg.toFixed(2)}</td></tr>`;
    }).join("");
    $("#ovdRtTab").innerHTML = `<thead><tr><th>Proposal</th><th>Best word</th><th class="num">Score</th><th class="num">p(bg)</th><th>Cosines (word, background)</th></tr></thead><tbody>${rows}</tbody>`;
    $("#ovdRtOut").textContent = vocab.length
      ? `${MODES[mode]}, τ = ${tau}${mode === 2 ? ` (bias −0.85/τ = ${(-0.85 / tau).toFixed(1)})` : ""}: ${kept} of 8 proposals kept at threshold ${thr.toFixed(2)}.`
      : "Choose at least one word.";
  }
  function setVocab(list) {
    vocab = CORE.WORD_LIST.filter(w => list.indexOf(w) >= 0);
    document.querySelectorAll("#ovdRtVoc input").forEach(cb => { cb.checked = vocab.indexOf(cb.value) >= 0; });
    render();
  }
  function init() {
    $("#ovdRtVoc").innerHTML = CORE.WORD_LIST.map(w => `<label class="check"><input type="checkbox" value="${w}"${vocab.indexOf(w) >= 0 ? " checked" : ""}> ${w}</label>`).join("");
    document.querySelectorAll("#ovdRtVoc input").forEach(cb => cb.addEventListener("change", () => {
      vocab = CORE.WORD_LIST.filter(w => document.querySelector(`#ovdRtVoc input[value="${w}"]`).checked); render();
    }));
    segInit("ovdRtMode", mode, v => { mode = v; render(); });
    ["#ovdRtTau", "#ovdRtThr"].forEach(id => $(id).addEventListener("input", render));
    const P = { ovdRtP0: ["dog", "cup", "chair", "bicycle"], ovdRtP1: ["zebra"], ovdRtP2: ["cat"], ovdRtP3: ["dog", "cat"] };
    Object.keys(P).forEach(id => $("#" + id).addEventListener("click", () => setVocab(P[id])));
    render();
  }
  return { init, render };
})();

/* ================= late against early fusion cost ================= */
const Fu = (function () {
  const KS = [1, 10, 40, 80, 365, 1203, 4000, 20000], KL = ["1", "10", "40", "80 (COCO)", "365 (Objects365)", "1,203 (LVIS)", "4,000", "20,000"], KX = ["1", "10", "40", "80", "365", "1.2k", "4k", "20k"];
  const SIZES = [[640, 640], [800, 1333]];
  let size = 1;
  const G = (x) => x >= 1e12 ? (x / 1e12).toFixed(2) + " TMACs" : (x / 1e9).toFixed(x < 1e9 ? 2 : x < 1e10 ? 1 : 0) + " GMACs";
  function render() {
    const ki = +$("#ovdFuK").value, K = KS[ki], per = +$("#ovdFuPer").value, p5 = $("#ovdFuP5").checked;
    const [h, w] = SIZES[size];
    $("#ovdFuKo").textContent = KL[ki]; $("#ovdFuPero").textContent = per;
    const c = CORE.FU.cost(K, h, w, per, p5);
    $("#ovdFuRes").innerHTML = resHTML([
      ["Late fusion, per image", G(c.late), `backbone ${G(c.bb)}; classifier ${G(c.lateHead)} (900 queries × ${comma(K)} words × 256)`],
      ["Early fusion, per image", G(c.early), `${c.passes} pass${c.passes > 1 ? "es" : ""} × ${G(c.perPass)}, ${c.T} text tokens per pass`],
      ["Early ÷ late", c.ratio.toFixed(c.ratio < 10 ? 2 : 0) + "×", `${comma(c.N)} image tokens${p5 ? `, ${comma(c.N5)} of them fused` : ", all fused"}`],
      ["Text encoder, once per vocabulary", G(c.text), `BERT-base on ${comma(K)} × 6.4 tokens; cached in both designs`]
    ]);
    /* chart: cost per image against vocabulary size, log scales */
    const svg = $("#ovdFuSvg"); svg.innerHTML = "";
    const W = 340, H = 220, L = 52, R = 12, T = 14, B = 40;
    const xs = (i) => L + (W - L - R) * i / (KS.length - 1);
    const all = KS.map(k => CORE.FU.cost(k, h, w, per, p5));
    const lo = 10, hi = Math.max.apply(null, all.map(a => a.early / 1e9)) > 1e5 ? 1e6 : 1e5;
    const ys = (g) => T + (H - T - B) * (1 - (Math.log10(g) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));
    const ink = css("--ink"), muted = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    for (let e = Math.log10(lo); e <= Math.log10(hi); e++) {
      const y = ys(Math.pow(10, e));
      svgEl("line", { x1: L, x2: W - R, y1: y, y2: y, stroke: line }, svg);
      txt(svg, { x: L - 6, y: y + 4, "text-anchor": "end" }, e >= 3 ? `${Math.pow(10, e - 3)} T` : `${Math.pow(10, e)} G`, `fill:${muted};font:12px var(--font-mono)`);
    }
    KS.forEach((k, i) => {
      if (i % 2 === 1 || i === KS.length - 1) txt(svg, { x: xs(i), y: H - B + 16, "text-anchor": "middle" }, KX[i], `fill:${muted};font:12px var(--font-mono)`);
    });
    txt(svg, { x: (L + W - R) / 2, y: H - 6, "text-anchor": "middle" }, "vocabulary size (log)", `fill:${muted};font:12px var(--font-body)`);
    const path = (key, col) => {
      svgEl("path", { d: all.map((a, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)} ${ys(a[key] / 1e9).toFixed(1)}`).join(" "), fill: "none", stroke: col, "stroke-width": 2.5 }, svg);
      all.forEach((a, i) => svgEl("circle", { cx: xs(i), cy: ys(a[key] / 1e9), r: i === ki ? 5 : 2.5, fill: col }, svg));
    };
    path("late", acc); path("early", hot);
    txt(svg, { x: L + 6, y: T + 12 }, "early fusion", `fill:${hot};font:600 12px var(--font-body)`);
    txt(svg, { x: L + 6, y: ys(all[0].late / 1e9) + 18 }, "late fusion", `fill:${acc};font:600 12px var(--font-body)`);
    svg.setAttribute("aria-label", `Cost per image against vocabulary size. At ${KL[ki]} words: late fusion ${G(c.late)}, early fusion ${G(c.early)}.`);
    void ink;
  }
  function init() {
    segInit("ovdFuSize", size, v => { size = v; render(); });
    ["#ovdFuK", "#ovdFuPer"].forEach(id => $(id).addEventListener("input", render));
    $("#ovdFuP5").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= LVIS split explorer (published numbers only) ================= */
const Lv = (function () {
  /* setting: "ov" = LVIS base boxes used in training (rare held out); "zs" = no LVIS boxes in training (zero-shot transfer) */
  const ROWS = [
    { m: "ViLD", bb: "ResNet-50", data: "LVIS base; CLIP ViT-B/32 teacher", set: "ov", split: "val", met: "mask", ap: 22.5, apr: 16.1, src: "ViLD table 3" },
    { m: "ViLD-ensemble", bb: "ResNet-50", data: "LVIS base; CLIP ViT-B/32 teacher", set: "ov", split: "val", met: "mask", ap: 25.5, apr: 16.6, src: "ViLD table 3" },
    { m: "ViLD-ensemble", bb: "EfficientNet-B7", data: "LVIS base; ALIGN teacher", set: "ov", split: "val", met: "mask", ap: 29.3, apr: 26.3, src: "ViLD table 3" },
    { m: "CLIP on cropped proposals", bb: "CLIP ViT-B/32", data: "LVIS base (proposals only)", set: "ov", split: "val", met: "mask", ap: 17.7, apr: 18.9, src: "ViLD table 2; 630× slower" },
    { m: "RegionCLIP", bb: "RN50-C4", data: "CC3M region–text pretraining; LVIS base", set: "ov", split: "val", met: "AP type not stated", ap: 28.2, apr: 17.1, src: "RegionCLIP table 2" },
    { m: "RegionCLIP", bb: "RN50x4-C4", data: "CC3M region–text pretraining; LVIS base", set: "ov", split: "val", met: "AP type not stated", ap: 32.3, apr: 22.0, src: "RegionCLIP table 2" },
    { m: "Box-supervised baseline", bb: "CenterNet2 R50", data: "LVIS base", set: "ov", split: "val", met: "mask", ap: 30.0, apr: 16.3, src: "Detic table 1" },
    { m: "Detic", bb: "CenterNet2 R50", data: "LVIS base + ImageNet-21k image labels for 997 LVIS classes, rare included", set: "ov", split: "val", met: "mask", ap: 32.4, apr: 24.6, src: "Detic table 1" },
    { m: "OWL-ViT", bb: "CLIP ViT-L/14", data: "LVIS base", set: "ov", split: "val", met: "box", ap: 34.7, apr: 25.6, src: "OWL-ViT table 1" },
    { m: "OWLv2 (self-trained + LVIS base)", bb: "CLIP ViT-L/14", data: "WebLI pseudo-boxes, then LVIS base", set: "ov", split: "val", met: "box", ap: 49.4, apr: 44.6, src: "OWLv2 table 1" },
    { m: "OWLv2 (self-trained + LVIS base)", bb: "SigLIP G/14", data: "WebLI pseudo-boxes, then LVIS base", set: "ov", split: "val", met: "box", ap: 47.0, apr: 47.2, src: "OWLv2 table 1" },
    { m: "OWL-ViT", bb: "CLIP ViT-L/14", data: "Objects365 + Visual Genome, LVIS rare names removed", set: "zs", split: "val", met: "box", ap: 34.6, apr: 31.2, src: "OWL-ViT table 1" },
    { m: "OWLv2 (self-trained only)", bb: "CLIP ViT-L/14", data: "WebLI pseudo-boxes (about 2 B images)", set: "zs", split: "val", met: "box", ap: 33.5, apr: 34.9, src: "OWLv2 table 1" },
    { m: "GLIP-T", bb: "Swin-T", data: "Objects365, GoldG, Cap4M", set: "zs", split: "val", met: "box", ap: 17.2, apr: 10.1, src: "GLIP table 3" },
    { m: "GLIP-L", bb: "Swin-L", data: "four detection sets, GoldG, Cap24M", set: "zs", split: "val", met: "box", ap: 26.9, apr: 17.1, src: "GLIP table 3" },
    { m: "Grounding DINO 1.5 Pro", bb: "ViT-L", data: "Grounding-20M (over 20 M images)", set: "zs", split: "val", met: "box", ap: 47.6, apr: 44.6, src: "Grounding DINO 1.5 report" },
    { m: "GLIP-T", bb: "Swin-T", data: "Objects365, GoldG, Cap4M", set: "zs", split: "minival", met: "box", ap: 26.0, apr: 20.8, src: "GLIP table 3" },
    { m: "GLIP-L", bb: "Swin-L", data: "four detection sets, GoldG, Cap24M", set: "zs", split: "minival", met: "box", ap: 37.3, apr: 28.2, src: "GLIP table 3" },
    { m: "Grounding DINO-T", bb: "Swin-T", data: "Objects365, GoldG, Cap4M", set: "zs", split: "minival", met: "box", ap: 27.4, apr: 18.1, src: "Grounding DINO table 3" },
    { m: "Grounding DINO-L", bb: "Swin-L", data: "Objects365, OpenImages, GoldG, Cap4M, COCO, RefCOCO (COCO images are LVIS's images)", set: "zs", split: "minival", met: "box", ap: 33.9, apr: 22.2, src: "Grounding DINO table 3" },
    { m: "YOLO-World-L", bb: "YOLOv8-L + CLIP text", data: "Objects365, GoldG", set: "zs", split: "minival", met: "box", ap: 35.0, apr: 27.1, src: "YOLO-World table 2" },
    { m: "Grounding DINO 1.5 Pro", bb: "ViT-L", data: "Grounding-20M (over 20 M images)", set: "zs", split: "minival", met: "box", ap: 55.7, apr: 56.1, src: "Grounding DINO 1.5 report" }
  ];
  const SETL = { ov: "LVIS base boxes", zs: "no LVIS boxes" };
  let ref = 7, sortBy = 0;
  function why(a, b) {
    const r = [];
    if (a.set !== b.set) r.push(a.set === "ov" ? "trained on LVIS base boxes" : "no LVIS boxes in training");
    if (a.split !== b.split) r.push(`LVIS ${a.split}`);
    if (a.met !== b.met) r.push(a.met === "AP type not stated" ? "AP type not stated" : `${a.met} AP`);
    return r;
  }
  function render() {
    const R0 = ROWS[ref];
    const order = ROWS.map((r, i) => i).sort((i, j) => sortBy === 0 ? ROWS[j].apr - ROWS[i].apr : ROWS[j].ap - ROWS[i].ap);
    const body = order.map(i => {
      const r = ROWS[i], w = why(r, R0), same = !w.length, isRef = i === ref;
      return `<tr class="${isRef ? "ovd-ref" : same ? "ovd-fair" : "ovd-out"}"><td>${r.m}<div class="small muted">${r.bb}</div></td><td class="num">${r.apr.toFixed(1)}</td><td class="num">${r.ap.toFixed(1)}</td><td class="small">${r.data}</td><td class="small">${SETL[r.set]}; ${r.split}; ${r.met}</td><td class="small">${isRef ? "reference" : same ? "comparable" : "differs: " + w.join(", ")}</td></tr>`;
    }).join("");
    $("#ovdLvTab").innerHTML = `<thead><tr><th>Model</th><th class="num">AP<sub>r</sub></th><th class="num">AP</th><th>Training data</th><th>Setting; split; metric</th><th>Against the reference</th></tr></thead><tbody>${body}</tbody>`;
    const fair = ROWS.filter((r, i) => i !== ref && !why(r, R0).length);
    const best = fair.concat([R0]).sort((a, b) => b.apr - a.apr)[0];
    $("#ovdLvOut").textContent = `Reference: ${R0.m} (${R0.bb}), AP_r ${R0.apr.toFixed(1)}. ${fair.length} other row${fair.length === 1 ? " shares" : "s share"} its setting, split and metric; among them the highest AP_r is ${best.m} (${best.bb}) with ${best.apr.toFixed(1)}. Same protocol still leaves backbone and data different.`;
  }
  function init() {
    const sel = $("#ovdLvRef");
    sel.innerHTML = ROWS.map((r, i) => `<option value="${i}">${r.m} · ${r.bb} · ${r.split}</option>`).join("");
    sel.value = String(ref);
    sel.addEventListener("change", () => { ref = +sel.value; render(); });
    segInit("ovdLvSort", sortBy, v => { sortBy = v; render(); });
    render();
  }
  return { init, render, ROWS };
})();

/* ================= per-prompt threshold calibration ================= */
const Th = (function () {
  let per = 0;
  const pct = (x) => x === null ? "–" : (100 * x).toFixed(0) + "%";
  function render() {
    const g = +$("#ovdThG").value, target = +$("#ovdThP").value;
    $("#ovdThGo").textContent = g.toFixed(2); $("#ovdThPo").textContent = (100 * target).toFixed(0) + "%";
    const ev = CORE.evaluate(per === 1, g, target);
    const svg = $("#ovdThSvg"); svg.innerHTML = "";
    const W = 360, L = 96, R = 10, rowH = 34, T = 8, H = T + rowH * ev.rows.length + 26;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const xs = (s) => L + (W - L - R) * s;
    const muted = css("--muted"), line = css("--line"), good = css("--good"), bad = css("--bad"), acc = css("--accent"), ink = css("--ink");
    [0, 0.25, 0.5, 0.75, 1].forEach(s => {
      svgEl("line", { x1: xs(s), x2: xs(s), y1: T, y2: H - 22, stroke: line }, svg);
      txt(svg, { x: xs(s), y: H - 8, "text-anchor": "middle" }, s.toFixed(2), `fill:${muted};font:12px var(--font-mono)`);
    });
    ev.rows.forEach((r, i) => {
      const y0 = T + rowH * i, s = CORE.TEST[i];
      txt(svg, { x: L - 6, y: y0 + rowH / 2 + 4, "text-anchor": "end" }, r.name, `fill:${ink};font:12px var(--font-body)`);
      const dot = (v, k, pos) => {
        const jy = y0 + 6 + ((k * 37) % 11) * 2;
        svgEl("circle", pos ? { cx: xs(v), cy: jy, r: 2.6, fill: good } : { cx: xs(v), cy: jy, r: 2.6, fill: "none", stroke: bad, "stroke-width": 1.2 }, svg);
      };
      s.neg.forEach((v, k) => dot(v, k, false)); s.pos.forEach((v, k) => dot(v, k + 5, true));
      const tx = xs(Math.min(1, r.t));
      svgEl("line", { x1: tx, x2: tx, y1: y0 + 2, y2: y0 + rowH - 2, stroke: acc, "stroke-width": 2.5 }, svg);
    });
    const rows = ev.rows.map(r => `<tr><td>${r.name}</td><td class="num">${r.t > 1 ? "> 1" : r.t.toFixed(2)}</td><td class="num">${r.tp}</td><td class="num">${r.fp}</td><td class="num">${r.fn}</td><td class="num">${pct(r.P)}</td><td class="num">${pct(r.R)}</td></tr>`).join("");
    $("#ovdThTab").innerHTML = `<thead><tr><th>Prompt</th><th class="num">Threshold</th><th class="num">TP</th><th class="num">FP</th><th class="num">FN</th><th class="num">Precision</th><th class="num">Recall</th></tr></thead><tbody>${rows}</tbody>`;
    $("#ovdThOut").textContent = `${per ? `Per-prompt thresholds picked on the validation scores for ${(100 * target).toFixed(0)}% precision` : `One threshold ${g.toFixed(2)} for every prompt`}: test precision ${pct(ev.P)}, recall ${pct(ev.R)}, ${ev.fp} false positives in all.`;
    svg.setAttribute("aria-label", `Test scores of five prompts with ${per ? "per-prompt thresholds" : "one global threshold"}; overall precision ${pct(ev.P)}, recall ${pct(ev.R)}.`);
  }
  function init() {
    segInit("ovdThMode", per, v => { per = v; render(); });
    ["#ovdThG", "#ovdThP"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= flashcards ================= */
const CARDS = [
  ["Why can't a closed-set detector add a class without training?", "Its last layer is W ∈ R^((K+1)×d): one learned row per class, trained on that class's boxes. No row exists for an unlabelled class, and a row learned from a few boxes is weak. Proposals (objectness) transfer to new classes; the classifier does not."],
  ["The open-vocabulary move in one line?", "Replace the class rows by text embeddings of the class names, normalize, score by cosine / τ. The vocabulary becomes an input typed at test time; the work is making region features live in the text space."],
  ["OV-LVIS protocol?", "Train on boxes of LVIS's 866 frequent + common classes; hold out the 337 rare classes; report AP_r (and overall AP) with all 1,203 names offered at once. OV-COCO: 48 base / 17 novel, novel AP50, generalized setting."],
  ["ViLD in four parts?", "Class-agnostic RPN; region embedding classified against CLIP text embeddings at τ = 0.01; a learned background embedding; L1 distillation of CLIP crop embeddings (1× and 1.5× crops) into region embeddings for all proposals (weight 0.5). ResNet-50: AP_r 10.1 (text only) → 16.1."],
  ["Why does distillation help novel classes?", "Text-only training labels unannotated novel objects as background. Distillation gives every proposal, labelled or not, CLIP's crop embedding as a target, which sits near the object's true text embedding."],
  ["Cropping + CLIP vs ViLD?", "Cropped CLIP: 18.9 AP_r but 16.0 AP_f and 630× the runtime (one CLIP pass per proposal, no localization training). ViLD: 16.1 AP_r, 28.3 AP_f, one detector pass."],
  ["Detic's trick?", "Co-train on image-labelled data (ImageNet-21k); apply each image label to the largest proposal only (BCE, weight 0.1). Max-size covers 92.8% of objects. OV-LVIS AP_r 16.3 → 24.6 (CenterNet2 R50), but rare classes had image labels."],
  ["OWL-ViT architecture?", "Contrastive image–text ViT with pooling removed; each output token gets a box MLP and a class embedding scored against text (or image-exemplar) queries; DETR matching loss, focal sigmoid. B/32 at 768 px → 576 boxes. L/14: 31.2 AP_r zero-shot."],
  ["OWLv2 / OWL-ST recipe?", "OWL-ViT pseudo-labels ~10 B WebLI images with n-grams (≤ 10 words) of each alt-text as queries; keep boxes > 0.1, images with a box > 0.3 (~2 B); train with 50% patch drop, top-10% objectness, mosaics. L/14 AP_r 34.9; fine-tuned 44.6 but ODinW13 53.0 → 50.1."],
  ["GLIP's reformulation?", "Detection as phrase grounding: prompt 'person. bicycle. …', logits S = OPᵀ between N regions and M tokens, all sub-word tokens of a matched phrase positive, focal sigmoid loss; deep fusion (cross-attention) in the last layers. 256-token prompts: LVIS needs ⌈1,203/40⌉ = 31 passes."],
  ["Grounding DINO's three fusion points?", "Feature enhancer (6 layers: image deformable self-attn, text self-attn, bidirectional cross-attn); language-guided query selection (top 900 image tokens by max similarity to text); cross-modality decoder (self, image cross, text cross, FFN). Plus masked sub-sentence text."],
  ["YOLO-World's 'prompt then detect'?", "Fixed vocabulary → CLIP text embeddings computed once and folded into the neck and head weights; text encoder removed. YOLO-World-L: 35.0 AP, 27.1 AP_r on LVIS minival at 52.0 FPS (V100), vs 17.6 FPS unfolded; Grounding DINO-T 1.5 FPS."],
  ["Early vs late fusion cost?", "Late: C_img + Q·K·d (text offline). Early: C_bb + ⌈K/k⌉·C_pass, because fused image layers depend on the prompt. Our count at 800×1333: LVIS late ≈ 288 GMACs, early ≈ 7.8 TMACs (27×)."],
  ["AP_fixed and AP_pool?", "LVIS's 300-per-image cap ranks boxes across classes, so AP depends on cross-class calibration. AP_fixed: no per-image cap, top 10,000 per class over the dataset; invariant to per-class score rescaling (Mask R-CNN 22.3 → 25.5). AP_pool: one PR curve over all classes; measures calibration."]
];

/* ================= quiz ================= */
const QS = [
  { id: "closed", type: "single", diff: 1,
    stem: "<p>A Faster R-CNN trained on COCO's 80 classes must also detect forklifts. Why can't you just add \"forklift\" to its class list at test time?</p>",
    options: [
      ["The region proposal network cannot propose boxes for objects it was not trained on.", "Objectness transfers reasonably well to new classes, because it is learned from all classes together; proposals are not the main obstacle."],
      ["Each class is a learned row of the classification layer, trained on that class's boxes; there is no row for forklift, and nothing at test time can create one.", "Correct. Open-vocabulary detectors replace these rows by text embeddings, which can be computed for any word."],
      ["NMS would suppress the forklift boxes.", "NMS removes duplicates of the same class; it does not depend on which classes exist."],
      ["COCO's evaluation caps the number of classes at 80.", "The evaluation is not the constraint; the model's classifier is."]
    ], correct: [1],
    explain: "<p>The classifier W has K + 1 learned rows. Computing W from words removes the closed list.</p>" },
  { id: "owltok", type: "numeric", diff: 1,
    stem: "<p>OWL-ViT with a ViT-B/16 image encoder runs at 768 × 768 pixels. Every output token predicts one box. How many boxes does it predict per image?</p>",
    answer: 2304, tol: 0, unit: "boxes",
    mistakes: { 576: "That is a ViT-B/32 at 768 px (24 × 24 patches).", 2305: "OWL-ViT drops the pooled token; boxes come from the patch tokens only.", 48: "48 is the number of patches per side; the grid is 48 × 48.", 3600: "That is ViT-L/14 at 840 px (60 × 60)." },
    explain: "<p>768 / 16 = 48 patches per side, 48 × 48 = 2,304 tokens, one box and one class embedding each.</p>" },
  { id: "vildgain", type: "single", diff: 2,
    stem: "<p>On OV-LVIS with ResNet-50, ViLD-text reaches 10.1 AP<sub>r</sub> and ViLD (text plus distillation) 16.1. What best explains the gain?</p>",
    options: [
      ["Distillation adds the rare classes' boxes to training.", "No rare boxes are used; the rare classes stay held out."],
      ["In text-only training, unannotated rare objects are trained towards background; distilling CLIP's crop embeddings on all proposals pulls their region embeddings towards their true text embeddings.", "Correct. The distillation target exists for every proposal, labelled or not."],
      ["Distillation makes the temperature larger, so scores are better calibrated.", "The temperature is fixed (0.01); distillation changes the region embeddings."],
      ["CLIP's text encoder is fine-tuned during distillation.", "The text embeddings stay fixed; the student is the detector's region head."]
    ], correct: [1],
    explain: "<p>That is also why ViLD loses some frequent-class AP (32.5 → 28.3): the two losses pull differently, and the ensemble with two heads recovers it.</p>" },
  { id: "fair", type: "multi", diff: 2,
    stem: "<p>Which of these pairs of published LVIS numbers can be compared directly as a measure of method quality? Select all that apply.</p>",
    options: [
      ["GLIP-L's 28.2 AP<sub>r</sub> on minival and OWLv2's 44.6 AP<sub>r</sub> on val after LVIS-base fine-tuning.", "Different split (minival against val) and different setting (no LVIS boxes against LVIS base boxes)."],
      ["ViLD's 16.1 and ViLD-ensemble's 16.6 mask AP<sub>r</sub> on OV-LVIS val, both with ResNet-50.", "Correct: same setting, split, metric and backbone."],
      ["Detic's 24.6 and ViLD's 16.1 mask AP<sub>r</sub> on OV-LVIS val.", "Same protocol, but Detic also had ImageNet image labels for the rare classes and a different detector; the number mixes method and supervision."],
      ["GLIP-L's 37.3 AP on minival and 26.9 AP on val.", "Same model, two splits: the gap shows how different the splits are."],
      ["YOLO-World-L's 27.1 and Grounding DINO-T's 18.1 AP<sub>r</sub>, both zero-shot on minival with box AP.", "Correct as a comparison of setting, split and metric; backbones and data differ (both used Objects365 and GoldG; Grounding DINO-T also Cap4M), so read it as a system comparison."]
    ], correct: [1, 4],
    explain: "<p>Check setting (LVIS base boxes or not), split (val or minival), metric (box or mask), and then backbone and data.</p>" },
  { id: "passes", type: "numeric", diff: 2,
    stem: "<p>GLIP fits 40 LVIS class names into one 256-token prompt and runs the model once per prompt. How many forward passes does it need per image for all 1,203 LVIS classes?</p>",
    answer: 31, tol: 0, unit: "passes",
    mistakes: { 30: "1,203 / 40 = 30.075; the last 3 classes still need their own prompt, so round up.", 1: "Only a late-fusion model can score all classes in one pass.", 5: "That would be 256 tokens per class; the question gives 40 classes per prompt." },
    explain: "<p>⌈1,203 / 40⌉ = 31. With deep fusion each pass recomputes the fused image layers, which is why GLIP-T runs at 0.12 images per second on LVIS.</p>" },
  { id: "onew", type: "single", diff: 1,
    stem: "<p>A region classifier uses a softmax over the typed vocabulary, with no background class. You type a single word, \"zebra\", and run it on a photo of a kitchen. What score does every proposal get for \"zebra\"?</p>",
    options: [
      ["About 0, because nothing looks like a zebra.", "The softmax compares zebra only with the other offered words; there are none."],
      ["Exactly 1, because a softmax over one class always gives 1.", "Correct. This is why ViLD adds a learned background embedding: the softmax needs a 'none of these' option."],
      ["0.5, the sigmoid's midpoint.", "That would be a sigmoid with zero logit; this is a softmax."],
      ["It depends on the temperature.", "The temperature scales logits, but with one class the softmax is 1 at any temperature."]
    ], correct: [1],
    explain: "<p>In the region–text widget, \"Only zebra\" with \"Softmax over words\" labels all eight proposals with 1.00.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>A colleague writes the scoring step of an open-vocabulary detector:</p><pre>def score(regions, words, tau=0.01):   # regions: (R, d), words: list of str\n    t = F.normalize(text_encoder(words), dim=-1)      # (K, d)\n    r = F.normalize(region_head(regions), dim=-1)     # (R, d)\n    p = (r @ t.T / tau).softmax(dim=-1)                # (R, K)\n    keep = p.max(dim=-1).values > 0.5\n    return p, keep</pre><p>Users report many confident false boxes when they search for a single rare object. What is the main problem?</p>",
    options: [
      ["The embeddings should not be normalized.", "Normalization is correct: scores should be cosines."],
      ["The softmax runs over the typed words only, with no background or 'none' option, so a single-word query gives every region probability 1 and passes the 0.5 threshold.", "Correct. Add a learned background logit (as ViLD) or use per-word sigmoid scores with a learned bias, and fit thresholds per prompt."],
      ["τ = 0.01 is too small and makes training unstable.", "ViLD uses exactly 0.01; small temperatures are needed because cosines differ by only a few tenths."],
      ["The softmax should run over regions (dim=0).", "That would make regions compete for each word, which is not how detection scores work."]
    ], correct: [1],
    explain: "<p>With K = 1, softmax(z) = 1 for every region, whatever it shows.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first public version, earliest first.</p>",
    items: ["Zero-shot detection with word embeddings (Bansal et al.)", "OVR-CNN: open-vocabulary detection from captions", "ViLD: distilling CLIP into a detector", "GLIP: detection as phrase grounding", "OWL-ViT: open-vocabulary detection with a plain ViT", "Grounding DINO", "YOLO-World"],
    start: [3, 6, 1, 5, 0, 4, 2],
    explain: "<p>April 2018 → November 2020 → April 2021 → December 2021 → May 2022 → March 2023 → January 2024 (arXiv dates).</p>" },
  { id: "fusion", type: "multi", diff: 3,
    stem: "<p>Which statements about early fusion (GLIP, Grounding DINO) compared with late fusion (ViLD, OWL-ViT, YOLO-World) are correct? Select all that apply.</p>",
    options: [
      ["Early fusion lets the prompt change the image features before boxes are chosen, which helps attributes and relations such as \"the red cup on the left\".", "Correct: \"red\" can steer which image features are enhanced and which queries are selected, which a fixed region embedding cannot do."],
      ["With early fusion, the text encoder's outputs for a fixed vocabulary cannot be cached.", "They can: the text encoder's output does not depend on the image. What cannot be reused is the fused image side, which depends on the prompt."],
      ["With early fusion, cost per image grows roughly linearly with the number of prompt chunks needed for the vocabulary.", "Correct: each chunk re-runs the fused encoder and decoder."],
      ["Early fusion by itself raises AP on rare classes, because the text tokens carry the concept.", "Rare-class accuracy depends mostly on training data: Grounding DINO-T's AP<sub>r</sub> trails GLIP-T's at the same data."],
      ["A late-fusion model with a fixed vocabulary can fold the text embeddings into its weights and drop the text encoder.", "Correct: YOLO-World's re-parameterization."]
    ], correct: [0, 2, 4],
    explain: "<p>Fusion routes information; data supplies concepts. Repeating fusion per prompt is what makes large vocabularies expensive.</p>" },
  { id: "detic", type: "single", diff: 3,
    stem: "<p>Detic applies each ImageNet image label to one proposal. Why the largest proposal rather than the one the detector currently scores highest for that class?</p>",
    options: [
      ["The largest proposal is always exactly the object's box.", "Not always; but Detic measured that it covers 92.8% of target objects on an annotated subset."],
      ["For classes without boxes the current scores are unreliable, so choosing by score is circular and reinforces early mistakes; ImageNet objects are usually large and central, so the largest proposal usually covers them, and the label only needs to train the classifier.", "Correct. Localization is learned from detection data; image labels only teach the classifier side."],
      ["The largest proposal has the highest objectness by definition.", "Size and objectness are different quantities."],
      ["Small proposals cannot be classified by CLIP text embeddings.", "Any region can be classified; the issue is which region the label belongs to."]
    ], correct: [1],
    explain: "<p>On OV-LVIS: max-size 24.6 AP<sub>r</sub>, prediction-based assignment (YOLO9000-style) 20.4, self-training 15.6.</p>" },
  { id: "apfixed", type: "single", diff: 3,
    stem: "<p>You rescale one rare class's scores with a strictly increasing function \\(g_c\\), leaving all other classes unchanged. Which metric is guaranteed not to change?</p>",
    options: [
      ["LVIS AP with the 300-detections-per-image cap.", "The cap ranks boxes across classes, so raising a class's scores lets more of its boxes survive the cap."],
      ["AP<sub>fixed</sub>: per-class AP with the top 10,000 detections per class over the dataset and no per-image cap.", "Correct. Each class's AP depends only on the order of its own detections, and it has its own budget."],
      ["AP<sub>pool</sub>: one precision–recall curve over all classes pooled.", "AP<sub>pool</sub> is designed to change: it measures how scores compare across classes."],
      ["None of them.", "AP<sub>fixed</sub> is invariant by construction."]
    ], correct: [1],
    explain: "<p>Dave et al.: moving a Mask R-CNN baseline to AP<sub>fixed</sub> raised it from 22.3 to 25.5, and shrank the federated loss's advantage from 2.4 to 0.8 points.</p>" },
  { id: "pcat", type: "numeric", diff: 3,
    stem: "<p>A region has cosine 0.83 with the text embedding of \"cat\" and 0.69 with the learned background embedding. The vocabulary is only {cat}, scored with a softmax over cat and background at τ = 0.05. What is p(cat)? Give two decimals.</p>",
    answer: 0.94, tol: 0.01, unit: "",
    mistakes: { 1: "That is the softmax over the word alone, without background.", 0.5: "The two logits differ by (0.83 − 0.69)/0.05 = 2.8, not 0.", 0.53: "You forgot to divide by the temperature: σ(0.14) ≈ 0.53." },
    explain: "<p>p = 1 / (1 + e<sup>−(0.83−0.69)/0.05</sup>) = 1 / (1 + e<sup>−2.8</sup>) = 0.94. The dog region in the widget is labelled cat with this kind of confidence: a similar absent concept beats the background.</p>" },
  { id: "yolow", type: "single", diff: 2,
    stem: "<p>What does YOLO-World's re-parameterization for deployment do?</p>",
    options: [
      ["It quantizes the text encoder to 8 bits.", "The text encoder is removed, not quantized."],
      ["It computes the fixed vocabulary's CLIP text embeddings once and folds them into the weights of the neck and the classification layers, so the deployed model has no text encoder and runs like a closed-set YOLO.", "Correct. On a V100 this took YOLO-World-L from 17.6 to 52.0 images per second."],
      ["It merges the image and text encoders into one network so any prompt works at full speed.", "Changing the vocabulary needs a new export; only a fixed vocabulary runs at full speed."],
      ["It replaces CLIP's text encoder with BERT.", "Its ablation found frozen CLIP text embeddings better than BERT (22.4 against 14.6 AP)."]
    ], correct: [1],
    explain: "<p>Open-vocabulary at export time, closed-set at run time.</p>" },
  { id: "absent", type: "multi", diff: 3,
    stem: "<p>Your Grounding DINO deployment draws confident boxes for \"forklift\" on warehouse images that contain no forklift (pallet jacks are there). Which measures address this? Select all that apply.</p>",
    options: [
      ["Fit a threshold for the forklift prompt on in-domain validation images that include many images without forklifts.", "Correct: per-prompt thresholds, measured on negatives."],
      ["Fine-tune with images where \"forklift\" is offered as a prompt and no box is the right answer (hard negatives such as pallet jacks).", "Correct: the model only learns to say no when asked questions whose answer is no, as in SAM 3's data engine."],
      ["Add an image-level presence check (a SAM 3-style presence score, or a second classifier) and multiply or gate the box scores.", "Correct: separates 'is it here' from 'where'."],
      ["Lower the temperature so scores become more decisive.", "That makes look-alike scores more extreme too; it does not separate forklift from pallet jack."],
      ["Put more class names in the same prompt so the softmax spreads probability.", "Grounding DINO scores tokens with sigmoids; adding names does not dilute a sigmoid, and it adds cost and context leakage."]
    ], correct: [0, 1, 2],
    explain: "<p>Absent concepts are the main production failure of open-vocabulary detectors; fix it with negatives in data, image-level presence decisions and per-prompt operating points.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how ViLD detects a class it never saw a box for. Why does it need a learned background embedding, and why does distillation help the novel classes?",
    model: `<p><b>Classifier from text.</b> ViLD keeps a two-stage detector with a class-agnostic RPN (objectness transfers to new classes) and replaces the K-way classifier by CLIP text embeddings of the class names. A region embedding r (RoIAlign + head + projection) is scored by cos(r, t_k)/τ with τ = 0.01; new names are added at test time.</p>
<p><b>Background.</b> The softmax needs a "none of these" option or it assigns every proposal to the nearest offered word (with one word, probability 1). No text describes the mixture of walls, parts and unlabelled objects that background proposals contain, so ViLD learns e_bg as a free vector.</p>
<p><b>Distillation.</b> With text-only training, novel objects in training images have no boxes and are matched to background, so the model learns to suppress them (AP_r 10.1). ViLD adds an L1 loss between region embeddings and CLIP's image embeddings of 1× and 1.5× crops, for precomputed proposals, labelled or not. CLIP's crop embedding of a gramophone lies near the text "gramophone", so the region embedding inherits that: AP_r 16.1 (ResNet-50), 26.3 with EfficientNet-B7 and ALIGN. Cropping at test time gets 18.9 AP_r but 630× the runtime and poor frequent-class AP (16.0 vs 28.3).</p>`,
    must: ["Text embeddings replace the class weights; class-agnostic proposals", "Learned background embedding and why the word 'background' fails", "Novel objects labelled background in text-only training; distillation counteracts it"],
    nice: ["τ = 0.01 and why it must be small", "Numbers: 10.1 → 16.1 AP_r; cropping 18.9 but 630× slower"],
    senior: ["Explains the AP_f drop (32.5 → 28.3) as the two losses pulling differently, and the ensemble as the fix"],
    flags: ["Says the rare classes' boxes are used in training", "Thinks the detector crops and runs CLIP at test time"],
    follow: ["What would happen with a sigmoid per class instead of a softmax?", "Why 1.5× crops for the teacher?", "How would you use a stronger teacher?"] },
  { id: "glipm", code: "M", label: "Derivation", diff: 3,
    prompt: "Write GLIP's classification for detection as grounding: the logits, the target matrix for the prompt \"person. traffic light. dog.\", the loss, and the test-time class score. Then derive how the cost per image grows with vocabulary size for GLIP compared with a late-fusion detector.",
    model: `<p><b>Logits.</b> S = OPᵀ ∈ R^{N×M} for N region features O and M token features P (after deep fusion); p̂ = σ(S).</p>
<p><b>Target.</b> Tokens: [person][.][traffic][light][.][dog][.]. A person region: 1 at position 1; a traffic-light region: 1 at positions 3 and 4; a background region: all zeros (no background class). Every sub-word of a matched phrase is positive; separators and other names negative.</p>
<p><b>Loss and score.</b> Focal sigmoid loss over all N×M entries; class score = mean of its tokens' probabilities (0.9 and 0.6 → 0.75).</p>
<p><b>Cost.</b> Prompts hold 256 tokens, so k = 40 names per prompt and ⌈K/40⌉ passes; each pass recomputes the fused image layers: C_early = C_bb + ⌈K/k⌉ C_pass. Late: C_late = C_img + QKd. With the lesson's count at 800×1333: C_pass ≈ 250 GMACs, C_late ≈ 288; LVIS (31 passes) ≈ 7.8 TMACs, 27× late fusion; published: GLIP-T 0.12 vs YOLO-World-L 52.0 images/s on LVIS.</p>`,
    must: ["S = OPᵀ with sigmoid", "Token-level target with all sub-words of a phrase positive; background = no positives", "Cost ∝ number of prompt chunks for early fusion vs one dot product per class for late"],
    nice: ["Phrase score as mean over tokens", "256-token limit, 40 names per prompt, 31 passes"],
    senior: ["Points out the text encoder output can be cached but the fused image side cannot; mentions fusing only coarse levels or folding the vocabulary as remedies"],
    flags: ["Adds a background class to GLIP's sigmoid outputs", "Claims early fusion cost is independent of vocabulary size"],
    follow: ["How does grounding data enter the same loss?", "Why does Grounding DINO mask attention between class names?", "How would you serve 5,000 classes with Grounding DINO?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare OWLv2, YOLO-World and Grounding DINO for three products: (a) offline auto-labelling of 2 million warehouse images with 60 classes, (b) a robot that follows spoken commands like \"the blue box under the table\", (c) a 30 fps edge camera that must find 20 fixed object types.",
    model: `<p><b>Properties.</b> OWLv2: late fusion, ViT tokens as queries, image-exemplar queries, strong long tail from self-training on ~2 B web images (34.9 AP_r zero-shot, L/14). YOLO-World: late fusion folded into weights, 52 images/s on a V100, 27.1 AP_r on minival. Grounding DINO: early fusion, best with phrases and attributes, cost per prompt chunk (1.5 images/s on LVIS), weak rejection of absent concepts.</p>
<p><b>(a)</b> Accuracy over speed, fixed vocabulary, offline: OWLv2 L/14 or Grounding DINO (60 classes = 2 prompts) or Grounding DINO 1.5 Pro via API; per-class thresholds on a reviewed sample; train a small detector on the result.</p>
<p><b>(b)</b> Compositional, dynamic prompts, latency moderate: Grounding DINO (or a grounded language model, 12.6) for the referring part, with a presence check and a "not found" answer.</p>
<p><b>(c)</b> Fixed small vocabulary at 30 fps: YOLO-World with the vocabulary folded in, or better a closed-set YOLO trained on auto-labelled data; measure on the device.</p>`,
    must: ["Late vs early fusion and what each costs", "Matches the vocabulary's size and dynamism to the design", "Recommends auto-labelling + small detector where the vocabulary is fixed"],
    nice: ["Image-exemplar queries (OWL)", "Absent-concept rejection for the robot"],
    senior: ["Per-prompt calibration and measuring precision on images without each concept; device latency measurement"],
    flags: ["Picks Grounding DINO for 30 fps edge with a large vocabulary", "Ignores thresholds/calibration"],
    follow: ["What changes if the edge vocabulary changes weekly?", "How would you evaluate (b) offline?", "How do licences and API access affect the choice?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switched your open-vocabulary detector's vocabulary from COCO's 80 names to 1,200 product names. With the same 0.3 threshold, recall collapsed for some products and false positives exploded for others; the model now also runs much slower. Diagnose and fix.",
    model: `<p><b>Scores are not comparable across vocabularies or prompts.</b> With softmax scoring, each probability is spread over more competitors, so all scores drop; similar names steal from each other. With sigmoid scoring, each product name has its own scale: distinctive names score high (false positives on look-alikes), rare or odd names low (missed). One global threshold cannot fit all.</p>
<p><b>Fix scoring:</b> per-prompt thresholds fitted on in-domain validation images, including images without each product; rewrite poor prompts (caption-like words, synonyms); merge near-duplicates; consider exemplar queries for products without good names.</p>
<p><b>Speed:</b> an early-fusion model splits 1,200 names into ⌈1,200/40⌉ = 30 prompts and re-runs fused layers each time (cost ∝ chunks). Use a late-fusion model, fold the vocabulary (YOLO-World), or use the large model offline to auto-label and train a closed-set detector.</p>
<p><b>Also check:</b> the 300-per-image cap if evaluating with LVIS-style AP (rare products cut), and whether product identity is really a retrieval problem (detect "product", then embed and search).</p>`,
    must: ["Per-prompt score scales / softmax dilution", "Per-prompt thresholds on in-domain data with negatives", "Early fusion cost per prompt chunk"],
    nice: ["Prompt rewriting and exemplars", "Detect-then-retrieve design for products"],
    senior: ["Mentions the per-image cap / cross-class calibration effect on evaluation"],
    flags: ["Just lowers the global threshold", "Blames the GPU without counting passes"],
    follow: ["How many validation images per product do you need?", "How do you detect that a prompt rewrite helped?", "When would you fine-tune instead?"] },
  { id: "design", code: "S", label: "System design", diff: 3,
    prompt: "Design a pipeline that uses open-vocabulary models to build a detector for 150 new industrial part types, deployed on edge cameras at 25 fps, with a two-week labelling budget of 2 annotators.",
    model: `<ol><li><b>Probe:</b> on 300 labelled images, run OWLv2, Grounding DINO (1.5 Pro if API allowed) and YOLO-World with candidate prompts per part (names, synonyms, descriptions) and image exemplars; measure per-prompt precision/recall, including images without each part.</li>
<li><b>Choose prompts and thresholds</b> per part for high precision; parts with no working prompt go to exemplar queries or manual labelling.</li>
<li><b>Auto-label</b> the unlabelled pool offline with the best model (cost is paid once), keep boxes above per-part thresholds, and send uncertain boxes, rare parts and a random audit sample to the annotators.</li>
<li><b>Train</b> a closed-set YOLO/RT-DETR on reviewed labels; iterate: run the student, mine disagreements with the teacher, review those.</li>
<li><b>Deploy and monitor:</b> per-class thresholds on a held-out set, latency on the device, drift checks; new part types restart the loop for those classes.</li></ol>
<p><b>Why:</b> the open-vocabulary model provides a vocabulary and pseudo-labels; the student provides speed and calibration. Data engines in full: lesson 16.2.</p>`,
    must: ["Evaluate prompts and models on in-domain data first", "Auto-label offline + human review of uncertain/audit samples", "Train a small closed-set detector for the edge"],
    nice: ["Exemplar queries for parts without good names", "Iterative mining of disagreements"],
    senior: ["Budget arithmetic for annotation and a plan for parts where zero-shot fails (domain gap)"],
    flags: ["Deploys Grounding DINO on the edge camera directly", "Trusts pseudo-labels without audit"],
    follow: ["How do you estimate pseudo-label precision cheaply?", "What if some parts look identical except for a printed code?", "How do you add part type 151 next month?"] }
];


/* ================= boot ================= */
Course.lesson({
  id: "m12-l03",
  setup() {
    if ($("#ovdRt")) Rt.init();
    if ($("#ovdFu")) Fu.init();
    if ($("#ovdLv")) Lv.init();
    if ($("#ovdTh")) Th.init();
    Course.onTheme(() => {
      if ($("#ovdRt")) Rt.render();
      if ($("#ovdFu")) Fu.render();
      if ($("#ovdLv")) Lv.render();
      if ($("#ovdTh")) Th.render();
    });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
