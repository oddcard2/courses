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
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "alignment against uniformity (both: lower is better)");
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
    txt(svg, { x: 4, y: 13, "font-size": 12, fill: ink }, "two augmented views of 6 images from the current batch");
    let X = null, n = LabCore.NPIX, D = LabCore.DIN;
    if (J) X = J.X; else if (api.last) X = api.last.X;
    if (!X) { const o = cur(), pk = o.seed + "|" + o.jit; if (!preview || preview.k !== pk) { const jb = LabCore.job({ tau: o.tau, B: 6, steps: 1, jitter: o.jit, seed: o.seed, lr: 0 }); jb.step(); preview = { k: pk, X: jb.X }; } X = preview.X; }
    for (let i = 0; i < 6; i++) for (let v = 0; v < 2; v++) {
      const im = X.subarray((2 * i + v) * D, (2 * i + v + 1) * D);
      svgEl("image", { x: 8 + i * 52, y: 22 + v * 50, width: 46, height: 46, href: planarURL(im, LabCore.SZ, LabCore.SZ), style: "image-rendering:pixelated", preserveAspectRatio: "none" }, svg);
    }
    txt(svg, { x: 4, y: 136, "font-size": 10.5, fill: mu }, "columns are images, rows are their two views; 10 × 10 px");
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
const CARDS = [];
const QS = [];
const OES = [];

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
