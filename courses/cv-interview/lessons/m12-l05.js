/* Lesson 12.5 · Document understanding */
(function () {
"use strict";
const { $, css, svgEl, segInit, escapeHTML } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };

/* ================= CTC step-through ================= */
const CTC = {
  SYM: ["–", "t", "o"],
  collapse(path) { let out = "", prev = -1; for (const s of path) { if (s !== prev && s !== 0) out += CTC.SYM[s]; prev = s; } return out; },
  /* exact probability of every labelling, by enumerating all K^T paths (729 here) */
  enumerate(P) {
    const T = P.length, K = P[0].length, map = new Map();
    const rec = (t, path, p) => {
      if (t === T) { const l = CTC.collapse(path); map.set(l, (map.get(l) || 0) + p); return; }
      for (let k = 0; k < K; k++) rec(t + 1, path.concat(k), p * P[t][k]);
    };
    rec(0, [], 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  },
  greedy(P) {
    const path = P.map(r => r.indexOf(Math.max(...r)));
    return { path, label: CTC.collapse(path), p: path.reduce((a, k, t) => a * P[t][k], 1) };
  },
  /* forward algorithm over the extended label l' = (–, l1, –, l2, …, –) */
  forward(P, label) {
    const lab = [0]; for (const ch of label) { lab.push(CTC.SYM.indexOf(ch)); lab.push(0); }
    const S = lab.length, T = P.length, A = [];
    for (let t = 0; t < T; t++) {
      A.push(new Array(S).fill(0));
      for (let s = 0; s < S; s++) {
        let v;
        if (t === 0) v = s < 2 ? 1 : 0;
        else {
          v = A[t - 1][s] + (s > 0 ? A[t - 1][s - 1] : 0);
          if (s > 1 && lab[s] !== 0 && lab[s] !== lab[s - 2]) v += A[t - 1][s - 2];
        }
        A[t][s] = v * P[t][lab[s]];
      }
    }
    return { lab, A, p: A[T - 1][S - 1] + (S > 1 ? A[T - 1][S - 2] : 0) };
  },
  /* prefix beam search: each prefix keeps (prob ending in blank, prob ending in a label) */
  beam(P, W) {
    let beams = new Map([["", [1, 0]]]); const hist = [];
    for (const row of P) {
      const nb = new Map(), add = (k, b, n) => { const v = nb.get(k) || [0, 0]; v[0] += b; v[1] += n; nb.set(k, v); };
      for (const [pre, [pb, pnb]] of beams) {
        add(pre, (pb + pnb) * row[0], 0);
        for (let k = 1; k < row.length; k++) {
          const c = CTC.SYM[k];
          if (c === pre.slice(-1)) { add(pre, 0, pnb * row[k]); add(pre + c, 0, pb * row[k]); }
          else add(pre + c, 0, (pb + pnb) * row[k]);
        }
      }
      beams = new Map([...nb.entries()].sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).slice(0, W));
      hist.push([...beams.entries()].map(([k, v]) => [k, v[0] + v[1]]));
    }
    const best = hist[hist.length - 1][0];
    return { label: best[0], p: best[1], hist };
  }
};
const CTC_PRESETS = [
  { name: "Clear reading", P: [[.05, .9, .05], [.1, .85, .05], [.05, .05, .9], [.8, .05, .15], [.05, .05, .9], [.1, .05, .85]] },
  { name: "No blank between the o's", P: [[.05, .9, .05], [.05, .1, .85], [.05, .05, .9], [.1, .05, .85], [.15, .05, .8], [.85, .05, .1]] },
  { name: "Greedy misreads", P: [[.1, .85, .05], [.15, .1, .75], [.6, .05, .35], [.5, .05, .45], [.5, .05, .45], [.55, .05, .4]] }
];
const Ctc = (function () {
  let pi = 2, W = 2, tgt = 1, t = 6;
  const TG = ["to", "too"];
  function render() {
    const P = CTC_PRESETS[pi].P, T = P.length, svg = $("#du5CtcSvg"); clear(svg);
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), hot = css("--hot"), line = css("--line");
    const g = CTC.greedy(P), fw = CTC.forward(P, TG[tgt]), bm = CTC.beam(P, W), ex = CTC.enumerate(P);
    const x0 = 96, cw = 72, top = 34, ch = 30;
    txt(svg, { x: 10, y: 20, "font-size": 13 }, "Frame probabilities (softmax over –, t, o)", `fill:${muted}`);
    for (let f = 0; f < T; f++) txt(svg, { x: x0 + f * cw + cw / 2, y: top - 2, "text-anchor": "middle", "font-size": 12 }, "t = " + (f + 1), `fill:${f < t ? ink : muted}`);
    CTC.SYM.forEach((s, k) => {
      txt(svg, { x: x0 - 14, y: top + k * ch + 20, "text-anchor": "end", "font-size": 14, "font-family": "var(--font-mono)" }, s === "–" ? "blank –" : s, `fill:${ink}`);
      for (let f = 0; f < T; f++) {
        const p = P[f][k], on = f < t;
        svgEl("rect", { x: x0 + f * cw + 2, y: top + k * ch + 2, width: cw - 4, height: ch - 4, rx: 4, fill: acc, "fill-opacity": on ? (0.08 + 0.8 * p).toFixed(2) : 0.05, stroke: on && g.path[f] === k ? hot : line, "stroke-width": on && g.path[f] === k ? 2.5 : 1 }, svg);
        txt(svg, { x: x0 + f * cw + cw / 2, y: top + k * ch + 20, "text-anchor": "middle", "font-size": 13, "font-family": "var(--font-mono)" }, p.toFixed(2), `fill:${on ? ink : muted}`);
      }
    });
    /* forward lattice for the chosen target */
    const lt = top + 3 * ch + 44, lch = 26, lab = fw.lab;
    txt(svg, { x: 10, y: lt - 12, "font-size": 13 }, `Forward variables α for "${TG[tgt]}" (extended label, ${lab.length} states)`, `fill:${muted}`);
    lab.forEach((k, s) => {
      txt(svg, { x: x0 - 14, y: lt + s * lch + 17, "text-anchor": "end", "font-size": 13, "font-family": "var(--font-mono)" }, (k === 0 ? "–" : CTC.SYM[k]) + " (" + (s + 1) + ")", `fill:${ink}`);
      for (let f = 0; f < T; f++) {
        const v = fw.A[f][s], on = f < t, fin = f === T - 1 && s >= lab.length - 2;
        svgEl("rect", { x: x0 + f * cw + 2, y: lt + s * lch + 2, width: cw - 4, height: lch - 4, rx: 3, fill: fin ? hot : acc, "fill-opacity": on && v > 0 ? (0.1 + 0.85 * Math.min(1, v / 0.5)).toFixed(2) : 0.04, stroke: line }, svg);
        if (on) txt(svg, { x: x0 + f * cw + cw / 2, y: lt + s * lch + 17, "text-anchor": "middle", "font-size": 12, "font-family": "var(--font-mono)" }, v === 0 ? "0" : v < 0.0005 ? v.toExponential(0) : v.toFixed(3), `fill:${ink}`);
      }
    });
    svg.setAttribute("viewBox", `0 0 ${x0 + T * cw + 8} ${lt + lab.length * lch + 8}`);
    /* readouts */
    const gp = g.path.slice(0, t).map(k => CTC.SYM[k]).join("");
    const bh = bm.hist[t - 1];
    $("#du5CtcFr").textContent = `frame ${t} of ${T}`;
    $("#du5CtcRes").innerHTML = resHTML([
      ["Greedy (best path)", t === T ? `"${g.label}"` : `"${CTC.collapse(g.path.slice(0, t))}" so far`, `path ${gp}${t === T ? ", path probability " + g.p.toFixed(4) : ""}`],
      [`Beam search, width ${W}`, `"${bh[0][0]}"`, bh.map(([k, v]) => `"${k}" ${v.toFixed(3)}`).join(" · ")],
      [`p("${TG[tgt]}") by forward`, t === T ? fw.p.toFixed(4) : "…", t === T ? `α at t = 6, last two states` : `finish all frames to read it`],
      ["Exact, all 729 paths", `"${ex[0][0]}" ${ex[0][1].toFixed(4)}`, ex.slice(1, 4).map(([k, v]) => `"${k}" ${v.toFixed(4)}`).join(" · ")]
    ]);
  }
  function init() {
    segInit("du5CtcPre", pi, v => { pi = v; render(); });
    segInit("du5CtcW", W, v => { W = v; render(); });
    segInit("du5CtcT", tgt, v => { tgt = v; render(); });
    $("#du5CtcPrev").addEventListener("click", () => { t = Math.max(1, t - 1); render(); });
    $("#du5CtcNext").addEventListener("click", () => { t = Math.min(6, t + 1); render(); });
    $("#du5CtcAll").addEventListener("click", () => { t = 6; render(); });
    $("#du5CtcFirst").addEventListener("click", () => { t = 1; render(); });
    render();
  }
  return { init, render };
})();

/* ================= layout embedding view ================= */
const LAY_WORDS = [
  ["ACME", 60, 50, 190, 90, "h"], ["Supplies", 200, 50, 360, 90, "h"], ["INVOICE", 700, 50, 940, 95, "h"],
  ["Bill", 60, 150, 110, 175, "L"], ["to:", 115, 150, 160, 175, "L"],
  ["Invoice", 600, 150, 700, 175, "R"], ["no:", 706, 150, 755, 175, "R"], ["INV-117", 800, 150, 940, 175, "R"],
  ["Northwind", 60, 185, 200, 210, "L"], ["Traders", 208, 185, 310, 210, "L"],
  ["Date:", 600, 185, 670, 210, "R"], ["2024-03-08", 800, 185, 940, 210, "R"],
  ["12", 60, 220, 85, 245, "L"], ["Harbour", 92, 220, 200, 245, "L"], ["Road", 207, 220, 275, 245, "L"],
  ["Due:", 600, 220, 660, 245, "R"], ["2024-04-07", 800, 220, 940, 245, "R"],
  ["Item", 60, 320, 125, 345, "T"], ["Qty", 600, 320, 650, 345, "T"], ["Amount", 800, 320, 900, 345, "T"],
  ["Paper", 60, 365, 140, 390, "T"], ["A4", 148, 365, 185, 390, "T"], ["5", 620, 365, 640, 390, "T"], ["84.50", 850, 365, 940, 390, "T"],
  ["Toner", 60, 405, 145, 430, "T"], ["2", 620, 405, 640, 430, "T"], ["1,200.00", 830, 405, 940, 430, "T"],
  ["Total", 600, 500, 680, 530, "T"], ["1,284.50", 830, 500, 940, 530, "T"],
  ["Pay", 60, 620, 115, 645, "F"], ["within", 122, 620, 205, 645, "F"], ["30", 212, 620, 245, 645, "F"], ["days.", 252, 620, 320, 645, "F"]
];
const LAY_PAIRS = [["Bill", "Northwind"], ["Paper", "84.50"], ["Toner", "1,200.00"], ["Total", "1,284.50"]];
const LAY = {
  /* raster order: by top edge, then left edge (what a naive reader of OCR boxes does) */
  raster(words) { return words.map((w, i) => i).sort((a, b) => (words[a][2] - words[b][2]) || (words[a][1] - words[b][1])); },
  /* column-aware: header, left block, right block, table, footer; raster inside each block */
  blocks(words) { const order = ["h", "L", "R", "T", "F"]; return LAY.raster(words).sort((a, b) => order.indexOf(words[a][5]) - order.indexOf(words[b][5])); },
  /* blocks as above, but the table read column by column, as some engines emit table cells */
  colMajor(words) { const order = ["h", "L", "R", "T", "F"]; return words.map((w, i) => i).sort((a, b) => (order.indexOf(words[a][5]) - order.indexOf(words[b][5])) || (words[a][5] === "T" ? (words[a][1] - words[b][1]) || (words[a][2] - words[b][2]) : (words[a][2] - words[b][2]) || (words[a][1] - words[b][1]))); },
  gaps(words, seq) {
    const pos = new Map(seq.map((wi, k) => [words[wi][0], k]));
    return LAY_PAIRS.map(([k, v]) => [k, v, pos.get(v) - pos.get(k)]);
  },
  /* toy embedding tables: fixed pseudo-random 8-dimensional rows (real ones are learned, 768 wide) */
  row(tag, idx) { const v = []; let h = 2166136261; const s = tag + ":" + idx; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } for (let d = 0; d < 8; d++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; v.push(((h % 2001) / 1000 - 1) * 0.5); } return v; },
  embed(w) {
    const add = (a, b) => a.map((x, i) => x + b[i]);
    const word = LAY.row("w", w[0]), xp = add(LAY.row("x", w[1]), LAY.row("x", w[3])), yp = add(LAY.row("y", w[2]), LAY.row("y", w[4]));
    return { word, xp, yp, sum: add(add(word, xp), yp) };
  }
};
const Lay = (function () {
  let ord = 0, sel = 27;
  const ORDS = ["raster", "blocks", "colMajor"];
  const S = 0.62;
  function render() {
    const svg = $("#du5LaySvg"); clear(svg);
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), hot = css("--hot"), line = css("--line"), surf = css("--surface");
    const seq = LAY[ORDS[ord]](LAY_WORDS), pos = new Map(seq.map((wi, k) => [wi, k]));
    svgEl("rect", { x: 4, y: 4, width: 1000 * S - 8, height: 690 * S, rx: 6, fill: surf, stroke: line }, svg);
    const sw = LAY_WORDS[sel];
    LAY_WORDS.forEach((w, i) => {
      const sameRow = i !== sel && w[2] === sw[2] && w[4] === sw[4];
      const g = svgEl("g", { tabindex: 0, role: "button", "aria-label": `word ${w[0]}, box ${w[1]}, ${w[2]}, ${w[3]}, ${w[4]}`, class: "du5-word" }, svg);
      svgEl("rect", { x: w[1] * S, y: w[2] * S, width: (w[3] - w[1]) * S, height: (w[4] - w[2]) * S, rx: 2, fill: i === sel ? hot : sameRow ? acc : acc, "fill-opacity": i === sel ? 0.35 : sameRow ? 0.3 : 0.08, stroke: i === sel ? hot : line }, g);
      txt(g, { x: w[1] * S + 2, y: w[4] * S - 4, "font-size": 12, "font-family": "var(--font-mono)" }, w[0], `fill:${ink}`);
      txt(g, { x: w[1] * S, y: w[2] * S - 2, "font-size": 9 }, String(pos.get(i) + 1), `fill:${muted}`);
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    /* sequence */
    $("#du5LaySeq").innerHTML = seq.map((wi, k) => `<span class="du5-tok${wi === sel ? " du5-on" : ""}"><i>${k + 1}</i>${escapeHTML(LAY_WORDS[wi][0])}</span>`).join(" ");
    /* key-value gaps */
    const gaps = LAY.gaps(LAY_WORDS, seq);
    $("#du5LayGap").innerHTML = `<table class="du5-tab"><thead><tr><th>Key</th><th>Value</th><th class="num">Tokens apart in the sequence</th><th>Relation in 2D</th></tr></thead><tbody>${gaps.map(([k, v, d]) => {
      const a = LAY_WORDS.find(w => w[0] === k), b = LAY_WORDS.find(w => w[0] === v);
      const rel = a[2] === b[2] && a[4] === b[4] ? "same row: y0 = " + a[2] + ", y1 = " + a[4] : a[1] === b[1] ? "same column: x0 = " + a[1] + ", next line" : "other";
      return `<tr><td>${escapeHTML(k)}</td><td>${escapeHTML(v)}</td><td class="num">${d > 0 ? d : d + " (value first)"}</td><td>${rel}</td></tr>`;
    }).join("")}</tbody></table>`;
    /* embedding of the selected word */
    const e = LAY.embed(sw), parts = [["word", e.word], ["X[x0] + X[x1]", e.xp], ["Y[y0] + Y[y1]", e.yp], ["sum (input)", e.sum]];
    const es = $("#du5LayEmb"); clear(es);
    const cw = 24, x0 = 112;
    parts.forEach(([name, v], r) => {
      txt(es, { x: x0 - 8, y: 26 + r * 34, "text-anchor": "end", "font-size": 12, "font-family": "var(--font-mono)" }, name, `fill:${ink}`);
      svgEl("line", { x1: x0, x2: x0 + 8 * cw, y1: 21 + r * 34, y2: 21 + r * 34, stroke: line }, es);
      v.forEach((val, d) => {
        const h = Math.max(-1.6, Math.min(1.6, val)) * 9;
        svgEl("rect", { x: x0 + d * cw + 3, y: h > 0 ? 21 + r * 34 - h : 21 + r * 34, width: cw - 6, height: Math.abs(h) || 0.5, fill: r === 3 ? hot : acc, "fill-opacity": 0.8 }, es);
      });
    });
    const same = LAY_WORDS.filter((w, i) => i !== sel && w[2] === sw[2] && w[4] === sw[4]).map(w => w[0]);
    $("#du5LayOut").textContent = `"${sw[0]}": box (${sw[1]}, ${sw[2]}, ${sw[3]}, ${sw[4]}) on the 0–1,000 grid; position ${pos.get(sel) + 1} in this order. ` +
      (same.length ? `Same Y rows as ${same.map(s => '"' + s + '"').join(", ")}, so its y-part is identical to theirs.` : "No other word shares its Y rows.");
  }
  function init() { segInit("du5LayOrd", ord, v => { ord = v; render(); }); render(); }
  return { init, render };
})();

/* ================= resolution and cost planner ================= */
const PLAN = {
  PAGES: [{ n: "A4", w: 210, h: 297 }, { n: "US Letter", w: 215.9, h: 279.4 }, { n: "Receipt, 80 mm wide", w: 80, h: 200 }],
  internGrid(W, H, nmax) {
    const ar = W / H; let best = null;
    for (let i = 1; i <= nmax; i++) for (let j = 1; j <= nmax; j++) {
      if (i * j > nmax) continue;
      const d = Math.abs(j / i - ar);
      if (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) < 1e-9 && i * j > best.i * best.j && W * H > 0.5 * 448 * 448 * i * j)) best = { i, j, d };
    }
    return best;
  },
  plan(pi, dpi, pt, scheme, opt) {
    const P = PLAN.PAGES[pi], W = P.w / 25.4 * dpi, H = P.h / 25.4 * dpi, em = pt / 72 * dpi, xh = 0.5 * em;
    let tok, sy, grid = "";
    if (scheme === 0) { tok = 0; sy = 1; grid = `${Math.round(W)} × ${Math.round(H)} px, read at scan resolution`; }
    else if (scheme === 1) { tok = 4096; sy = 896 / H; grid = `squashed to 896 × 896, 64 × 64 patches of 14 px`; }
    else if (scheme === 2) { const g = PLAN.internGrid(W, H, opt.nmax); const n = g.i * g.j; tok = 256 * n + (n > 1 ? 256 : 0); sy = 448 * g.i / H; grid = `${g.j} × ${g.i} tiles of 448 px${n > 1 ? " + thumbnail" : ""}`; }
    else {
      let w = W, h = H, gw, gh;
      if (opt.cap && (w * h) / 784 > opt.cap) { const b = Math.sqrt(w * h / (opt.cap * 784)); gw = Math.max(1, Math.floor(w / b / 28)); gh = Math.max(1, Math.floor(h / b / 28)); }
      else { gw = Math.max(1, Math.round(w / 28)); gh = Math.max(1, Math.round(h / 28)); }
      tok = gw * gh; sy = gh * 28 / H; grid = `${gw} × ${gh} tokens of 28 × 28 px`;
    }
    return { W, H, em, xh, tok, xhModel: xh * sy, grid };
  }
};
const Plan = (function () {
  let page = 0, scheme = 3, nmax = 1, cap = 0, lm = 1;
  const NMAX = [6, 12, 24, 36], CAP = [0, 16384, 4096, 1280], CAPL = ["none", "16,384", "4,096", "1,280"], LM = [3e9, 7e9, 72e9], LML = ["3 B", "7 B", "72 B"];
  const SCH = ["Pipeline OCR", "Fixed 896 px (PaliGemma)", "Tiles (InternVL2.5)", "Native resolution (Qwen2.5-VL)"];
  function render() {
    const dpi = +$("#du5PlDpi").value, pt = +$("#du5PlPt").value, ppd = Math.round(Math.pow(10, +$("#du5PlN").value));
    $("#du5PlDpio").textContent = dpi + " dpi"; $("#du5PlPto").textContent = pt + " pt"; $("#du5PlNo").textContent = comma(ppd);
    $("#du5PlNmaxRow").hidden = scheme !== 2; $("#du5PlCapRow").hidden = scheme !== 3; $("#du5PlLmRow").hidden = scheme === 0;
    const r = PLAN.plan(page, dpi, pt, scheme, { nmax: NMAX[nmax], cap: CAP[cap] });
    const ref = 0.5 * 10 / 72 * 300;
    const rows = [
      ["Scan", `${comma(r.W)} × ${comma(r.H)} px`, `${PLAN.PAGES[page].n} at ${dpi} dpi`],
      ["x-height in the scan", r.xh.toFixed(1) + " px", `a ${pt} pt font has an em of ${r.em.toFixed(1)} px; x-height taken as half the em`],
      ["x-height the model sees", r.xhModel.toFixed(1) + " px", `${(100 * r.xhModel / ref).toFixed(0)}% of 10 pt at 300 dpi (${ref.toFixed(1)} px), the scan Tesseract's docs recommend`]
    ];
    if (scheme > 0) {
      const fl = 2 * LM[lm] * r.tok;
      rows.push(["Visual tokens per page", comma(r.tok), r.grid]);
      rows.push(["Prefill compute per page", (fl / 1e12).toFixed(fl < 1e13 ? 1 : 0) + " TFLOP", `≈ 2 × ${LML[lm]} parameters × tokens, image tokens only`]);
      rows.push(["Visual tokens per day", (r.tok * ppd / 1e6).toFixed(r.tok * ppd < 1e7 ? 2 : 0) + " M", `${comma(ppd)} pages a day`]);
    } else rows.push(["Visual tokens per page", "none", r.grid + "; the text goes on as words with boxes"]);
    $("#du5PlRes").innerHTML = resHTML(rows);
    /* draw the page with one 10 pt "x" at model scale */
    const svg = $("#du5PlSvg"); clear(svg);
    const ink = css("--ink"), acc = css("--accent"), line = css("--line"), muted = css("--muted"), hot = css("--hot");
    const bw = 34;
    txt(svg, { x: 10, y: 18, "font-size": 12 }, "The letter x as the model sees it (1 square = 1 model pixel, up to 34)", `fill:${muted}`);
    const n = Math.max(1, Math.min(bw, Math.round(r.xhModel))), cell = Math.min(8, 220 / bw);
    for (let y = 0; y < bw; y++) for (let x = 0; x < bw; x++) {
      const inX = y >= bw - n && x < n && (Math.abs((x + 0.5) - (y - (bw - n) + 0.5)) < Math.max(0.7, n / 7) || Math.abs((x + 0.5) - (n - (y - (bw - n)) - 0.5)) < Math.max(0.7, n / 7));
      svgEl("rect", { x: 10 + x * cell, y: 26 + y * cell, width: cell - 0.6, height: cell - 0.6, fill: inX ? ink : acc, "fill-opacity": inX ? 0.9 : 0.06 }, svg);
    }
    svgEl("rect", { x: 10, y: 26, width: bw * cell, height: bw * cell, fill: "none", stroke: line }, svg);
    txt(svg, { x: 10 + bw * cell + 14, y: 60, "font-size": 13 }, `${r.xhModel.toFixed(1)} px tall`, `fill:${r.xhModel < 10 ? hot : ink}`);
    txt(svg, { x: 10 + bw * cell + 14, y: 82, "font-size": 12 }, r.xhModel < 10 ? "strokes merge: misreads likely" : r.xhModel < 16 ? "readable, little margin" : "comfortable", `fill:${muted}`);
    txt(svg, { x: 10 + bw * cell + 14, y: 104, "font-size": 12 }, SCH[scheme], `fill:${muted}`);
  }
  function init() {
    segInit("du5PlPage", page, v => { page = v; render(); });
    segInit("du5PlSch", scheme, v => { scheme = v; render(); });
    segInit("du5PlNmax", nmax, v => { nmax = v; render(); });
    segInit("du5PlCap", cap, v => { cap = v; render(); });
    segInit("du5PlLm", lm, v => { lm = v; render(); });
    ["#du5PlDpi", "#du5PlPt", "#du5PlN"].forEach(id => $(id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= OCR metrics calculator ================= */
const MET = {
  align(a, b) {
    const n = a.length, m = b.length, D = [];
    for (let i = 0; i <= n; i++) { D.push(new Array(m + 1).fill(0)); D[i][0] = i; }
    for (let j = 0; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const s = a[i - 1] === b[j - 1] ? 0 : 1; D[i][j] = Math.min(D[i - 1][j - 1] + s, D[i - 1][j] + 1, D[i][j - 1] + 1); }
    const ops = []; let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) { ops.push([a[i - 1] === b[j - 1] ? "=" : "S", a[i - 1], b[j - 1]]); i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { ops.push(["D", a[i - 1], ""]); i--; }
      else { ops.push(["I", "", b[j - 1]]); j--; }
    }
    return { d: D[n][m], ops: ops.reverse() };
  },
  scores(ref, hyp, norm) {
    let r = ref, h = hyp;
    if (norm) { r = r.trim().toLowerCase().replace(/\s+/g, " "); h = h.trim().toLowerCase().replace(/\s+/g, " "); }
    const rc = [...r], hc = [...h], c = MET.align(rc, hc);
    const rw = r.split(/\s+/).filter(Boolean), hw = h.split(/\s+/).filter(Boolean), w = MET.align(rw, hw);
    const L = Math.max(rc.length, hc.length), nl = L ? c.d / L : 0;
    return { cd: c.d, cer: c.d / Math.max(1, rc.length), wd: w.d, wer: w.d / Math.max(1, rw.length), nrw: rw.length, nrc: rc.length, L, nl, anls: nl < 0.5 ? 1 - nl : 0, exact: r === h ? 1 : 0, ops: c.ops };
  }
};
const MET_PRESETS = [
  ["1,284.50", "1,234.50"],
  ["Invoice number 2024-117", "Invoice number2024-117"],
  ["March 3, 2021", "3 March 2021"],
  ["March 3, 2021", "03/03/2021"],
  ["Payment due within 30 days of the invoice date.", "Payment due within 30 days."],
  ["ACME Corp", "Acme Corp."]
];
const Met = (function () {
  let pre = 0;
  function render() {
    const s = MET.scores($("#du5MeRef").value, $("#du5MeHyp").value, $("#du5MeNorm").checked);
    const pct = (x) => (100 * x).toFixed(1) + "%";
    $("#du5MeRes").innerHTML = resHTML([
      ["CER", pct(s.cer), `${s.cd} character edits / ${s.nrc} reference characters`],
      ["WER", pct(s.wer), `${s.wd} word edits / ${s.nrw} reference words`],
      ["ANLS score", s.anls.toFixed(3), `NL = ${s.cd} / ${s.L} = ${s.nl.toFixed(3)}; ${s.nl < 0.5 ? "below 0.5, so 1 − NL" : "0.5 or more, so 0"}`],
      ["Exact match (field)", s.exact ? "correct" : "wrong", "what a downstream system that books the value sees"]
    ]);
    const ops = s.ops.slice(0, 80);
    $("#du5MeAl").innerHTML = ops.map(([o, a, b]) => {
      const cls = o === "=" ? "du5-eq" : o === "S" ? "du5-sub" : o === "D" ? "du5-del" : "du5-ins";
      const show = (c) => c === " " ? "␣" : c === "" ? "·" : escapeHTML(c);
      return `<span class="du5-al ${cls}" title="${{ "=": "match", S: "substitution", D: "deletion", I: "insertion" }[o]}"><b>${show(a)}</b><b>${show(b)}</b></span>`;
    }).join("") + (s.ops.length > 80 ? " …" : "");
  }
  function load(i) { pre = i; $("#du5MeRef").value = MET_PRESETS[i][0]; $("#du5MeHyp").value = MET_PRESETS[i][1]; render(); }
  function init() {
    segInit("du5MePre", pre, v => load(v));
    ["#du5MeRef", "#du5MeHyp"].forEach(id => $(id).addEventListener("input", render));
    $("#du5MeNorm").addEventListener("change", render);
    load(0);
  }
  return { init, render };
})();

/*@@DATA@@*/

Course.lesson({
  id: "m12-l05",
  setup() {
    Ctc.init(); Lay.init(); Plan.init(); Met.init();
    Course.onTheme(() => { Ctc.render(); Lay.render(); Plan.render(); Met.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
