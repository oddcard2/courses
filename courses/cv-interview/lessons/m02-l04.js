/* Lesson 2.4 · AlexNet: the 2012 moment (rewrite, 2026-12) */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;

const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const comma = (n) => Math.round(n).toLocaleString("en-US");
const pct = (v, d = 1) => (100 * v).toFixed(d) + "%";
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
function gaussRandom() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  let c = null;
  return (name) => {
    if (!c) c = document.createElement("canvas").getContext("2d");
    if (!c) return [128, 128, 128];
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const rgbStr = (a, k = 1) => `rgb(${a.map(v => Math.round(Math.max(0, Math.min(255, v * k)))).join(",")})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/* ================= layer explorer ================= */
const Alex = (function () {
  // [name, cin, cout, k, stride, pad, groups]; pooling (3×3, stride 2) after conv1, conv2, conv5
  const VAR = [
    { name: "Paper, two GPUs", inp: 227, lrn: true, conv: [["conv1", 3, 96, 11, 4, 0, 1], ["conv2", 96, 256, 5, 1, 2, 2], ["conv3", 256, 384, 3, 1, 1, 1], ["conv4", 384, 384, 3, 1, 1, 2], ["conv5", 384, 256, 3, 1, 1, 2]],
      note: "The network as trained in 2012: conv2, conv4 and conv5 see only the maps on their own GPU, so they are grouped convolutions with g = 2. Caffe's bvlc_alexnet reproduces exactly these shapes." },
    { name: "Paper, one tower", inp: 227, lrn: true, conv: [["conv1", 3, 96, 11, 4, 0, 1], ["conv2", 96, 256, 5, 1, 2, 1], ["conv3", 256, 384, 3, 1, 1, 1], ["conv4", 384, 384, 3, 1, 1, 1], ["conv5", 384, 256, 3, 1, 1, 1]],
      note: "The same filter counts with every connection present, as if one GPU had held the whole model. Nobody trained this in 2012; it shows what the split saved." },
    { name: "One weird trick", inp: 224, pad1: 2, lrn: false, conv: [["conv1", 3, 64, 11, 4, 2, 1], ["conv2", 64, 192, 5, 1, 2, 1], ["conv3", 192, 384, 3, 1, 1, 1], ["conv4", 384, 384, 3, 1, 1, 1], ["conv5", 384, 256, 3, 1, 1, 1]],
      note: "Krizhevsky's 2014 single-tower model: 64, 192, 384, 384, 256 filters. The paper gives the filter counts; the 224 input with 2 pixels of padding is how torchvision builds it." },
    { name: "torchvision", inp: 224, pad1: 2, lrn: false, conv: [["conv1", 3, 64, 11, 4, 2, 1], ["conv2", 64, 192, 5, 1, 2, 1], ["conv3", 192, 384, 3, 1, 1, 1], ["conv4", 384, 256, 3, 1, 1, 1], ["conv5", 256, 256, 3, 1, 1, 1]],
      note: "torchvision.models.alexnet: based on the One weird trick model, but conv4 has 256 filters, there is no LRN, and an adaptive average pool forces a 6×6 map before fc6. Its metadata lists 61,100,840 parameters." }
  ];
  const DESC = {
    conv1: "Large filters with stride 4 shrink the image to 55×55 at once. A large stride saves compute but skips pixels; ZFNet (lesson 2.5) found aliasing in the next layer and moved to 7×7 with stride 2.",
    conv2: "The most expensive layer: a 5×5 kernel at 27×27. In the two-GPU net each GPU's 128 filters see only the 48 conv1 maps on the same GPU, which halves both parameters and compute.",
    conv3: "In the two-GPU net the one convolution that communicates across GPUs: every filter sees all 256 conv2 maps.",
    conv4: "In the two-GPU net grouped: each GPU's 192 filters see only the 192 conv3 maps on the same GPU.",
    conv5: "Its pooled 6×6×256 output (9,216 values) is flattened for fc6.",
    fc6: "One matrix of 9,216 × 4,096 weights holds most of the network's parameters but uses a few percent of its compute: each weight is used once per image, while a convolution weight is reused at every position.",
    fc7: "Its 4,096-dimensional output became the off-the-shelf image descriptor of 2013–2014 (DeCAF; lesson 4.5).",
    fc8: "The classifier. Replacing only this layer is the simplest form of fine-tuning."
  };
  let v = 0, sel = 1, as224 = false;
  function build() {
    const V = VAR[v], rows = [];
    let hw = (v < 2 && as224) ? 224 : V.inp;
    V.conv.forEach(([name, cin, cout, k, s, p, g], i) => {
      const o = Math.floor((hw + 2 * p - k) / s) + 1, fan = (cin / g) * k * k;
      const pool = i === 0 || i === 1 || i === 4, po = pool ? Math.floor((o - 3) / 2) + 1 : o;
      const after = ["ReLU"].concat(V.lrn && i < 2 ? ["LRN"] : [], pool ? [`max pool 3/2 → ${po}×${po}`] : []).join(", ");
      rows.push({ name, fc: false, cin, cout, k, s, p, g, hin: hw, out: o, fan, params: cout * (fan + 1), macs: o * o * cout * fan, after });
      hw = po;
    });
    let fin = V.conv[4][2] * hw * hw; const pool5 = hw;
    [["fc6", 4096, "ReLU, dropout 0.5"], ["fc7", 4096, v === 3 ? "ReLU (torchvision drops before fc6 and fc7, not after fc7)" : "ReLU, dropout 0.5"], ["fc8", 1000, "softmax over 1,000 classes"]].forEach(([name, cout, after]) => {
      rows.push({ name, fc: true, cin: fin, cout, g: 1, fan: fin, params: cout * (fin + 1), macs: cout * fin, after }); fin = cout;
    });
    return { rows, pool5 };
  }
  function render() {
    const { rows, pool5 } = build(), V = VAR[v];
    const P = rows.reduce((a, r) => a + r.params, 0), M = rows.reduce((a, r) => a + r.macs, 0);
    const Pfc = rows.filter(r => r.fc).reduce((a, r) => a + r.params, 0), Mconv = rows.filter(r => !r.fc).reduce((a, r) => a + r.macs, 0);
    const svg = $("#svgAlex"); svg.innerHTML = "";
    const xa = 92, xb = 392, W = 230, y0 = 44, rh = 30, acc = css("--accent"), hot = css("--hot");
    txt(svg, { x: xa, y: 22, class: "ax-h" }, "share of parameters");
    txt(svg, { x: xb, y: 22, class: "ax-h" }, "share of compute (MACs)");
    [xa, xb].forEach(x => svgEl("line", { x1: x, y1: y0 - 10, x2: x, y2: y0 + rh * rows.length - 6, stroke: css("--line") }, svg));
    rows.forEach((r, i) => {
      const y = y0 + i * rh;
      const g = svgEl("g", { class: "ax-row", tabindex: 0, role: "button", "aria-label": `${r.name}: ${pct(r.params / P)} of parameters, ${pct(r.macs / M)} of compute` }, svg);
      svgEl("rect", { x: 2, y: y - 6, width: 676, height: rh - 2, rx: 6, fill: i === sel ? css("--accent-soft") : "transparent" }, g);
      txt(g, { x: 12, y: y + 12, class: "ax-n" }, r.name);
      const c = r.fc ? hot : acc;
      [[xa, r.params / P], [xb, r.macs / M]].forEach(([x, f]) => {
        const w = Math.max(1.5, f * W / 0.65);
        svgEl("rect", { x, y, width: w, height: 16, rx: 3, fill: c, "fill-opacity": i === sel ? 1 : 0.75 }, g);
        txt(g, { x: x + w + 6, y: y + 12 }, pct(f));
      });
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    [["convolution", acc], ["dense", hot]].forEach(([lab, c], k) => {
      svgEl("rect", { x: xa + k * 140, y: 276, width: 12, height: 12, rx: 2, fill: c }, svg);
      txt(svg, { x: xa + 18 + k * 140, y: 286 }, lab);
    });
    const r = rows[sel];
    const warn = (v < 2 && as224) ? `<div class="res a24-wide"><span class="k">Fed 224×224 with no padding</span><span class="v">conv1 gives 54×54, pool5 ${pool5}×${pool5}</span><span class="s">fc6 now expects ${comma(rows[5].cin)} inputs instead of 9,216: weights trained at 227 cannot be loaded. This is why the printed 224 cannot be the whole story.</span></div>` : "";
    $("#axRes").innerHTML = resHTML([
      ["Total parameters", big(P), comma(P)],
      ["Compute per image", big(M) + " MACs", `≈ ${(2 * M / 1e9).toFixed(2)} GFLOPs forward`],
      ["Dense layers' share", pct(Pfc / P, 0) + " of params", `but ${pct((M - Mconv) / M, 0)} of compute`],
      ["Conv layers' share", pct(Mconv / M, 0) + " of compute", `but ${pct((P - Pfc) / P, 0)} of parameters`]
    ]) + warn
      + `<div class="res ax-desc"><span class="k">${V.name} · ${r.name} · then ${r.after}</span><span class="v">${comma(r.params)} params · ${big(r.macs)} MACs · ${r.g > 1 ? "2 groups" : "no groups"}</span><span class="s">${v === 0 ? DESC[r.name] : (r.fc ? DESC[r.name] : V.note)}</span></div>`;
    const trs = rows.map((r, i) => {
      const out = r.fc ? String(r.cout) : `${r.out}×${r.out}×${r.cout}`;
      const ker = r.fc ? `${comma(r.cin)} → ${comma(r.cout)}` : `${r.k}×${r.k}×${r.cin / r.g}`;
      const op = r.fc ? "dense" : `${r.k}×${r.k}, s ${r.s}, p ${r.p}`;
      return `<tr data-i="${i}" class="${i === sel ? "hl" : ""}"><td>${r.name}</td><td>${op}</td><td class="num">${ker}</td><td class="num">${r.g}</td><td class="num">${out}</td><td class="num">${comma(r.params)}</td><td class="num">${comma(r.macs)}</td></tr>`;
    }).join("");
    $("#axTable").innerHTML = `<thead><tr><th>Layer</th><th>Op</th><th class="num">Filter / matrix</th><th class="num">Groups</th><th class="num">Output</th><th class="num">Params</th><th class="num">MACs</th></tr></thead><tbody>${trs}<tr class="tot"><td>Total</td><td></td><td></td><td></td><td></td><td class="num">${comma(P)}</td><td class="num">${comma(M)}</td></tr></tbody>`;
    $$("#axTable tbody tr[data-i]").forEach(tr => tr.addEventListener("click", () => { sel = +tr.dataset.i; render(); }));
    $("#axIn").disabled = v >= 2;
    $("#axInLab").classList.toggle("a24-off", v >= 2);
  }
  function init() {
    segInit("axVar", v, x => { v = +x; render(); });
    $("#axIn").addEventListener("change", e => { as224 = e.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= live lab: ReLU against tanh, dropout off against on ================= */
/* LABCORE START */
const LAB = (function () {
  const S = 8, D = S * S, C = 8, P = S / 2, F = P * P * C, H = 64, K = 4;
  const NTR = 512, NTE = 1000, NEV = 256, NOISE = 0.6, AMP = 1.5, BS = 32, LR = 0.1, MOM = 0.9, TARGET = 0.2, TARGET2 = 0.05;
  const MODES = [{ steps: 600, ev: 10 }, { steps: 800, ev: 50 }];
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
  const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
  /* for each position, the 3×3 taps that fall inside the image: [weight index, input index], in row order */
  const TAPS = [];
  for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
    const t = [];
    for (let dy = -1; dy <= 1; dy++) { const py = yy + dy; if (py < 0 || py >= S) continue; for (let dx = -1; dx <= 1; dx++) { const px = xx + dx; if (px < 0 || px >= S) continue; t.push((dy + 1) * 3 + dx + 1, py * S + px); } }
    TAPS.push(Int32Array.from(t));
  }
  function sample(u, g) {
    const y = Math.floor(u() * K), x = new Float64Array(D);
    for (let i = 0; i < D; i++) x[i] = NOISE * g();
    const L = 3 + Math.floor(u() * 3), cx = 1 + Math.floor(u() * (S - 2)), cy = 1 + Math.floor(u() * (S - 2)), dir = DIRS[y];
    for (let t = -Math.floor(L / 2); t < L - Math.floor(L / 2); t++) { const px = cx + t * dir[0], py = cy + t * dir[1]; if (px >= 0 && px < S && py >= 0 && py < S) x[py * S + px] += AMP; }
    return { x, y };
  }
  function makeData(seed) { const u = rngU(seed * 7 + 3), g = gauss(rngU(seed * 11 + 5)); const tr = [], te = []; for (let i = 0; i < NTR; i++) tr.push(sample(u, g)); for (let i = 0; i < NTE; i++) te.push(sample(u, g)); return { tr, te }; }
  const ACT = { relu: [v => v > 0 ? v : 0, (z) => z > 0 ? 1 : 0], tanh: [Math.tanh, (z, a) => 1 - a * a] };
  function makeNet(act, drop, seed) {
    const g = gauss(rngU(seed * 13 + 1)), m = (n, k) => Float64Array.from({ length: n }, () => g() * k);
    const net = { act, drop, mu: rngU(seed * 17 + 9), Wc: m(C * 9, Math.sqrt(1 / 9)), bc: new Float64Array(C), Wh: m(H * F, Math.sqrt(1 / F)), bh: new Float64Array(H), Wo: m(K * H, Math.sqrt(1 / H)), bo: new Float64Array(K) };
    net.keys = ["Wc", "bc", "Wh", "bh", "Wo", "bo"]; net.v = net.keys.map(k => new Float64Array(net[k].length));
    return net;
  }
  function fwd(net, x, train) {
    const fa = ACT[net.act][0], zc = new Float64Array(C * D), ac = new Float64Array(C * D);
    const Wc = net.Wc;
    for (let c = 0; c < C; c++) for (let q = 0; q < D; q++) {
      let s = net.bc[c]; const t = TAPS[q], o = c * 9;
      for (let r = 0; r < t.length; r += 2) s += Wc[o + t[r]] * x[t[r + 1]];
      const i = c * D + q; zc[i] = s; ac[i] = fa(s);
    }
    const pf = new Float64Array(F), arg = new Int32Array(F);
    for (let c = 0; c < C; c++) for (let py = 0; py < P; py++) for (let px = 0; px < P; px++) {
      let best = -Infinity, bi = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const i = c * D + (2 * py + dy) * S + 2 * px + dx; if (ac[i] > best) { best = ac[i]; bi = i; } }
      const o = c * P * P + py * P + px; pf[o] = best; arg[o] = bi;
    }
    const zh = new Float64Array(H), ah = new Float64Array(H), mk = new Float64Array(H);
    for (let j = 0; j < H; j++) { let s = net.bh[j]; const o = j * F; for (let i = 0; i < F; i++) s += net.Wh[o + i] * pf[i]; zh[j] = s; mk[j] = (train && net.drop) ? (net.mu() < 0.5 ? 0 : 2) : 1; ah[j] = fa(s) * mk[j]; }
    const out = new Float64Array(K);
    for (let k = 0; k < K; k++) { let s = net.bo[k]; for (let j = 0; j < H; j++) s += net.Wo[k * H + j] * ah[j]; out[k] = s; }
    return { zc, ac, pf, arg, zh, ah, mk, out };
  }
  function step(net, batch) {
    const da = ACT[net.act][1], G = net.keys.map(k => new Float64Array(net[k].length)), [gWc, gbc, gWh, gbh, gWo, gbo] = G;
    for (const { x, y } of batch) {
      const f = fwd(net, x, true);
      let mx = -Infinity; for (const v of f.out) mx = Math.max(mx, v);
      let se = 0; const p = new Float64Array(K); for (let k = 0; k < K; k++) { p[k] = Math.exp(f.out[k] - mx); se += p[k]; }
      const dh = new Float64Array(H);
      for (let k = 0; k < K; k++) { const d = p[k] / se - (k === y ? 1 : 0); gbo[k] += d; for (let j = 0; j < H; j++) { gWo[k * H + j] += d * f.ah[j]; dh[j] += d * net.Wo[k * H + j]; } }
      const dpf = new Float64Array(F);
      for (let j = 0; j < H; j++) { if (!f.mk[j]) continue; const d = dh[j] * f.mk[j] * da(f.zh[j], f.ah[j] / f.mk[j]); if (d === 0) continue; gbh[j] += d; const o = j * F; for (let i = 0; i < F; i++) { gWh[o + i] += d * f.pf[i]; dpf[i] += d * net.Wh[o + i]; } }
      for (let o = 0; o < F; o++) {
        const i = f.arg[o], d = dpf[o] * da(f.zc[i], f.ac[i]); if (d === 0) continue;
        const c = Math.floor(i / D), t = TAPS[i % D], oc = c * 9; gbc[c] += d;
        for (let r = 0; r < t.length; r += 2) gWc[oc + t[r]] += d * x[t[r + 1]];
      }
    }
    const bs = batch.length;
    net.keys.forEach((k, q) => { const w = net[k], v = net.v[q], g = G[q]; for (let i = 0; i < w.length; i++) { v[i] = MOM * v[i] - LR * g[i] / bs; w[i] += v[i]; } });
  }
  function err(net, set, n) { const m = Math.min(n || set.length, set.length); let e = 0; for (let q = 0; q < m; q++) { const { x, y } = set[q], o = fwd(net, x, false).out; let k = 0; for (let j = 1; j < K; j++) if (o[j] > o[k]) k = j; if (k !== y) e++; } return e / m; }
  /* one run: mode 0 = ReLU vs tanh (no dropout), mode 1 = ReLU without vs with dropout */
  function create(mode, seed) {
    const { tr, te } = makeData(seed), bu = rngU(seed * 5 + 9);
    const nets = mode === 0 ? [makeNet("relu", false, seed), makeNet("tanh", false, seed)] : [makeNet("relu", false, seed), makeNet("relu", true, seed)];
    const st = { mode, seed, tr, te, nets, s: 0, steps: MODES[mode].steps, ev: MODES[mode].ev, curves: nets.map(() => []), hit: [null, null] };
    record(st);
    return st;
  }
  function record(st) {
    st.nets.forEach((n, i) => {
      if (st.mode === 0) { const e = err(n, st.tr, NEV); st.curves[i].push([st.s, e]); if (st.hit[i] === null && e <= TARGET && st.s > 0) st.hit[i] = st.s; }
      else { const e = err(n, st.tr); st.curves[i].push([st.s, e, err(n, st.te)]); if (st.hit[i] === null && e <= TARGET2 && st.s > 0) st.hit[i] = st.s; }
    });
  }
  function advance(st) {
    const batch = []; for (let i = 0; i < BS; i++) batch.push(st.tr[Math.floor(bu(st) * st.tr.length)]);
    st.nets.forEach(n => step(n, batch));
    st.s++;
    if (st.s % st.ev === 0) record(st);
  }
  function bu(st) { if (!st.bu) st.bu = rngU(st.seed * 5 + 9); return st.bu(); }
  function finish(st) { if (st.mode === 0) st.final = st.nets.map(n => [err(n, st.tr), err(n, st.te)]); else st.final = st.curves.map(c => c[c.length - 1].slice(1)); return st; }
  return { create, advance, finish, MODES, TARGET, TARGET2, NTR, NTE, NEV, NOISE, AMP, BS, LR, MOM, H, C, nParams: C * 10 + H * (F + 1) + K * (H + 1) };
})();
/* LABCORE END */

const Lab = (function () {
  let mode = 0, seed = 1, st = null, raf = 0, running = false, drawn = 0;
  function reset() { stop(); st = LAB.create(mode, seed); render(); }
  function frame() {
    const t0 = performance.now();
    while (st.s < st.steps && performance.now() - t0 < 30) LAB.advance(st);
    if (st.s >= st.steps) { LAB.finish(st); running = false; raf = 0; $("#a24Run").textContent = "Train again"; render(); return; }
    raf = requestAnimationFrame(frame);
    if (t0 - drawn > 120) { drawn = t0; render(); }
  }
  function run() { if (st.s >= st.steps) { st = LAB.create(mode, seed); } running = true; $("#a24Run").textContent = "Training…"; raf = requestAnimationFrame(frame); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; running = false; const b = $("#a24Run"); if (b) b.textContent = "Train"; }
  function render() {
    if (!st) return;
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted");
    const svg = $("#a24LabSvg"); svg.innerHTML = "";
    const x0 = 44, x1 = 344, y0 = 24, y1 = 196, hi = 0.8;
    const X = (s) => x0 + s / st.steps * (x1 - x0), Y = (e) => y1 - Math.min(hi, e) / hi * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, mode === 0 ? "training error (256 training images)" : "error: test (solid), training (dashed)");
    [0, 0.2, 0.4, 0.6, 0.8].forEach(e => { svgEl("line", { x1: x0, y1: Y(e), x2: x1, y2: Y(e), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(e) + 4, "text-anchor": "end", class: "rs-n" }, Math.round(e * 100) + "%"); });
    const ticks = mode === 0 ? [0, 150, 300, 450, 600] : [0, 200, 400, 600, 800];
    ticks.forEach(s => txt(svg, { x: X(s), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, s));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "training steps (batches of 32)");
    const path = (pts, col, dash, w) => { let d = ""; pts.forEach((p, k) => { d += (k ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1); }); if (d) svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w || 2, "stroke-dasharray": dash || "", "stroke-linejoin": "round" }, svg); };
    const cols = mode === 0 ? [acc, hot] : [hot, acc];
    if (mode === 0) {
      svgEl("line", { x1: x0, y1: Y(LAB.TARGET), x2: x1, y2: Y(LAB.TARGET), stroke: mut, "stroke-dasharray": "4 3" }, svg);
      txt(svg, { x: x1, y: Y(LAB.TARGET) - 4, "text-anchor": "end", class: "rs-n" }, "target: 20%");
      st.curves.forEach((c, i) => path(c, cols[i]));
      st.hit.forEach((h, i) => { if (h !== null) { svgEl("line", { x1: X(h), y1: Y(LAB.TARGET) - 6, x2: X(h), y2: y1, stroke: cols[i], "stroke-width": 1.2, "stroke-dasharray": "2 2" }, svg); svgEl("circle", { cx: X(h), cy: Y(LAB.TARGET), r: 3.5, fill: cols[i] }, svg); } });
    } else {
      st.curves.forEach((c, i) => { path(c.map(p => [p[0], p[2]]), cols[i]); path(c.map(p => [p[0], p[1]]), cols[i], "5 4", 1.5); });
    }
    const names = mode === 0 ? ["ReLU", "tanh"] : ["no dropout", "dropout 0.5 on the dense layer"];
    $("#a24LabLeg").innerHTML = names.map((n, i) => `<span class="rs-key"><i style="border-top:2px solid ${cols[i]}"></i>${n}</span>`).join("");
    const done = st.s >= st.steps, hs = (h) => h === null ? "not yet" : "step " + h;
    let rows;
    if (mode === 0) {
      const ratio = (st.hit[0] && st.hit[1]) ? (st.hit[1] / st.hit[0]).toFixed(2) + "×" : "–";
      rows = [
        ["ReLU reached 20%", hs(st.hit[0]), done ? `final training ${pct(st.final[0][0])} · test ${pct(st.final[0][1])}` : `step ${st.s} of ${st.steps} · seed ${seed}`],
        ["tanh reached 20%", hs(st.hit[1]), done ? `final training ${pct(st.final[1][0])} · test ${pct(st.final[1][1])}` : "same data, batches and initial weights"],
        ["tanh / ReLU steps", ratio, "the paper's figure 1 reports 6× on CIFAR-10"]
      ];
    } else {
      const last = st.curves.map(c => c[c.length - 1]);
      rows = st.nets.map((n, i) => [names[i][0].toUpperCase() + names[i].slice(1), `test ${pct(last[i][2])}`, `training ${pct(last[i][1])} · training error ≤ 5% at ${hs(st.hit[i])}${i ? "" : ` · step ${st.s} of ${st.steps} · seed ${seed}`}`]);
    }
    $("#a24LabRes").innerHTML = resHTML(rows);
  }
  function init() {
    segInit("a24Mode", mode, x => { mode = +x; reset(); });
    $("#a24Run").addEventListener("click", () => { if (!running) run(); });
    $("#a24Seed").addEventListener("click", () => { seed++; reset(); run(); });
    Course.onCleanup(stop);
    reset();
  }
  return { init, render };
})();

/* ================= local response normalization ================= */
const Lrn = (function () {
  const CONV = [{ k: 2, al: 1e-4, lab: "paper: k = 2, α = 10⁻⁴" }, { k: 1, al: 1e-4 / 5, lab: "Caffe / PyTorch: k = 1, α/n = 2·10⁻⁵" }];
  const BETA = 0.75;
  let conv = 0;
  const out = (a, s) => { const c = CONV[conv], D = c.k + c.al * (a * a + 4 * s * s); return { b: a / Math.pow(D, BETA), D }; };
  const peak = (s) => { const c = CONV[conv]; return Math.sqrt((c.k + 4 * c.al * s * s) / (c.al * (2 * BETA - 1))); };
  function render() {
    const a = +$("#a24LrnA").value, s = +$("#a24LrnS").value;
    $("#a24LrnAo").textContent = a; $("#a24LrnSo").textContent = s;
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), ink = css("--ink");
    const svg = $("#a24LrnSvg"); svg.innerHTML = "";
    const x0 = 44, x1 = 344, y0 = 22, y1 = 196, XM = 400, YM = 160;
    const X = (v) => x0 + v / XM * (x1 - x0), Y = (v) => y1 - Math.min(YM, v) / YM * (y1 - y0);
    txt(svg, { x: 4, y: 13, class: "rs-t" }, "output b of one channel");
    [0, 40, 80, 120, 160].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.5 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", class: "rs-n" }, v); });
    [0, 100, 200, 300, 400].forEach(v => txt(svg, { x: X(v), y: y1 + 14, "text-anchor": "middle", class: "rs-n" }, v));
    txt(svg, { x: x1, y: y1 + 28, "text-anchor": "end", class: "rs-n" }, "its own activation a (after ReLU)");
    svgEl("line", { x1: X(0), y1: Y(0), x2: X(YM), y2: Y(YM), stroke: mut, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(YM) + 4, y: Y(YM) + 12, class: "rs-n" }, "no normalization");
    const curve = (sv, col, w, dash) => { let d = ""; for (let k = 0; k <= 200; k++) { const v = k * 2; d += (k ? "L" : "M") + X(v).toFixed(1) + " " + Y(out(v, sv).b).toFixed(1); } svgEl("path", { d, fill: "none", stroke: col, "stroke-width": w, "stroke-dasharray": dash || "" }, svg); };
    curve(0, acc, 1.6, "6 3");
    curve(s, acc, 2.4);
    const p0 = peak(s);
    if (p0 <= XM) { svgEl("line", { x1: X(p0), y1: Y(out(p0, s).b), x2: X(p0), y2: y1, stroke: hot, "stroke-width": 1, "stroke-dasharray": "2 2" }, svg); txt(svg, { x: X(p0), y: Y(out(p0, s).b) - 8, "text-anchor": "middle", class: "rs-n" }, "peak"); }
    const cur = out(a, s);
    svgEl("circle", { cx: X(a), cy: Y(cur.b), r: 4.5, fill: hot, stroke: ink, "stroke-width": 0.8 }, svg);
    $("#a24LrnLeg").innerHTML = [["neighbours at the slider value", acc, ""], ["neighbours silent", acc, "dashed"], ["no normalization", mut, "dashed"]]
      .map(([l, c, d]) => `<span class="rs-key"><i style="border-top:2px ${d ? "dashed" : "solid"} ${c}"></i>${l}</span>`).join("");
    const silent = out(a, 0).b;
    $("#a24LrnRes").innerHTML = resHTML([
      ["Output b", cur.b.toFixed(1), `gain b/a = ${a ? (cur.b / a).toFixed(3) : (1 / Math.pow(CONV[conv].k, BETA)).toFixed(3)} · divisor (${cur.D.toFixed(2)})^0.75 = ${Math.pow(cur.D, BETA).toFixed(2)}`],
      ["Neighbours' effect", s ? "−" + pct(1 - cur.b / (silent || 1), 0) : "none", `compared with silent neighbours (b = ${silent.toFixed(1)})`],
      ["Peak of the curve", "a = " + Math.round(p0), p0 > XM ? "beyond this chart: larger activations lose output" : "larger activations give a smaller output"],
      ["BatchNorm, same unit", "unchanged", "uses this channel's own statistics, not its neighbours'"]
    ]);
  }
  function init() {
    segInit("a24LrnC", conv, x => { conv = +x; render(); });
    ["a24LrnA", "a24LrnS"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= augmentation ================= */
const Aug = (function () {
  // ImageNet RGB principal components (columns) and eigenvalues, pixels in [0, 1]; values from fb.resnet.torch
  const VEC = [[-0.5675, 0.7192, 0.4009], [-0.5808, -0.0045, -0.8140], [-0.5836, -0.6948, 0.4203]];
  const VAL = [0.2175, 0.0188, 0.0045];
  let scene = null, ox = 4, oy = 22, flip = true, z = [1.1, -1.4, 0.5];
  function drawScene() {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d");
    const sky = rgbOf("--accent"), skyS = rgbOf("--accent-soft"), sun = rgbOf("--hot"), surf = rgbOf("--surface"), grass = rgbOf("--good"), house = rgbOf("--bad"), ink = rgbOf("--ink"), mut = rgbOf("--muted");
    let gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, rgbStr(sky)); gr.addColorStop(1, rgbStr(mix(sky, skyS, 0.7)));
    g.fillStyle = gr; g.fillRect(0, 0, 256, 170);
    g.fillStyle = rgbStr(sun); g.beginPath(); g.arc(52, 48, 22, 0, 2 * Math.PI); g.fill();
    g.fillStyle = rgbStr(mix(surf, skyS, 0.2)); [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); });
    gr = g.createLinearGradient(0, 160, 0, 256); gr.addColorStop(0, rgbStr(grass)); gr.addColorStop(1, rgbStr(grass, 0.7));
    g.fillStyle = gr; g.fillRect(0, 160, 256, 96);
    g.fillStyle = rgbStr(house); g.fillRect(118, 112, 84, 66);
    g.fillStyle = rgbStr(mix(house, ink, 0.45)); g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
    g.fillStyle = rgbStr(surf); g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
    g.fillStyle = rgbStr(mix(mut, sun, 0.35)); g.fillRect(58, 130, 10, 46);
    g.fillStyle = rgbStr(mix(grass, ink, 0.35)); g.beginPath(); g.arc(63, 118, 26, 0, 2 * Math.PI); g.fill();
    g.fillStyle = rgbStr(mix(sun, surf, 0.3)); for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3, 0, 2 * Math.PI); g.fill(); }
    return c;
  }
  function render() {
    if (!scene) scene = drawScene();
    const crop = $("#agCrop").checked, fl = $("#agFlip").checked && flip, pca = $("#agPca").checked;
    const sig = parseFloat($("#agSig").value); $("#agSigOut").textContent = sig.toFixed(2);
    const x = crop ? ox : 16, y = crop ? oy : 16;
    const src = $("#agSrc").getContext("2d");
    src.drawImage(scene, 0, 0);
    src.save(); src.setLineDash([6, 4]); src.lineWidth = 2; src.strokeStyle = css("--surface"); src.strokeRect(x + 1, y + 1, 222, 222);
    src.strokeStyle = css("--ink"); src.lineDashOffset = 5; src.strokeRect(x + 1, y + 1, 222, 222); src.restore();
    const a = pca ? z.map(v => v * sig) : [0, 0, 0];
    const d = [0, 1, 2].map(r => 255 * (VEC[r][0] * a[0] * VAL[0] + VEC[r][1] * a[1] * VAL[1] + VEC[r][2] * a[2] * VAL[2]));
    const sd = scene.getContext("2d").getImageData(x, y, 224, 224);
    const outc = $("#agOut").getContext("2d"), od = outc.createImageData(224, 224);
    for (let r = 0; r < 224; r++) for (let c = 0; c < 224; c++) {
      const si = 4 * (r * 224 + (fl ? 223 - c : c)), oi = 4 * (r * 224 + c);
      for (let k = 0; k < 3; k++) od.data[oi + k] = Math.max(0, Math.min(255, sd.data[si + k] + d[k]));
      od.data[oi + 3] = 255;
    }
    outc.putImageData(od, 0, 0);
    const sgn = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1);
    $("#agInfo").innerHTML = `crop offset <b>(${x}, ${y})</b>, one of 33 × 33 positions · flipped: <b>${fl ? "yes" : "no"}</b> · α = (${a.map(v => v.toFixed(2)).join(", ")}) · δ added to every pixel: R <b>${sgn(d[0])}</b>, G <b>${sgn(d[1])}</b>, B <b>${sgn(d[2])}</b> (0–255 scale)`;
  }
  function sample() {
    ox = Math.floor(Math.random() * 33); oy = Math.floor(Math.random() * 33);
    flip = Math.random() < 0.5; z = [gaussRandom(), gaussRandom(), gaussRandom()];
    render();
  }
  function init() {
    $("#agSample").addEventListener("click", sample);
    ["agCrop", "agFlip", "agPca"].forEach(id => $("#" + id).addEventListener("change", render));
    $("#agSig").addEventListener("input", render);
    render();
  }
  return { init, render: () => { scene = null; render(); } };
})();

/* ================= dropout ================= */
const Drop = (function () {
  const H = [0.9, 0.2, 1.4, 0.0, 0.6, 1.1, 0.3, 0.8, 1.7, 0.5, 0.0, 1.0];
  const Wt = [0.8, -0.5, 0.6, 0.9, -0.7, 0.4, 1.2, -0.3, 0.5, 0.7, -0.6, 0.3];
  const N = H.length, Y = H.reduce((a, h, i) => a + h * Wt[i], 0);
  let p = 0.5, mask = H.map(() => 1), ys = [], timer = null;
  const sdTheory = () => Math.sqrt(H.reduce((a, h, i) => a + (Wt[i] * h) ** 2, 0) * (1 - p) / p);
  function step() {
    mask = H.map(() => Math.random() < p ? 1 : 0);
    ys.push(H.reduce((a, h, i) => a + mask[i] * Wt[i] * h / p, 0));
  }
  function render() {
    $("#dpPOut").textContent = p.toFixed(2);
    const svg = $("#svgDrop"); svg.innerHTML = "";
    const ox = 320, oy = 140, last = ys.length ? ys[ys.length - 1] : null;
    txt(svg, { x: 8, y: 16 }, "hidden activations h (× = dropped)");
    H.forEach((h, i) => {
      const x = 40 + i * 51.8, y = 44, on = !ys.length || mask[i];
      svgEl("line", { x1: x, y1: y + 14, x2: ox, y2: oy - 16, stroke: on ? (Wt[i] > 0 ? css("--accent") : css("--hot")) : css("--line"), "stroke-width": on ? 0.8 + 1.6 * Math.abs(Wt[i]) : 1, "stroke-opacity": on ? 0.8 : 0.6 }, svg);
      svgEl("circle", { cx: x, cy: y, r: 14, fill: on ? css("--accent-soft") : css("--sunk"), stroke: on ? css("--accent") : css("--line"), "stroke-width": 1.5 }, svg);
      txt(svg, { x, y: y + 4, "text-anchor": "middle", class: on ? "dp-on" : "" }, on ? h.toFixed(1) : "×");
    });
    svgEl("circle", { cx: ox, cy: oy, r: 16, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.5 }, svg);
    txt(svg, { x: ox + 26, y: oy + 4 }, last === null ? `test-time output y = Σ wᵢhᵢ = ${Y.toFixed(2)}` : `this step: Σ wᵢmᵢhᵢ / p = ${last.toFixed(2)}`);
    const c = $("#svgDropAvg"); c.innerHTML = "";
    const x0 = 46, x1 = 624, y0 = 14, y1 = 158, n = Math.max(200, ys.length);
    const sd = sdTheory(), lo = Y - 3 * sd, hi = Y + 3 * sd;
    const X = k => x0 + (k / n) * (x1 - x0), Yp = v => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    [lo, Y, hi].forEach(v => { svgEl("line", { x1: x0, y1: Yp(v), x2: x1, y2: Yp(v), stroke: css("--line"), "stroke-width": 0.7 }, c); txt(c, { x: x0 - 6, y: Yp(v) + 4, "text-anchor": "end" }, v.toFixed(1)); });
    svgEl("line", { x1: x0, y1: Yp(Y), x2: x1, y2: Yp(Y), stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "5 4" }, c);
    ys.forEach((v, k) => svgEl("circle", { cx: X(k + 1), cy: Yp(v), r: 1.8, fill: css("--muted"), "fill-opacity": 0.5 }, c));
    if (ys.length) {
      let s = 0, d = "";
      ys.forEach((v, k) => { s += v; d += (k ? "L" : "M") + X(k + 1).toFixed(1) + " " + Yp(s / (k + 1)).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, c);
    }
    txt(c, { x: x1, y: y1 + 15, "text-anchor": "end" }, `training steps (0–${n})`);
    [["single step", css("--muted")], ["running average", css("--accent")], ["test-time output", css("--hot")]].forEach(([lab, col], k) => {
      svgEl("rect", { x: x0 + k * 160, y: 188, width: 12, height: 4, fill: col }, c);
      txt(c, { x: x0 + 18 + k * 160, y: 194 }, lab);
    });
    const mean = ys.length ? ys.reduce((a, v) => a + v, 0) / ys.length : NaN;
    const emp = ys.length > 1 ? Math.sqrt(ys.reduce((a, v) => a + (v - mean) ** 2, 0) / (ys.length - 1)) : NaN;
    $("#dpInfo").innerHTML = ys.length
      ? `steps <b>${ys.length}</b> · running average <b>${mean.toFixed(3)}</b> vs test-time <b>${Y.toFixed(3)}</b> · spread of single steps: measured <b>${isFinite(emp) ? emp.toFixed(2) : "–"}</b>, theory √(Σ(wᵢhᵢ)²·(1−p)/p) = <b>${sd.toFixed(2)}</b> · units kept this step: <b>${mask.reduce((a, m) => a + m, 0)}/${N}</b>`
      : `Test-time output with every unit present: <b>${Y.toFixed(3)}</b>. Press a button to sample dropout masks.`;
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function init() {
    $("#dpP").addEventListener("input", e => { stop(); p = parseFloat(e.target.value); ys = []; mask = H.map(() => 1); render(); });
    $("#dpStep").addEventListener("click", () => { stop(); step(); render(); });
    $("#dpReset").addEventListener("click", () => { stop(); ys = []; mask = H.map(() => 1); render(); });
    $("#dpRun").addEventListener("click", () => {
      stop(); let left = 200;
      timer = setInterval(() => { for (let k = 0; k < 4 && left > 0; k++, left--) step(); render(); if (left <= 0) stop(); }, 30);
    });
    Course.onCleanup(stop);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["AlexNet in numbers", "5 conv + 3 dense layers, ≈ 61 M parameters (60,965,224 with the two-GPU grouping), ≈ 650 K neurons, 0.72 G MACs per image. ILSVRC 2012: 15.3% top-5 (16.4% without extra data) against 26.2% for second place."],
  ["224 or 227?", "11×11 filters, stride 4, no padding: ⌊(227 − 11)/4⌋ + 1 = 55. The printed 224 gives 54 and a 5×5 pool5, so fc6 would not fit. Caffe crops 227; torchvision uses 224 with padding 2."],
  ["Parameters against compute", "Dense layers: 96% of parameters, 8% of MACs. Convolutions: 92% of MACs, 4% of parameters. fc6 alone: 37.8 M, 62%."],
  ["The two GPUs", "3 GB per GTX 580. Half of each layer's filters per GPU; conv2, conv4, conv5 see only their own GPU's maps: grouped convolution, g = 2, which halves those layers' weights and MACs. One GPU's conv1 filters came out largely colour-agnostic, the other's colour-specific, in every run."],
  ["ReLU", "max(0, a): slope 1 when active, no saturation. A 4-layer CNN reached 25% CIFAR-10 training error 6× faster than tanh (learning rates tuned separately, no regularization). Risk: dead units."],
  ["Local response normalization", "b = a / (k + α Σ a_j²)^β over n = 5 neighbouring channels at one position; k = 2, α = 10⁻⁴, β = 0.75. Cross-channel divisive normalization. −1.4 top-1, −1.2 top-5. Gone after VGG and BatchNorm."],
  ["Overlapping pooling", "3×3 windows, stride 2, instead of 2×2 stride 2 (same output size). −0.4 top-1, −0.3 top-5, slightly harder to overfit."],
  ["Augmentation", "256×256 images, random 224×224 crops and flips (the paper's 2,048×; strictly 33² × 2 = 2,178). PCA colour shift, α ~ N(0, 0.1²): over 1% top-1. Test: average of 10 crops."],
  ["Dropout", "Zero each fc6/fc7 unit with probability 0.5. Test: multiply by 0.5, or inverted dropout (÷ keep probability in training). Exact geometric-mean ensemble for one hidden layer + softmax. Roughly 2× the iterations to converge."],
  ["Training recipe", "SGD, batch 128, momentum 0.9, weight decay 0.0005, weights N(0, 0.01²), biases 1 in conv2, conv4, conv5, fc6, fc7. lr 0.01, ÷10 by hand when validation error stalled (3 times), ≈ 90 epochs, 5–6 days."],
  ["Model against data parallelism", "AlexNet split the model because it did not fit. One weird trick (2014): data parallel for convolutions (≈ 5% of weights, 90–95% of compute), model parallel for dense layers (≈ 95% of weights)."],
  ["What lasted", "Kept: GPUs, ReLU, crops and flips, dropout in heads, SGD with momentum, grouped convolution. Dropped: LRN, 11×11 stride-4 stem, huge dense head, PCA colour, the model split."]
];

/* ================= questions ================= */
const QS = [
  { id: "where", type: "single", diff: 1,
    stem: "<p>Which AlexNet layer has the most parameters?</p>",
    options: [
      ["conv1, because its filters are 11×11", "Only 34,944 parameters: 96 filters × (363 + 1)."],
      ["conv2, the most expensive layer", "conv2 has the most compute, but only about 0.3 M parameters (grouped)."],
      ["fc6", "Correct. 9,216 × 4,096 weights plus biases ≈ 37.8 M, about 62% of the network."],
      ["fc8, because it has 1,000 outputs", "4,096 × 1,000 ≈ 4.1 M, far fewer than fc6."]
    ], correct: [2],
    explain: "Dense layers dominate the parameter count; convolutions dominate compute." },
  { id: "c1size", type: "numeric", diff: 1,
    stem: "<p>conv1 applies 11×11 filters with stride 4 and no padding to a 227×227 input. What is the output size (one side)?</p>",
    answer: 55, tol: 0, unit: "pixels",
    mistakes: { 54: "That is the result for a 224×224 input, the paper's printed size, which does not match its own 55×55 maps.", 56: "Check the formula ⌊(227 − 11)/4⌋ + 1.", 217: "You forgot the stride of 4." },
    explain: "⌊(227 − 11)/4⌋ + 1 = 54 + 1 = 55." },
  { id: "dscale", type: "single", diff: 1,
    stem: "<p>A layer is trained with standard (non-inverted) dropout with keep probability p. What must happen at test time?</p>",
    options: [
      ["Keep dropping units with probability 1 − p.", "That gives noisy predictions; dropout is turned off at test time."],
      ["Multiply the layer's outputs (or the next layer's weights) by p.", "Correct. This matches the expected input the next layer saw during training."],
      ["Divide the outputs by p.", "That is what inverted dropout does during training, not at test time with standard dropout."],
      ["Nothing.", "Then the next layer's inputs would be 1/p times larger on average than in training."]
    ], correct: [1],
    explain: "AlexNet multiplied outputs by 0.5. Inverted dropout moves the scaling into training so inference code needs no change." },
  { id: "lrn", type: "single", diff: 1,
    stem: "<p>What does local response normalization compute?</p>",
    options: [
      ["It normalizes each channel by its mean and variance over the batch.", "That is batch normalization (2015)."],
      ["It divides each activation by a power of the sum of squared activations in neighboring channels at the same position.", "Correct. b = a / (k + α Σ a_j²)^β over n = 5 adjacent channels."],
      ["It subtracts the spatial mean of each feature map.", "That is a form of contrast normalization over space, not what AlexNet's LRN does."],
      ["It rescales the weights of each filter to unit norm.", "That is weight normalization."]
    ], correct: [1],
    explain: "A divisive normalization across channels, inspired by lateral inhibition. Later networks gained nothing from it." },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Raina, Madhavan &amp; Ng: deep belief nets trained on GPUs", "Nair &amp; Hinton: rectified linear units for RBMs", "Cireşan et al.: GPU CNN committee beats humans on traffic signs", "AlexNet wins ILSVRC", "Clarifai, a ZFNet-style CNN, wins ILSVRC", "Batch normalization introduced"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "2009 → 2010 → 2011 (competition; paper 2012) → 2012 → 2013 → 2015." },
  { id: "fc6p", type: "numeric", diff: 2,
    stem: "<p>fc6 maps the flattened 6×6×256 output of pool5 to 4,096 units. How many parameters does it have, including biases?</p>",
    answer: 37752832, tol: 0, unit: "parameters",
    mistakes: { 37748736: "Add 4,096 biases.", 1052672: "The input is 6 · 6 · 256 = 9,216 values, not 256.", 16781312: "That is fc7 (4,096 → 4,096)." },
    explain: "4,096 · (9,216 + 1) = 37,752,832." },
  { id: "groups", type: "multi", diff: 2,
    stem: "<p>In the original two-GPU AlexNet, which layers see only the feature maps on their own GPU? Select all that apply.</p>",
    options: [
      ["conv1", "conv1's input is the image, which both GPUs see in full."],
      ["conv2", "Correct."],
      ["conv3", "conv3 is the convolution that communicates across GPUs."],
      ["conv4", "Correct."],
      ["conv5", "Correct."],
      ["fc6", "The dense layers receive inputs from both GPUs."]
    ], correct: [1, 3, 4],
    explain: "These three are grouped convolutions with two groups, which halves their parameters and compute." },
  { id: "gparams", type: "numeric", diff: 2,
    stem: "<p>A 3×3 convolution maps 384 channels to 384 channels with <code>groups=2</code> and no bias. How many weights does it have?</p>",
    answer: 663552, tol: 0, unit: "weights",
    mistakes: { 1327104: "That is the ungrouped layer. With 2 groups each filter sees only 192 input channels.", 331776: "Each group has 192 filters, each seeing 192 channels: 2 · 192 · 192 · 9. Do not divide by 4." },
    explain: "384 filters × (384/2) channels × 9 = 663,552: half of the ungrouped 1,327,104. With g groups, weights and MACs shrink by a factor of g." },
  { id: "dcode", type: "code", diff: 2,
    stem: "<p>A custom dropout layer gives good training loss but much worse accuracy in evaluation mode. What is wrong?</p><pre>def dropout(x, p_drop, training):\n    if not training:\n        return x\n    mask = (torch.rand_like(x) > p_drop).float()\n    return x * mask</pre>",
    options: [
      ["The mask should use &lt; instead of &gt;.", "Either comparison drops a fraction p_drop of units; that is not the bug."],
      ["The kept activations are not divided by (1 − p_drop), so evaluation inputs to the next layer are 1/(1 − p_drop) times larger than in training.", "Correct. Return x * mask / (1 - p_drop)."],
      ["Dropout must not be applied after ReLU.", "AlexNet applied it after ReLU in fc6 and fc7."],
      ["The mask should be shared across the batch.", "Independent masks per example are standard."]
    ], correct: [1],
    explain: "Either scale during training (inverted) or multiply by the keep probability at test time; this code does neither." },
  { id: "crops", type: "numeric", diff: 2,
    stem: "<p>Training images are 256×256. Each example is a 224×224 crop at any integer offset, mirrored or not. How many distinct inputs can one image produce?</p>",
    answer: 2178, tol: 0, unit: "inputs",
    mistakes: { 2048: "That is the paper's count, 32 × 32 × 2. There are 256 − 224 + 1 = 33 offsets per axis, not 32.", 1089: "Count the mirror images too: 33² × 2.", 1024: "33 offsets per axis, and mirroring doubles the count." },
    explain: "33 × 33 positions × 2 = 2,178. The paper's 2,048 counts 32 positions per axis; either way, about 2,000 variants per image, all strongly correlated." },
  { id: "lrnpeak", type: "numeric", diff: 3,
    stem: "<p>With AlexNet's constants (k = 2, α = 10⁻⁴, β = 0.75) and all four neighbouring channels silent, LRN maps an activation a to \\(b = a/(2 + 10^{-4}a^2)^{0.75}\\). At what activation a is b largest?</p>",
    answer: 200, tol: 1, unit: "",
    mistakes: { 141: "That is √(2/10⁻⁴), where k = αa². The maximum is where k + αa² = 2β·αa², so a² = k/(α(2β − 1)).", 0: "b grows from 0 at first; the gain falls only slowly at small a." },
    explain: "db/da ∝ (k + αa²) − 2βαa² = 0, so a² = k/(α(2β − 1)) = 2/(10⁻⁴ · 0.5) = 40,000, a = 200, where b ≈ 52.2. Beyond that, a larger activation gives a smaller output: LRN is not monotonic." },
  { id: "relu6x", type: "multi", diff: 3,
    stem: "<p>The paper's figure 1 shows a ReLU network reaching 25% training error on CIFAR-10 six times faster than a tanh network. Which statements about that figure are correct? Select all that apply.</p>",
    options: [
      ["It used a four-layer CNN, with each network's learning rate chosen separately to train as fast as possible.", "Correct. A fair speed comparison tunes each model's learning rate."],
      ["No regularization was used, because the figure is about optimization speed, not accuracy.", "Correct. The caption says no regularization of any kind."],
      ["It shows that ReLU networks reach lower test error.", "It reports training error only. Speed of fitting says nothing direct about generalization."],
      ["The factor of six holds for any architecture.", "The caption itself says the size of the effect varies with the architecture; only the direction (several times faster) is claimed to be consistent."]
    ], correct: [0, 1],
    explain: "Quote it as 'several times faster to reach a training-error target, six times in their CIFAR-10 setting'. This lesson's live lab measures 1.5 to 2.7 times in a much smaller network." },
  { id: "bias01", type: "single", diff: 3,
    stem: "<p>The paper initialized the biases of conv2, conv4, conv5, fc6 and fc7 to 1, to give ReLUs positive inputs early on. Caffe's public replication used 0.1, reporting that 1 gave a flat loss. What is the best lesson to draw?</p>",
    options: [
      ["The paper's number was a typo.", "There is no evidence of that; the paper states the reason for 1."],
      ["Initialization constants interact with the rest of the setup (input scaling, weight scale, data pipeline), so a constant that worked in one code base can stall another.", "Correct. A bias of 1 against weights of std 0.01 is only 'small' or 'large' relative to the activation scale, which depends on preprocessing."],
      ["Biases should always be 0.", "Zero biases work in many networks, but the question is why a stated recipe failed to transfer."],
      ["Positive biases cause dead ReLUs.", "Positive biases make units more active, not less."]
    ], correct: [1],
    explain: "Reimplementations differ in exactly these details (bias 0.1, no PCA colour, pooling and LRN swapped in CaffeNet), which is one reason results quoted for 'AlexNet' differ." },
  { id: "par", type: "single", diff: 3,
    stem: "<p>Krizhevsky's 2014 \"one weird trick\" uses data parallelism for the convolutional layers and model parallelism for the dense layers. Why?</p>",
    options: [
      ["Dense layers cannot be computed in parallel.", "They can; matrix multiplication parallelizes well."],
      ["Convolutions have few parameters and much compute, so syncing their weights is cheap; dense layers have many parameters and little compute, so splitting the weights avoids huge synchronization traffic.", "Correct."],
      ["Data parallelism is only possible for convolutions.", "Any layer can be data-parallel; the question is communication cost."],
      ["It reduces the number of training epochs.", "It reduces communication, not epochs."]
    ], correct: [1],
    explain: "Communication cost scales with parameters, compute with MACs. The same parameter/compute asymmetry from the layer explorer decides the strategy." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk me through AlexNet. What made it work in 2012 when earlier CNNs had not won on large benchmarks?",
    model: `<p><b>Architecture:</b> five convolutional layers (11×11 with stride 4, then 5×5, then three 3×3) with overlapping max pooling, then three dense layers (4,096, 4,096, 1,000-way softmax); about 61 M parameters, 96% of them in the dense layers, and 0.72 G multiply-adds per image, 92% of them in the convolutions.</p>
<p><b>What made it work</b>, in rough order of importance:</p>
<ol>
<li><b>Data:</b> ImageNet's 1.2 million labelled images were enough to train 60 M parameters, with augmentation, without hopeless overfitting.</li>
<li><b>Compute:</b> two GTX 580s and Krizhevsky's hand-written CUDA convolutions made a 90-epoch run take 5–6 days instead of months.</li>
<li><b>ReLU:</b> non-saturating units trained several times faster than tanh (6× in their CIFAR-10 test), which made a network this size feasible in that budget.</li>
<li><b>Regularization:</b> random crops and flips, PCA colour shifts, and dropout in fc6 and fc7. The paper says that without crops and flips, or without dropout, the network overfits substantially.</li>
<li>Smaller items: LRN (1.2–1.4 points), overlapping pooling (0.3–0.4 points), ten-crop testing and an ensemble (18.2% single net to 15.3% with seven nets and extra data).</li>
</ol>
<p><b>Why not earlier:</b> before ImageNet there was no labelled set large enough, and before CUDA-programmable GPUs no affordable way to do 4.7 × 10¹⁷ operations. The ingredients were mostly known; their combination at that scale was new.</p>
<p><b>Hindsight:</b> GPUs, ReLU, crops and flips and SGD with momentum lasted; LRN, the 11×11 stride-4 first layer, the 58 M-parameter dense head and the model split were gone within a few years.</p>`,
    must: ["Correct high-level architecture (5 conv + 3 dense, ≈ 60 M params)", "Data and GPU compute as the enablers", "ReLU and the regularizers (augmentation, dropout)"],
    nice: ["Quantitative result (15.3% against 26.2%)", "Grouped convolutions from the two-GPU split", "Which ingredients were minor (LRN, overlapping pooling)"],
    senior: ["Separates lasting insights from period details", "Parameters in the dense layers, compute in the convolutions"],
    flags: ["Claims AlexNet invented convolution, backpropagation or dropout", "Cannot name the regularization techniques"],
    follow: ["If you had to remove one ingredient, which would hurt most, and how would you check?", "Why is the first layer's stride of 4 a problem?", "How would you modernize AlexNet with today's tools?"] },
  { id: "evalgap", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A colleague's classifier reaches 92% accuracy when evaluated with the model in training mode, but 61% in eval mode. What could cause this, and how do you find out?",
    model: `<p>The model behaves differently in the two modes, so look at the layers whose behaviour depends on the mode: dropout and normalization.</p>
<ol>
<li><b>Dropout scaling:</b> a custom dropout that zeroes units during training but does not rescale (neither ÷ keep probability in training nor × keep probability at test) makes eval activations systematically larger. Check the implementation; compare mean activations per layer in both modes on the same batch.</li>
<li><b>BatchNorm running statistics:</b> running mean and variance that do not match the data: momentum too high for a short run, statistics frozen from another dataset, or very small batches. Training mode uses batch statistics, so it looks fine. Recompute the statistics on training data (forward passes in train mode without gradient updates) and evaluate again.</li>
<li><b>Dropout before BatchNorm:</b> dropout changes the variance of the activations between modes, so statistics collected in training do not match test-time activations; moving dropout after the last normalization often fixes it (lesson 4.1).</li>
<li><b>Preprocessing difference:</b> if the eval pipeline differs (centre crop against random crop, different normalization constants), the gap is not about the mode at all. Run the same images through both modes to separate the causes.</li>
</ol>
<p><b>Method:</b> fix one batch, run it in both modes, and compare per-layer activation statistics; the first layer where they diverge points to the cause. Note also that "92% in training mode" was measured with random dropout masks, so it is not a valid evaluation either.</p>`,
    must: ["Identifies mode-dependent layers (dropout, BatchNorm)", "Dropout scaling bug", "BatchNorm running statistics"],
    nice: ["Per-layer activation comparison on a fixed batch", "Preprocessing mismatch as an alternative"],
    senior: ["Dropout-before-BatchNorm variance shift", "Recalibrating BatchNorm statistics as a test"],
    flags: ["Suggests evaluating in training mode", "Blames overfitting without checking the mode difference"],
    follow: ["How would you recalibrate BatchNorm statistics?", "Why does dropout before BatchNorm cause a train/test mismatch?", "What if the gap appears only with batch size 1?"] },
  { id: "budget", code: "M", label: "Derivation", diff: 3,
    prompt: "Estimate how long AlexNet's training took on two GTX 580s, and how long it would take on one modern data-center GPU. What becomes the bottleneck?",
    model: `<p><b>Work:</b> 0.724 G multiply-adds = 1.45 GFLOPs per image forward; the backward pass costs about twice the forward, so ≈ 4.35 GFLOPs per training image. 1.2 M images × 90 epochs = 1.08 × 10⁸ images, so the total is</p>
\\[ 4.35 \\times 10^{9} \\times 1.08 \\times 10^{8} \\approx 4.7 \\times 10^{17}\\ \\text{FLOPs}. \\]
<p><b>2012:</b> a GTX 580 peaks at 1.58 TFLOPS in single precision (512 cores × 1,544 MHz × 2), so two give 3.16 TFLOPS. At 100% use that is 1.7 days; the reported 5–6 days means about 29–34% of peak, a realistic figure. At 30% the estimate is 5.7 days.</p>
<p><b>Today:</b> NVIDIA lists about 990 TFLOPS of dense BF16 for an H100 SXM (1,979 with sparsity). At 30–40% use, the arithmetic takes 20–26 minutes.</p>
<p><b>Bottleneck:</b> the input pipeline. 1.08 × 10⁸ images in about 25 minutes is 70,000–90,000 images per second to read, decode, crop and augment: dozens of CPU cores, GPU decoding (for example DALI), or pre-processed data in a fast format. Small convolutions with few channels also use a modern GPU poorly, so real utilization would be lower than for large models.</p>`,
    must: ["FLOPs per image ≈ 1.45 G forward, × 3 for training", "Total ≈ 5 × 10¹⁷ FLOPs", "Divides by realistic (not peak) throughput"],
    nice: ["Matches the reported 5–6 days", "Order-of-magnitude modern estimate"],
    senior: ["Identifies data loading and decoding as the new bottleneck", "Notes low utilization for small layers"],
    flags: ["Uses peak FLOPS without a utilization factor", "Forgets the backward pass", "Off by orders of magnitude"],
    follow: ["How would you check whether your training is data-loader bound?", "How does mixed precision change the estimate?", "How do you scale this to 8 GPUs, and what changes in the learning rate?"] },
  { id: "keep", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "If you designed an image classifier today, which of AlexNet's choices would you keep and which would you replace? Justify each.",
    model: `<p><b>Keep:</b></p>
<ul>
<li><b>ReLU-family activations</b> (ReLU, GELU, SiLU): non-saturating, cheap.</li>
<li><b>Data augmentation:</b> random resized crops and flips as a base, plus stronger policies (RandAugment, Mixup, CutMix) for large models (lesson 4.4).</li>
<li><b>SGD with momentum and weight decay</b>, still a strong baseline for CNNs; AdamW for transformers. Replace hand-tuned step decay with warmup and a cosine schedule (lesson 4.2).</li>
<li><b>Grouped convolutions</b>, now a deliberate design (ResNeXt; depthwise in MobileNet) rather than a memory workaround (lessons 3.6, 5.1).</li>
</ul>
<p><b>Replace:</b></p>
<ul>
<li><b>LRN → BatchNorm</b> (or LayerNorm, GroupNorm): normalization that makes deep networks trainable; LRN gave nothing in VGG's test (lessons 3.1, 3.4).</li>
<li><b>11×11 stride-4 first layer → small-kernel stem</b> (stacked 3×3, 7×7 with stride 2, or a patchify stem): less aliasing, fewer dead filters (lesson 2.5).</li>
<li><b>Large dense head → global average pooling + one linear layer</b>: removes about 54.5 M parameters (fc6 and fc7) and works at any input size (lessons 2.2, 3.2).</li>
<li><b>Dropout in the body → mostly gone</b>; kept in heads and transformers, alongside stochastic depth and label smoothing (lesson 4.1).</li>
<li><b>Depth with residual connections</b>: AlexNet's 8 weight layers against ResNet's 50–150 (lesson 3.5).</li>
<li><b>Model-split GPUs → data parallelism and mixed precision</b> (lesson 4.7).</li>
</ul>
<p>And the biggest change: start from a pretrained backbone rather than training from scratch, unless data is plentiful (lesson 4.5).</p>`,
    must: ["Keeps ReLU and augmentation with reasons", "Replaces LRN with BatchNorm-style normalization", "Replaces the dense head with global average pooling"],
    nice: ["Small-kernel stem instead of 11×11 stride 4", "Residual connections", "Modern schedules and AdamW"],
    senior: ["Grouped convolution as a deliberate efficiency tool", "Pretrained backbones as the default", "Says why each change helps, not just names it"],
    flags: ["Keeps LRN", "Lists changes without justification"],
    follow: ["What does BatchNorm fix that LRN did not?", "When would you still use dropout?", "Would you use a CNN or a vision transformer, and why?"] },
  { id: "ablate", code: "P", label: "Paper discussion", diff: 3,
    prompt: "The AlexNet paper reports that LRN lowered top-5 error by 1.2 points and overlapping pooling by 0.3. How much would you trust these numbers, and how would you test today which of AlexNet's ingredients mattered?",
    model: `<p><b>What the numbers are.</b> Each is the difference between two training runs on the ILSVRC validation set, one with and one without the ingredient, with everything else fixed. The paper gives no repeated runs and no error bars.</p>
<p><b>How big is the noise?</b> Two things add up. Sampling noise of the evaluation: at 18% top-5 error on 50,000 validation images, the standard error is \\(\\sqrt{0.18 \\cdot 0.82 / 50000} \\approx 0.17\\) points, and a paired comparison of two models on the same images is tighter still (lesson 2.3, M4). Run-to-run noise from the random seed is usually larger for a single training run; it has to be measured by repeating runs. So 1.2 points is very likely real for that setup; 0.3 is within what a seed change can produce.</p>
<p><b>Context-dependence.</b> An ablation answers "does this help <i>this</i> recipe?". LRN helped AlexNet; in VGG's test it did nothing (29.7% against 29.6% top-1, lesson 3.1), and once BatchNorm arrived it had no role. A small effect measured against one baseline does not transfer.</p>
<p><b>Today's protocol.</b> Fix a modern baseline; remove one ingredient at a time (and add one at a time to a stripped baseline, because effects interact); run 3–5 seeds each; report mean and spread; evaluate on a second test set (ImageNetV2, lesson 9.4) to check that the gain is not tuned to one validation set; and keep the training budget equal, since some ingredients (dropout) slow convergence and look bad in a short run.</p>
<p><b>What the evidence since says.</b> The large, robust ingredients were data, compute, ReLU-type activations and augmentation. LRN and overlapping pooling were small and recipe-specific.</p>`,
    must: ["Single runs, no error bars", "Distinguishes evaluation sampling noise from seed noise", "Effects depend on the baseline (LRN in VGG)"],
    nice: ["Computes a standard error for the validation set", "Remove-one and add-one ablations because effects interact"],
    senior: ["Several seeds and a second test set", "Equal training budget, since some ingredients slow convergence"],
    flags: ["Treats every reported decimal as reliable", "Ablates on the test set"],
    follow: ["How many seeds would you need to detect a 0.3-point effect?", "Why can removing two ingredients hurt more than the sum of removing each?", "Which of AlexNet's ingredients would you expect to matter for a vision transformer?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l04",
  setup() {
    Alex.init(); Lab.init(); Lrn.init(); Aug.init(); Drop.init();
    Course.onTheme(() => { Alex.render(); Lab.render(); Lrn.render(); Aug.render(); Drop.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
