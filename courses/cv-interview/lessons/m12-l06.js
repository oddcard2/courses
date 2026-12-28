/* Lesson 12.6 · Concept-level foundation models */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

/* Pure computations for the four widgets (no DOM): checked in Node, see the PR. */
/*CORE-START*/
const CORE = (function () {
  /* ---------- coordinates as tokens ---------- */
  const SCHEMES = [
    { name: "Grid 32 × 32", who: "Kosmos-2", B: 32, kind: "loc", vocab: 1024, tok: 2 },
    { name: "1,000 bins", who: "OFA, Florence-2, Ferret", B: 1000, kind: "loc", vocab: 1000, tok: 4 },
    { name: "1,024 bins", who: "PaliGemma", B: 1024, kind: "loc", vocab: 1024, tok: 4 },
    { name: "0–1, 3 decimals", who: "Shikra", B: 1000, kind: "dec3", vocab: 0 },
    { name: "0–100, 1 decimal", who: "Molmo (points)", B: 1000, kind: "pct1", vocab: 0 },
    { name: "Input pixels", who: "Qwen2.5-VL", B: 0, kind: "abs", vocab: 0 }
  ];
  const IMAGES = [
    { name: "COCO photo", W: 640, H: 480 },
    { name: "Full HD frame", W: 1920, H: 1080 },
    { name: "A4 scan, 300 dpi", W: 2480, H: 3508 },
    { name: "Drone photo", W: 4000, H: 3000 }
  ];
  /* the model's input for absolute coordinates: scaled to fit a pixel budget, sides multiples of 28 */
  function absInput(W, H, mp) {
    const s = Math.min(1, Math.sqrt(mp * 1e6 / (W * H)));
    return [Math.max(28, Math.round(W * s / 28) * 28), Math.max(28, Math.round(H * s / 28) * 28)];
  }
  function iou(a, b) {
    const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
    const iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const I = ix * iy, U = (a[2] - a[0]) * (a[3] - a[1]) + Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]) - I;
    return U > 0 ? I / U : 0;
  }
  /* worst IoU when every edge may be off by up to ex (x) and ey (y): try all 16 extreme combinations */
  function worstIoU(a, ex, ey) {
    const t = [0, 0, a, a]; let w = 1;
    for (let m = 0; m < 16; m++) {
      const b = [(m & 1 ? 1 : -1) * ex, (m & 2 ? 1 : -1) * ey, a + (m & 4 ? 1 : -1) * ex, a + (m & 8 ? 1 : -1) * ey];
      if (b[2] <= b[0] || b[3] <= b[1]) return 0;
      w = Math.min(w, iou(t, b));
    }
    return w;
  }
  /* rough token count: every digit, every punctuation mark and every word is one token */
  function roughTokens(s) { const m = s.match(/[0-9]|[A-Za-z_]+|[^\sA-Za-z0-9_]/g); return m ? m.length : 0; }
  function coord(si, ii, obj, tiles, mp) {
    const S = SCHEMES[si], I = IMAGES[ii], W = I.W, H = I.H;
    let stepX, stepY, inW = 0, inH = 0;
    if (S.kind === "abs") { [inW, inH] = absInput(W, H, mp); stepX = W / inW; stepY = H / inH; }
    else { const t = tiles ? 2 : 1; stepX = W / t / S.B; stepY = H / t / S.B; }
    const ex = stepX / 2, ey = stepY / 2;
    /* a square object of side obj px at the image centre, and its coordinates as the model writes them */
    const x1 = W / 2 - obj / 2, y1 = H / 2 - obj / 2, x2 = x1 + obj, y2 = y1 + obj;
    let text = "", tok;
    const f = (v, d) => v.toFixed(d);
    if (S.kind === "loc") {
      if (S.tok === 2) { const g = (x, y) => Math.min(31, Math.floor(y / H * 32)) * 32 + Math.min(31, Math.floor(x / W * 32)); text = `<grid_${String(g(x1, y1)).padStart(4, "0")}><grid_${String(g(x2, y2)).padStart(4, "0")}>`; }
      else { const q = (v, L) => Math.min(S.B - 1, Math.round(v / L * S.B)); text = [q(y1, H), q(x1, W), q(y2, H), q(x2, W)].map(v => `<loc${String(v).padStart(4, "0")}>`).join(""); if (S.B === 1000) text = [q(x1, W), q(y1, H), q(x2, W), q(y2, H)].map(v => `<loc_${v}>`).join(""); }
      tok = S.tok;
    } else if (S.kind === "dec3") { text = `[${f(x1 / W, 3)},${f(y1 / H, 3)},${f(x2 / W, 3)},${f(y2 / H, 3)}]`; tok = roughTokens(text); }
    else if (S.kind === "pct1") { text = `x1="${f(100 * x1 / W, 1)}" y1="${f(100 * y1 / H, 1)}" x2="${f(100 * x2 / W, 1)}" y2="${f(100 * y2 / H, 1)}"`; tok = roughTokens(text); }
    else { const sx = inW / W, sy = inH / H; text = `[${Math.round(x1 * sx)}, ${Math.round(y1 * sy)}, ${Math.round(x2 * sx)}, ${Math.round(y2 * sy)}]`; tok = roughTokens(text); }
    return { W, H, stepX, stepY, ex, ey, inW, inH, worst: worstIoU(obj, ex, ey), text, tok, vocab: S.vocab };
  }

  /* ---------- output cost: k boxes as text against one set-prediction pass ---------- */
  const FORMATS = [
    { name: "Location tokens", who: "Pix2Seq", ex: "<y1><x1><y2><x2><class>", per: 5 },
    { name: "Label + location tokens", who: "PaliGemma", ex: "<loc0213><loc0310><loc0610><loc0498> car ;", per: 6 },
    { name: "Decimals in text", who: "Shikra", ex: "car [0.303,0.208,0.486,0.596]," },
    { name: "JSON, pixel integers", who: "JSON style", ex: "{\"bbox_2d\": [194, 100, 311, 286], \"label\": \"car\"}," }
  ];
  FORMATS.forEach(F => { if (!F.per) F.per = roughTokens(F.ex); });
  const MODELS = [
    { name: "0.77 B", who: "Florence-2-L", P: 0.77e9 },
    { name: "3 B", who: "PaliGemma-size", P: 3e9 },
    { name: "7 B", who: "7 B VLM", P: 7e9 },
    { name: "72 B", who: "72 B VLM", P: 72e9 }
  ];
  const GPUS = [{ name: "H100 SXM", bw: 3.35e12 }, { name: "A100 SXM 80 GB", bw: 2.04e12 }];
  /* decoding steps and a lower bound on decode time: every step reads all 16-bit weights once */
  function cost(k, fi, mi, gi) {
    const steps = k * FORMATS[fi].per + 1, msPer = 2 * MODELS[mi].P / GPUS[gi].bw * 1000;
    return { steps, msPer, ms: steps * msPer };
  }

  /* ---------- reasoning segmentation: a toy SEG embedding prompting a mask decoder ---------- */
  const GW = 48, GH = 30;
  /* object ids: 0 counter, 1 wall, 2 bread, 3 board, 4 knife, 5 mug, 6 kettle, 7 apple */
  const OBJ = ["counter", "wall", "bread", "cutting board", "knife", "mug", "kettle", "apple"];
  function sceneMap() {
    const M = new Int8Array(GW * GH);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      let o = y < 12 ? 1 : 0;
      const inE = (cx, cy, rx, ry) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
      if (x >= 3 && x < 21 && y >= 20 && y < 25) o = 3;                    // board
      if (inE(11, 18.5, 7, 3.6)) o = 2;                                    // bread on the board
      if (x >= 13 && x < 27 && y >= 26 && y < 28) o = 4;                   // knife blade + handle
      if (x >= 27 && x < 31 && y >= 25 && y < 29) o = 4;
      if (x >= 30 && x < 36 && y >= 15 && y < 24) o = 5;                   // mug body
      if (x >= 36 && x < 38 && y >= 17 && y < 21) o = 5;                   // handle
      if (inE(42.5, 17, 4.5, 6) || (x >= 39 && x < 46 && y >= 10 && y < 12)) o = 6; // kettle + lid
      if (inE(24, 21, 2.6, 2.6)) o = 7;                                    // apple
      M[y * GW + x] = o;
    }
    return M;
  }
  /* object feature directions (8-D): related objects share one direction (cosine 0.6) */
  const e8 = (a) => { const v = [0, 0, 0, 0, 0, 0, 0, 0]; for (const k in a) v[k] = a[k]; return v; };
  const V = [
    e8({ 6: 1 }), e8({ 7: 1 }),                          // counter, wall
    e8({ 0: 1 }), e8({ 1: 0.6, 4: 0.8 }), e8({ 1: 1 }),  // bread, board (like the knife), knife
    e8({ 2: 1 }), e8({ 2: 0.6, 3: 0.8 }), e8({ 0: 0.6, 5: 0.8 }) // mug, kettle (like the mug), apple (like the bread)
  ];
  const QUERIES = [
    { q: "What would I use to slice the bread?", a: "You can use the knife <SEG>.", t: 4, d: 3 },
    { q: "What can I pour boiling water from?", a: "The kettle <SEG>.", t: 6, d: 5 },
    { q: "Which food here can be eaten without cutting it?", a: "The apple <SEG>.", t: 7, d: 2 },
    { q: "Segment the umbrella.", a: "Sure, it is <SEG>.", t: -1, d: 5, noT: "There is no umbrella in this image." }
  ];
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  let FEAT = null, MAP = null;
  function features() {
    if (FEAT) return;
    MAP = sceneMap(); FEAT = []; const u = rng(7);
    for (let i = 0; i < GW * GH; i++) { const v = V[MAP[i]]; FEAT.push(v.map(c => c + 0.2 * (u() + u() + u() - 1.5))); }
  }
  const SCALE = 12, BIAS = -9;
  /* alpha: how much of the SEG embedding points at the target (the rest at the distractor) */
  function segMask(qi, alpha, noTarget) {
    features();
    const Q = QUERIES[qi], absent = Q.t < 0;
    const gt = new Uint8Array(GW * GH); if (!absent) for (let i = 0; i < GW * GH; i++) gt[i] = MAP[i] === Q.t ? 1 : 0;
    const p = new Float64Array(GW * GH);
    let emitted = !(absent && noTarget);
    if (emitted) {
      const vt = absent ? V[5].map((c, j) => 0.75 * c + 0.25 * V[7][j]) : V[Q.t], vd = V[Q.d];
      let e = vt.map((c, j) => alpha * c + (1 - alpha) * vd[j]); const n = Math.hypot(...e); e = e.map(c => c / n);
      for (let i = 0; i < GW * GH; i++) { let s = 0; for (let j = 0; j < 8; j++) s += e[j] * FEAT[i][j]; p[i] = 1 / (1 + Math.exp(-(SCALE * s + BIAS))); }
    }
    let I = 0, Pn = 0, G = 0, bce = 0, sp = 0, spg = 0;
    for (let i = 0; i < GW * GH; i++) {
      const pr = p[i] > 0.5 ? 1 : 0; I += pr & gt[i]; Pn += pr; G += gt[i];
      const pc = Math.min(1 - 1e-7, Math.max(1e-7, p[i]));
      bce += -(gt[i] ? Math.log(pc) : Math.log(1 - pc)); sp += p[i]; spg += p[i] * gt[i];
    }
    bce /= GW * GH;
    const U = Pn + G - I, iouV = U === 0 ? 1 : I / U;
    const dice = 1 - (2 * spg + 1) / (sp + G + 1);
    return { p, gt, emitted, iou: iouV, bce, dice, loss: 2 * bce + 0.5 * dice, area: Pn, gtArea: G };
  }

  /* ---------- tool chooser ---------- */
  function choose(r) {
    /* r: q 0 fixed list,1 noun phrases,2 exemplar,3 referring,4 reasoning,5 dialogue; o 0 boxes,1 masks,2 count; l 0 device real time,1 interactive server,2 offline; abs bool; vid bool */
    const out = { pick: "", why: "", also: "", watch: "" };
    if (r.q === 0) {
      out.pick = "Closed-set detector or segmenter trained on your classes";
      out.why = "A fixed class list is the easy case: a small model trained on in-domain labels (YOLO or RT-DETR for boxes, a Mask2Former-style model for masks) is the fastest and usually the most accurate on its own classes.";
      out.also = r.l === 2 ? "Label the training set faster with SAM 3 or an open-vocabulary detector, then train the small model (16.2)." : "Use a large open-vocabulary model only to label data.";
      out.watch = "New classes need new labels and retraining.";
    } else if (r.q === 1) {
      if (r.l === 0) { out.pick = "Real-time open-vocabulary detector with the vocabulary fixed offline (YOLO-World style), or a distilled closed-set model"; out.why = "Late fusion lets the text encoder run once; the detector then costs the same as a closed-set one (12.3)."; out.also = "If the list changes rarely, distil SAM 3 or DINO-X into a small closed-set model."; }
      else { out.pick = r.o === 1 || r.abs ? "SAM 3 (masks for every instance, calibrated presence)" : "Open-vocabulary detector (OWLv2, Grounding DINO, DINO-X) or SAM 3"; out.why = "Short noun phrases are exactly SAM 3's concept prompts; its presence head handles absent concepts, which detectors before it handled weakly (7.7, 12.3)."; out.also = "Grounding DINO + SAM (Grounded SAM) is the modular alternative."; }
      out.watch = r.abs ? "Measure rejection on images without the concept (IL_MCC, N-acc), not only AP." : "Set thresholds per prompt on in-domain validation images.";
    } else if (r.q === 2) {
      out.pick = r.o === 2 ? "Exemplar counter (CountGD) or exemplar-prompted detector (T-Rex2, SAM 3 exemplars)" : "Exemplar-prompted detector or segmenter (T-Rex2, DINO-X visual prompts, SAM 3 exemplars)";
      out.why = "When words describe the object badly, a box around one example is a better prompt; averaged exemplar embeddings act as a class prototype (M5).";
      out.also = r.l === 0 ? "On a device: collect exemplar-prompted predictions offline and distil into a small detector." : "Add text to the exemplars where a name exists: in CountGD text plus exemplars beat either alone.";
      out.watch = "Exemplars from one image may not cover the variation in others; check counts on dense images, where crops or tiling are needed.";
    } else if (r.q === 3) {
      if (r.l === 0) { out.pick = "No direct real-time option: label offline with a grounded VLM, train a small model; or detect candidates fast and check relations with rules"; out.why = "Relations and attributes need language reasoning over the whole image, which costs a language model's decoding time per query."; out.also = "If the set of expressions is small and fixed, treat each as a class."; }
      else { out.pick = r.o === 1 ? "Grounded VLM for the box, then SAM (or a LISA-style model) for the mask" : "Grounded VLM that outputs boxes (Qwen2.5-VL, fine-tuned Florence-2, Ferret)"; out.why = "Referring expressions ('the man on the left holding the umbrella') need relations between objects; generalist models trained on the RefCOCO family reach about 87–93% Acc@0.5 on RefCOCO val."; out.also = "SAM 3 alone takes short noun phrases; wrap it in an agent for longer expressions."; }
      out.watch = r.abs ? "Classic RefCOCO models always return a box: pick a model trained with no-target examples (gRefCOCO, Ferret's negatives) and measure N-acc." : "Check the coordinate frame (normalized or pixels of the resized input) before drawing boxes.";
    } else if (r.q === 4) {
      if (r.l === 0) { out.pick = "Not on a device in real time: run reasoning offline, or reduce the task to fixed classes"; out.why = "Reasoning needs a large language model; even a lower bound on decoding is hundreds of milliseconds on a data-centre GPU."; out.also = "Precompute answers for frequent questions."; }
      else { out.pick = r.l === 2 ? "Agent around SAM 3 (SAM 3 Agent style) with a strong multimodal LLM" : "One-pass reasoning segmenter (LISA style) or an agent with a small MLLM"; out.why = "Reasoning queries ('what would I use to cut the bread?') need world knowledge before localization. An agent splits the job: the language model plans and checks, SAM 3 segments."; out.also = "LISA-style models answer in one pass and need training on reasoning data; the agent needs none but makes several calls."; }
      out.watch = "Evaluate with gIoU and on queries whose answer is 'nothing'; log the agent's steps for audits.";
    } else {
      out.pick = "Grounded VLM that takes regions as input and writes regions in its answers (Ferret, Shikra, Qwen2.5-VL)";
      out.why = "Dialogue about regions ('what is this?', 'and the one next to it?') needs both directions: referring (region in) and grounding (region out).";
      out.also = r.o === 1 ? "Pass the boxes to SAM for masks." : "Points (Molmo) are cheaper to write and to annotate than boxes.";
      out.watch = "Language models give no calibrated score per box; add a verifier or a detector check where errors are costly.";
    }
    if (r.vid) out.also += " For video, detect on keyframes and propagate with SAM 3's tracker or SAM 2 (7.7; tracking in 14.4).";
    return out;
  }
  return { SCHEMES, IMAGES, FORMATS, MODELS, GPUS, absInput, iou, worstIoU, roughTokens, coord, cost, GW, GH, OBJ, QUERIES, sceneMap, segMask, choose, V };
})();
/*CORE-END*/

/* ================= helpers ================= */
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const f2 = (v) => v.toFixed(2);
const comma = (n) => Math.round(n).toLocaleString("en-US");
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
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] * (1 - t) + b[i] * t));

/* ================= coordinates as tokens ================= */
const Co = (function () {
  let img = 0, sch = 0, obj = 40, mp = 1, tile = false;
  function init() {
    segInit("cfmCoImg", img, v => { img = v; render(); });
    segInit("cfmCoSch", sch, v => { sch = v; render(); });
    $("#cfmCoObj").addEventListener("input", e => { obj = +e.target.value; render(); });
    $("#cfmCoMp").addEventListener("input", e => { mp = +e.target.value; render(); });
    $("#cfmCoTile").addEventListener("change", e => { tile = e.target.checked; render(); });
    render();
  }
  function render() {
    const svg = $("#cfmCoSvg"); if (!svg) return;
    $("#cfmCoObjo").textContent = obj; $("#cfmCoMpo").textContent = mp.toFixed(2);
    const S = CORE.SCHEMES[sch], r = CORE.coord(sch, img, obj, tile, mp);
    clear(svg);
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), hot = css("--hot"), line = css("--line");
    /* left: zoomed view around the object */
    const pad = Math.max(r.ex, r.ey) * 2 + obj * 0.25, view = obj + 2 * pad, sc = 200 / view, ox = 20, oy = 30;
    txt(svg, { x: ox, y: 18, "font-size": 12 }, "Zoom on the object (true box and worst case)", `fill:${muted}`);
    svgEl("rect", { x: ox, y: oy, width: 200, height: 200, fill: "none", stroke: line }, svg);
    /* grid lines at the quantization step, clipped to the view */
    const x0 = r.W / 2 - obj / 2 - pad, y0 = r.H / 2 - obj / 2 - pad;
    const gx = r.stepX, gy = r.stepY;
    if (gx * sc >= 3) for (let k = Math.ceil(x0 / gx); k * gx <= x0 + view; k++) { const X = ox + (k * gx - x0) * sc; svgEl("line", { x1: X, y1: oy, x2: X, y2: oy + 200, stroke: line, "stroke-width": 0.8 }, svg); }
    if (gy * sc >= 3) for (let k = Math.ceil(y0 / gy); k * gy <= y0 + view; k++) { const Y = oy + (k * gy - y0) * sc; svgEl("line", { x1: ox, y1: Y, x2: ox + 200, y2: Y, stroke: line, "stroke-width": 0.8 }, svg); }
    const bx = ox + pad * sc, by = oy + pad * sc, bw = obj * sc;
    /* worst cases: shrunk and grown boxes */
    const sx = r.ex * sc, sy = r.ey * sc;
    if (bw - 2 * sx > 0 && bw - 2 * sy > 0) svgEl("rect", { x: bx + sx, y: by + sy, width: bw - 2 * sx, height: bw - 2 * sy, fill: "none", stroke: hot, "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
    svgEl("rect", { x: Math.max(ox, bx - sx), y: Math.max(oy, by - sy), width: Math.min(200, bw + 2 * sx), height: Math.min(200, bw + 2 * sy), fill: "none", stroke: hot, "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
    svgEl("rect", { x: bx, y: by, width: bw, height: bw, fill: rgba(rgbOf("--accent"), 0.18), stroke: acc, "stroke-width": 2 }, svg);
    txt(svg, { x: ox, y: oy + 218, "font-size": 12 }, `${obj} px object · step ${f2(r.stepX)} × ${f2(r.stepY)} px`, `fill:${ink}`);
    /* right: tokens per box for every scheme, worst IoU as label */
    const rx = 250;
    txt(svg, { x: rx, y: 18, "font-size": 12 }, "Tokens per box · worst-case IoU", `fill:${muted}`);
    const all = CORE.SCHEMES.map((s, i) => ({ i, r: CORE.coord(i, img, obj, tile, mp) }));
    const maxT = Math.max(...all.map(a => a.r.tok));
    all.forEach((a, k) => {
      const y = 34 + k * 34, w = Math.max(2, a.r.tok / maxT * 150), on = a.i === sch;
      txt(svg, { x: rx, y: y + 9, "font-size": 11.5 }, CORE.SCHEMES[a.i].name, `fill:${on ? ink : muted};font-weight:${on ? 600 : 400}`);
      svgEl("rect", { x: rx, y: y + 14, width: w, height: 11, rx: 2, fill: on ? acc : rgba(rgbOf("--muted"), 0.45) }, svg);
      txt(svg, { x: rx + w + 6, y: y + 24, "font-size": 11.5 }, `${a.r.tok} · ${f2(a.r.worst)}`, `fill:${on ? ink : muted}`);
    });
    const absNote = S.kind === "abs" ? `${r.inW} × ${r.inH} input` : (tile ? "2 × 2 tiles" : "whole image");
    $("#cfmCoRes").innerHTML = resHTML([
      ["Step (x × y)", `${f2(r.stepX)} × ${f2(r.stepY)} px`, absNote],
      ["Worst edge error", `${f2(r.ex)} × ${f2(r.ey)} px`, "half a step"],
      ["Worst-case IoU", f2(r.worst), r.worst < 0.5 ? "below 0.5: can count as a miss" : "for this object size"],
      ["Tokens per box", r.tok, S.kind === "loc" ? "one per coordinate" : "one per digit or symbol"],
      ["Added vocabulary", S.vocab ? comma(S.vocab) : "none", S.who]
    ]);
    $("#cfmCoOut").textContent = `${S.who} writes this box as: ${r.text}` + (S.kind === "abs" && tile ? "   (tiling not applied: pixel coordinates refer to the resized input)" : "");
  }
  return { init, render };
})();

/* ================= output cost ================= */
const Oc = (function () {
  let fi = 1, mi = 1, gi = 0, k = 20;
  function init() {
    segInit("cfmOcFmt", fi, v => { fi = v; render(); });
    segInit("cfmOcMod", mi, v => { mi = v; render(); });
    segInit("cfmOcGpu", gi, v => { gi = v; render(); });
    $("#cfmOcK").addEventListener("input", e => { k = +e.target.value; render(); });
    render();
  }
  function render() {
    const svg = $("#cfmOcSvg"); if (!svg) return;
    $("#cfmOcKo").textContent = k;
    clear(svg);
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), line = css("--line"), hot = css("--hot");
    const L = 62, R = 505, T = 22, B = 210;
    const lo = 0, hi = 6; /* log10 ms: 1 ms .. 1,000 s */
    const X = (kk) => L + (kk - 1) / 99 * (R - L), Y = (ms) => B - (Math.log10(Math.max(1, ms)) - lo) / (hi - lo) * (B - T);
    for (let e = lo; e <= hi; e++) {
      svgEl("line", { x1: L, y1: Y(Math.pow(10, e)), x2: R, y2: Y(Math.pow(10, e)), stroke: line, "stroke-width": 0.8 }, svg);
      txt(svg, { x: L - 6, y: Y(Math.pow(10, e)) + 4, "text-anchor": "end", "font-size": 11.5 }, ["1 ms", "10 ms", "0.1 s", "1 s", "10 s", "100 s", "1000 s"][e], `fill:${muted}`);
    }
    [1, 25, 50, 75, 100].forEach(kk => txt(svg, { x: X(kk), y: B + 16, "text-anchor": "middle", "font-size": 11.5 }, String(kk), `fill:${muted}`));
    txt(svg, { x: (L + R) / 2, y: B + 34, "text-anchor": "middle", "font-size": 12 }, "objects k", `fill:${muted}`);
    /* SAM 3 reference */
    svgEl("line", { x1: L, y1: Y(30), x2: R, y2: Y(30), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: R, y: Y(30) - 5, "text-anchor": "end", "font-size": 11.5 }, "SAM 3, reported: 30 ms, 100+ objects (H200)", `fill:${hot}`);
    CORE.FORMATS.forEach((F, i) => {
      let d = ""; for (let kk = 1; kk <= 100; kk++) d += (kk === 1 ? "M" : "L") + X(kk).toFixed(1) + "," + Y(CORE.cost(kk, i, mi, gi).ms).toFixed(1);
      const on = i === fi;
      svgEl("path", { d, fill: "none", stroke: on ? acc : rgba(rgbOf("--muted"), 0.6), "stroke-width": on ? 2.6 : 1.3 }, svg);
      const yEnd = Y(CORE.cost(100, i, mi, gi).ms);
      if (on) txt(svg, { x: L + 4, y: Math.max(T + 10, Y(CORE.cost(1, i, mi, gi).ms) - 6), "font-size": 11.5 }, F.name, `fill:${acc};font-weight:600`);
      else txt(svg, { x: R - 4, y: yEnd + 13, "text-anchor": "end", "font-size": 10.5 }, F.name, `fill:${muted}`);
    });
    const c = CORE.cost(k, fi, mi, gi);
    svgEl("line", { x1: X(k), y1: T, x2: X(k), y2: B, stroke: ink, "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
    svgEl("circle", { cx: X(k), cy: Y(c.ms), r: 4.5, fill: acc }, svg);
    const ms = c.ms, show = ms >= 1000 ? (ms / 1000).toFixed(2) + " s" : ms.toFixed(0) + " ms";
    $("#cfmOcRes").innerHTML = resHTML([
      ["Tokens per object", CORE.FORMATS[fi].per, CORE.FORMATS[fi].who],
      ["Decoding steps", comma(c.steps), `${k} × ${CORE.FORMATS[fi].per} + 1`],
      ["Time per step ≥", c.msPer.toFixed(2) + " ms", `${(2 * CORE.MODELS[mi].P / 1e9).toFixed(1)} GB of weights`],
      ["Decode time ≥", show, CORE.GPUS[gi].name],
      ["Set prediction", "1 pass", "any k up to N queries"]
    ]);
    $("#cfmOcOut").textContent = "Example for one object: " + CORE.FORMATS[fi].ex;
  }
  return { init, render };
})();

/* ================= reasoning segmentation step-through ================= */
const Rs = (function () {
  let q = 0, step = 1, alpha = 0.8, noT = false;
  const NSTEP = 5;
  const STEPS = [
    "Step 1 · Two image encoders. The multimodal language model sees the image through its own encoder (a CLIP ViT in LLaVA). A separate SAM ViT-H encoder, frozen, computes dense features for the mask decoder.",
    "Step 2 · The language model reads the image tokens and the query, with LoRA adapters on its weights.",
    "Step 3 · It writes an answer that contains the special token <SEG>.",
    "Step 4 · The last-layer hidden state at <SEG> (4,096 numbers for a 7 B LLaMA-family model) goes through the MLP γ to a 256-dimensional prompt embedding e.",
    "Step 5 · The mask decoder combines e with the dense features: probability σ(12 · e·f − 9) per pixel. Training compares the mask with the ground truth: 2.0 · BCE + 0.5 · Dice, plus the text loss."
  ];
  const BOX = [["Image encoders", "CLIP ViT · SAM ViT-H (frozen)"], ["Language model", "LLaVA + LoRA"], ["Answer text", "… <SEG>"], ["h_seg → γ → e", "4,096 → 256"], ["Mask decoder", "e · features → mask"]];
  function init() {
    segInit("cfmRsQ", q, v => { q = v; render(); });
    $("#cfmRsNext").addEventListener("click", () => { step = Math.min(NSTEP, step + 1); render(); });
    $("#cfmRsBack").addEventListener("click", () => { step = Math.max(1, step - 1); render(); });
    $("#cfmRsA").addEventListener("input", e => { alpha = +e.target.value; render(); });
    $("#cfmRsNo").addEventListener("change", e => { noT = e.target.checked; render(); });
    render();
  }
  function drawPipe() {
    const svg = $("#cfmRsSvg"); clear(svg);
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), line = css("--line"), surf = css("--surface");
    const Q = CORE.QUERIES[q], absentNo = Q.t < 0 && noT;
    txt(svg, { x: 10, y: 18, "font-size": 11 }, "Query: " + Q.q, `fill:${ink}`);
    BOX.forEach((b, i) => {
      const x = 10 + (i % 2) * 200, y = 34 + Math.floor(i / 2) * 70, on = i + 1 === step, done = i + 1 < step;
      const skip = absentNo && i >= 3;
      svgEl("rect", { x, y, width: 182, height: 52, rx: 8, fill: on ? rgba(rgbOf("--accent"), 0.16) : surf, stroke: on ? acc : line, "stroke-width": on ? 2 : 1, "stroke-dasharray": skip ? "4 3" : "" }, svg);
      txt(svg, { x: x + 10, y: y + 21, "font-size": 12.5 }, `${i + 1}. ${b[0]}`, `fill:${skip ? muted : ink};font-weight:600`);
      const sub = i === 2 && step >= 3 ? (absentNo ? Q.noT : Q.a) : b[1];
      txt(svg, { x: x + 10, y: y + 40, "font-size": 11 }, sub.length > 30 ? sub.slice(0, 29) + "…" : sub, `fill:${done || on ? ink : muted}`);
    });
    const arrows = [[192, 60, 210, 60], [300, 86, 101, 104], [192, 130, 210, 130], [300, 156, 101, 174]];
    arrows.forEach(a => svgEl("line", { x1: a[0], y1: a[1], x2: a[2], y2: a[3], stroke: muted, "stroke-width": 1.2 }, svg));
  }
  function drawScene(res) {
    const cv = $("#cfmRsCv"), ctx = cv.getContext && cv.getContext("2d"); if (!ctx) return;
    const map = CORE.sceneMap(), cs = 8;
    const COLS = [mix(rgbOf("--sunk"), rgbOf("--ink"), 0.12), rgbOf("--surface"), mix(rgbOf("--hot"), rgbOf("--surface"), 0.45), mix(rgbOf("--line"), rgbOf("--ink"), 0.25), mix(rgbOf("--muted"), rgbOf("--ink"), 0.3), mix(rgbOf("--accent"), rgbOf("--surface"), 0.5), mix(rgbOf("--muted"), rgbOf("--surface"), 0.2), mix(rgbOf("--bad"), rgbOf("--surface"), 0.2)];
    for (let y = 0; y < CORE.GH; y++) for (let x = 0; x < CORE.GW; x++) { const c = COLS[map[y * CORE.GW + x]]; ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.fillRect(x * cs, y * cs, cs, cs); }
    if (res && step >= 5) {
      const a = rgbOf("--accent");
      for (let i = 0; i < CORE.GW * CORE.GH; i++) if (res.p[i] > 0.5) { ctx.fillStyle = rgba(a, 0.6); ctx.fillRect((i % CORE.GW) * cs, Math.floor(i / CORE.GW) * cs, cs, cs); }
      ctx.strokeStyle = css("--good"); ctx.lineWidth = 2;
      for (let i = 0; i < CORE.GW * CORE.GH; i++) {
        if (!res.gt[i]) continue; const x = i % CORE.GW, y = Math.floor(i / CORE.GW);
        const g = (xx, yy) => xx >= 0 && yy >= 0 && xx < CORE.GW && yy < CORE.GH && res.gt[yy * CORE.GW + xx];
        ctx.beginPath();
        if (!g(x, y - 1)) { ctx.moveTo(x * cs, y * cs); ctx.lineTo(x * cs + cs, y * cs); }
        if (!g(x, y + 1)) { ctx.moveTo(x * cs, y * cs + cs); ctx.lineTo(x * cs + cs, y * cs + cs); }
        if (!g(x - 1, y)) { ctx.moveTo(x * cs, y * cs); ctx.lineTo(x * cs, y * cs + cs); }
        if (!g(x + 1, y)) { ctx.moveTo(x * cs + cs, y * cs); ctx.lineTo(x * cs + cs, y * cs + cs); }
        ctx.stroke();
      }
    }
  }
  function render() {
    if (!$("#cfmRsSvg")) return;
    $("#cfmRsAo").textContent = alpha.toFixed(1);
    $("#cfmRsStep").textContent = `${step} / ${NSTEP}`;
    const Q = CORE.QUERIES[q], res = CORE.segMask(q, alpha, noT);
    drawPipe(); drawScene(res);
    let t = STEPS[step - 1];
    if (step >= 3) t += `  Answer: "${Q.t < 0 && noT ? Q.noT : Q.a}"`;
    if (step >= 4 && Q.t < 0 && noT) t += "  No <SEG> token was written, so no mask is decoded.";
    $("#cfmRsTxt").textContent = t;
    const dash = "—";
    if (step < 5) $("#cfmRsRes").innerHTML = resHTML([["Mask pixels", dash, "at step 5"], ["IoU", dash, ""], ["BCE", dash, ""], ["Dice loss", dash, ""], ["Mask loss", dash, "2.0 BCE + 0.5 Dice"]]);
    else $("#cfmRsRes").innerHTML = resHTML([
      ["Mask pixels", `${res.area}`, `true: ${res.gtArea}`],
      ["IoU", f2(res.iou), Q.t < 0 ? (res.emitted ? "mask on an absent target" : "correct empty answer = 1") : "predicted against true"],
      ["BCE", res.bce.toFixed(3), "mean over 1,440 pixels"],
      ["Dice loss", res.dice.toFixed(3), "smoothing 1"],
      ["Mask loss", res.loss.toFixed(3), "2.0 BCE + 0.5 Dice"]
    ]);
  }
  return { init, render };
})();

/* ================= tool chooser ================= */
const Tc = (function () {
  const r = { q: 1, o: 1, l: 1, abs: false, vid: false };
  function init() {
    segInit("cfmTcQ", r.q, v => { r.q = v; render(); });
    segInit("cfmTcO", r.o, v => { r.o = v; render(); });
    segInit("cfmTcL", r.l, v => { r.l = v; render(); });
    $("#cfmTcAbs").addEventListener("change", e => { r.abs = e.target.checked; render(); });
    $("#cfmTcVid").addEventListener("change", e => { r.vid = e.target.checked; render(); });
    render();
  }
  function render() {
    const el = $("#cfmTcOut"); if (!el) return;
    const c = CORE.choose(r);
    el.innerHTML = `<p class="cfm-tc-pick"><b>${esc(c.pick)}</b></p><p><span class="eyebrow">Why</span> ${esc(c.why)}</p><p><span class="eyebrow">Also consider</span> ${esc(c.also)}</p><p><span class="eyebrow">Watch out</span> ${esc(c.watch)}</p>`;
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["What does a SAM 3 concept prompt cover, and what not?", "Covers: a short noun phrase and/or exemplar boxes (positive, negative) → masks of all instances, with a presence token for \"absent\" (7.7). Not: relations (\"left of\"), reasoning (\"what would I use to…\"), dialogue, answers mixed with locations. Those need a language model in charge or around SAM 3."],
  ["How does Pix2Seq write a box?", "Quantize each coordinate into B bins (2,000 for COCO at 1,333 px), one token per bin, shared vocabulary with class tokens; 5 tokens per object [ymin, xmin, ymax, xmax, class]; random object order; noise objects pad to 100 objects (500 tokens). Next-token cross-entropy only. ResNet-50: 43.0 AP vs DETR 42.0."],
  ["Quantization error of B bins over L pixels?", "Step Δ = L/B; worst case Δ/2; RMS Δ/√12 ≈ 0.29Δ (uniform error). 1,000 bins over 1,920 px: 0.96 px worst, 0.55 px RMS. Kosmos-2's 32 × 32 grid at 224 px: 7 px cells (20 px on a 640-px photo)."],
  ["Who writes locations how?", "Kosmos-2: 32 × 32 grid, 2 tokens per box (corner cells). OFA, Florence-2: 1,000 bins (Florence-2 x0,y0,x1,y1; polygons for masks). PaliGemma: &lt;loc0000&gt;–&lt;loc1023&gt;, order ymin, xmin, ymax, xmax; masks = 16 &lt;seg&gt; codes → 64 × 64. Shikra: plain text, 0–1 with 3 decimals, no new vocabulary. Ferret: integers 0–999 + region feature. Qwen2.5-VL: absolute pixels of the input. Molmo: points, 0–100 with 1 decimal."],
  ["What does emitting k boxes cost a language model?", "Steps T = k·t + 1; each step reads all weights: t_step ≥ 2P / bandwidth (16-bit). 7 B on an H100 (3.35 TB/s): ≥ 4.2 ms/step; 20 boxes × 27 text tokens = 541 steps ≥ 2.3 s. DETR-style set prediction: one pass for any k ≤ N."],
  ["RefCOCO vs RefCOCO+ vs RefCOCOg?", "RefCOCO: game-collected, short (3.61 words), spatial; 142,209 expressions, 19,994 images. RefCOCO+: location words banned (appearance only). RefCOCOg: non-game, 8.43 words, 2–4 same-class objects per image. testA = people, testB = other objects (harder). Metric: Acc@0.5."],
  ["gRefCOCO and its metrics?", "278,232 expressions on RefCOCO's images, 80,022 multi-target, 32,202 no-target. gIoU = mean per-sample IoU, correct empty = 1; cIoU = total intersection / total union; N-acc = share of no-target answered empty; T-acc = share of targets not wrongly rejected. ReLA N-acc 56.4 on val."],
  ["LISA in one breath?", "LLaVA writes an answer with &lt;SEG&gt;; its last-layer hidden state → MLP γ → prompt embedding for a SAM-style decoder over frozen SAM ViT-H features. LoRA on the LLM; decoder, γ, token embedding trained. Loss: CE + (2.0 BCE + 0.5 Dice). ReasonSeg val gIoU: 7B 44.4 (52.9 with its 239 training samples)."],
  ["Text vs visual prompts (T-Rex2)?", "Text wins on common classes (COCO +7.0 AP, Swin-T); visual (exemplar) prompts win on rare and domain-specific ones (LVIS AP_r +3.4, ODinW +5.6, Roboflow100 +9.2). Both live in one space (contrastive alignment) and can be averaged."],
  ["SAM 3 Agent?", "A multimodal LLM proposes noun phrases, calls SAM 3, inspects the masks, keeps, rejects or retries, then returns masks or reports none. Untrained on referring or reasoning data. ReasonSeg test gIoU: 74.0 with Gemini 2.5 Pro, 70.8 with Qwen2.5-VL 72B vs 61.3 best earlier."],
  ["Why points (Molmo)?", "Cheaper to annotate (PixMo-Points: 2.3 M question–point pairs, 223 k images) and to decode (2 numbers); enough for robots, UI agents and counting. Point-then-count: 89.4 vs 87.9 CountBenchQA, 86.3 vs 80.2 PixMo-Count. Add SAM for extent."],
  ["When is a grounded language model the wrong tool?", "Fixed classes, dense scenes (many boxes = many decoding steps), real time on a device, or when calibrated per-object scores are needed. Then: closed-set or open-vocabulary detector, SAM 3, or distil the large model's offline labels into a small one."],
  ["Coordinate-frame checklist?", "Normalized or pixels; of which image (original, resized, tile); axis order (PaliGemma y first, Florence-2 x first); bin rule. Forgetting a resize shifts every box toward the top-left by the scale factor."]
];

/* ================= quiz ================= */
const QS = [
  { id: "p2s", type: "single", diff: 1,
    stem: "<p>How does Pix2Seq represent one object in its output sequence?</p>",
    options: [
      ["A class token followed by four real-valued coordinates from a regression head.", "Pix2Seq has no regression head: coordinates are tokens predicted by the same softmax as classes."],
      ["Four tokens for the quantized coordinates (y<sub>min</sub>, x<sub>min</sub>, y<sub>max</sub>, x<sub>max</sub>) and one class token, from one shared vocabulary.", "Correct. Five tokens per object, trained with plain next-token cross-entropy."],
      ["One token per pixel of the object's mask.", "That would be thousands of tokens; Pix2Seq outputs boxes."],
      ["A learned query whose output is matched to a target with the Hungarian algorithm.", "That is DETR. Pix2Seq replaces matching with a random object order."]
    ], correct: [1],
    explain: "<p>Bins become tokens, so a generic image-to-sequence model can detect objects. 2,000 bins for COCO at 1,333 pixels; 43.0 AP with ResNet-50.</p>" },
  { id: "qerr", type: "numeric", diff: 1,
    stem: "<p>A model writes x-coordinates as one of 1,000 bins over the image width, rounding to the nearest bin. The frame is 1,920 pixels wide. What is the worst-case error of one coordinate, in pixels?</p>",
    answer: 0.96, tol: 0.01, unit: "px",
    mistakes: { 1.92: "That is a full step L/B; rounding to the nearest bin gives at most half a step.", 0.55: "That is the RMS error Δ/√12, not the worst case.", 0.94: "That is 1,024 bins (PaliGemma), not 1,000." },
    explain: "<p>Δ = 1,920 / 1,000 = 1.92 px; worst case Δ/2 = 0.96 px.</p>" },
  { id: "grid", type: "single", diff: 2,
    stem: "<p>Kosmos-2 writes a box as the cells of its two corners in a 32 × 32 grid. On a 640 × 480 photo, it is asked for a 20 × 20-pixel object. Why can it fail even when it \"knows\" exactly where the object is?</p>",
    options: [
      ["Its vision encoder cannot see objects smaller than 32 pixels.", "The limit discussed here is in the output format, whatever the encoder sees."],
      ["Each cell is 20 × 15 pixels, so a corner can be off by up to 10 pixels; in the worst case the written box no longer overlaps the object enough to pass IoU 0.5.", "Correct. The coordinates widget shows a worst-case IoU of 0 for a 20-pixel object, and 0.31 for 40 pixels."],
      ["The grid tokens are not in the vocabulary.", "They are: 1,024 location tokens were added."],
      ["Kosmos-2 can only output one box per image.", "It can output several boxes, separated by a delimiter token."]
    ], correct: [1],
    explain: "<p>Output resolution is a design choice: 32 cells per side is coarse. 1,000 bins over 640 pixels would give 0.64-pixel steps.</p>" },
  { id: "fmts", type: "multi", diff: 2,
    stem: "<p>Which statements about coordinate formats are correct? Select all that apply.</p>",
    options: [
      ["PaliGemma writes four &lt;locNNNN&gt; tokens in the order y<sub>min</sub>, x<sub>min</sub>, y<sub>max</sub>, x<sub>max</sub>, on a grid of 1,024.", "Correct. Value / 1,024 × image side gives the coordinate."],
      ["Shikra writes normalized coordinates as plain-text numbers with three decimals and adds no vocabulary.", "Correct. It costs more tokens per box than location tokens."],
      ["Qwen2.5-VL writes absolute pixel coordinates of the image it receives.", "Correct. If the image was resized on the way in, the client must scale them back."],
      ["Molmo writes boxes with 1,000 location tokens.", "Molmo writes points as text, scaled to 0–100 with one decimal."],
      ["Florence-2 writes a mask as 16 VQ-VAE codes.", "That is PaliGemma. Florence-2 writes a polygon of quantized vertices."]
    ], correct: [0, 1, 2],
    explain: "<p>Same idea, different contracts: always check axis order and coordinate frame.</p>" },
  { id: "dec", type: "numeric", diff: 2,
    stem: "<p>A 7-billion-parameter model with 16-bit weights runs on a GPU with 3.35 TB/s of memory bandwidth. It answers with 10 boxes at 6 tokens each, then an end token. Using \"each decoding step reads all weights once\" as the lower bound, what is the minimum decoding time in milliseconds?</p>",
    answer: 255, tol: 3, unit: "ms",
    mistakes: { 4.18: "That is one step. There are 10 × 6 + 1 = 61 steps.", 251: "You left out the end token: 61 steps, not 60.", 127: "16-bit weights are 2 bytes per parameter, 14 GB, not 7 GB.", 25: "That is 6 steps; each box needs 6 tokens, 10 boxes need 60 plus one." },
    explain: "<p>14 × 10⁹ B / 3.35 × 10¹² B/s = 4.18 ms per step; 61 steps → 255 ms, before prefill and KV-cache reads.</p>" },
  { id: "refp", type: "single", diff: 1,
    stem: "<p>How does RefCOCO+ differ from RefCOCO?</p>",
    options: [
      ["It uses different images.", "Both use COCO images, about 20,000 of them."],
      ["Location words were forbidden during collection, so expressions describe appearance.", "Correct. Models that rely on \"left\" or \"middle\" lose points on RefCOCO+."],
      ["Its expressions are much longer.", "That is RefCOCOg (8.43 words against about 3.5)."],
      ["Its expressions can have no target.", "That is gRefCOCO."]
    ], correct: [1],
    explain: "<p>RefCOCO: short and spatial; RefCOCO+: no location words; RefCOCOg: long, relational, written outside the game.</p>" },
  { id: "zs", type: "single", diff: 2,
    stem: "<p>Florence-2-L finds the right object for 56.3% of RefCOCO val expressions zero-shot and 93.4% after multitask fine-tuning. Which explanation fits best?</p>",
    options: [
      ["Fine-tuning used a higher input resolution.", "Resolution is not the main change; the training data is."],
      ["Its pretraining labels ground caption phrases, not expressions written to single out one object among similar ones; fine-tuning on RefCOCO's training split teaches that comparison skill on the same kind of images.", "Correct. Zero-shot and fine-tuned numbers answer different questions."],
      ["The zero-shot number is computed with a stricter IoU threshold.", "Both use Acc@0.5."],
      ["Florence-2 cannot output boxes without fine-tuning.", "It outputs boxes zero-shot; 56.3% are correct."]
    ], correct: [1],
    explain: "<p>Before comparing grounding results, check whether the model saw the RefCOCO family in training.</p>" },
  { id: "lisa", type: "single", diff: 1,
    stem: "<p>In LISA, what does the mask decoder receive as its prompt?</p>",
    options: [
      ["The text of the answer, re-encoded by a CLIP text encoder.", "That is a pipeline like Grounded SAM. LISA passes a hidden state, not text."],
      ["The language model's last-layer hidden state at the &lt;SEG&gt; token, projected by an MLP to the decoder's prompt space.", "Correct. It is used with dense features from a frozen SAM encoder."],
      ["A box written by the language model as location tokens.", "LISA writes no coordinates."],
      ["16 VQ-VAE codes.", "That is PaliGemma's mask format."]
    ], correct: [1],
    explain: "<p>Embedding as mask: the language model decides what, the SAM-style decoder decides which pixels, and the mask loss trains both.</p>" },
  { id: "loss", type: "numeric", diff: 3,
    stem: "<p>A two-pixel mask: ground truth g = (1, 0), predicted probabilities p = (0.8, 0.2). Compute LISA's mask term 2.0 · BCE + 0.5 · Dice, with BCE averaged over pixels and Dice = 1 − 2Σpg / (Σp + Σg), no smoothing. Give three decimals.</p>",
    answer: 0.546, tol: 0.005, unit: "",
    mistakes: { 0.423: "That is BCE + Dice without LISA's weights 2.0 and 0.5.", 0.993: "BCE was summed over the pixels instead of averaged.", 0.323: "BCE needs the weight 2.0, not 1.0." },
    explain: "<p>BCE = −(ln 0.8 + ln 0.8)/2 = 0.223. Dice = 1 − 2·0.8/(1.0 + 1) = 0.200. 2.0 · 0.223 + 0.5 · 0.200 = 0.546.</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>A colleague parses PaliGemma's detection output (four tokens like <code>&lt;loc0213&gt;</code>) for an image of width W and height H:</p><pre><code>locs = [int(t[4:8]) for t in tokens[:4]]      # '&lt;loc0213&gt;' -&gt; 213\nx1, y1, x2, y2 = [v / 1024 * s for v, s in zip(locs, (W, H, W, H))]\ndraw_box(image, x1, y1, x2, y2)</code></pre><p>The boxes look wrong on wide images. Why?</p>",
    options: [
      ["The slice t[4:8] reads the wrong characters.", "'&lt;loc' is 4 characters, so t[4:8] is the 4 digits: '0213'."],
      ["PaliGemma's order is y<sub>min</sub>, x<sub>min</sub>, y<sub>max</sub>, x<sub>max</sub>; the code treats the first token as x, so it swaps the axes and scales y by W.", "Correct. Unpack as y1, x1, y2, x2 and scale y by H, x by W."],
      ["It should divide by 1,000.", "PaliGemma uses 1,024 location tokens."],
      ["Coordinates are absolute pixels and need no scaling.", "They are normalized bins; absolute pixels are Qwen2.5-VL's format."]
    ], correct: [1],
    explain: "<p>On square images the swap can go unnoticed; on wide images boxes land in the wrong place and with the wrong shape. Test parsers with a synthetic image whose objects are at known positions.</p>" },
  { id: "eval", type: "multi", diff: 3,
    stem: "<p>On a referring segmentation set where 30% of expressions have no target, which statements are correct? Select all that apply.</p>",
    options: [
      ["gIoU counts a correct empty answer on a no-target sample as IoU 1.", "Correct, by gRefCOCO's definition."],
      ["A model that always outputs a mask has N-acc 0.", "Correct. N-acc is the share of no-target samples answered with an empty mask."],
      ["cIoU gives no credit for correct empty answers.", "Correct. Empty predictions add nothing to the intersection or union sums."],
      ["Acc@0.5 on RefCOCO penalizes a model that answers when nothing matches.", "RefCOCO has no no-target expressions, so it cannot."],
      ["cIoU is the mean of per-sample IoUs.", "That is gIoU; cIoU divides total intersection by total union."]
    ], correct: [0, 1, 2],
    explain: "<p>Report a rejection measure (N-acc, IL_MCC) next to any IoU metric when targets can be absent (M4).</p>" },
  { id: "agent", type: "single", diff: 3,
    stem: "<p>SAM 3 Agent's ReasonSeg test gIoU rose from 63.0 (Qwen2.5-VL 7B) to 70.8 (Qwen2.5-VL 72B) to 74.0 (Gemini 2.5 Pro), with the same SAM 3 and no training on reasoning data. What does this suggest?</p>",
    options: [
      ["SAM 3's masks improve when a larger model calls it.", "SAM 3 is unchanged; it receives noun phrases either way."],
      ["The bottleneck is the reasoning and checking done by the language model; the agent composes a better reasoner with the same segmenter and gains without any training.", "Correct. The agent's quality scales with its language model."],
      ["Gemini 2.5 Pro was trained on ReasonSeg.", "Nothing in the paper says so, and the gains track model size within the Qwen family too."],
      ["Larger models run more rounds, so they always score higher.", "More rounds can help, but the consistent ordering points to reasoning quality, not round count."]
    ], correct: [1],
    explain: "<p>The earlier best in the paper's table was 61.3 on test (a LISA-13B variant). The agent pays in latency and variance.</p>" },
  { id: "chron", type: "order", diff: 1,
    stem: "<p>Put these in chronological order (first arXiv version), earliest first.</p>",
    items: ["Pix2Seq: boxes as tokens", "OFA: one vocabulary for many tasks", "Kosmos-2: grid tokens tied to phrases", "LISA: a &lt;SEG&gt; token prompts a SAM decoder", "T-Rex2: text and visual prompts", "Qwen2.5-VL: absolute pixel coordinates", "SAM 3 and SAM 3 Agent"],
    start: [3, 6, 0, 5, 2, 4, 1],
    explain: "<p>September 2021 → February 2022 → June 2023 → August 2023 → March 2024 → February 2025 → November 2025.</p>" },
  { id: "trex", type: "single", diff: 2,
    stem: "<p>In T-Rex2's zero-shot results, which pattern holds?</p>",
    options: [
      ["Visual prompts beat text prompts everywhere.", "On COCO and LVIS minival, text leads (by 7.0 and 5.4 AP with Swin-T)."],
      ["Text prompts lead on common classes (COCO); visual prompts lead on rare and domain-specific ones (LVIS rare classes, ODinW, Roboflow100).", "Correct. Text embeddings are strong where web captions are plentiful; exemplars carry the exact look where they are not."],
      ["Text prompts lead everywhere; visual prompts only help for counting.", "Visual prompts lead by 9.2 AP on Roboflow100 (Swin-T)."],
      ["The two are equal within one point on every benchmark.", "Differences reach 9 AP."]
    ], correct: [1],
    explain: "<p>Combine them where both exist: averaging text and visual embeddings, or fusing both as CountGD does.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "x", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "A user wants two things on warehouse photos: (a) \"segment every forklift\" and (b) \"find the forklift whose driver is not wearing a helmet\". Compare SAM 3 and a grounded vision–language model (such as Qwen2.5-VL) for each, and say what you would deploy.",
    model: `<p><b>(a) Every forklift</b> is a concept prompt: SAM 3's native task. One DETR-style pass with 200 queries gives masks for all instances, a presence token says whether any forklift is there, and scores are calibrated (cgF1, 7.7); about 30 ms per image on a data-centre GPU. A grounded VLM would have to write every box as text: k × tokens per box decoding steps, seconds for a 7 B model with 20 objects, no per-box score, and no masks without a SAM step.</p>
<p><b>(b) Without a helmet</b> is a relation and a negation about a part of another object: SAM 3's text encoder handles negation and relations poorly and returns all forklifts or all drivers. A grounded VLM reads the whole sentence; it can return the box of the right forklift (k = 1, cheap to decode), then SAM refines the mask. Or an agent: the VLM asks SAM 3 for "forklift" and "person on forklift", inspects each, and selects.</p>
<p><b>Deploy:</b> SAM 3 (or a model distilled from it) for (a); for (b), a VLM or agent offline or interactively, with a check on no-target cases (images where every driver wears a helmet). If (b) must run in real time, reduce it to classes (driver with/without helmet) labelled by the large models and train a small detector.</p>`,
    must: ["Matches (a) to concept segmentation and (b) to relational/negated referring", "Explains the decoding cost of many boxes as text", "Mentions absent cases for (b)"],
    nice: ["Proposes VLM box → SAM mask, or an agent", "Mentions calibrated scores and the presence token"],
    senior: ["Plans distillation for real-time use and evaluation on human-labelled no-target images"],
    flags: ["Uses a VLM to list dozens of boxes in real time", "Assumes SAM 3 understands negation"],
    follow: ["How would you measure (b)'s false alarms?", "What if helmets are hard to see at the camera's resolution?", "How would you keep latency predictable with an agent?"] },
  { id: "m", code: "M", label: "Derivation", diff: 3,
    prompt: "A model writes coordinates as one of B bins. Derive the worst-case and RMS quantization error, then show with numbers why cross-entropy over bins ignores how far a wrong bin is, and give two fixes.",
    model: `<p><b>Error.</b> Step Δ = L/B. Rounding to the nearest bin gives error u ∈ [−Δ/2, Δ/2]; worst case Δ/2. If u is uniform, E[u²] = (1/Δ)∫u² du over that interval = Δ²/12, so RMS = Δ/√12 ≈ 0.29Δ. Example: B = 1,000 over 1,920 px: Δ = 1.92 px, worst 0.96 px, RMS 0.55 px.</p>
<p><b>Cross-entropy.</b> L = −log p(b*). Target bin 500: prediction A puts 0.4 on 499, 0.2 on 500, 0.4 on 501; prediction B puts 0.4 on 0, 0.2 on 500, 0.4 on 999. Both give −log 0.2 = 1.609, but expected absolute error is 0.8 bins for A and 399.6 for B. The loss sees only the target bin's probability.</p>
<p><b>Fixes.</b> (1) Soft targets over neighbouring bins, q_b ∝ exp(−(b − b*)²/2σ²), with loss −Σ q_b log p_b. (2) Decode the expectation Σ p_b b instead of the argmax, or add a regression loss on it. (3) In practice, large data makes neighbouring bin embeddings similar, so errors become near misses.</p>`,
    must: ["Δ = L/B, worst Δ/2, RMS Δ/√12 with the integral", "A numeric example showing equal CE for near and far misses", "At least one fix"],
    nice: ["Contrasts with an L1 regression loss and multimodal targets", "Mentions that resolution of the input often limits more than bins"],
    senior: ["Connects to the coordinate frame: steps measured in resized-input pixels"],
    flags: ["Claims cross-entropy penalizes far bins more", "Confuses worst-case and RMS error"],
    follow: ["How many bins does a 600-pixel image need for zero quantization error?", "What does sampling with nucleus p = 0.4 do to the boxes?", "Why might a model trained with soft targets be better calibrated?"] },
  { id: "d", code: "D", label: "Debug scenario", diff: 2,
    prompt: "Your team switched from a 1024 × 1024 test set to 4000 × 3000 drone photos. The grounded VLM's boxes are now all shifted toward the top-left and far too small, although the model's text answers are correct. Debug.",
    model: `<p><b>Hypothesis: a coordinate-frame bug.</b> The model writes absolute pixel coordinates of the image it receives. The serving code resizes large photos to fit a pixel budget (for example about 1 MP: 1148 × 868), so coordinates are in that frame. Drawing them on the 4000 × 3000 original without scaling shrinks every box by about 3.5× toward the origin, which is exactly "top-left and too small". At 1024 × 1024 the resize was small or absent, so the bug was invisible.</p>
<p><b>Check:</b> log the input size the model actually received; run a synthetic image with a box at a known position through the full pipeline; compare predicted × (W/W_in, H/H_in) with the truth.</p>
<p><b>Other frame bugs to rule out:</b> axis order (y-first formats like PaliGemma's), normalized vs pixel outputs after a model swap, tile offsets if the photos are tiled, EXIF rotation applied in one place but not the other.</p>
<p><b>Then accuracy:</b> after fixing, small objects may still be poor because each input pixel is ~3.5 original pixels; consider tiling with offsets and merging, or a higher pixel budget, and measure the cost.</p>`,
    must: ["Identifies the resize/coordinate-frame mismatch", "Proposes a concrete check with known positions", "Gives the scaling fix"],
    nice: ["Lists axis order, tiling offsets and EXIF rotation", "Notes the resolution loss after the fix"],
    senior: ["Makes the frame part of the model contract with a regression test"],
    flags: ["Retrains or fine-tunes the model first", "Blames the model's grounding ability without checking the pipeline"],
    follow: ["How would you merge boxes from overlapping tiles?", "How would you detect such a bug automatically in production?", "What changes if the model writes normalized coordinates?"] },
  { id: "s", code: "S", label: "System design", diff: 3,
    prompt: "Design a shelf-assistant for a retail chain: staff photograph shelves on phones and ask \"how many of this product?\" (tapping one facing), \"where are the gaps?\" and free-form questions such as \"which yogurts look damaged?\". Answers within a few seconds; 2,000 stores.",
    model: `<p><b>Split by request type.</b> Counting a tapped product: exemplar-prompted detection (CountGD, T-Rex2 or SAM 3 with the tap as an exemplar box), with tiling sized from the exemplar because shelves are dense; report the count and draw the boxes so staff can verify. Gaps: a closed-set "empty facing" detector, trained on labels produced offline by SAM 3 and audited; fast and calibrated. Free-form questions: a grounded VLM or an agent around SAM 3 on the server, returning one or a few boxes (cheap to decode), with a "none found" answer path.</p>
<p><b>Serving.</b> Phone uploads to a server GPU pool; the detectors and SAM 3 run in tens of milliseconds, the VLM path in seconds; cache per-photo image embeddings so follow-up questions reuse them. Real-time on device is not needed.</p>
<p><b>Evaluation.</b> Count MAE and RMSE per product family on human-counted shelves; precision/recall for gaps; for free-form, a set of questions with known answers including absent ones (N-acc). Log the coordinate frame and model versions.</p>
<p><b>Data loop.</b> Staff corrections become labels; frequent free-form queries become new classes for the closed-set model; re-label with the large models when the catalogue changes.</p>`,
    must: ["Different tools for counting, gaps and free-form questions", "Handles dense shelves (tiling, query caps)", "An evaluation plan with counting and absent-target measures"],
    nice: ["Distillation of frequent concepts", "Embedding caching for follow-ups"],
    senior: ["Cost and latency budget per request type; a data loop from staff corrections"],
    flags: ["One VLM that lists every product box as text", "No handling of 'not present' answers"],
    follow: ["How would you handle new products launched weekly?", "What if the photos are taken at steep angles?", "How do you prevent staff from blindly trusting counts?"] },
  { id: "p", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss LISA (reasoning segmentation): the task, the mechanism, the loss, the results, its limits, and what SAM 3 Agent changed two years later.",
    model: `<p><b>Task.</b> Masks for implicit queries needing reasoning or knowledge; ReasonSeg: 1,218 samples (239 train, 200 val, 779 test), short and long queries.</p>
<p><b>Mechanism.</b> LLaVA writes an answer with a &lt;SEG&gt; token; the last-layer hidden state there → MLP γ → prompt embedding for a SAM-style decoder over frozen SAM ViT-H features. LoRA on the LLM; decoder, γ, token embedding trained. One token replaces a long polygon or coarse mask codes, and the mask loss trains the LLM end to end.</p>
<p><b>Loss.</b> CE on text + (2.0 BCE + 0.5 Dice) on the mask; Dice keeps small objects from being drowned.</p>
<p><b>Results.</b> ReasonSeg val gIoU 44.4 (7B) without ReasonSeg samples, 52.9 with the 239; 13B 56.2. Text-driven segmenters: about 22–26 (Grounded SAM 26.0). RefCOCO val cIoU 74.1, level with specialists.</p>
<p><b>Limits.</b> Always emits a mask (no "absent" answer unless trained for it); one mask per token; small LLM limits reasoning; tiny benchmark.</p>
<p><b>SAM 3 Agent.</b> No training: a strong MLLM proposes noun phrases, SAM 3 segments, the MLLM checks and retries. ReasonSeg test 74.0 (Gemini 2.5 Pro), 70.8 (Qwen2.5-VL 72B) vs 61.3 best earlier. Trade: composition and zero-shot strength for latency, cost and run-to-run variance.</p>`,
    must: ["The &lt;SEG&gt; mechanism and what is frozen/trained", "The loss with its terms", "Key numbers and the comparison with text-driven pipelines"],
    nice: ["Why a token beats polygons or mask codes", "The absent-target limitation"],
    senior: ["Compares trained one-pass models with agents on latency, variance and evaluation"],
    flags: ["Says the LLM writes the mask pixels", "Ignores that ReasonSeg is small"],
    follow: ["How would you add a 'nothing found' answer to LISA?", "How would you evaluate an agent's run-to-run variance?", "When would you still train a LISA-style model rather than use an agent?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m12-l06",
  setup() {
    Co.init(); Oc.init(); Rs.init(); Tc.init();
    Course.onTheme(() => { Co.render(); Oc.render(); Rs.render(); Tc.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
