/* Lesson 11.2 · Contrastive learning */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => {
  const a = Object.assign({}, attrs), st = [];
  if (a.fill) { st.push("fill:" + a.fill); delete a.fill; }
  if (a["font-size"]) { st.push("font-size:" + a["font-size"] + "px"); delete a["font-size"]; }
  if (a["font-weight"]) { st.push("font-weight:" + a["font-weight"]); delete a["font-weight"]; }
  if (st.length) a.style = st.join(";");
  const t = svgEl("text", a, svg); t.textContent = s; return t;
};
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";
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
const mix = (a, b, t) => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t));
const rgbStr = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { let spare = null; return () => { if (spare !== null) { const s = spare; spare = null; return s; } let a, b, r; do { a = 2 * u() - 1; b = 2 * u() - 1; r = a * a + b * b; } while (r >= 1 || r === 0); const f = Math.sqrt(-2 * Math.log(r) / r); spare = b * f; return a * f; }; }
function arrow(svg, x1, y, x2, col, w) {
  if (Math.abs(x2 - x1) < 1.5) return;
  const d = x2 > x1 ? 1 : -1, h = Math.min(6, Math.abs(x2 - x1) * 0.6);
  svgEl("line", { x1, y1: y, x2: x2 - d * h * 0.8, y2: y, stroke: col, "stroke-width": w }, svg);
  svgEl("path", { d: `M${x2} ${y} L${x2 - d * h} ${y - h * 0.6} L${x2 - d * h} ${y + h * 0.6} Z`, fill: col }, svg);
}
/* colour helpers shared by the histogram matcher and the lab */
function hsv2rgb(h, s, v) {
  h = ((h % 1) + 1) % 1; const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
}
/* colour distortion on planar RGB (R plane, G plane, B plane) of n pixels: brightness, contrast, saturation, hue (YIQ rotation), then grayscale */
function colourJitter(im, n, u, J) {
  if (u() < J.p) {
    const br = 1 + J.b * (2 * u() - 1), ct = 1 + J.c * (2 * u() - 1), sa = 1 + J.s * (2 * u() - 1), hu = J.h * (2 * u() - 1);
    const th = 2 * Math.PI * hu, cs = Math.cos(th), sn = Math.sin(th);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += 0.299 * im[i] * br + 0.587 * im[n + i] * br + 0.114 * im[2 * n + i] * br;
    mean /= n;
    for (let i = 0; i < n; i++) {
      let R = im[i] * br, G = im[n + i] * br, B = im[2 * n + i] * br;
      R = (R - mean) * ct + mean; G = (G - mean) * ct + mean; B = (B - mean) * ct + mean;
      const Y = 0.299 * R + 0.587 * G + 0.114 * B;
      R = Y + (R - Y) * sa; G = Y + (G - Y) * sa; B = Y + (B - Y) * sa;
      const I = 0.596 * R - 0.274 * G - 0.322 * B, Q = 0.211 * R - 0.523 * G + 0.312 * B;
      const I2 = I * cs - Q * sn, Q2 = I * sn + Q * cs;
      R = Y + 0.956 * I2 + 0.621 * Q2; G = Y - 0.272 * I2 - 0.647 * Q2; B = Y - 1.106 * I2 + 1.703 * Q2;
      im[i] = Math.min(1, Math.max(0, R)); im[n + i] = Math.min(1, Math.max(0, G)); im[2 * n + i] = Math.min(1, Math.max(0, B));
    }
  }
  if (u() < J.gray) for (let i = 0; i < n; i++) { const Y = 0.299 * im[i] + 0.587 * im[n + i] + 0.114 * im[2 * n + i]; im[i] = im[n + i] = im[2 * n + i] = Y; }
}
/* planar RGB (values 0..1) to a canvas data URL; these are data images, drawn in their own colours */
function planarURL(im, w, h) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), d = ctx.createImageData(w, h), n = w * h;
  for (let i = 0; i < n; i++) { d.data[4 * i] = Math.round(255 * Math.min(1, Math.max(0, im[i]))); d.data[4 * i + 1] = Math.round(255 * Math.min(1, Math.max(0, im[n + i]))); d.data[4 * i + 2] = Math.round(255 * Math.min(1, Math.max(0, im[2 * n + i]))); d.data[4 * i + 3] = 255; }
  ctx.putImageData(d, 0, 0); return cv.toDataURL();
}

/* ================= InfoNCE explorer ================= */
const Inf = (function () {
  const TAUS = [0.02, 0.05, 0.07, 0.1, 0.2, 0.3, 0.5, 1, 2];
  const MAXN = 65535, NEG = new Float64Array(MAXN);
  { const u = rngU(11), g = gaussOf(rngU(12)); for (let i = 0; i < MAXN; i++) NEG[i] = u() < 0.02 ? 0.5 + 0.25 * u() : Math.max(-0.7, Math.min(0.75, 0.1 + 0.15 * g())); }
  let ti = 3, sp = 0.7, N = 255, fn = false;
  function compute() {
    const tau = TAUS[ti], neg = Array.from(NEG.subarray(0, fn ? N - 1 : N)); if (fn) neg.push(0.85);
    let mx = sp / tau; for (const c of neg) if (c / tau > mx) mx = c / tau;
    let den = Math.exp(sp / tau - mx); const w = neg.map(c => Math.exp(c / tau - mx)); for (const x of w) den += x;
    const pPos = Math.exp(sp / tau - mx) / den, pn = w.map(x => x / den), loss = -Math.log(pPos);
    const tot = pn.reduce((a, b) => a + b, 0), order = pn.map((p, i) => i).sort((a, b) => pn[b] - pn[a]);
    const top = Math.max(1, Math.ceil(0.01 * neg.length)); let topShare = 0; for (let k = 0; k < top; k++) topShare += pn[order[k]] / tot;
    let H = 0; for (const p of pn) { const q = p / tot; if (q > 0) H -= q * Math.log(q); }
    return { tau, neg, pn, pPos, loss, tot, order, top, topShare, eff: Math.exp(H), ceil: Math.log(neg.length + 1), fnShare: fn ? pn[pn.length - 1] / tot : 0 };
  }
  function render() {
    const svg = $("#ctInfSvg"); if (!svg) return; svg.innerHTML = "";
    const R = compute(), ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot"), good = css("--good"), bad = css("--bad");
    const X = (c) => 40 + (c + 0.8) / 1.8 * 600;
    $("#ctInfTo").textContent = "τ = " + R.tau; $("#ctInfPo").textContent = sp.toFixed(2);
    /* axis */
    const yA = 150;
    svgEl("line", { x1: X(-0.8), x2: X(1), y1: yA, y2: yA, stroke: line }, svg);
    [-0.8, -0.4, 0, 0.4, 0.8, 1].forEach(c => { svgEl("line", { x1: X(c), x2: X(c), y1: yA, y2: yA + 4, stroke: mu }, svg); txt(svg, { x: X(c), y: yA + 16, "text-anchor": "middle", "font-size": 11, fill: mu }, c.toFixed(1)); });
    txt(svg, { x: X(1), y: yA + 30, "text-anchor": "end", "font-size": 11, fill: mu }, "cosine with the anchor");
    txt(svg, { x: 6, y: 14, "font-size": 12, fill: ink }, `drawn: positive and ${R.neg.length <= 255 ? "all " + R.neg.length : "the 64 most similar of " + comma(R.neg.length)} negatives · arrow = gradient on that cosine`);
    const drawn = R.neg.length <= 255 ? R.order.slice() : R.order.slice(0, 64);
    let gmax = (1 - R.pPos) / R.tau; for (const i of drawn) gmax = Math.max(gmax, R.pn[i] / R.tau);
    const L = (g) => 110 * g / gmax;
    const ju = rngU(5);
    drawn.slice().reverse().forEach(i => {
      const c = R.neg[i], y = 34 + ju() * 100, isFN = fn && i === R.neg.length - 1, col = isFN ? bad : hot;
      svgEl("circle", { cx: X(c), cy: y, r: isFN ? 4.5 : 3, fill: col, opacity: isFN ? 1 : 0.55 + 0.45 * Math.min(1, R.pn[i] / R.tau / gmax * 4) }, svg);
      arrow(svg, X(c), y, X(c) - L(R.pn[i] / R.tau), col, 1.4);
      if (isFN) txt(svg, { x: X(c) + 6, y: y - 6, "font-size": 11, fill: bad }, "false negative");
    });
    const yp = 84; svgEl("circle", { cx: X(sp), cy: yp, r: 6, fill: good }, svg);
    arrow(svg, X(sp), yp, Math.min(668, X(sp) + L((1 - R.pPos) / R.tau)), good, 2.4);
    txt(svg, { x: X(sp), y: yp - 11, "text-anchor": "middle", "font-size": 11.5, fill: good, "font-weight": 600 }, "positive");
    /* bottom strip: where the negatives are, and where the push goes */
    const bins = 36, cnt = new Float64Array(bins), push = new Float64Array(bins), bi = (c) => Math.max(0, Math.min(bins - 1, Math.floor((c + 0.8) / 1.8 * bins)));
    R.neg.forEach((c, i) => { cnt[bi(c)] += 1 / R.neg.length; push[bi(c)] += R.pn[i] / R.tot; });
    const cm = Math.max(...cnt), pm = Math.max(...push), bw = 600 / bins;
    for (let b = 0; b < bins; b++) {
      const x = 40 + b * bw;
      svgEl("rect", { x: x + 1, y: 222 - 26 * cnt[b] / cm, width: bw - 2, height: 26 * cnt[b] / cm, fill: mu, opacity: 0.45 }, svg);
      svgEl("rect", { x: x + 1, y: 258 - 26 * push[b] / pm, width: bw - 2, height: 26 * push[b] / pm, fill: hot }, svg);
    }
    txt(svg, { x: 40, y: 192, "font-size": 10.5, fill: mu }, "share of negatives by cosine");
    txt(svg, { x: 40, y: 230, "font-size": 10.5, fill: hot }, "share of the total push");
    $("#ctInfRes").innerHTML = resCells([
      ["Loss", R.loss.toFixed(3), `nats · chance level ln(N + 1) = ${R.ceil.toFixed(2)}`],
      ["p(positive)", pct(R.pPos), `pull on the positive (1 − p)/τ = ${((1 - R.pPos) / R.tau).toFixed(2)}`],
      ["MI estimate", (R.ceil - R.loss).toFixed(2) + " nats", `ln(N + 1) − L, capped at ${R.ceil.toFixed(2)}`],
      ["Push on hardest 1%", pct(R.topShare), `${comma(R.top)} of ${comma(R.neg.length)} negatives get this share`],
      ["Effective negatives", comma(R.eff), "exp(entropy) of the push weights"],
      fn ? ["False negative", pct(R.fnShare), "of the total push goes to the same-class image"] : ["False negative", "off", "tick the box to add one"]
    ]);
  }
  function init() {
    const t = $("#ctInfT"), p = $("#ctInfP");
    t.addEventListener("input", () => { ti = +t.value; render(); });
    p.addEventListener("input", () => { sp = +p.value / 100; render(); });
    segInit("ctInfN", N, v => { N = v; render(); });
    $("#ctInfF").addEventListener("change", e => { fn = e.target.checked; render(); });
    render();
  }
  return { init, render, compute, set: (o) => { if (o.ti !== undefined) ti = o.ti; if (o.sp !== undefined) sp = o.sp; if (o.N) N = o.N; if (o.fn !== undefined) fn = o.fn; } };
})();

/* ================= SimCLR augmentation grid (published numbers) ================= */
const Aug = (function () {
  const NAMES = ["Crop", "Cutout", "Colour", "Sobel", "Noise", "Blur", "Rotate"];
  /* SimCLR figure 5: rows = first transformation, columns = second; last value = row average */
  const M = [[33.1, 33.9, 56.3, 46.0, 39.9, 35.0, 30.2, 39.2], [32.2, 25.6, 33.9, 40.0, 26.5, 25.2, 22.4, 29.4], [55.8, 35.5, 18.8, 21.0, 11.4, 16.5, 20.8, 25.7], [46.2, 40.6, 20.9, 4.0, 9.3, 6.2, 4.2, 18.8], [38.8, 25.8, 7.5, 7.6, 9.8, 9.8, 9.6, 15.5], [35.1, 25.2, 16.6, 5.8, 9.7, 2.6, 6.7, 14.5], [30.0, 22.5, 20.7, 4.3, 9.7, 6.5, 2.6, 13.8]];
  let sel = [0, 2];
  const NOTE = {
    "0,2": "Crop then colour: 56.3%, the best pair by far. Crops alone leave the colour histogram as a shortcut; colour distortion removes it, so the network must match by shape and texture.",
    "2,0": "Colour then crop: 55.8%, almost the same as the reverse order. What matters is that both are present.",
    "0,0": "Crop alone: 33.1%, the best single transformation. It creates genuinely different views (different parts and scales), but leaves colour statistics unchanged.",
    "2,2": "Colour alone: 18.8%. Without cropping, the two views show the same pixels in different colours, so matching by layout is easy and little is learned.",
    "5,5": "Blur alone: 2.6%. The two views are nearly identical, so the matching game is trivial and teaches nothing.",
    "6,6": "Rotation alone: 2.6%. Same problem as blur: the views differ too little in content.",
    "0,3": "Crop then Sobel: 46.0%. A Sobel filter keeps only edges, which also removes colour, so it partly blocks the histogram shortcut, but loses more information than colour jitter.",
    "1,1": "Cutout alone: 25.6%. Erasing a patch changes content locally, a weaker version of what cropping does."
  };
  function info() {
    const [r, c] = sel, k = r + "," + c;
    if (c === 7) return `Average of the ${NAMES[r].toLowerCase()} row: ${M[r][7]}%.`;
    if (NOTE[k]) return NOTE[k];
    if (r === c) return `${NAMES[r]} alone: ${M[r][c]}%.`;
    const best = Math.max(M[r][r], M[c][c]);
    return `${NAMES[r]} then ${NAMES[c].toLowerCase()}: ${M[r][c]}%, against ${best}% for the better of the two alone. ${M[r][c] > best + 5 ? "The composition makes the task harder in a useful way." : "Little gain over the single transformation."}`;
  }
  function render() {
    const host = $("#ctAugTab"); if (!host) return;
    const lo = rgbOf("--surface"), hi = rgbOf("--accent"), ink = css("--ink"), ink2 = css("--accent-ink");
    let h = `<table class="ct2-augt"><thead><tr><th scope="col"><span class="small muted">1st ↓ · 2nd →</span></th>${NAMES.map(n => `<th scope="col">${n}</th>`).join("")}<th scope="col">Avg</th></tr></thead><tbody>`;
    M.forEach((row, r) => {
      h += `<tr><th scope="row">${NAMES[r]}</th>`;
      row.forEach((v, c) => {
        const t = Math.min(1, v / 56.3), bg = mix(lo, hi, 0.08 + 0.92 * t), on = sel[0] === r && sel[1] === c;
        h += `<td><button type="button" class="ct2-cell${on ? " on" : ""}" data-r="${r}" data-c="${c}" aria-pressed="${on}" aria-label="${NAMES[r]}${c < 7 ? (c === r ? " alone" : " then " + NAMES[c]) : " average"}: ${v} percent" style="background:${rgbStr(bg)};color:${t > 0.55 ? ink2 : ink}">${v.toFixed(1)}</button></td>`;
      });
      h += "</tr>";
    });
    host.innerHTML = h + "</tbody></table>";
    host.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { sel = [+b.dataset.r, +b.dataset.c]; render(); }));
    $("#ctAugInfo").textContent = info();
  }
  return { init: render, render };
})();

/* ================= colour-histogram matcher ================= */
const Hist = (function () {
  const S = 48, NS = 32, ROUNDS = 20, BINS = 4;
  const JS = [null, { p: 0.8, b: 0.4, c: 0.4, s: 0.4, h: 0.1, gray: 0.2 }, { p: 0.8, b: 0.8, c: 0.8, s: 0.8, h: 0.2, gray: 0.2 }];
  let jm = 0, round = 1, qi = 0, cache = null;
  function scene(u) {
    const im = new Float32Array(3 * S * S), sky = hsv2rgb(u(), 0.2 + 0.6 * u(), 0.6 + 0.4 * u()), gr = hsv2rgb(u(), 0.3 + 0.6 * u(), 0.25 + 0.5 * u()), hz = 16 + Math.floor(u() * 18);
    const obj = []; for (let k = 0; k < 3; k++) obj.push({ c: hsv2rgb(u(), 0.4 + 0.6 * u(), 0.3 + 0.7 * u()), x: u() * S, y: u() * S, r: 4 + u() * 8, sq: u() < 0.5 });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let c = y < hz ? sky : gr;
      for (const o of obj) { const dx = x + 0.5 - o.x, dy = y + 0.5 - o.y; if (o.sq ? Math.max(Math.abs(dx), Math.abs(dy)) < o.r : dx * dx + dy * dy < o.r * o.r) c = o.c; }
      const i = y * S + x; im[i] = c[0]; im[S * S + i] = c[1]; im[2 * S * S + i] = c[2];
    }
    return im;
  }
  function crop(im, u) {
    const A = (0.15 + 0.45 * u()) * S * S, ar = Math.exp((u() - 0.5) * 2 * Math.log(4 / 3));
    const w = Math.max(4, Math.min(S, Math.round(Math.sqrt(A * ar)))), h = Math.max(4, Math.min(S, Math.round(Math.sqrt(A / ar))));
    const x0 = Math.floor(u() * (S - w + 1)), y0 = Math.floor(u() * (S - h + 1)), n = w * h, out = new Float32Array(3 * n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let ch = 0; ch < 3; ch++) out[ch * n + y * w + x] = im[ch * S * S + (y0 + y) * S + x0 + x];
    return { im: out, w, h };
  }
  function hist(cr) {
    const n = cr.w * cr.h, H = new Float64Array(BINS * BINS * BINS), q = (v) => Math.min(BINS - 1, Math.floor(v * BINS));
    for (let i = 0; i < n; i++) H[(q(cr.im[i]) * BINS + q(cr.im[n + i])) * BINS + q(cr.im[2 * n + i])] += 1 / n;
    return H;
  }
  const dist = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]); return s; };
  function runRound(rs, j) {
    const u = rngU(rs), sc = [], A = [], B = [];
    for (let i = 0; i < NS; i++) sc.push(scene(u));
    const uj = rngU(rs * 7 + j + 1);
    for (let i = 0; i < NS; i++) { const a = crop(sc[i], u), b = crop(sc[i], u); if (JS[j]) { colourJitter(a.im, a.w * a.h, uj, JS[j]); colourJitter(b.im, b.w * b.h, uj, JS[j]); } A.push(a); B.push(b); }
    const HA = A.map(hist), HB = B.map(hist), match = HA.map(h => { let best = 0, bd = 1e9; HB.forEach((g, k) => { const d = dist(h, g); if (d < bd) { bd = d; best = k; } }); return best; });
    return { sc, A, B, HA, HB, match, acc: match.filter((m, i) => m === i).length / NS };
  }
  function accAll() {
    const out = [0, 0, 0];
    for (let j = 0; j < 3; j++) for (let r = 0; r < ROUNDS; r++) out[j] += runRound(round * 1000 + r, j).acc / ROUNDS;
    return out;
  }
  function render() {
    const svg = $("#ctHistSvg"); if (!svg) return; svg.innerHTML = "";
    if (!cache || cache.round !== round) cache = { round, acc: accAll() };
    const R = runRound(round * 1000, jm), ink = css("--ink"), mu = css("--muted"), good = css("--good"), bad = css("--bad"), line = css("--line");
    const m = R.match[qi], ok = m === qi;
    const panels = [[R.A[qi], R.HA[qi], "query crop", ink], [R.B[qi], R.HB[qi], "its partner (true)", good], [R.B[m], R.HB[m], ok ? "best match = partner ✓" : "best match: wrong scene ✗", ok ? good : bad]];
    panels.forEach((p, k) => {
      const ox = 10 + k * 226, cr = p[0], sc = 110 / Math.max(cr.w, cr.h);
      txt(svg, { x: ox, y: 14, "font-size": 12, fill: p[3], "font-weight": 600 }, p[2]);
      svgEl("rect", { x: ox - 1, y: 21, width: 112, height: 112, fill: "none", stroke: line }, svg);
      svgEl("image", { x: ox + (110 - cr.w * sc) / 2, y: 22 + (110 - cr.h * sc) / 2, width: cr.w * sc, height: cr.h * sc, href: planarURL(cr.im, cr.w, cr.h), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
      if (k > 0) txt(svg, { x: ox + 118, y: 40, "font-size": 11, fill: mu }, "L1 distance");
      if (k > 0) txt(svg, { x: ox + 118, y: 56, "font-size": 12, fill: ink }, dist(R.HA[qi], p[1]).toFixed(2));
      /* histogram: 64 bins, each bar in its bin colour */
      const H = p[1], hm = Math.max(...H), bw = 210 / H.length;
      svgEl("line", { x1: ox, x2: ox + 210, y1: 236, y2: 236, stroke: line }, svg);
      for (let b = 0; b < H.length; b++) {
        const r = Math.floor(b / 16), g = Math.floor(b / 4) % 4, bl = b % 4, col = `rgb(${Math.round((r + 0.5) * 64)},${Math.round((g + 0.5) * 64)},${Math.round((bl + 0.5) * 64)})`;
        const hh = 84 * H[b] / hm; if (hh > 0) svgEl("rect", { x: ox + b * bw, y: 236 - hh, width: Math.max(1, bw - 0.6), height: hh, fill: col }, svg);
      }
      txt(svg, { x: ox, y: 249, "font-size": 10.5, fill: mu }, "64-bin colour histogram");
    });
    const names = ["no distortion", "SimCLR s = 0.5", "SimCLR s = 1"];
    $("#ctHistRes").innerHTML = resCells(cache.acc.map((a, j) => [names[j] + (j === jm ? " ·  shown" : ""), pct(a), `32-way matching, 20 rounds · chance ${pct(1 / NS)}`]).concat([["This round", `${R.match.filter((x, i) => x === i).length} / ${NS}`, `query ${qi + 1} of ${NS}: ${ok ? "matched" : "missed"}`]]));
  }
  function init() {
    segInit("ctHistJ", jm, v => { jm = v; render(); });
    $("#ctHistNew").addEventListener("click", () => { round++; qi = 0; render(); });
    $("#ctHistNext").addEventListener("click", () => { qi = (qi + 1) % NS; render(); });
    render();
  }
  return { init, render };
})();

/* ================= MoCo key staleness (toy model) ================= */
const Stale = (function () {
  const MS = [0, 0.9, 0.99, 0.999, 0.9999], ACC = ["fails", "55.2%", "57.8%", "59.0%", "58.9%"], D = 64, T = 60000, BANK = 5005, QMAX = 256;
  let mi = 3, K = 65536, sim = null;
  function simulate() {
    const g = gaussOf(rngU(21)), dir = new Float64Array(D); let nn = 0; for (let k = 0; k < D; k++) { dir[k] = g(); nn += dir[k] * dir[k]; } nn = Math.sqrt(nn);
    const v = 0.002, sd = 0.01, th = new Float64Array(D), xi = MS.map(() => new Float64Array(D));
    const ringT = new Float64Array(BANK * D), ringX = MS.map(() => new Float64Array((QMAX + 1) * D));
    for (let t = 0; t < T; t++) {
      for (let k = 0; k < D; k++) th[k] += v * dir[k] / nn + sd * g();
      MS.forEach((m, j) => { const x = xi[j]; for (let k = 0; k < D; k++) x[k] = m * x[k] + (1 - m) * th[k]; ringX[j].set(x, (t % (QMAX + 1)) * D); });
      ringT.set(th, (t % BANK) * D);
    }
    const last = T - 1, d = (A, ia, B, ib) => { let s = 0; for (let k = 0; k < D; k++) s += (A[ia * D + k] - B[ib * D + k]) ** 2; return Math.sqrt(s); };
    const curves = MS.map((m, j) => { const c = []; for (let a = 0; a <= QMAX; a++) c.push(d(ringX[j], last % (QMAX + 1), ringX[j], (last - a) % (QMAX + 1))); return c; });
    const lag = MS.map((m, j) => { let s = 0; for (let k = 0; k < D; k++) s += (th[k] - xi[j][k]) ** 2; return Math.sqrt(s); });
    let bank = 0; for (let a = 0; a < BANK; a++) bank += d(ringT, last % BANK, ringT, (last - a) % BANK) / BANK;
    return { curves, lag, bank };
  }
  function render() {
    const svg = $("#ctStSvg"); if (!svg) return; svg.innerHTML = "";
    if (!sim) sim = simulate();
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent"), hot = css("--hot");
    const span = K / 256, x0 = 50, x1 = 520, y0 = 24, y1 = 210;
    let ymax = 0; sim.curves.forEach(c => { ymax = Math.max(ymax, c[span]); }); ymax = Math.ceil(ymax * 1.15 * 10) / 10;
    const X = (a) => x0 + a / span * (x1 - x0), Y = (v) => y1 - Math.min(1, v / ymax) * (y1 - y0);
    txt(svg, { x: 4, y: 14, "font-size": 12, fill: ink }, "distance from the newest key's encoder (toy units)");
    for (let k = 0; k <= 4; k++) { const v = ymax * k / 4; svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, v.toFixed(1)); }
    [0, 0.25, 0.5, 0.75, 1].forEach(f => txt(svg, { x: X(f * span), y: y1 + 15, "text-anchor": "middle", "font-size": 11, fill: mu }, comma(f * span)));
    txt(svg, { x: x1, y: y1 + 31, "text-anchor": "end", "font-size": 11, fill: mu }, "age of the key in the queue (steps)");
    /* end labels, spread so they do not overlap */
    const lab = sim.curves.map((c, j) => ({ j, y: Y(c[span]) + 4 })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < lab.length; k++) if (lab[k].y - lab[k - 1].y < 13) lab[k].y = lab[k - 1].y + 13;
    sim.curves.forEach((c, j) => {
      const pts = []; for (let a = 0; a <= span; a++) pts.push((a ? "L" : "M") + X(a).toFixed(1) + " " + Y(c[a]).toFixed(1));
      svgEl("path", { d: pts.join(""), fill: "none", stroke: j === mi ? acc : mu, "stroke-width": j === mi ? 2.6 : 1, opacity: j === mi ? 1 : 0.5 }, svg);
    });
    lab.forEach(l => txt(svg, { x: x1 + 6, y: l.y, "font-size": l.j === mi ? 11.5 : 10.5, fill: l.j === mi ? acc : mu, "font-weight": l.j === mi ? 600 : 400 }, "m = " + MS[l.j]));
    /* label collisions are acceptable for the faint curves; the memory bank reference */
    const by = Y(sim.bank);
    if (sim.bank <= ymax) { svgEl("line", { x1: x0, x2: x1, y1: by, y2: by, stroke: hot, "stroke-dasharray": "5 4" }, svg); txt(svg, { x: x0 + 4, y: by - 5, "font-size": 10.5, fill: hot }, `memory bank (no momentum, entries up to an epoch old): ${sim.bank.toFixed(2)}`); }
    else txt(svg, { x: x0 + 4, y: y0 + 12, "font-size": 10.5, fill: hot }, `memory bank (entries up to an epoch old): ${sim.bank.toFixed(2)}, off the chart`);
    const m = MS[mi];
    $("#ctStRes").innerHTML = resCells([
      ["EMA window", m === 0 ? "1 step" : comma(1 / (1 - m)) + " steps", "1/(1 − m): how many query encoders the key encoder averages"],
      ["Queue span", comma(span) + " steps", `K/B = ${comma(K)}/256 · ${pct(span / 5005)} of an epoch`],
      ["Inconsistency", sim.curves[mi][span].toFixed(2), "oldest against newest key encoder (toy units)"],
      ["Lag", sim.lag[mi].toFixed(2), "current query encoder against key encoder (toy units)"],
      ["Weight of last span", m === 0 ? "100%" : pct(1 - Math.pow(m, span)), "share of the key encoder from the queue's span"],
      ["MoCo ablation", ACC[mi], "ResNet-50, K = 4,096 (paper)"]
    ]);
  }
  function init() {
    segInit("ctStM", mi, v => { mi = v; render(); });
    segInit("ctStK", K, v => { K = v; render(); });
    render();
  }
  return { init, render, data: () => sim || (sim = simulate()) };
})();

/* ================= live lab: a toy contrastive encoder ================= */
/* The core below is the exact code that was run in Node for seeds 1–5. */
const LabCore = (function () {
  const SZ = 10, NPIX = SZ * SZ, DIN = 3 * NPIX, NSH = 4, NCOL = 6, POOL = 2048;
  const HUES = [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6];
  const JM = { p: 1, b: 0.4, c: 0.4, s: 0.6, h: 0.5, gray: 0.2 };
  function inShape(k, u, v) {
    const au = Math.abs(u), av = Math.abs(v), m = Math.max(au, av);
    if (m > 1) return false;
    if (k === 0) return true;
    if (k === 1) return m >= 0.5;
    if (k === 2) return au <= 0.34 || av <= 0.34;
    return Math.abs(au - av) <= 0.4;
  }
  function baseParams(u) {
    const k = Math.floor(u() * NSH), c = Math.floor(u() * NCOL);
    const r = 2.2 + 1.4 * u();
    return { k, c, r, cx: r + (SZ - 2 * r) * u(), cy: r + (SZ - 2 * r) * u(),
      fg: hsv2rgb(HUES[c] + (u() - 0.5) * 0.08, 0.6 + 0.4 * u(), 0.7 + 0.3 * u()), bg: 0.05 + 0.3 * u() };
  }
  function render(p, out) {
    const ss = 3;
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      let cov = 0;
      for (let a = 0; a < ss; a++) for (let b = 0; b < ss; b++) {
        const px = x + (b + 0.5) / ss, py = y + (a + 0.5) / ss;
        if (inShape(p.k, (px - p.cx) / p.r, (py - p.cy) / p.r)) cov++;
      }
      cov /= ss * ss;
      const i = y * SZ + x;
      for (let ch = 0; ch < 3; ch++) out[ch * NPIX + i] = p.bg + cov * (p.fg[ch] - p.bg);
    }
    return out;
  }
  function augView(p, u, g, jitter, out) {
    const r = p.r * Math.exp((u() - 0.5) * 0.45);
    const q = { k: p.k, r, fg: p.fg, bg: p.bg,
      cx: Math.min(SZ + 0.5 - r, Math.max(r - 0.5, p.cx + (u() - 0.5) * 4)),
      cy: Math.min(SZ + 0.5 - r, Math.max(r - 0.5, p.cy + (u() - 0.5) * 4)) };
    render(q, out);
    if (jitter) colourJitter(out, NPIX, u, JM);
    for (let i = 0; i < DIN; i++) out[i] += 0.03 * g();
    return out;
  }
  function makeSet(n, seed) {
    const u = rngU(seed), P = [], X = new Float32Array(n * DIN), tmp = new Float32Array(DIN);
    for (let i = 0; i < n; i++) { const p = baseParams(u); P.push(p); render(p, tmp); X.set(tmp, i * DIN); }
    return { n, P, X, Y: P.map(p => p.k), C: P.map(p => p.c) };
  }
  /* encoder: conv3x3 s1 (3→8) ReLU, conv3x3 s2 (8→24) ReLU, global average pool → h (24); head 24→32 ReLU→16 → z (normalised) */
  const C1 = 8, C2 = 24, HD = 32, DZ = 16;
  function convLayer(cin, cout, H, stride, g) {
    const Ho = Math.ceil(H / stride), n = cout * cin * 9, W = new Float32Array(n), s = Math.sqrt(2 / (cin * 9));
    for (let k = 0; k < n; k++) W[k] = g() * s;
    return { cin, cout, H, Ho, stride, W, b: new Float32Array(cout), gW: new Float32Array(n), gb: new Float32Array(cout), mW: new Float32Array(n), vW: new Float32Array(n), mb: new Float32Array(cout), vb: new Float32Array(cout) };
  }
  function fcLayer(i, o, g) { const W = new Float32Array(i * o), s = Math.sqrt(2 / i); for (let k = 0; k < W.length; k++) W[k] = g() * s; return { i, o, W, b: new Float32Array(o), gW: new Float32Array(i * o), gb: new Float32Array(o), mW: new Float32Array(i * o), vW: new Float32Array(i * o), mb: new Float32Array(o), vb: new Float32Array(o) }; }
  function makeNet(seed) { const g = gaussOf(rngU(seed)); return { layers: [convLayer(3, C1, SZ, 1, g), convLayer(C1, C2, SZ, 2, g), fcLayer(C2, HD, g), fcLayer(HD, DZ, g)], t: 0 }; }
  function convF(L, X, n) {
    const { cin, cout, H, Ho, stride, W, b } = L, Hp = H + 2, isz = cin * H * H, osz = cout * Ho * Ho, P = new Float32Array(cin * Hp * Hp), acc = new Float32Array(Ho * Ho), Y = new Float32Array(n * osz);
    for (let r = 0; r < n; r++) {
      const xo = r * isz;
      for (let c = 0; c < cin; c++) for (let y = 0; y < H; y++) { const pb = c * Hp * Hp + (y + 1) * Hp + 1, xb = xo + c * H * H + y * H; for (let x = 0; x < H; x++) P[pb + x] = X[xb + x]; }
      for (let o = 0; o < cout; o++) {
        acc.fill(b[o]);
        for (let c = 0; c < cin; c++) { const pc = c * Hp * Hp, wb = (o * cin + c) * 9;
          for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) { const w = W[wb + dy * 3 + dx];
            for (let y = 0; y < Ho; y++) { const row = pc + (y * stride + dy) * Hp + dx, ab = y * Ho; for (let x = 0; x < Ho; x++) acc[ab + x] += w * P[row + x * stride]; } } }
        const yo = r * osz + o * Ho * Ho; for (let k = 0; k < Ho * Ho; k++) Y[yo + k] = acc[k] > 0 ? acc[k] : 0;
      }
    }
    return Y;
  }
  function convB(L, X, n, Y, dY, needDX) {
    const { cin, cout, H, Ho, stride, W, gW, gb } = L, Hp = H + 2, isz = cin * H * H, osz = cout * Ho * Ho, P = new Float32Array(cin * Hp * Hp), dP = new Float32Array(cin * Hp * Hp), d = new Float32Array(Ho * Ho);
    const dX = needDX ? new Float32Array(n * isz) : null;
    for (let r = 0; r < n; r++) {
      const xo = r * isz;
      for (let c = 0; c < cin; c++) for (let y = 0; y < H; y++) { const pb = c * Hp * Hp + (y + 1) * Hp + 1, xb = xo + c * H * H + y * H; for (let x = 0; x < H; x++) P[pb + x] = X[xb + x]; }
      if (needDX) dP.fill(0);
      for (let o = 0; o < cout; o++) {
        const yo = r * osz + o * Ho * Ho; let any = false, sb = 0;
        for (let k = 0; k < Ho * Ho; k++) { const v = Y[yo + k] > 0 ? dY[yo + k] : 0; d[k] = v; sb += v; if (v !== 0) any = true; }
        if (!any) continue; gb[o] += sb;
        for (let c = 0; c < cin; c++) { const pc = c * Hp * Hp, wb = (o * cin + c) * 9;
          for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) { const w = W[wb + dy * 3 + dx]; let gw = 0;
            for (let y = 0; y < Ho; y++) { const row = pc + (y * stride + dy) * Hp + dx, ab = y * Ho;
              if (needDX) for (let x = 0; x < Ho; x++) { const dv = d[ab + x], pi = row + x * stride; gw += dv * P[pi]; dP[pi] += w * dv; }
              else for (let x = 0; x < Ho; x++) gw += d[ab + x] * P[row + x * stride]; }
            gW[wb + dy * 3 + dx] += gw; } }
      }
      if (needDX) for (let c = 0; c < cin; c++) for (let y = 0; y < H; y++) { const pb = c * Hp * Hp + (y + 1) * Hp + 1, xb = xo + c * H * H + y * H; for (let x = 0; x < H; x++) dX[xb + x] = dP[pb + x]; }
    }
    return dX;
  }
  function fcF(L, X, n, relu) { const { W, b, i: I, o: O } = L, Y = new Float32Array(n * O); for (let r = 0; r < n; r++) { for (let o = 0; o < O; o++) Y[r * O + o] = b[o]; for (let k = 0; k < I; k++) { const xv = X[r * I + k]; if (xv === 0) continue; for (let o = 0; o < O; o++) Y[r * O + o] += xv * W[k * O + o]; } if (relu) for (let o = 0; o < O; o++) if (Y[r * O + o] < 0) Y[r * O + o] = 0; } return Y; }
  function fcB(L, X, n, dY) { const { W, i: I, o: O, gW, gb } = L, dX = new Float32Array(n * I); for (let r = 0; r < n; r++) { for (let o = 0; o < O; o++) gb[o] += dY[r * O + o]; for (let k = 0; k < I; k++) { const xv = X[r * I + k]; let s = 0; for (let o = 0; o < O; o++) { const d = dY[r * O + o]; gW[k * O + o] += xv * d; s += W[k * O + o] * d; } dX[r * I + k] = s; } } return dX; }
  function forward(net, X, n) {
    const [A, B, Cc, D] = net.layers;
    const a1 = convF(A, X, n), a2 = convF(B, a1, n), P = B.Ho * B.Ho, h = new Float32Array(n * C2);
    for (let r = 0; r < n; r++) for (let c = 0; c < C2; c++) { let s = 0; const base = r * C2 * P + c * P; for (let p = 0; p < P; p++) s += a2[base + p]; h[r * C2 + c] = s / P; }
    const a3 = fcF(Cc, h, n, true), gz = fcF(D, a3, n, false);
    const z = new Float32Array(n * DZ), nrm = new Float32Array(n);
    for (let r = 0; r < n; r++) { let s = 0; for (let k = 0; k < DZ; k++) s += gz[r * DZ + k] ** 2; s = Math.sqrt(s) + 1e-8; nrm[r] = s; for (let k = 0; k < DZ; k++) z[r * DZ + k] = gz[r * DZ + k] / s; }
    return { X, n, a1, a2, h, a3, z, nrm };
  }
  function backward(net, c, dz) {
    const [A, B, Cc, D] = net.layers, n = c.n, P = B.Ho * B.Ho;
    const dg = new Float32Array(n * DZ);
    for (let r = 0; r < n; r++) { let d = 0; for (let k = 0; k < DZ; k++) d += c.z[r * DZ + k] * dz[r * DZ + k]; for (let k = 0; k < DZ; k++) dg[r * DZ + k] = (dz[r * DZ + k] - c.z[r * DZ + k] * d) / c.nrm[r]; }
    const da3 = fcB(D, c.a3, n, dg); for (let i = 0; i < da3.length; i++) if (c.a3[i] <= 0) da3[i] = 0;
    const dh = fcB(Cc, c.h, n, da3);
    const da2 = new Float32Array(c.a2.length);
    for (let r = 0; r < n; r++) for (let ch = 0; ch < C2; ch++) { const d = dh[r * C2 + ch] / P, base = r * C2 * P + ch * P; for (let p = 0; p < P; p++) da2[base + p] = d; }
    const da1 = convB(B, c.a1, n, c.a2, da2, true);
    convB(A, c.X, n, c.a1, da1, false);
  }
  /* NT-Xent over 2B rows; rows 2i and 2i+1 are the two views of one image */
  function ntxent(z, n, tau) {
    const S = new Float32Array(n * n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { let s = 0; for (let k = 0; k < DZ; k++) s += z[i * DZ + k] * z[j * DZ + k]; S[i * n + j] = S[j * n + i] = s / tau; }
    let loss = 0, acc = 0; const G = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      const p = i ^ 1; let mx = -1e9;
      for (let j = 0; j < n; j++) if (j !== i && S[i * n + j] > mx) mx = S[i * n + j];
      let den = 0; for (let j = 0; j < n; j++) if (j !== i) den += Math.exp(S[i * n + j] - mx);
      loss += -(S[i * n + p] - mx) + Math.log(den);
      let best = -1, bv = -1e9;
      for (let j = 0; j < n; j++) if (j !== i) { const w = Math.exp(S[i * n + j] - mx) / den; G[i * n + j] = (w - (j === p ? 1 : 0)) / n; if (S[i * n + j] > bv) { bv = S[i * n + j]; best = j; } }
      if (best === p) acc++;
    }
    const dz = new Float32Array(n * DZ);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const gg = (G[i * n + j] + G[j * n + i]) / tau; if (gg === 0) continue; for (let k = 0; k < DZ; k++) dz[i * DZ + k] += gg * z[j * DZ + k]; }
    return { loss: loss / n, acc: acc / n, dz };
  }
  function adam(net, lr) {
    net.t++; const b1 = 0.9, b2 = 0.999, t = net.t, c1 = 1 - b1 ** t, c2 = 1 - b2 ** t;
    for (const L of net.layers) {
      const upd = (P, Gr, M, V) => { for (let k = 0; k < P.length; k++) { const gr = Gr[k]; M[k] = b1 * M[k] + (1 - b1) * gr; V[k] = b2 * V[k] + (1 - b2) * gr * gr; P[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); Gr[k] = 0; } };
      upd(L.W, L.gW, L.mW, L.vW); upd(L.b, L.gb, L.mb, L.vb);
    }
  }
  function probe(Ftr, ytr, Fte, yte, d, K, iters) {
    const ntr = ytr.length, nte = yte.length, mu = new Float64Array(d), sd = new Float64Array(d);
    for (let r = 0; r < ntr; r++) for (let k = 0; k < d; k++) mu[k] += Ftr[r * d + k] / ntr;
    for (let r = 0; r < ntr; r++) for (let k = 0; k < d; k++) sd[k] += (Ftr[r * d + k] - mu[k]) ** 2 / ntr;
    for (let k = 0; k < d; k++) sd[k] = Math.sqrt(sd[k]) + 1e-6;
    const st = (F, n) => { const o = new Float64Array(n * d); for (let r = 0; r < n; r++) for (let k = 0; k < d; k++) o[r * d + k] = (F[r * d + k] - mu[k]) / sd[k]; return o; };
    const A = st(Ftr, ntr), B = st(Fte, nte);
    const W = new Float64Array((d + 1) * K), M = new Float64Array(W.length), V = new Float64Array(W.length), Gd = new Float64Array(W.length), lo = new Float64Array(K);
    const lr = 0.05, wd = 1e-3;
    for (let t = 1; t <= iters; t++) {
      Gd.fill(0);
      for (let r = 0; r < ntr; r++) {
        let mx = -1e9;
        for (let c = 0; c < K; c++) { let s = W[d * K + c]; for (let k = 0; k < d; k++) s += A[r * d + k] * W[k * K + c]; lo[c] = s; if (s > mx) mx = s; }
        let den = 0; for (let c = 0; c < K; c++) { lo[c] = Math.exp(lo[c] - mx); den += lo[c]; }
        for (let c = 0; c < K; c++) { const gc = (lo[c] / den - (c === ytr[r] ? 1 : 0)) / ntr; Gd[d * K + c] += gc; for (let k = 0; k < d; k++) Gd[k * K + c] += gc * A[r * d + k]; }
      }
      for (let k = 0; k < d * K; k++) Gd[k] += wd * W[k];
      for (let k = 0; k < W.length; k++) { M[k] = 0.9 * M[k] + 0.1 * Gd[k]; V[k] = 0.999 * V[k] + 0.001 * Gd[k] * Gd[k]; W[k] -= lr * (M[k] / (1 - 0.9 ** t)) / (Math.sqrt(V[k] / (1 - 0.999 ** t)) + 1e-8); }
    }
    let ok = 0;
    for (let r = 0; r < nte; r++) { let best = 0, bv = -1e9; for (let c = 0; c < K; c++) { let s = W[d * K + c]; for (let k = 0; k < d; k++) s += B[r * d + k] * W[k * K + c]; if (s > bv) { bv = s; best = c; } } if (best === yte[r]) ok++; }
    return ok / nte;
  }
  function alignUniform(net, set, seed, jitter) {
    const u = rngU(seed), g = gaussOf(rngU(seed + 1)), n = set.n, X = new Float32Array(2 * n * DIN), tmp = new Float32Array(DIN);
    for (let i = 0; i < n; i++) { augView(set.P[i], u, g, jitter, tmp); X.set(tmp, 2 * i * DIN); augView(set.P[i], u, g, jitter, tmp); X.set(tmp, (2 * i + 1) * DIN); }
    const z = forward(net, X, 2 * n).z;
    let al = 0; for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < DZ; k++) s += (z[2 * i * DZ + k] - z[(2 * i + 1) * DZ + k]) ** 2; al += s / n; }
    let un = 0, cnt = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { let s = 0; for (let k = 0; k < DZ; k++) s += (z[2 * i * DZ + k] - z[2 * j * DZ + k]) ** 2; un += Math.exp(-2 * s); cnt++; }
    return { align: al, uniform: Math.log(un / cnt) };
  }
  let sets = null;
  const probeSets = () => sets || (sets = { tr: makeSet(600, 77), te: makeSet(600, 78) });
  function evaluate(net, jitter) {
    const { tr, te } = probeSets(), ftr = forward(net, tr.X, tr.n), fte = forward(net, te.X, te.n);
    return { shapeH: probe(ftr.h, tr.Y, fte.h, te.Y, C2, NSH, 150), shapeZ: probe(ftr.z, tr.Y, fte.z, te.Y, DZ, NSH, 150),
      colH: probe(ftr.h, tr.C, fte.h, te.C, C2, NCOL, 150), colZ: probe(ftr.z, tr.C, fte.z, te.C, DZ, NCOL, 150), ...alignUniform(net, te, 4242, jitter) };
  }
  /* one training job, advanced step by step */
  function job(cfg) {
    const { tau, B, steps, jitter, seed, lr } = cfg;
    const pool = makeSet(POOL, 1000 + seed), net = makeNet(seed), u = rngU(seed * 31 + 7), g = gaussOf(rngU(seed * 31 + 8));
    const X = new Float32Array(2 * B * DIN), tmp = new Float32Array(DIN);
    const J = { cfg, net, s: 0, losses: [], accs: [], X };
    J.step = () => {
      J.s++; const s = J.s;
      for (let i = 0; i < B; i++) { const p = pool.P[Math.floor(u() * POOL)]; augView(p, u, g, jitter, tmp); X.set(tmp, 2 * i * DIN); augView(p, u, g, jitter, tmp); X.set(tmp, (2 * i + 1) * DIN); }
      const c = forward(net, X, 2 * B), r = ntxent(c.z, 2 * B, tau); backward(net, c, r.dz);
      adam(net, lr * 0.5 * (1 + Math.cos(Math.PI * (s - 1) / steps)));
      J.losses.push(r.loss); J.accs.push(r.acc);
    };
    return J;
  }
  return { job, evaluate, makeNet, DIN, NPIX, SZ };
})();

const Lab = (function () {
  const TAUS = [0.05, 0.2, 1], BS = [16, 64, 256], PAIRS = 16384, BASE = 0.006;
  /* ranges over seeds 1–5 measured in Node with this exact code: [min, max] */
  const BANDS = {"0.05|16|0|1":{"shapeH":[0.683,0.882],"shapeZ":[0.633,0.877],"colH":[0.74,0.88],"colZ":[0.535,0.685],"align":[0.13,0.197],"uniform":[-1.244,-0.77]},"0.05|256|0|1":{"shapeH":[0.513,0.597],"shapeZ":[0.438,0.492],"colH":[0.78,0.917],"colZ":[0.692,0.892],"align":[0.073,0.115],"uniform":[-0.693,-0.496]},"0.05|256|1|1":{"shapeH":[0.513,0.597],"shapeZ":[0.438,0.492],"colH":[0.78,0.917],"colZ":[0.692,0.892],"align":[0.073,0.115],"uniform":[-0.693,-0.496]},"0.05|64|1|1":{"shapeH":[0.487,0.55],"shapeZ":[0.387,0.49],"colH":[0.883,0.933],"colZ":[0.758,0.85],"align":[0.046,0.094],"uniform":[-0.58,-0.251]},"0.2|64|0|1":{"shapeH":[0.583,0.677],"shapeZ":[0.398,0.58],"colH":[0.695,0.89],"colZ":[0.533,0.775],"align":[0.304,0.51],"uniform":[-1.985,-1.364]},"0.2|16|1|1":{"shapeH":[0.418,0.537],"shapeZ":[0.372,0.47],"colH":[0.852,0.963],"colZ":[0.82,0.94],"align":[0.153,0.271],"uniform":[-1.083,-0.614]},"1|16|0|1":{"shapeH":[0.507,0.617],"shapeZ":[0.335,0.477],"colH":[0.665,0.877],"colZ":[0.483,0.627],"align":[0.548,0.601],"uniform":[-1.909,-1.78]},"1|256|0|1":{"shapeH":[0.452,0.543],"shapeZ":[0.368,0.475],"colH":[0.742,0.922],"colZ":[0.562,0.777],"align":[0.63,0.663],"uniform":[-1.714,-1.62]},"1|256|1|1":{"shapeH":[0.452,0.543],"shapeZ":[0.368,0.475],"colH":[0.742,0.922],"colZ":[0.562,0.777],"align":[0.63,0.663],"uniform":[-1.714,-1.62]},"1|64|1|1":{"shapeH":[0.407,0.533],"shapeZ":[0.362,0.498],"colH":[0.762,0.945],"colZ":[0.578,0.852],"align":[0.629,0.766],"uniform":[-1.726,-1.225]},"0.05|64|0|0":{"shapeH":[0.443,0.517],"shapeZ":[0.375,0.483],"colH":[0.993,1],"colZ":[0.997,1],"align":[0.111,0.12],"uniform":[-2.94,-2.704]},"0.05|16|1|0":{"shapeH":[0.432,0.493],"shapeZ":[0.378,0.447],"colH":[0.992,0.997],"colZ":[0.987,0.997],"align":[0.065,0.107],"uniform":[-2.113,-1.869]},"0.2|16|0|0":{"shapeH":[0.417,0.48],"shapeZ":[0.36,0.407],"colH":[0.995,1],"colZ":[0.997,1],"align":[0.118,0.122],"uniform":[-3.025,-2.856]},"0.2|256|0|0":{"shapeH":[0.367,0.477],"shapeZ":[0.352,0.378],"colH":[0.997,1],"colZ":[1,1],"align":[0.097,0.119],"uniform":[-2.634,-2.467]},"0.2|256|1|0":{"shapeH":[0.367,0.477],"shapeZ":[0.352,0.378],"colH":[0.997,1],"colZ":[1,1],"align":[0.097,0.119],"uniform":[-2.634,-2.467]},"0.2|64|1|0":{"shapeH":[0.393,0.49],"shapeZ":[0.368,0.43],"colH":[0.993,1],"colZ":[0.997,1],"align":[0.097,0.134],"uniform":[-2.544,-2.294]},"1|64|0|0":{"shapeH":[0.39,0.423],"shapeZ":[0.34,0.363],"colH":[0.995,1],"colZ":[1,1],"align":[0.033,0.066],"uniform":[-2.417,-2.076]},"1|16|1|0":{"shapeH":[0.437,0.48],"shapeZ":[0.365,0.403],"colH":[0.97,0.998],"colZ":[0.922,0.998],"align":[0.046,0.13],"uniform":[-1.945,-1.658]},"0.05|64|0|1":{"shapeH":[0.618,0.715],"shapeZ":[0.498,0.622],"colH":[0.787,0.875],"colZ":[0.613,0.727],"align":[0.108,0.147],"uniform":[-0.872,-0.673]},"0.05|16|1|1":{"shapeH":[0.413,0.557],"shapeZ":[0.405,0.49],"colH":[0.85,0.947],"colZ":[0.775,0.898],"align":[0.043,0.09],"uniform":[-0.464,-0.207]},"0.2|16|0|1":{"shapeH":[0.622,0.745],"shapeZ":[0.468,0.723],"colH":[0.688,0.915],"colZ":[0.537,0.707],"align":[0.412,0.576],"uniform":[-2.321,-1.675]},"0.2|256|0|1":{"shapeH":[0.492,0.58],"shapeZ":[0.433,0.5],"colH":[0.772,0.877],"colZ":[0.625,0.772],"align":[0.297,0.376],"uniform":[-1.543,-1.278]},"0.2|256|1|1":{"shapeH":[0.492,0.58],"shapeZ":[0.433,0.5],"colH":[0.772,0.877],"colZ":[0.625,0.772],"align":[0.297,0.376],"uniform":[-1.543,-1.278]},"0.2|64|1|1":{"shapeH":[0.457,0.513],"shapeZ":[0.368,0.462],"colH":[0.828,0.913],"colZ":[0.712,0.837],"align":[0.221,0.364],"uniform":[-1.435,-0.843]},"1|64|0|1":{"shapeH":[0.475,0.665],"shapeZ":[0.377,0.565],"colH":[0.707,0.887],"colZ":[0.517,0.642],"align":[0.577,0.629],"uniform":[-1.917,-1.781]},"1|16|1|1":{"shapeH":[0.433,0.527],"shapeZ":[0.4,0.443],"colH":[0.895,0.957],"colZ":[0.788,0.947],"align":[0.338,0.76],"uniform":[-1.568,-0.798]},"0.05|16|0|0":{"shapeH":[0.418,0.497],"shapeZ":[0.377,0.413],"colH":[0.993,0.998],"colZ":[0.997,1],"align":[0.104,0.112],"uniform":[-2.92,-2.703]},"0.05|256|0|0":{"shapeH":[0.392,0.487],"shapeZ":[0.377,0.407],"colH":[0.995,1],"colZ":[0.993,1],"align":[0.087,0.094],"uniform":[-2.503,-2.41]},"0.05|256|1|0":{"shapeH":[0.392,0.487],"shapeZ":[0.377,0.407],"colH":[0.995,1],"colZ":[0.993,1],"align":[0.087,0.094],"uniform":[-2.503,-2.41]},"0.05|64|1|0":{"shapeH":[0.437,0.483],"shapeZ":[0.39,0.433],"colH":[0.993,0.998],"colZ":[0.995,1],"align":[0.068,0.094],"uniform":[-2.333,-2.148]},"0.2|64|0|0":{"shapeH":[0.387,0.498],"shapeZ":[0.373,0.417],"colH":[0.995,1],"colZ":[0.997,0.998],"align":[0.119,0.146],"uniform":[-3.013,-2.755]},"0.2|16|1|0":{"shapeH":[0.427,0.483],"shapeZ":[0.36,0.428],"colH":[0.985,0.998],"colZ":[0.992,0.998],"align":[0.081,0.171],"uniform":[-2.382,-1.929]},"1|16|0|0":{"shapeH":[0.395,0.428],"shapeZ":[0.327,0.377],"colH":[0.998,1],"colZ":[1,1],"align":[0.014,0.046],"uniform":[-2.433,-1.917]},"1|256|0|0":{"shapeH":[0.388,0.442],"shapeZ":[0.318,0.373],"colH":[0.972,1],"colZ":[0.952,1],"align":[0.012,0.077],"uniform":[-2.008,-1.603]},"1|256|1|0":{"shapeH":[0.388,0.442],"shapeZ":[0.318,0.373],"colH":[0.972,1],"colZ":[0.952,1],"align":[0.012,0.077],"uniform":[-2.008,-1.603]},"1|64|1|0":{"shapeH":[0.413,0.472],"shapeZ":[0.337,0.39],"colH":[0.982,1],"colZ":[0.975,1],"align":[0.037,0.102],"uniform":[-2.115,-1.744]}};
  let tau = 0.2, B = 64, bud = 0, jit = true, seed = 1, J = null, raf = 0, before = null, t0 = 0, phase = "", preview = null;
  const results = {}, order = [];
  const key = (o) => `${o.tau}|${o.B}|${o.bud}|${o.jit ? 1 : 0}|${o.seed}`, bkey = (o) => `${o.tau}|${o.B}|${o.bud}|${o.jit ? 1 : 0}`;
  const cur = () => ({ tau, B, bud, jit, seed });
  function steps(o) { return o.bud === 1 ? 64 : Math.round(PAIRS / o.B); }
  function start() {
    if (J) return;
    const o = cur(); phase = "init";
    J = LabCore.job({ tau: o.tau, B: o.B, steps: steps(o), jitter: o.jit, seed: o.seed, lr: BASE * Math.sqrt(o.B / 64) }); J.o = o;
    t0 = performance.now(); buttons(true); render(); raf = requestAnimationFrame(frame);
  }
  function frame() {
    if (!J) return;
    const tf = performance.now();
    if (phase === "init") { before = { o: J.o, r: LabCore.evaluate(J.net, J.o.jit) }; phase = "train"; t0 = performance.now(); }
    else if (phase === "train") {
      const total = J.cfg.steps;
      do { J.step(); } while (J.s < total && performance.now() - tf < 30);
      if (J.s >= total) phase = "eval";
    } else if (phase === "eval") {
      const sec = (performance.now() - t0) / 1000, r = LabCore.evaluate(J.net, J.o.jit);
      results[key(J.o)] = { r, sec, loss: J.losses.slice(), before: before.r }; order.push(key(J.o));
      J.done = true; finish(); return;
    }
    render(); raf = requestAnimationFrame(frame);
  }
  function finish() { if (raf) cancelAnimationFrame(raf); raf = 0; const last = J; J = null; buttons(false); api.last = last; render(); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; phase = ""; buttons(false); }
  function buttons(busy) { const a = $("#ctLabRun"), b = $("#ctLabStop"); if (!a) return; a.disabled = busy; b.disabled = !busy; a.textContent = busy ? "Training…" : "Train"; }
  const fmt3 = (v) => v.toFixed(3);
  function band(name, scale) { const b = BANDS[bkey(cur())]; if (!b || !b[name]) return "not measured"; const s = scale || ((v) => v.toFixed(2)); return `seeds 1–5: ${s(b[name][0])}${b[name][0] < 0 ? " to " : "–"}${s(b[name][1])}`; }
  function render() {
    renderLoss(); renderPlane(); renderImgs();
    const st = $("#ctLabStat"), o = cur(), R = results[key(o)];
    if (J) st.textContent = phase === "init" ? "Measuring the untrained encoder…" : phase === "eval" ? "Measuring probes, alignment and uniformity…" : `Training τ = ${J.o.tau}, batch ${J.o.B}, seed ${J.o.seed}${J.o.jit ? "" : ", no colour jitter"}: step ${J.s} of ${J.cfg.steps} (${comma(J.s * J.o.B)} pairs), ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    else if (R) st.textContent = `Trained: ${steps(o)} steps × batch ${o.B} = ${comma(steps(o) * o.B)} pairs in ${R.sec.toFixed(1)} s. Final loss ${R.loss[R.loss.length - 1].toFixed(2)} (chance ${Math.log(2 * o.B - 1).toFixed(2)}).`;
    else st.textContent = `Not trained with these settings yet: ${steps(o)} steps × batch ${o.B} = ${comma(steps(o) * o.B)} pairs. Press Train.`;
    const p = (v) => pct(v, 1), bf = R ? R.before : null;
    $("#ctLabRes").innerHTML = resCells([
      ["Shape probe on h", R ? p(R.r.shapeH) : "–", (bf ? `untrained ${p(bf.shapeH)} · ` : "") + band("shapeH", v => pct(v, 0))],
      ["Shape probe on z", R ? p(R.r.shapeZ) : "–", (bf ? `untrained ${p(bf.shapeZ)} · ` : "") + band("shapeZ", v => pct(v, 0))],
      ["Colour probe on h", R ? p(R.r.colH) : "–", (bf ? `untrained ${p(bf.colH)} · ` : "") + band("colH", v => pct(v, 0))],
      ["Colour probe on z", R ? p(R.r.colZ) : "–", (bf ? `untrained ${p(bf.colZ)} · ` : "") + band("colZ", v => pct(v, 0))],
      ["Alignment ↓", R ? fmt3(R.r.align) : "–", (bf ? `untrained ${fmt3(bf.align)} · ` : "") + band("align")],
      ["Uniformity ↓", R ? fmt3(R.r.uniform) : "–", (bf ? `untrained ${fmt3(bf.uniform)} · ` : "") + band("uniform")]
    ]);
  }
  function renderLoss() {
    const svg = $("#ctLabLoss"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), acc = css("--accent");
    const x0 = 40, x1 = 320, y0 = 24, y1 = 170, o = cur();
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "training loss ÷ chance level ln(2B − 1)");
    [0, 0.25, 0.5, 0.75, 1].forEach(v => { const y = y1 - v * (y1 - y0); svgEl("line", { x1: x0, x2: x1, y1: y, y2: y, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: y + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, v.toFixed(2)); });
    txt(svg, { x: x1, y: y1 + 16, "text-anchor": "end", "font-size": 11, fill: mu }, "training progress (pairs seen)");
    const curve = (ls, Bv, col, w) => {
      if (!ls || ls.length < 2) return; const n = ls.length, ch = Math.log(2 * Bv - 1), pts = [], k = Math.max(1, Math.floor(n / 140));
      for (let i = 0; i < n; i += k) { let m = 0, c = 0; for (let j = i; j < Math.min(n, i + k); j++) { m += ls[j]; c++; } m /= c; pts.push((pts.length ? "L" : "M") + (x0 + (i + c / 2) / n * (x1 - x0)).toFixed(1) + " " + (y1 - Math.min(1.05, m / ch) * (y1 - y0)).toFixed(1)); }
      svgEl("path", { d: pts.join(""), fill: "none", stroke: col, "stroke-width": w }, svg);
    };
    if (J && phase !== "init") { const tot = J.cfg.steps, n = J.losses.length; const ls = J.losses.concat(new Array(0)); curve(ls.length > 1 ? ls : null, J.o.B, acc, 2); void tot; void n; }
    const R = results[key(o)]; if (!J && R) curve(R.loss, o.B, acc, 2);
  }
  function renderPlane() {
    const svg = $("#ctLabPlane"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted"), line = css("--line"), cols = { 0.05: css("--bad"), 0.2: css("--accent"), 1: css("--good") };
    const x0 = 46, x1 = 320, y0 = 24, y1 = 170, ax = [0, 0.8], ay = [-3.2, 0];
    const X = (v) => x0 + (Math.min(ax[1], Math.max(ax[0], v)) - ax[0]) / (ax[1] - ax[0]) * (x1 - x0), Y = (v) => y0 + (Math.min(ay[1], Math.max(ay[0], v)) - ay[1]) / (ay[0] - ay[1]) * (y1 - y0);
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "alignment vs uniformity (lower is better)");
    [0, 0.2, 0.4, 0.6, 0.8].forEach(v => { svgEl("line", { x1: X(v), x2: X(v), y1: y0, y2: y1, stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", "font-size": 10.5, fill: mu }, v.toFixed(1)); });
    [-3, -2, -1, 0].forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 10.5, fill: mu }, String(v)); });
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", "font-size": 11, fill: mu }, "alignment →");
    const b = BANDS[bkey(cur())];
    if (b) svgEl("rect", { x: X(b.align[0]) - 3, y: Y(b.uniform[1]) - 3, width: X(b.align[1]) - X(b.align[0]) + 6, height: Y(b.uniform[0]) - Y(b.uniform[1]) + 6, fill: cols[tau], opacity: 0.16, stroke: cols[tau], "stroke-dasharray": "3 3" }, svg);
    order.forEach(k => { const [t, Bv, bd, jj] = k.split("|"), R = results[k]; const c = cols[+t];
      const mk = jj === "1" ? svgEl("circle", { cx: X(R.r.align), cy: Y(R.r.uniform), r: 3 + Math.log2(+Bv / 16), fill: c, opacity: 0.85 }, svg) : svgEl("rect", { x: X(R.r.align) - 4, y: Y(R.r.uniform) - 4, width: 8, height: 8, fill: "none", stroke: c, "stroke-width": 2 }, svg); void bd; void mk; });
    const bf = (results[key(cur())] || {}).before; if (bf) { svgEl("circle", { cx: X(bf.align), cy: Y(bf.uniform), r: 4, fill: "none", stroke: mu, "stroke-width": 1.5 }, svg); txt(svg, { x: X(bf.align) + 7, y: Y(bf.uniform) + 4, "font-size": 10.5, fill: mu }, "untrained"); }
  }
  function renderImgs() {
    const svg = $("#ctLabImg"); if (!svg) return; svg.innerHTML = "";
    const ink = css("--ink"), mu = css("--muted");
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "two views of 6 images in the batch");
    let X = null, n = LabCore.NPIX, D = LabCore.DIN;
    if (J) X = J.X; else if (api.last) X = api.last.X;
    if (!X) { const o = cur(), pk = o.seed + "|" + o.jit; if (!preview || preview.k !== pk) { const jb = LabCore.job({ tau: o.tau, B: 6, steps: 1, jitter: o.jit, seed: o.seed, lr: 0 }); jb.step(); preview = { k: pk, X: jb.X }; } X = preview.X; }
    for (let i = 0; i < 6; i++) for (let v = 0; v < 2; v++) {
      const im = X.subarray((2 * i + v) * D, (2 * i + v + 1) * D);
      svgEl("image", { x: 8 + i * 52, y: 22 + v * 50, width: 46, height: 46, href: planarURL(im, LabCore.SZ, LabCore.SZ), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    }
    txt(svg, { x: 4, y: 136, "font-size": 10.5, fill: mu }, "columns: images · rows: their two views · 10 × 10 px");
  }
  function legend() {
    const k = (c, t) => `<span class="rs-key"><i style="border-top:8px solid ${css(c)};width:8px;border-radius:4px"></i>${t}</span>`;
    $("#ctLabLeg").innerHTML = k("--bad", "τ = 0.05") + k("--accent", "τ = 0.2") + k("--good", "τ = 1") + `<span class="rs-key"><i style="border:2px solid ${css("--muted")};width:8px;height:8px"></i>no colour jitter</span><span class="rs-key">dot size: batch 16, 64, 256 · dashed box: seeds 1–5 for the current settings</span>`;
  }
  function init() {
    segInit("ctLabT", tau, v => { tau = v; render(); });
    segInit("ctLabB", B, v => { B = v; render(); });
    segInit("ctLabBud", bud, v => { bud = v; render(); });
    segInit("ctLabSeed", seed, v => { seed = v; render(); });
    $("#ctLabJ").addEventListener("change", e => { jit = e.target.checked; render(); });
    $("#ctLabRun").addEventListener("click", start);
    $("#ctLabStop").addEventListener("click", () => { stop(); render(); });
    Course.onCleanup(stop);
    buttons(false); legend(); render();
  }
  const api = { init, render: () => { legend(); render(); }, last: null, BANDS };
  return api;
})();

/* ================= practice data ================= */
const CARDS = [
  ["InfoNCE in one line", "\\(\\mathcal{L} = -\\log \\dfrac{e^{q\\cdot k^+/\\tau}}{e^{q\\cdot k^+/\\tau} + \\sum_i e^{q\\cdot k_i^-/\\tau}}\\): cross-entropy of picking the positive out of N + 1 candidates, with L2-normalized embeddings. Chance level ln(N + 1)."],
  ["What the temperature does", "Sets the logit scale (1/τ is the largest logit) and the hardness weighting: the push on a negative is ∝ e^{cos/τ}. Cosine 0.8 against 0.0: 55× at τ = 0.2, 2,981× at τ = 0.1. τ → 0: triplet loss on the hardest negative; τ → ∞: all negatives equal."],
  ["The mutual-information bound", "I(X; Y) ≥ log N − L (CPC), so the estimate can never exceed log N: 4.85 nats at batch 128, 9.0 for SimCLR at batch 4,096, 11.1 for MoCo's 65,536-key queue. Loose, and tighter bounds can give worse features (Tschannen et al.)."],
  ["SimCLR recipe", "Crop (8–100% area) + colour distortion (p 0.8, grayscale 0.2) + blur; ResNet-50 → 2-layer MLP head → 128-d; NT-Xent with 2(N − 1) in-batch negatives; batch 4,096, LARS lr 4.8, global BN. 69.3% (R50, 1,000 epochs), 76.5% (R50 4×)."],
  ["Why crop + colour", "SimCLR figure 5: crop alone 33.1%, colour alone 18.8%, crop then colour 56.3%. Two crops share a colour histogram, which solves the matching game without learning objects; colour distortion removes that shortcut."],
  ["Why probe below the head", "The loss makes z = g(h) invariant to the augmentations, discarding colour, rotation, detail. h keeps them: SimCLR's h beats z by >10 points; rotation is 67.6% predictable from h, 25.6% (chance 25%) from z."],
  ["MoCo v1 defaults", "Queue K = 65,536 keys, momentum encoder m = 0.999, τ = 0.07, 128-d, batch 256 on 8 GPUs, 200 epochs, SGD lr 0.03, shuffling BN. ResNet-50: 60.6% (memory bank: 58.0%)."],
  ["Why the key encoder uses momentum", "The queue mixes keys from K/B = 256 steps. m = 0 (a copy of the query encoder) makes them inconsistent: loss oscillates, training fails. m = 0.999 averages ~1/(1 − m) = 1,000 steps. Ablation (K = 4,096): 55.2 / 57.8 / 59.0 / 58.9% for m = 0.9 / 0.99 / 0.999 / 0.9999."],
  ["MoCo v2 and v3", "v2: MLP head (+ τ 0.2), blur augmentation, cosine schedule: 67.5% at 200 epochs, 71.1% at 800, batch 256. v3: no queue, batch 4,096, predictor, symmetric loss, m = 0.99, τ = 0.2; frozen random patch projection fixes ViT gradient spikes (71.7 → 73.4% at a high lr); ViT-B 76.7%."],
  ["Alignment and uniformity", "Align = E‖f(x) − f(y)‖² over positives; uniform = log E e^{−t‖f(x) − f(y)‖²} over all pairs (t = 2). Large-N limit of InfoNCE = alignment/τ + uniformity. Collapse is perfectly aligned and not uniform."],
  ["False negatives", "With C balanced classes, a random negative shares the anchor's class with probability 1/C: about 8 per anchor in a SimCLR batch of 4,096 on ImageNet, 10% of all negatives on CIFAR-10. They are the hardest negatives. Fixes: debiased loss, larger τ, deduplication, SupCon with labels."],
  ["The BatchNorm leak", "Per-device BN gives both views of an image the same batch statistics, a side channel for matching them: pretext accuracy > 99.9% while features degrade. Fixes: global BN (SimCLR), shuffling BN (MoCo), no batch statistics."],
  ["Dimensional collapse", "Negatives stop complete collapse but not collapse into a subspace. Causes: strong augmentation, implicit low-rank bias. SimCLR ImageNet: 2-layer projector 66.5%, linear 61.1%, none 51.5%; DirectCLR (sub-vector, no projector) 62.7%."]
];

const QS = [
  { id: "tauhard", type: "single", diff: 1,
    stem: "<p>In InfoNCE, what happens to the gradient on the negatives as the temperature τ is lowered from 1 to 0.05?</p>",
    options: [
      ["Every negative is pushed equally hard, but the total push grows", "That describes a large τ. The weights are a softmax over negatives' cosines divided by τ, so lowering τ makes them less equal, not more."],
      ["The push concentrates on the negatives most similar to the anchor", "Correct. The weight on a negative is proportional to e^{cos/τ}; dividing by a small τ magnifies differences in cosine, so the hardest few negatives receive most of the gradient. In the limit it is a triplet loss on the single nearest negative."],
      ["The push concentrates on the negatives least similar to the anchor", "The opposite: dissimilar negatives have the smallest e^{cos/τ} and lose weight as τ falls."],
      ["Nothing changes, because the embeddings are normalized", "Normalization fixes the norms, not the cosines. The temperature rescales the logits after normalization and changes the softmax weights."]
    ], correct: [1], explain: "<p>Hardness weighting is the main effect of τ (Wang and Liu, 2021). Too low and the loss fixates on a few negatives, which are often same-class images; too high and easy negatives dilute the signal.</p>" },
  { id: "lossval", type: "numeric", diff: 2,
    stem: "<p>An anchor has a positive at cosine 0.8 and 63 negatives, all at cosine 0.2, with τ = 0.2. What is the InfoNCE loss, in nats?</p>",
    answer: 1.42, tol: 0.03, unit: "nats",
    mistakes: { "4.16": "That is ln 64, the loss when all 64 candidates look the same. Here the positive's logit (4) is 3 above each negative's (1).", "0.24": "That is the softmax probability of the positive, e⁴/(e⁴ + 63e). The loss is minus its natural log.", "0.62": "Did you use log base 10? The loss uses the natural log: −ln 0.242 = 1.42." },
    explain: "<p>Logits: 0.8/0.2 = 4 for the positive, 0.2/0.2 = 1 for each negative. \\(p^+ = e^4/(e^4 + 63e) = 54.6/(54.6 + 171.3) = 0.242\\), so \\(\\mathcal{L} = -\\ln 0.242 = 1.42\\) nats, against ln 64 = 4.16 at chance.</p>" },
  { id: "micap", type: "numeric", diff: 1,
    stem: "<p>SimCLR is trained with a batch of 1,024 images. For one anchor view, what is the largest value (in nats) that the mutual-information estimate log(number of candidates) − L can ever take?</p>",
    answer: 7.62, tol: 0.03, unit: "nats",
    mistakes: { "6.93": "That is ln 1,024: it counts images, not views. The batch gives 2,048 views; each anchor's candidates are its positive and the 2,046 other views: 2,047 in total.", "2047": "That is the number of candidates; the cap is its natural log." },
    explain: "<p>2 × 1,024 = 2,048 views. For one anchor, the candidates are every other view: 1 positive + 2 × 1,023 = 2,046 negatives = 2,047. The loss is never negative, so the estimate is at most ln 2,047 = 7.62 nats, whatever the true mutual information.</p>" },
  { id: "cropcol", type: "single", diff: 1,
    stem: "<p>In SimCLR's augmentation study, crop alone gives 33.1% and colour distortion alone 18.8%, but crop followed by colour distortion gives 56.3%. Why does the pair help so much?</p>",
    options: [
      ["Colour distortion adds more training images, like in supervised learning", "Augmentation in contrastive learning does not add labelled data; it defines the matching task. And supervised accuracy actually fell with strong colour distortion (77.0 → 75.7%)."],
      ["Crops of one image share a colour histogram, so with crops alone the network can match views by colour statistics; colour distortion removes that shortcut", "Correct. The paper shows that colour histograms alone distinguish images. With the shortcut blocked, the network must match crops by shape and texture, which transfers."],
      ["Colour distortion makes the images harder for the projection head", "The head is not the issue; the question is which features can solve the matching game."],
      ["The colour channels are redundant, so removing them speeds up training", "Colour distortion does not remove channels or speed anything up; it changes colours randomly per view."]
    ], correct: [1], explain: "<p>The augmentations are the supervision: the encoder keeps whatever the two views share. The colour-histogram matcher in this lesson matches about 90% of crops among 32 scenes without distortion, and under 10% with SimCLR's distortion at strength 1.</p>" },
  { id: "probe", type: "single", diff: 1,
    stem: "<p>After SimCLR pretraining, why do you train the linear probe on h (the encoder output) rather than on z (the projection head output)?</p>",
    options: [
      ["z has only 128 dimensions, too few for 1,000 classes", "Dimension is not the reason: SimCLR's figure 8 shows the head's output size barely matters for the accuracy on h."],
      ["h retains information that the loss made z discard, such as colour and orientation, and probes more than 10 points better", "Correct. The loss makes z invariant to the augmentations. The head absorbs that invariance, so h keeps useful details: rotation is 67.6% predictable from h and 25.6% (chance) from z."],
      ["z is not normalized, so a linear classifier cannot use it", "z is the normalized embedding the loss uses; normalization is not the problem."],
      ["The head is randomly initialized at the end of training", "The head is trained with the encoder; it is discarded after pretraining because its output is less useful, not because it is untrained."]
    ], correct: [1], explain: "<p>SimCLR: nonlinear head &gt; linear head by ~3 points &gt; no head by &gt;10 points, all measured on h. The toy lab in this lesson shows the same: shape and colour probes are higher on h than on z in every setting.</p>" },
  { id: "simclrdesign", type: "multi", diff: 2,
    stem: "<p>Which statements about SimCLR's large-batch training are correct? Select all that apply.</p>",
    options: [
      ["Negatives come from the same batch, so the batch size sets the number of negatives: 2(N − 1) per anchor", "Correct. There is no memory bank or queue; at batch 8,192 each pair has 16,382 negatives."],
      ["LARS is used because plain SGD with momentum becomes unstable at the learning rate needed for batch 4,096", "Correct. LARS scales each layer's step by the ratio of its weight norm to its gradient norm; the learning rate is 0.3 × batch/256 = 4.8."],
      ["Global BN prevents the two views of an image from sharing per-device batch statistics that leak which view is the partner", "Correct. Statistics computed over all devices are the same for every view, so they carry no matching signal."],
      ["The 2N × 2N similarity matrix dominates the compute at batch 4,096", "No. It is about 8.6 G multiply-adds, under 0.03% of the ResNet-50 forward passes for the 8,192 views. Memory for the activations is the real cost."],
      ["Gradient accumulation over micro-batches gives the same negatives as one big batch", "No. Each micro-batch's loss only sees its own views as negatives; accumulation does not enlarge the similarity matrix."]
    ], correct: [0, 1, 2], explain: "<p>Big batches serve the negatives; LARS and global BN make them trainable and honest. MoCo v2 later showed the head and augmentations, not the batch itself, carried most of SimCLR's gain.</p>" },
  { id: "moco0", type: "single", diff: 2,
    stem: "<p>Why does MoCo fail when the key encoder is simply a copy of the query encoder (momentum m = 0)?</p>",
    options: [
      ["Without momentum the key encoder gets no gradient", "The key encoder never gets gradients in MoCo, with any m. That is not what changes at m = 0."],
      ["The queue then holds keys from 256 rapidly changing encoders, so they are inconsistent and the loss chases those differences; the paper reports the loss oscillates and fails to converge", "Correct. With m = 0.999 the key encoder averages about 1,000 steps and changes little over the queue's 256-step span."],
      ["The queue becomes too small", "The queue size K is independent of m."],
      ["The temperature must be raised when m = 0", "Temperature is unrelated to the key encoder's update rule."]
    ], correct: [1], explain: "<p>MoCo's dictionary must be large and consistent. The queue gives size, the momentum encoder gives consistency: 55.2% at m = 0.9, 59.0% at m = 0.999, failure at m = 0.</p>" },
  { id: "span", type: "numeric", diff: 2,
    stem: "<p>A MoCo run uses a queue of K = 16,384 keys and a batch of 512. How many training steps old is the oldest key in the queue?</p>",
    answer: 32, tol: 0, unit: "steps",
    mistakes: { "64": "That would be with batch 256. Each step adds 512 keys.", "16384": "That is the number of keys, not of steps. Each step pushes a whole batch of keys.", "1000": "That is the EMA window for m = 0.999, a different quantity." },
    explain: "<p>Each step enqueues B = 512 keys and dequeues the oldest 512, so the queue spans K/B = 16,384/512 = 32 steps. With m = 0.999 the key encoder changes by only \\(1 - 0.999^{32} \\approx 3\\%\\) of its average over that span.</p>" },
  { id: "ntxcode", type: "code", diff: 2,
    stem: "<p>This NT-Xent implementation trains, but the loss never goes below about 0.69 even on easy data. Why?</p><pre><code>z = F.normalize(torch.cat([z1, z2]), dim=1)   # 2N x d\nsim = z @ z.T / tau                             # 2N x 2N\nlabels = torch.cat([torch.arange(N, 2*N),\n                    torch.arange(0, N)])\nloss = F.cross_entropy(sim, labels)</code></pre>",
    options: [
      ["The labels are wrong: row i should have label i", "Row i's positive is the other view of the same image, i + N for the first half and i − N for the second, which is what the labels encode."],
      ["The diagonal is not masked: each view's similarity with itself, 1/τ, the largest possible logit, stays in the softmax, so p(positive) can never exceed 0.5 and the loss can never go below ln 2 ≈ 0.69", "Correct. Set the diagonal to −∞ (sim.fill_diagonal_(float('-inf'))) before the cross-entropy. The self-similarity also carries no useful gradient, since it is constant for normalized vectors."],
      ["F.normalize should use dim=0", "dim=1 normalizes each embedding (row), which is right; dim=0 would normalize each feature across the batch."],
      ["The temperature should multiply, not divide", "Dividing by τ is the standard form; τ < 1 sharpens the softmax."]
    ], correct: [1], explain: "<p>The positive's logit is at most 1/τ, which only ties the self-similarity. With the self term in the denominator, \\(p^+ \\le e^{1/\\tau}/(2e^{1/\\tau}) = 0.5\\), so \\(\\mathcal{L} \\ge \\ln 2\\).</p>" },
  { id: "mocoorder", type: "order", diff: 1,
    stem: "<p>Put one MoCo training step in order.</p>",
    items: ["Make two augmented views of each image in the batch", "Encode the queries with the query encoder", "Encode the keys with the key encoder, without gradients, with the batch shuffled across GPUs for BN", "Compute logits of each query against its positive key and against all keys in the queue", "Compute the InfoNCE loss and update the query encoder by backpropagation", "Update the key encoder as a moving average of the query encoder", "Enqueue the new keys and dequeue the oldest batch"],
    start: [3, 6, 0, 5, 2, 4, 1],
    explain: "<p>This is the pseudocode of the MoCo paper: the key encoder never receives gradients; it follows the query encoder by momentum, and the queue is updated last so the current keys are not their own negatives.</p>" },
  { id: "alignun", type: "single", diff: 3,
    stem: "<p>In this lesson's lab, training moves the alignment from 0.075 to 0.51 (higher is worse) and the uniformity from −0.18 to −1.99 (lower is better), while the shape probe rises from 41% to 63%. How do you explain the worse alignment?</p>",
    options: [
      ["Training failed; alignment should always improve", "The probe improved by 22 points, so training did not fail. Alignment alone does not measure quality."],
      ["The untrained encoder maps every image to nearly the same point: alignment is trivially good because the embedding is almost collapsed (uniformity near 0). Training spreads images apart, which costs some alignment", "Correct. A collapsed map is perfectly aligned and useless. The loss trades a little alignment for much better uniformity; the two must be read together."],
      ["Alignment is measured on h and uniformity on z", "Both are measured on the normalized z in the lab."],
      ["The colour jitter was switched off", "With jitter off, alignment would be even better (0.12–0.15), not worse."]
    ], correct: [1], explain: "<p>Wang and Isola: good encoders are low on both metrics. Without uniformity, alignment rewards collapse. Without alignment, uniformity rewards a random map.</p>" },
  { id: "fnfix", type: "multi", diff: 3,
    stem: "<p>You pretrain contrastively on a dataset with only 10 balanced classes and suspect false negatives hurt. Which changes address the problem? Select all that apply.</p>",
    options: [
      ["Use a debiased contrastive loss with a class prior τ⁺ ≈ 0.1", "Correct. It subtracts the expected same-class contribution from the negative term (Chuang et al., 2020)."],
      ["Raise the temperature somewhat", "Correct. A larger τ spreads the push over more negatives, so the hard (and often same-class) ones get less of it: more tolerance, at some cost in uniformity."],
      ["Increase the batch size to get more negatives", "No. The fraction of false negatives stays 10% whatever the batch, and with a low τ they still take a large share of the push."],
      ["If a small labelled subset exists, add a supervised contrastive term that treats same-class images as positives", "Correct. With labels, false negatives become positives by construction (SupCon)."],
      ["Lower the temperature to 0.02 to mine harder negatives", "No. The hardest negatives are disproportionately same-class images; mining them harder makes the problem worse."]
    ], correct: [0, 1, 3], explain: "<p>False negatives occur with probability about 1/C per negative; on 10 classes, every tenth negative is a same-class image, and they sit near the anchor where the softmax weight is largest.</p>" },
  { id: "fncount", type: "numeric", diff: 3,
    stem: "<p>SimCLR on CIFAR-10 (10 balanced classes) with a batch of 512 images. For one anchor view, how many of its negatives are, in expectation, images of the same class?</p>",
    answer: 102.2, tol: 1.5, unit: "negatives",
    mistakes: { "51.1": "That counts 511 other images; each contributes two views, so there are 1,022 negatives.", "1.022": "That uses ImageNet's 1/1,000; CIFAR-10 has 10 classes." },
    explain: "<p>Negatives per anchor: 2(N − 1) = 2 × 511 = 1,022. Each is from the anchor's class with probability 1/10: 102.2 same-class negatives, 10% of all negatives, and they tend to be the closest ones.</p>" },
  { id: "patchproj", type: "single", diff: 3,
    stem: "<p>MoCo v3 freezes the ViT's patch projection at its random initialization. Why does this not cripple the network, and why does it help?</p>",
    options: [
      ["The patch projection has too few parameters to matter, and freezing saves memory", "It is not about memory. The point is where the instability starts."],
      ["A random 768 × 768 linear map is almost surely invertible, so no patch information is lost; and the gradient spikes that caused accuracy dips started in that layer, so freezing it removes their source", "Correct. At learning rate 1.5e-4 it raised ViT-B from 71.7% to 73.4%; the gain grows with the learning rate."],
      ["Self-attention makes the first layer irrelevant", "The first layer defines every token; changing it changes everything. It is fine frozen because a random invertible map keeps the information, not because it does not matter."],
      ["Freezing it turns the ViT into a CNN", "A fixed linear patch embedding is still a ViT; nothing becomes convolutional beyond the stride-16 projection it already was."]
    ], correct: [1], explain: "<p>Chen, Xie and He saw k-NN accuracy dips of 1–3 points, preceded by gradient spikes in the first layer. The random projection is a workaround that reduces, but does not solve, the instability. It helped SimCLR (+0.8) and BYOL (+1.3) on ViTs too.</p>" }
];

const OES = [
  { id: "oenegs", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Why does contrastive learning need negatives at all, and what exactly does the temperature control?",
    model: "<p>The positive term alone, pulling two views of an image together, has a trivial minimum: map every image to the same point. Negatives make that impossible: they push views of different images apart, so the encoder must keep enough information to tell images apart. With many negatives, InfoNCE splits into an alignment term (positives close) and a uniformity term (all embeddings spread over the sphere); the uniformity term is what the negatives provide.</p><p>The temperature divides the cosines before the softmax. It sets the scale of the logits (cosines alone span only [−1, 1], so without it the softmax could never be confident) and, more importantly, how the push is distributed over negatives: each negative's weight is proportional to e^{cos/τ}. At τ = 0.1 a negative at cosine 0.8 gets about 3,000 times the push of one at 0; at τ = 1, about 2 times. Low τ mines hard negatives and spreads the embedding, but pushes away same-class images; high τ is tolerant but lets easy negatives dilute the signal. SimCLR found τ = 0.1 best on ImageNet; values of 0.07–0.5 are typical.</p>",
    must: ["Explains complete collapse without negatives", "Describes the softmax weighting e^{cos/τ} on negatives", "Names both failure modes of τ"],
    nice: ["Alignment and uniformity decomposition", "The τ → 0 triplet limit"],
    senior: ["Connects low τ to false negatives and the uniformity–tolerance dilemma; notes 11.3 replaces negatives with asymmetry"],
    flags: ["Says τ only controls 'how confident' the model is", "Claims negatives are needed to maximize mutual information"],
    follow: ["What happens to the gradient as τ → 0?", "How would you choose τ on a new dataset?", "How do BYOL and SimSiam avoid collapse without negatives?"] },
  { id: "oegrad", code: "M", label: "Derivation", diff: 2,
    prompt: "Derive the gradient of InfoNCE with respect to the anchor embedding, and show why the mutual-information estimate log N − L can never exceed log N.",
    model: "<p>With candidates k₀ = k⁺, k₁…k_N and logits s_i = q·k_i/τ, the loss is \\(-s_0 + \\log\\sum_j e^{s_j}\\). Its derivative with respect to each logit is p_i − 1[i = 0]. By the chain rule, \\(\\partial\\mathcal{L}/\\partial q = \\frac{1}{\\tau}(\\sum_{i\\ge1} p_i k_i - (1-p_0)k^+)\\): pull toward the positive with weight (1 − p₀)/τ, push from each negative with weight p_i/τ, where p_i ∝ e^{q·k_i/τ}, so hard negatives dominate. Through the normalization q = u/‖u‖ the gradient is projected onto the tangent space, (I − qqᵀ)/‖u‖, so only directions change.</p><p>The bound: CPC shows I(X; Y) ≥ log N − L for N candidates, with the optimal critic proportional to p(y|x)/p(y). But L is the negative log of a probability, so L ≥ 0, and the estimate is at most log N: 9.0 nats at SimCLR's batch 4,096 (8,191 candidates), 11.1 nats with MoCo's 65,536 keys. Certifying more information needs exponentially more negatives.</p>",
    must: ["Correct logit gradient p − y", "Pull and push weights with the 1/τ factor", "L ≥ 0 gives the log N cap"],
    nice: ["Tangent projection through the normalization", "Optimal critic as the density ratio"],
    senior: ["Explains why the loose bound does not matter: invertible encoders, Tschannen et al."],
    flags: ["Forgets the softmax weighting of negatives", "Claims more negatives always raise the estimate"],
    follow: ["Why does the pull equal the total push?", "What does a tighter bound such as NWJ do to features?", "Why can't the cap be lifted with gradient accumulation?"] },
  { id: "oecompare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare SimCLR, MoCo v1/v2 and MoCo v3. How does each get its negatives, what does it cost, and which would you pick for a 4-GPU budget?",
    model: "<p><b>SimCLR</b>: negatives from the batch, 2(N − 1) per anchor, so it needs batch 4,096 or more, LARS, global BN and all-gathered embeddings across many accelerators. Simple, no stale keys, both sides get gradients. 69.3% with a ResNet-50 after 1,000 epochs.</p><p><b>MoCo v1/v2</b>: a queue of 65,536 keys from a momentum encoder (m = 0.999), so negatives are decoupled from the batch (256 on 8 GPUs); needs shuffled BN and a second encoder forward pass; keys are up to K/B = 256 steps stale but consistent. v2 adds SimCLR's MLP head, blur and a cosine schedule: 71.1% at 800 epochs with batch 256, 5.0 GB per GPU.</p><p><b>MoCo v3</b>: for ViTs with batch 4,096 the queue is dropped (in-batch keys suffice), keeps the momentum encoder, adds a predictor and a symmetric loss; a frozen random patch projection stabilizes training. 76.7% with ViT-B.</p><p>On 4 GPUs, MoCo v2 style (queue + momentum encoder) is the practical choice for a ResNet; for a ViT I would start from a pretrained general-purpose backbone (11.5) rather than pretrain contrastively from scratch.</p>",
    must: ["In-batch versus queue negatives", "Why the momentum encoder", "BN leak fixes for each"],
    nice: ["MoCo v2's ablation showing the head and augmentations carried SimCLR's gain", "Memory numbers"],
    senior: ["Explains when the queue stops paying (large batches) and the ViT instability fix"],
    flags: ["Says MoCo's key encoder gets gradients", "Thinks gradient accumulation gives SimCLR more negatives"],
    follow: ["How stale are the oldest keys?", "Why did MoCo v3 add a predictor?", "What would you monitor to detect a BN leak?"] },
  { id: "oedebug", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You pretrain SimCLR on 2 million product photos for visual search. After two epochs the contrastive accuracy is 99%, but nearest-neighbour retrieval on a labelled set is worse than an ImageNet-pretrained ResNet. What do you check, in order?",
    model: "<p>Contrastive accuracy of 99% this early means the game is too easy: the network found a shortcut. Check in order:</p><ol><li><b>BatchNorm leak.</b> Is BN computed per device with both views on the same device? Switch to global/synced BN or shuffle; the pretext accuracy should drop sharply.</li><li><b>Augmentation shortcuts.</b> Is colour distortion on (p = 0.8, strength 1) and are crops strong enough (8–100% area)? Product photos often share white backgrounds; colour histograms, borders, watermarks or image sizes can identify an image. Visualize view pairs.</li><li><b>Evaluation layer.</b> Are you retrieving with z (head output)? Use h.</li><li><b>False negatives and duplicates.</b> The same product appears in many listings; they are pushed apart. Deduplicate or group by product ID.</li><li><b>Temperature and training length.</b> Sweep τ against a small labelled k-NN monitor, and train longer: two epochs is far too short.</li></ol>",
    must: ["Recognizes the 99% as a shortcut signal", "BN leak and its fix", "Colour or other augmentation shortcut", "Probe h, not z"],
    nice: ["Duplicates as false negatives", "A labelled k-NN monitor during training"],
    senior: ["Orders checks by cost and likelihood, and proposes visualizing the pairs and the nearest neighbours"],
    flags: ["Treats high contrastive accuracy as good news", "Only suggests training longer"],
    follow: ["How would you detect near-duplicates at this scale?", "Which augmentations would you remove for fashion items?", "Would you switch to a supervised contrastive loss if you had product IDs?"] },
  { id: "oedesign", code: "S", label: "System design", diff: 3,
    prompt: "Design self-supervised pretraining for a chest X-ray classifier: 500,000 unlabelled studies (often several images per study), 5,000 labelled studies, 8 GPUs, two weeks.",
    model: "<p><b>Start point.</b> Initialize from a strong general-purpose backbone (11.5) or from ImageNet, not from scratch, then continue self-supervised pretraining on the X-rays: Azizi et al. combined ImageNet pretraining with in-domain SimCLR and MICLe for their gains over supervised ImageNet baselines.</p><p><b>Objective.</b> A MoCo v2-style queue (65,536 keys, m = 0.999) fits 8 GPUs; batch 256–512. Use natural positives: different images of the same study or patient (MICLe), plus synthetic views.</p><p><b>Augmentations, chosen for the modality.</b> Crops with a higher minimum area (findings can be small; aggressive crops can cut them out), small rotations and translations, brightness/contrast and gamma, blur, but no hue jitter (grayscale data) and no horizontal flip if laterality matters for the labels.</p><p><b>Negatives.</b> Many studies are normal, so false negatives are frequent: moderate τ (0.1–0.2), and never treat images from the same patient as negatives.</p><p><b>Evaluation.</b> Monitor a k-NN or linear probe on the 5,000 labelled studies during pretraining; fine-tune with label-efficient settings, compare to the ImageNet baseline; test on a second hospital for shift.</p>",
    must: ["Natural positives from the same study or patient", "Modality-specific augmentations with reasons", "Queue or batch strategy that fits 8 GPUs", "A labelled monitor during pretraining"],
    nice: ["False negatives from same-patient images", "Laterality and flips"],
    senior: ["Compares with non-contrastive or masked pretraining and with starting from a foundation model; plans an external-site test"],
    flags: ["Uses SimCLR's ImageNet colour jitter on X-rays", "Ignores patient-level leakage between pretraining views and evaluation splits"],
    follow: ["How would you split data to avoid patient leakage?", "When would you prefer MAE-style pretraining here?", "How would you check for dimensional collapse?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m11-l02",
  setup() {
    Inf.init(); Aug.init(); Hist.init(); Stale.init(); Lab.init();
    Course.onTheme(() => { Inf.render(); Aug.render(); Hist.render(); Stale.render(); Lab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
