/* Lesson 8.5 · Retrieval and re-identification at scale */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gaussFrom(r) { return () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }
const PAL = ["#2f6fdb", "#d9822b", "#2a9d6f", "#c2185b"];

/* ================= product quantization ================= */
const PQ = (function () {
  const D = 32, N = 2000, Q = 200, NC = 40;
  let X, Qv, gt, mSel = 8, bSel = 8; const cache = {};
  function data() {
    const r = mulberry32(85), g = gaussFrom(r);
    const C = Array.from({ length: NC }, () => Float64Array.from({ length: D }, () => g()));
    X = Array.from({ length: N }, () => { const c = C[Math.floor(r() * NC)]; return Float64Array.from({ length: D }, (_, i) => c[i] + 0.6 * g()); });
    Qv = Array.from({ length: Q }, () => { const x = X[Math.floor(r() * N)]; return Float64Array.from({ length: D }, (_, i) => x[i] + 0.7 * g()); });
    gt = Qv.map(q => { let b = -1, bd = Infinity; for (let n = 0; n < N; n++) { let s = 0; const x = X[n]; for (let i = 0; i < D; i++) { const t = q[i] - x[i]; s += t * t; } if (s < bd) { bd = s; b = n; } } return b; });
  }
  function run(m, bits) {
    const key = m + "-" + bits; if (cache[key]) return cache[key];
    const k = 1 << bits, ds = D / m, r = mulberry32(7 + m * 31 + bits);
    const books = [], codes = Array.from({ length: N }, () => new Uint16Array(m));
    for (let j = 0; j < m; j++) {
      const o = j * ds, cent = [];
      const perm = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const t = Math.floor(r() * (i + 1)); [perm[i], perm[t]] = [perm[t], perm[i]]; }
      for (let c = 0; c < k; c++) cent.push(Float64Array.from({ length: ds }, (_, i) => X[perm[c]][o + i]));
      const asg = new Int32Array(N);
      for (let it = 0; it < 8; it++) {
        for (let n = 0; n < N; n++) { let b = 0, bd = Infinity; const x = X[n]; for (let c = 0; c < k; c++) { let s = 0; const ce = cent[c]; for (let i = 0; i < ds; i++) { const t = x[o + i] - ce[i]; s += t * t; } if (s < bd) { bd = s; b = c; } } asg[n] = b; }
        const sum = Array.from({ length: k }, () => new Float64Array(ds)), cnt = new Int32Array(k);
        for (let n = 0; n < N; n++) { const a = asg[n]; cnt[a]++; for (let i = 0; i < ds; i++) sum[a][i] += X[n][o + i]; }
        for (let c = 0; c < k; c++) if (cnt[c]) for (let i = 0; i < ds; i++) cent[c][i] = sum[c][i] / cnt[c];
      }
      for (let n = 0; n < N; n++) codes[n][j] = asg[n];
      books.push(cent);
    }
    let r1 = 0, r10 = 0, r100 = 0, rr = 0;
    const dist = new Float64Array(N), idx = Array.from({ length: N }, (_, i) => i);
    for (let qi = 0; qi < Q; qi++) {
      const q = Qv[qi], T = books.map((cent, j) => cent.map(ce => { let s = 0; for (let i = 0; i < ds; i++) { const t = q[j * ds + i] - ce[i]; s += t * t; } return s; }));
      for (let n = 0; n < N; n++) { let s = 0; const cd = codes[n]; for (let j = 0; j < m; j++) s += T[j][cd[j]]; dist[n] = s; }
      idx.sort((a, b) => dist[a] - dist[b]);
      const pos = idx.indexOf(gt[qi]);
      if (pos < 1) r1++; if (pos < 10) r10++; if (pos < 100) r100++;
      let best = -1, bd = Infinity; for (let t = 0; t < 100; t++) { const x = X[idx[t]]; let s = 0; for (let i = 0; i < D; i++) { const u = q[i] - x[i]; s += u * u; } if (s < bd) { bd = s; best = idx[t]; } }
      if (best === gt[qi]) rr++;
    }
    return (cache[key] = { r1: r1 / Q, r10: r10 / Q, r100: r100 / Q, rr: rr / Q, bytes: m * bits / 8 });
  }
  function render() {
    const R = run(mSel, bSel), full = D * 4;
    const svg = $("#svgPq"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink");
    const X0 = 60, X1 = 650, Y0 = 20, Y1 = 180, sy = v => Y1 - (Y1 - Y0) * v;
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { svgEl("line", { x1: X0, x2: X1, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, Math.round(v * 100) + "%"); });
    const bars = [["Recall@1", R.r1, PAL[0]], ["Recall@10", R.r10, PAL[0]], ["Recall@100", R.r100, PAL[0]], ["Top 100 re-ranked, @1", R.rr, PAL[2]]];
    const bw = (X1 - X0) / bars.length;
    bars.forEach(([lab, v, col], i) => { const x = X0 + i * bw + bw * 0.2, w = bw * 0.6;
      svgEl("rect", { x, y: sy(v), width: w, height: Y1 - sy(v), fill: col, opacity: 0.85, rx: 3 }, svg);
      txt(svg, { x: x + w / 2, y: sy(v) - 6, "text-anchor": "middle", "font-size": 12, "font-weight": 700, fill: ink }, Math.round(v * 100) + "%");
      txt(svg, { x: x + w / 2, y: Y1 + 18, "text-anchor": "middle", "font-size": 11, fill: mu }, lab); });
    txt(svg, { x: X0, y: Y1 + 40, "font-size": 11, fill: mu }, `m = ${mSel} sub-vectors of ${D / mSel} dims · k = ${1 << bSel} centroids each · ${R.bytes} bytes per vector`);
    const gb = v => v >= 1000 ? (v / 1000).toFixed(1) + " TB" : v.toFixed(v < 10 ? 1 : 0) + " GB";
    $("#pqRes").innerHTML = resCells([
      ["Code size", R.bytes + " bytes", `vs ${full} bytes in FP32: ${(full / R.bytes).toFixed(0)}× smaller`],
      ["Recall@10", Math.round(R.r10 * 100) + "%", "exact neighbor in the PQ top 10"],
      ["After re-ranking", Math.round(R.rr * 100) + "%", "recall@1 with exact distances on the PQ top 100"],
      ["1 billion vectors", gb(R.bytes), `codes only; ${gb(full)} uncompressed`]
    ]);
    return R;
  }
  function init() {
    data();
    segInit("pqM", mSel, v => { mSel = v; render(); });
    segInit("pqB", bSel, v => { bSel = v; render(); });
    render();
  }
  return { init, render, run, data };
})();

/* ================= CMC, AP and INP ================= */
const Cm = (function () {
  const L = 12, PRE = [[1, 7, 11], [2, 3, 4]];
  let hits = new Set(PRE[0]), preset = 0, setPreset;
  function metrics(h, miss) {
    const ranks = [...h].sort((a, b) => a - b), G = ranks.length + miss;
    if (!G) return null;
    let ap = 0; ranks.forEach((rk, i) => { ap += (i + 1) / rk; }); ap /= G;
    const first = ranks.length ? ranks[0] : Infinity, inp = miss || !ranks.length ? 0 : G / ranks[ranks.length - 1];
    return { G, ap, first, inp, ranks };
  }
  function render() {
    const miss = +$("#cmMiss").value; $("#cmMissOut").textContent = miss;
    const M = metrics(hits, miss);
    const svg = $("#svgCm"); svg.innerHTML = "";
    const mu = css("--muted"), line = css("--line"), ink = css("--ink"), good = css("--good"), sunk = css("--sunk");
    const X0 = 40, W = 50;
    txt(svg, { x: X0, y: 16, "font-size": 11, fill: mu }, "ranked gallery for one query (click to toggle a correct match)");
    for (let k = 1; k <= L; k++) {
      const x = X0 + (k - 1) * W, on = hits.has(k);
      const g = svgEl("g", { style: "cursor:pointer", "data-k": k }, svg);
      svgEl("rect", { x: x + 3, y: 26, width: W - 6, height: 48, rx: 6, fill: on ? good : sunk, opacity: on ? 0.9 : 1, stroke: line }, g);
      txt(g, { x: x + W / 2, y: 48, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: on ? "#fff" : ink }, String(k));
      txt(g, { x: x + W / 2, y: 66, "text-anchor": "middle", "font-size": 10, fill: on ? "#fff" : mu }, on ? "match" : "other");
      g.addEventListener("click", () => { if (hits.has(k)) hits.delete(k); else hits.add(k); preset = 2; setPreset(2); render(); });
    }
    /* precision at each rank */
    const PY0 = 100, PY1 = 210, sy = v => PY1 - (PY1 - PY0) * v, cx = k => X0 + (k - 0.5) * W;
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: X0, x2: X0 + L * W, y1: sy(v), y2: sy(v), stroke: line, "stroke-dasharray": v ? "2 3" : "" }, svg); txt(svg, { x: X0 - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, v.toFixed(1)); });
    let d = "", c = 0;
    for (let k = 1; k <= L; k++) { if (hits.has(k)) c++; d += (k > 1 ? "L" : "M") + cx(k).toFixed(1) + "," + sy(c / k).toFixed(1); }
    svgEl("path", { d, fill: "none", stroke: PAL[0], "stroke-width": 2 }, svg);
    c = 0; for (let k = 1; k <= L; k++) if (hits.has(k)) { c++; svgEl("circle", { cx: cx(k), cy: sy(c / k), r: 5, fill: PAL[3] }, svg); txt(svg, { x: cx(k), y: sy(c / k) - 9, "text-anchor": "middle", "font-size": 10, fill: ink }, (c / k).toFixed(2)); }
    txt(svg, { x: X0, y: PY1 + 22, "font-size": 11, fill: mu }, "precision at rank k (line); values entering AP (dots)");
    if (!M) { $("#cmRes").innerHTML = resCells([["Correct matches", "0", "AP undefined: add a match"], ["Rank-1", "–", ""], ["AP", "–", ""], ["INP", "–", ""]]); return null; }
    $("#cmRes").innerHTML = resCells([
      ["Rank-1 (CMC@1)", M.first === 1 ? "1" : "0", M.first < Infinity ? `first match at rank ${M.first}; CMC@5 = ${M.first <= 5 ? 1 : 0}` : "no match in the list"],
      ["AP", M.ap.toFixed(3), `${M.ranks.length} of G = ${M.G} matches found in the top ${L}`],
      ["INP", M.inp.toFixed(3), miss ? "a match is beyond the list: last match not reached" : M.ranks.length ? `G / rank of last match = ${M.G}/${M.ranks[M.ranks.length - 1]}` : ""],
      ["Reciprocal rank", M.first < Infinity ? (1 / M.first).toFixed(3) : "0", "equals AP only when G = 1"]
    ]);
    return M;
  }
  function init() {
    setPreset = segInit("cmP", preset, v => { preset = v; if (v < 2) { hits = new Set(PRE[v]); $("#cmMiss").value = 0; } render(); });
    $("#cmMiss").addEventListener("input", render); render();
  }
  return { init, render, metrics };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Retrieval pipeline", "Offline: embed + index gallery. Online: embed query → ANN shortlist → re-rank → results. Budget ~ tens of ms."],
  ["GeM pooling", "(mean x^p)^(1/p): p = 1 average, p → ∞ max, p ≈ 3 learned. Then whitening + L2 normalization."],
  ["Flat search", "Exact; N·d per query; N·d·4 bytes FP32. 10⁹ × 128-D = 512 GB."],
  ["IVF", "k-means cells (nlist ∝ √N); search nprobe nearest cells; scans ≈ nprobe/nlist of data."],
  ["Product quantization", "m sub-vectors × k = 256 centroids → m bytes/vector. ADC: per-query lookup tables, m adds per vector."],
  ["HNSW", "Layered proximity graph, greedy search top-down; high recall/low latency; memory for vectors + links; slow build."],
  ["Re-ranking", "Exact distances on a shortlist; geometric verification (RANSAC on local features); query expansion; diffusion; k-reciprocal."],
  ["k-reciprocal", "R(p,k) = {g ∈ N(p,k) : p ∈ N(g,k)}; Jaccard distance; d* = (1 − λ)d_J + λd, λ = 0.3."],
  ["CMC vs mAP", "Rank-k: first correct match within k. AP = (1/G)Σ P(k)rel(k): all matches early. mINP = mean G/R_hard."],
  ["Re-ID protocol", "Disjoint train/test IDs; exclude same-ID same-camera gallery images. Market-1501: 1,501 IDs, 32,668 boxes, 6 cameras."],
  ["Strong baseline", "ResNet-50 last stride 1, ID loss + label smoothing + batch-hard triplet, BNNeck, warm-up, random erasing: 94.5% R1, 85.9% mAP."],
  ["FAISS", "GPU IVF/PQ library: k-NN graph on 1B vectors < 12 h on 4 GPUs. Measure ANN recall vs exact search."]
];

/* ================= questions ================= */
const QS = [
  { id: "flat", type: "numeric", diff: 1,
    stem: "<p>A gallery of 200 million images with 256-D FP32 embeddings. How many gigabytes does the uncompressed index need? (1 GB = 10⁹ bytes)</p>",
    answer: 204.8, tol: 0.5, unit: "GB",
    mistakes: { 51.2: "That is one byte per dimension; FP32 needs 4.", 102.4: "That is FP16 (2 bytes per value)." },
    explain: "2 × 10⁸ × 256 × 4 bytes = 204.8 GB, too large for one GPU; hence compression or sharding." },
  { id: "pqbytes", type: "numeric", diff: 1,
    stem: "<p>The same 200 million vectors are compressed with PQ using m = 32 sub-vectors and k = 256 centroids each. How many gigabytes do the codes take (ignoring IDs)?</p>",
    answer: 6.4, tol: 0.05, unit: "GB",
    mistakes: { 51.2: "One byte per sub-vector, not per dimension: m = 32 bytes per vector.", 1.6: "k = 256 needs 8 bits = 1 byte per sub-vector, not 2 bits." },
    explain: "32 bytes × 2 × 10⁸ = 6.4 GB: a 32× reduction from 1,024 bytes per vector." },
  { id: "adc", type: "single", diff: 2,
    stem: "<p>In PQ search with asymmetric distance computation, what is computed once per query, and what per database vector?</p>",
    options: [
      ["Per query: nothing; per vector: decode to full precision and compute the exact distance", "That would be slow and is not ADC."],
      ["Per query: a table of distances between each query sub-vector and every centroid of its codebook; per vector: m table lookups and additions", "Correct."],
      ["Per query: quantize the query; per vector: Hamming distance between codes", "That is symmetric distance or binary hashing; ADC keeps the query exact."],
      ["Per query: k-means; per vector: nothing", "Codebooks are trained offline."]
    ], correct: [1],
    explain: "Keeping the query unquantized halves the quantization error compared with symmetric distances." },
  { id: "ivf", type: "single", diff: 2,
    stem: "<p>An IVF-PQ index has nlist = 65,536 cells. Increasing nprobe from 8 to 64 mainly...</p>",
    options: [
      ["reduces memory", "Memory is unchanged."],
      ["raises recall (the true neighbor is more likely to be in a visited cell) at roughly 8× the scanning cost", "Correct."],
      ["changes the PQ code size", "Code size is fixed at build time."],
      ["requires re-training the coarse quantizer", "nprobe is a query-time parameter."]
    ], correct: [1],
    explain: "nprobe is the main query-time speed–recall knob; nlist and m are build-time choices." },
  { id: "hnsw", type: "single", diff: 2,
    stem: "<p>When is HNSW a worse choice than IVF-PQ?</p>",
    options: [
      ["When you need high recall at low latency on a few million vectors", "That is HNSW's strength."],
      ["When the index must hold billions of vectors in limited memory, since HNSW keeps full (or lightly compressed) vectors plus graph links", "Correct."],
      ["When queries arrive one at a time", "HNSW handles single queries well."],
      ["When vectors are L2-normalized", "Irrelevant."]
    ], correct: [1],
    explain: "At billion scale, memory per vector dominates; PQ codes of 8–64 bytes win, often with graph or IVF routing on top." },
  { id: "gem", type: "single", diff: 2,
    stem: "<p>GeM pooling with p = 3 compared with average pooling:</p>",
    options: [
      ["ignores all but the maximum activation", "That is p → ∞."],
      ["emphasizes strong local responses (salient object parts) while still using all positions, and p can be learned", "Correct."],
      ["requires negative activations", "Activations are non-negative after ReLU; GeM needs that."],
      ["produces a vector of different dimension", "Same dimension as the channels."]
    ], correct: [1],
    explain: "p interpolates between average (1) and max (∞) pooling." },
  { id: "ap", type: "numeric", diff: 2,
    stem: "<p>A query has 3 correct matches in the gallery, retrieved at ranks 1, 4 and 10. What is its AP? (three decimals)</p>",
    answer: 0.6, tol: 0.002, unit: "",
    mistakes: { 1: "That is rank-1 accuracy, not AP.", 0.3: "That is INP: 3/10." },
    explain: "(1/1 + 2/4 + 3/10) / 3 = (1 + 0.5 + 0.3) / 3 = 0.600." },
  { id: "cmcmap", type: "single", diff: 2,
    stem: "<p>Model A has higher rank-1 accuracy than model B on a re-ID benchmark, but lower mAP. What does that most likely mean?</p>",
    options: [
      ["One of the metrics is buggy.", "They measure different things."],
      ["A often puts one easy match (e.g. a near-duplicate from a similar view) first but ranks the other appearances lower; B finds more of the matches early", "Correct."],
      ["B is better at rank-1 too.", "Contradicts the premise."],
      ["mAP only counts the first match.", "That is CMC."]
    ], correct: [1],
    explain: "CMC rank-k ignores all but the first correct match; mAP and mINP reward retrieving all of them." },
  { id: "proto", type: "multi", diff: 2,
    stem: "<p>Which are part of the standard re-ID evaluation protocol (e.g. Market-1501)? Select all that apply.</p>",
    options: [
      ["Training and test identities are disjoint", "Correct."],
      ["Gallery images of the query identity from the same camera are excluded for that query", "Correct: keeps the task cross-camera."],
      ["Report CMC rank-1 and mAP", "Correct."],
      ["The classifier trained on training identities predicts test identities", "Test identities are new; ranking uses embeddings."],
      ["Queries are included in the gallery", "They are separate sets."]
    ], correct: [0, 1, 2],
    explain: "Junk images (distractors, bad detections) are also ignored in Market-1501's evaluation." },
  { id: "bnneck", type: "single", diff: 3,
    stem: "<p>What is the purpose of the BNNeck in the re-ID strong baseline?</p>",
    options: [
      ["To reduce the embedding dimension", "It keeps the dimension."],
      ["The ID (softmax) loss and the triplet loss prefer differently shaped feature spaces; applying the triplet loss before a batch-norm layer and the ID loss after it lets both be satisfied, and the normalized feature is used for retrieval", "Correct."],
      ["To replace the triplet loss", "Both losses remain."],
      ["To speed up inference", "Not the purpose."]
    ], correct: [1],
    explain: "Triplet loss works in free Euclidean space; the softmax loss is better on the normalized, roughly hyperspherical feature after BN." },
  { id: "krecip", type: "single", diff: 3,
    stem: "<p>Why does k-reciprocal re-ranking use reciprocal neighbors instead of the plain k nearest neighbors of the query?</p>",
    options: [
      ["They are cheaper to compute.", "They are more expensive."],
      ["A true match tends to have the query among its own nearest neighbors too, while hard negatives near the query often do not; reciprocity filters out false matches before the neighbor sets are compared", "Correct."],
      ["Plain k-NN is not defined for cosine similarity.", "It is."],
      ["To avoid computing a Jaccard distance.", "The Jaccard distance is computed on the reciprocal sets."]
    ], correct: [1],
    explain: "The final distance blends the Jaccard distance with the original one: d* = (1 − λ)d_J + λd." },
  { id: "migrate", type: "single", diff: 2,
    stem: "<p>You deploy an improved embedding model for a 500-million-image search service. Which is the main operational issue?</p>",
    options: [
      ["None: new query embeddings can search the old index.", "Old and new embeddings live in different spaces unless trained to be compatible."],
      ["The gallery must be re-embedded and re-indexed (or the new model trained to be backward-compatible), with both indexes served during the transition and the index parameters re-tuned", "Correct."],
      ["Only the PQ codebooks need retraining.", "The vectors themselves change."],
      ["Users need to re-upload their images.", "Embeddings are recomputed from stored images."]
    ], correct: [1],
    explain: "Backward-compatible training (aligning the new space to the old) avoids a full backfill at the cost of some accuracy." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This re-ID evaluation gives suspiciously high rank-1 accuracy. What is wrong?</p><pre>for q in queries:\n    sims = gallery_feats @ q.feat\n    order = np.argsort(-sims)\n    ranked_ids = gallery_ids[order]\n    rank1 += ranked_ids[0] == q.pid\nrank1 /= len(queries)</pre>",
    options: [
      ["argsort should be ascending.", "Descending similarity is correct."],
      ["Gallery images with the same identity and the same camera as the query are not removed, so near-identical neighboring frames count as easy matches", "Correct."],
      ["Features must be normalized for argsort.", "Normalization matters for cosine, but it is not why rank-1 is inflated."],
      ["rank1 should be divided by the gallery size.", "It is per query."]
    ], correct: [1],
    explain: "Filter with a mask (gallery_pid == q.pid) & (gallery_cam == q.cam) before ranking, and drop junk images." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Video Google (visual words)", "Product quantization", "Market-1501", "FAISS (GPU similarity search)", "Re-ID Bag of Tricks"],
    start: [3, 1, 4, 0, 2],
    explain: "2003 → 2011 → 2015 → 2017 → 2019." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "ann", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain how IVF, product quantization and HNSW make nearest-neighbor search fast, and what each trades off.",
    model: `<ul>
<li><b>IVF:</b> k-means partitions the space into nlist cells; a query visits the nprobe nearest cells, scanning ≈ nprobe/nlist of the data. Trade-off: misses neighbors across cell boundaries; nprobe controls recall vs speed; needs training data representative of the distribution.</li>
<li><b>PQ:</b> splits vectors into m sub-vectors, each quantized to one of k centroids (m bytes for k = 256); distances from per-query lookup tables (ADC), m adds per vector. Trade-off: quantization error lowers recall; compress 10–100×; often add a re-ranking step with exact vectors or finer codes. IVF-PQ encodes residuals within cells.</li>
<li><b>HNSW:</b> multi-layer proximity graph; greedy search from the top layer down with a candidate list (efSearch). Trade-off: excellent recall/latency, but memory for full vectors and links, slower builds, deletions are awkward.</li>
<li><b>Choice:</b> millions of vectors with RAM → HNSW or IVF-Flat; billions or tight memory → IVF-PQ (GPU FAISS); always measure recall against exact search on a sample.</li>
</ul>`,
    must: ["Mechanism of each", "Speed/memory/recall trade-offs", "A selection rule"],
    nice: ["ADC details", "Residual encoding"],
    senior: ["Measuring ANN recall separately", "Filters, updates and deletes"],
    flags: ["Claims ANN is exact", "Confuses PQ with dimensionality reduction only"],
    follow: ["How would you choose nlist?", "What does re-ranking recover?", "How do you support filtered search?"] },
  { id: "metrics", code: "M", label: "Derivation", diff: 2,
    prompt: "Define CMC rank-k, AP/mAP and mINP precisely. Compute them for a query with 3 matches at ranks 2, 3 and 9, and explain when rank-1 and mAP disagree.",
    model: `<ul>
<li><b>CMC(k):</b> fraction of queries whose first correct match is at rank ≤ k.</li>
<li><b>AP:</b> (1/G) Σₖ P(k)·rel(k); mAP averages over queries.</li>
<li><b>INP:</b> G / R_hard, R_hard the rank of the last correct match; mINP averages.</li>
<li><b>Example:</b> ranks 2, 3, 9 (G = 3): rank-1 = 0, CMC@5 = 1; AP = (1/2 + 2/3 + 3/9)/3 = (0.5 + 0.667 + 0.333)/3 = 0.500; INP = 3/9 = 0.333.</li>
<li><b>Disagreement:</b> rank-1 rewards one easy match first (often a near-duplicate view); mAP rewards all matches early; a model can win one and lose the other. With G = 1, AP equals reciprocal rank.</li>
</ul>`,
    must: ["Correct definitions", "Correct worked example", "Explanation of disagreement"],
    nice: ["Single-match case", "Use cases for each metric"],
    senior: ["Which metric matches the product", "Evaluation protocol details (same-camera exclusion)"],
    flags: ["Defines AP as precision at k", "Ignores matches beyond the list"],
    follow: ["How does a distractor set change these?", "Why might mINP matter for tracking?", "How do you compute confidence intervals?"] },
  { id: "dbg", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A new embedding model improves offline retrieval mAP by 4 points with exact search, but after deployment users see worse results. The index is IVF-PQ built months ago. Investigate.",
    model: `<ul>
<li><b>Index–model mismatch:</b> the coarse quantizer and PQ codebooks were trained on the old embedding distribution; new embeddings in old cells/codebooks give poor quantization. Retrain codebooks on new embeddings and rebuild.</li>
<li><b>Mixed spaces:</b> is the gallery re-embedded? Partial backfill mixes old and new vectors, which are not comparable.</li>
<li><b>Recall of the ANN:</b> measure recall@k of the index against exact search on a sample for the new model; tune nprobe, m, re-ranking depth.</li>
<li><b>Normalization/metric:</b> new model may need L2 normalization or inner product vs L2 index type.</li>
<li><b>Online preprocessing:</b> query pipeline differences (resize, crop, color) between offline evaluation and serving.</li>
<li><b>Evaluate end to end:</b> offline eval through the production index; online A/B with guardrails.</li>
</ul>`,
    must: ["Codebooks/quantizer trained on old distribution", "Gallery compatibility", "Measure ANN recall"],
    nice: ["Metric type mismatch", "Preprocessing skew"],
    senior: ["Migration plan with dual indexes", "End-to-end offline evaluation through the real index"],
    flags: ["Blames users", "Rolls back without diagnosis"],
    follow: ["How would you avoid re-embedding 1B images?", "What is backward-compatible training?", "How do you test the index before rollout?"] },
  { id: "sys", code: "S", label: "System design", diff: 3,
    prompt: "Design a visual product search system: users photograph an item and get matching products from a catalog of 50 million images, in under 200 ms.",
    model: `<ul>
<li><b>Query path:</b> detect/crop the main object (or let the user select), embed with a retrieval model (ViT/CNN, GeM, 256–512-D, normalized), ANN search, filter by category/availability, re-rank, return.</li>
<li><b>Model:</b> train on catalog + user photos (domain gap: studio vs phone); margin softmax over product IDs plus contrastive pairs from user–catalog matches; hard negatives from similar products; multi-crop augmentation.</li>
<li><b>Index:</b> 50M × 512 × 4 = 102 GB flat → IVF-PQ (e.g. 64 bytes/vector ≈ 3.2 GB) on GPU or HNSW on sharded CPU memory; re-rank top 200–1,000 with full vectors stored on SSD or in RAM.</li>
<li><b>Re-ranking:</b> exact cosine, optionally local-feature verification for logos/patterns, text/attribute signals, business rules.</li>
<li><b>Freshness:</b> daily inserts/deletes; periodic rebuilds; model upgrades with full re-embedding or compatible training.</li>
<li><b>Evaluation:</b> offline recall@k / mAP on user-photo → product pairs, ANN recall vs exact, latency percentiles; online click-through and conversion A/B.</li>
</ul>`,
    must: ["End-to-end query path", "Training for domain gap", "Index choice with memory math", "Evaluation"],
    nice: ["Re-ranking stage", "Freshness handling"],
    senior: ["Latency budget breakdown", "Model upgrade migration"],
    flags: ["Exact search over 50M on CPU per query", "No domain gap consideration"],
    follow: ["How do you get training pairs?", "How do you handle near-identical products?", "How would you shard the index?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l05",
  setup() {
    PQ.init(); Cm.init();
    Course.onTheme(() => { PQ.render(); Cm.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
