/* Lesson 3.6 · ResNet descendants */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const comma = (n) => Math.round(n).toLocaleString("en-US");
const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));

/* CALC-START */
/* Layer-by-layer model of bottleneck ResNets / ResNeXts at 224×224 (torchvision conventions:
   BN = 2 parameters per channel, convolutions without bias, FC 2048 → 1000 with bias).
   variant: "v1" stride on the first 1×1, "B" stride on the 3×3 (torchvision v1.5),
   "C" = B + deep stem (three 3×3), "D" = C + 2×2 average pool before the shortcut's 1×1. */
function netCalc(o) {
  const blocks = o.blocks || [3, 4, 6, 3], C = o.C || 1, d = o.d || 64, v = o.variant || "B", B = o.batch || 32;
  const L = []; let P = 0;
  const conv = (cin, cout, k, hOut, g, hIn, tag) => {
    g = g || 1; hIn = hIn || hOut;
    const w = k * k * cin * cout / g, mac = w * hOut * hOut;
    P += w + 2 * cout;
    L.push({ tag: tag || "", w, mac, act: cout * hOut * hOut, inAct: cin * hIn * hIn, k, g, cin, cout, h: hOut });
  };
  if (v === "C" || v === "D") { conv(3, 32, 3, 112, 1, 224, "stem"); conv(32, 32, 3, 112, 1, 112, "stem"); conv(32, 64, 3, 112, 1, 112, "stem"); }
  else conv(3, 64, 7, 112, 1, 224, "stem");
  let h = 56, cin = 64;
  blocks.forEach((nb, si) => {
    const inner = C * d * 2 ** si, out = 256 * 2 ** si, g = C;
    for (let b = 0; b < nb; b++) {
      const s = (b === 0 && si > 0) ? 2 : 1, ho = h / s;
      if (v === "v1") { conv(cin, inner, 1, ho, 1, h, "a"); conv(inner, inner, 3, ho, g, ho, "b3"); }
      else { conv(cin, inner, 1, h, 1, h, "a"); conv(inner, inner, 3, ho, g, h, "b3"); }
      conv(inner, out, 1, ho, 1, ho, "c");
      if (b === 0) conv(cin, out, 1, ho, 1, (v === "D" && s === 2) ? ho : h, "proj");
      cin = out; h = ho;
    }
  });
  P += 2048 * 1000 + 1000;
  let M = 2048 * 1000, act = 0, bytes = 0, tRoof = 0;
  const PEAK = 15.7e12, BW = 900e9; // V100 SXM2, float32
  L.forEach(l => {
    M += l.mac; act += l.act;
    const by = 4 * (B * (l.inAct + l.act) + l.w);
    bytes += by;
    l.int = l.mac * B / by;
    tRoof += Math.max(2 * l.mac * B / PEAK, by / BW);
  });
  const s1 = L.find(l => l.tag === "b3");
  return { P, M, act, convs: L.length, intensity: (M - 2048000) * B / bytes, s1int: s1.int, tRoof, layers: L };
}
/* CALC-END */

/* ================= drop-path sampler ================= */
const Sd = (function () {
  let L = 54, sched = 0, gran = 0, resc = 0, pL = 0.5;
  let rows = [], hist = [], draws = 0, activeSum = 0, outSum = 0, outN = 0, seed = 12345;
  const rand = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const probs = () => { const p = []; for (let l = 1; l <= L; l++) p.push(sched === 0 ? 1 - l / L * (1 - pL) : pL); return p; };
  function clear() { rows = []; hist = new Array(L + 1).fill(0); draws = 0; activeSum = 0; outSum = 0; outN = 0; }
  function drawStep() {
    const p = probs(), n = gran === 0 ? 1 : 8;
    for (let s = 0; s < n; s++) {
      const row = p.map(q => rand() < q);
      const a = row.filter(Boolean).length;
      hist[a]++; draws++; activeSum += a;
      // rescaling check on the last block: input x = 2, branch F = 1
      const b = row[L - 1] ? 1 : 0, q = p[L - 1];
      outSum += resc === 0 ? 2 + b : 2 + b / q; outN++;
      rows.unshift(row);
    }
    rows = rows.slice(0, 8);
  }
  function render() {
    const svg = $("#svgDropPath"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), line = css("--line"), mut = css("--muted"), sunk = css("--sunk");
    const p = probs(), E = p.reduce((a, b) => a + b, 0);
    const x0 = 112, x1 = 668, cw = (x1 - x0) / L;
    const lab = (x, y, t, cls, anchor) => { const e = svgEl("text", { x, y, "text-anchor": anchor || "start" }, svg); if (cls) e.setAttribute("class", cls); e.textContent = t; return e; };
    // survival bars
    lab(4, 26, "p per block", "ks-t");
    p.forEach((q, i) => svgEl("rect", { x: x0 + i * cw + 0.5, y: 60 - 44 * q, width: Math.max(1, cw - 1), height: 44 * q, fill: acc, "fill-opacity": 0.55 }, svg));
    svgEl("line", { x1: x0, y1: 60, x2: x1, y2: 60, stroke: line }, svg);
    lab(x0 - 4, 20, "1", "", "end"); lab(x0 - 4, 62, "0", "", "end");
    // recent draws
    lab(4, 82, gran === 0 ? "last steps" : "last samples", "ks-t");
    for (let r = 0; r < 8; r++) {
      const y = 72 + r * 9, row = rows[r];
      for (let i = 0; i < L; i++) svgEl("rect", { x: x0 + i * cw + 0.5, y, width: Math.max(1, cw - 1), height: 7, fill: row ? (row[i] ? hot : sunk) : sunk, stroke: row ? "none" : line, "stroke-width": 0.4 }, svg);
    }
    lab(x0, 156, "block 1", ""); lab(x1, 156, `block ${L}`, "", "end");
    // histogram
    const hy0 = 172, hy1 = 236, mx = Math.max(1, ...hist);
    lab(4, 186, "active blocks", "ks-t");
    const hw = (x1 - x0) / (L + 1);
    hist.forEach((c, a) => { if (!c) return; const hh = (hy1 - hy0) * c / mx; svgEl("rect", { x: x0 + a * hw, y: hy1 - hh, width: Math.max(1, hw - 0.6), height: hh, fill: acc }, svg); });
    svgEl("line", { x1: x0, y1: hy1, x2: x1, y2: hy1, stroke: line }, svg);
    const ex = x0 + (E + 0.5) * hw;
    svgEl("line", { x1: ex, y1: hy0 - 4, x2: ex, y2: hy1, stroke: hot, "stroke-width": 1.6, "stroke-dasharray": "4 3" }, svg);
    lab(ex + 4, hy0 + 4, `expected ${E.toFixed(2)}`, "ks-t");
    lab(x0, 248, "0", ""); lab(x1, 248, String(L), "", "end");
    if (!draws) lab((x0 + x1) / 2, 210, "press “Draw” to sample training steps", "", "middle").setAttribute("fill", mut);
    const mean = draws ? activeSum / draws : NaN, q = p[L - 1];
    const testOut = resc === 0 ? 2 + q : 3;
    $("#sdRes").innerHTML = [
      ["Expected active blocks", E.toFixed(2) + ` of ${L}`, draws ? `measured ${mean.toFixed(2)} over ${draws.toLocaleString("en-US")} ${gran === 0 ? "steps" : "samples"}` : "Σ p_ℓ"],
      ["Compute saved in training", gran === 0 ? (100 * (1 - E / L)).toFixed(1) + "%" : "0%", gran === 0 ? "dropped blocks are skipped for the whole batch" : "branch runs for every sample, then is masked"],
      ["Last block's survival p", q.toFixed(3), sched === 0 ? "linear: 1 − (ℓ/L)(1 − p_L)" : "uniform: every block uses p_L"],
      ["Rescaling check (x = 2, F = 1)", outN ? `train mean ${(outSum / outN).toFixed(3)}` : "train mean —", `test output ${testOut.toFixed(3)} (${resc === 0 ? "x + p·F" : "x + F, branch was ÷ p in training"})`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() {
    clear();
    segInit("sdL", L, v => { L = v; clear(); render(); });
    segInit("sdS", sched, v => { sched = v; clear(); render(); });
    segInit("sdG", gran, v => { gran = v; clear(); render(); });
    segInit("sdR", resc, v => { resc = v; clear(); render(); });
    $("#sdP").addEventListener("input", () => { pL = +$("#sdP").value; $("#sdPo").textContent = pL.toFixed(2); clear(); render(); });
    $("#sdPo").textContent = pL.toFixed(2);
    $("#sdStep").addEventListener("click", () => { drawStep(); render(); });
    $("#sdMany").addEventListener("click", () => { for (let i = 0; i < 2000; i++) drawStep(); render(); });
    $("#sdClear").addEventListener("click", () => { clear(); render(); });
    render();
  }
  return { init, render };
})();

/* ================= ResNet-B/C/D: which positions the downsampling block reads ================= */
const Tw = (function () {
  const N = 8, V = ["v1", "B", "C", "D"], NAMES = ["ResNet-50 (v1)", "ResNet-50-B", "ResNet-50-C", "ResNet-50-D"];
  const PAPER = [[76.21, 92.97], [76.66, 93.28], [76.87, 93.48], [77.16, 93.52]];
  let vi = 0, sel = [1, 1];
  const costs = V.map(v => netCalc({ variant: v }));
  // weight of input (r, c) in output (i, j), for each path
  function wA(v, r, c, i, j) {
    if (v === "v1") { // 1×1 stride 2 then 3×3 stride 1 on the 4×4 grid
      if (r % 2 || c % 2) return 0;
      return (Math.abs(r / 2 - i) <= 1 && Math.abs(c / 2 - j) <= 1) ? 1 : 0;
    }
    return (Math.abs(r - 2 * i) <= 1 && Math.abs(c - 2 * j) <= 1) ? 1 : 0; // 1×1 stride 1 then 3×3 stride 2, pad 1
  }
  function wB(v, r, c, i, j) {
    if (v === "D") return (Math.floor(r / 2) === i && Math.floor(c / 2) === j) ? 0.25 : 0; // 2×2 avg pool then 1×1
    return (r === 2 * i && c === 2 * j) ? 1 : 0; // 1×1 stride 2
  }
  function build() {
    const g = $("#twIn"); g.innerHTML = "";
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tw-cell"; b.dataset.r = r; b.dataset.c = c;
      b.setAttribute("aria-label", `Put the feature at row ${r + 1}, column ${c + 1}`);
      b.addEventListener("click", () => { sel = [r, c]; render(); });
      g.appendChild(b);
    }
  }
  function outGrid(id, fn, v) {
    const g = $("#" + id); g.innerHTML = "";
    let hit = 0;
    for (let i = 0; i < N / 2; i++) for (let j = 0; j < N / 2; j++) {
      const w = fn(v, sel[0], sel[1], i, j), d = document.createElement("div");
      d.className = "tw-out" + (w ? " on" : "");
      d.textContent = w ? (w === 1 ? "1" : "¼") : "";
      if (w) hit++;
      g.appendChild(d);
    }
    g.setAttribute("aria-label", `${hit} of 16 outputs respond to the feature`);
    return hit;
  }
  function render() {
    const v = V[vi];
    const covA = [], covB = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      let a = 0, b = 0;
      for (let i = 0; i < N / 2; i++) for (let j = 0; j < N / 2; j++) { a += wA(v, r, c, i, j); b += wB(v, r, c, i, j); }
      covA.push(a > 0); covB.push(b > 0);
    }
    [...$("#twIn").children].forEach((b, k) => {
      const r = +b.dataset.r, c = +b.dataset.c;
      b.className = "tw-cell" + (covA[k] ? " a" : "") + (covB[k] ? " b" : "") + (r === sel[0] && c === sel[1] ? " sel" : "");
      b.setAttribute("aria-pressed", String(r === sel[0] && c === sel[1]));
      b.textContent = r === sel[0] && c === sel[1] ? "★" : "";
    });
    const hA = outGrid("twA", wA, v), hB = outGrid("twB", wB, v);
    const nA = covA.filter(Boolean).length, nB = covB.filter(Boolean).length;
    const co = costs[vi], base = costs[0];
    $("#twStem").innerHTML = (v === "C" || v === "D")
      ? "<b>Stem:</b> 3×3 conv, 32 ch, stride 2 → 3×3, 32 → 3×3, 64 · 28,512 weights · 358 M multiply-adds · receptive field 11"
      : "<b>Stem:</b> 7×7 conv, 64 ch, stride 2 · 9,408 weights · 118 M multiply-adds · receptive field 7";
    $("#twRes").innerHTML = [
      ["Main path reads", `${nA} of 64 positions`, v === "v1" ? "its 1×1 has stride 2: odd rows and columns are never read" : "stride moved to the 3×3, whose windows cover every position"],
      ["Shortcut reads", `${nB} of 64 positions`, v === "D" ? "2×2 average pool first, then a stride-1 1×1" : "1×1 with stride 2 skips three positions in four"],
      ["The ★ feature reaches", `${hA} main, ${hB} shortcut`, "of 16 outputs each (click a cell or use Tab and Enter to move it)"],
      [NAMES[vi], `${(co.M / 1e9).toFixed(2)} G MACs`, `${(co.P / 1e6).toFixed(2)} M parameters · +${(100 * (co.M / base.M - 1)).toFixed(1)}% compute vs v1`],
      ["Paper, table 5", `${PAPER[vi][0].toFixed(2)}% top-1`, `${PAPER[vi][1].toFixed(2)}% top-5 · same training recipe for all four`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() { build(); segInit("twV", vi, x => { vi = x; render(); }); render(); }
  return { init, render };
})();

/* ================= compute budget: depth, width or cardinality ================= */
const Bg = (function () {
  const BASE = [3, 4, 23, 3];
  const baseM = netCalc({ blocks: BASE }).M;
  const cache = {};
  function configs(m) {
    if (cache[m]) return cache[m];
    const T = m * baseM;
    let bd = null; for (let r = 0.5; r <= 4; r += 0.005) { const bl = BASE.map(x => Math.max(1, Math.round(x * r))); const e = Math.abs(netCalc({ blocks: bl }).M - T); if (!bd || e < bd.e) bd = { e, bl }; }
    let bw = null; for (let d = 64; d <= 200; d++) { const e = Math.abs(netCalc({ blocks: BASE, d }).M - T); if (!bw || e < bw.e) bw = { e, d }; }
    let bc = null; for (let C = 8; C <= 160; C += 8) { const e = Math.abs(netCalc({ blocks: BASE, C, d: 4 }).M - T); if (!bc || e < bc.e) bc = { e, C }; }
    const depthL = (bl) => 3 * bl.reduce((a, b) => a + b, 0) + 2;
    return (cache[m] = [
      { k: "deep", name: `Deeper<br>ResNet-${depthL(bd.bl)}`, sub: `blocks ${bd.bl.join("-")}`, o: { blocks: bd.bl } },
      { k: "wide", name: `Wider<br>ResNet-101 1×${bw.d}d`, sub: bw.d === 64 ? "= ResNet-101" : `bottleneck ${bw.d}`, o: { blocks: BASE, d: bw.d } },
      { k: "card", name: `More paths<br>ResNeXt-101 ${bc.C}×4d`, sub: `${bc.C} groups of 4`, o: { blocks: BASE, C: bc.C, d: 4 } }
    ]);
  }
  const PAPER = { 1: { deep: ["ResNet-101 1×64d", 22.0], wide: ["ResNet-101 1×64d", 22.0], card: ["ResNeXt-101 32×4d", 21.2] },
                  2: { deep: ["ResNet-200", 21.7], wide: ["ResNet-101 1×100d", 21.3], card: ["ResNeXt-101 64×4d", 20.4] } };
  let m = 2;
  function render() {
    $("#bgMo").textContent = m.toFixed(2) + "×";
    const cs = configs(m).map(c => ({ ...c, r: netCalc({ ...c.o, batch: 32 }) }));
    const rows = [
      ["Multiply-adds", "per 224×224 image", c => (c.r.M / 1e9).toFixed(1) + " G", c => `${(c.r.M / baseM).toFixed(2)}×`],
      ["Parameters", "weights to store and load", c => (c.r.P / 1e6).toFixed(1) + " M", () => ""],
      ["Activations", "conv outputs per image", c => (c.r.act / 1e6).toFixed(1) + " M", c => `${(c.r.act * 4 / 1e6).toFixed(0)} MB`],
      ["Layers in sequence", "each waits for the last", c => String(c.r.convs), () => ""],
      ["Stage-1 3×3 intensity", "MACs per byte; V100 ridge ≈ 8.7", c => c.r.s1int.toFixed(1), c => c.r.s1int < 8.7 ? "memory-bound" : ""],
      ["Network intensity", "MACs per byte, batch 32", c => c.r.intensity.toFixed(1), () => ""]
    ];
    const num = (t) => +t.replace(/[^\d.]/g, "");
    const best = (i) => { const vals = cs.map(c => num(rows[i][2](c))); return i >= 4 ? Math.max(...vals) : Math.min(...vals); };
    let h = `<thead><tr><th></th>${cs.map(c => `<th class="num">${c.name}<div class="muted small">${c.sub}</div></th>`).join("")}</tr></thead><tbody>`;
    rows.forEach((r, i) => {
      const b = i === 0 ? null : best(i);
      h += `<tr><td>${r[0]}<div class="muted small">${r[1]}</div></td>${cs.map(c => { const v = r[2](c), sub = r[3](c); const on = b !== null && num(v) === b; return `<td class="num${on ? " bg-best" : ""}">${v}${sub ? `<div class="muted small">${sub}</div>` : ""}</td>`; }).join("")}</tr>`;
    });
    const P = PAPER[m];
    h += `<tr><td>Measured top-1 error<div class="muted small">ResNeXt paper, tables 3–4</div></td>${cs.map(c => P ? `<td class="num${P[c.k][1] === Math.min(P.deep[1], P.wide[1], P.card[1]) ? " bg-best" : ""}">${P[c.k][1].toFixed(1)}%<div class="muted small">${P[c.k][0]}</div></td>` : `<td class="num muted">—<div class="small">only at 1× and 2×</div></td>`).join("")}</tr></tbody>`;
    $("#bgTable").innerHTML = h;
  }
  function init() { $("#bgM").addEventListener("input", () => { m = +$("#bgM").value; render(); }); m = +$("#bgM").value; render(); }
  return { init, render };
})();

/* ================= dense block ================= */
const Dn = (function () {
  let k = 32;
  function render() {
    const L = +$("#dnL").value, k0 = +$("#dnC0").value, H = +$("#dnH").value, bott = $("#dnB").checked;
    $("#dnLOut").textContent = L; $("#dnC0Out").textContent = k0; $("#dnHOut").textContent = H;
    const svg = $("#svgDn"); svg.innerHTML = "";
    const maxIn = k0 + (L - 1) * k, x0 = 70, W = 590, top = 14, rh = Math.min(16, 240 / L), gap = rh > 6 ? 2 : 1;
    const sc = W / (k0 + L * k);
    let P = 0, M = 0, naive = 0;
    for (let l = 1; l <= L; l++) {
      const cin = k0 + (l - 1) * k, y = top + (l - 1) * rh;
      svgEl("rect", { x: x0, y, width: k0 * sc, height: rh - gap, fill: css("--muted"), "fill-opacity": 0.5 }, svg);
      for (let j = 1; j < l; j++) svgEl("rect", { x: x0 + (k0 + (j - 1) * k) * sc, y, width: Math.max(0.8, k * sc - 0.5), height: rh - gap, fill: `hsl(${(j * 47) % 360} 65% 55%)` }, svg);
      svgEl("rect", { x: x0 + cin * sc + 3, y, width: Math.max(1, k * sc - 0.5), height: rh - gap, fill: "none", stroke: css("--ink"), "stroke-width": 0.8, "stroke-dasharray": "2 2" }, svg);
      if (rh >= 9 && (L <= 16 || l % 4 === 1 || l === L)) { const t = svgEl("text", { x: x0 - 6, y: y + rh - gap - 2, "text-anchor": "end" }, svg); t.textContent = `layer ${l}`; }
      if (bott) { P += 2 * cin + cin * 4 * k + 8 * k + 9 * 4 * k * k; M += H * H * (cin * 4 * k + 9 * 4 * k * k); }
      else { P += 2 * cin + 9 * cin * k; M += H * H * 9 * cin * k; }
      naive += cin;
    }
    const yb = top + L * rh + 14;
    svg.setAttribute("viewBox", `0 0 680 ${Math.ceil(yb + 10)}`);
    const lt = svgEl("text", { x: x0, y: yb, class: "ks-t" }, svg); lt.textContent = `gray: block input · colors: earlier layers (${k} each) · dashed: new output`;
    const out = k0 + L * k;
    $("#dnRes").innerHTML = [
      ["Block output", `${out} channels`, `${k0} + ${L} × ${k} · after transition (θ = 0.5): ${Math.floor(out / 2)}`],
      ["Block parameters", big(P), `${bott ? "with" : "without"} bottleneck · widest input ${maxIn}`],
      ["Multiply-adds", big(M), `at ${H}×${H}`],
      ["Concat memory, naive", (naive * H * H * 4 / 1e6).toFixed(1) + " MB", `vs ${(out * H * H * 4 / 1e6).toFixed(1)} MB with a shared buffer (${(naive / out).toFixed(1)}×)`]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
  }
  function init() {
    segInit("dnK", k, v => { k = v; render(); });
    ["dnL", "dnC0", "dnH"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#dnB").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= ResNeXt cardinality ================= */
const Rx = (function () {
  const CS = [1, 2, 4, 8, 16, 32, 64, 128], BUD = 512 * 64 + 9 * 64 * 64;
  const PAPER = [[1, 64, 23.9, 22.0], [2, 40, 23.0, 21.7], [4, 24, 22.6, 21.4], [8, 14, 22.3, 21.3], [32, 4, 22.2, 21.2]];
  const matchD = (C) => Math.max(1, Math.round((-512 * C + Math.sqrt((512 * C) ** 2 + 4 * 9 * C * BUD)) / (18 * C)));
  function render() {
    const C = CS[+$("#rxC").value], match = $("#rxMatch").checked;
    const dEl = $("#rxD");
    if (match) { dEl.value = matchD(C); dEl.disabled = true; } else dEl.disabled = false;
    const d = +dEl.value;
    $("#rxCOut").textContent = C; $("#rxDOut").textContent = d;
    const Wt = C * (512 * d + 9 * d * d), Mac = Wt * 56 * 56, width = C * d;
    const svg = $("#svgRx"); svg.innerHTML = "";
    const acc = css("--accent"), hot = css("--hot"), sunk = css("--sunk"), line = css("--line");
    const box = (x, y, w, h, t1, t2, col) => { svgEl("rect", { x, y, width: w, height: h, rx: 6, fill: sunk, stroke: col, "stroke-width": 1.4 }, svg); const a = svgEl("text", { x: x + w / 2, y: y + 17, "text-anchor": "middle", class: "ks-t" }, svg); a.textContent = t1; if (t2) { const b = svgEl("text", { x: x + w / 2, y: y + 32, "text-anchor": "middle" }, svg); b.textContent = t2; } };
    box(20, 90, 120, 40, "input", "256 ch", line);
    box(165, 90, 120, 40, "1×1 conv", `256 → ${width}`, hot);
    // grouped 3x3
    const gx = 310, gw = 190, gy = 40, gh = 140;
    svgEl("rect", { x: gx, y: gy, width: gw, height: gh, rx: 8, fill: "none", stroke: acc, "stroke-width": 1.4 }, svg);
    const gt = svgEl("text", { x: gx + gw / 2, y: gy - 8, "text-anchor": "middle", class: "ks-t" }, svg); gt.textContent = `3×3 grouped conv, ${C} group${C > 1 ? "s" : ""} × ${d} ch`;
    const show = Math.min(C, 32), cols = show <= 8 ? show : 8, rows = Math.ceil(show / cols), cw = (gw - 20) / cols, ch = (gh - 20) / rows;
    for (let i = 0; i < show; i++) { const r = Math.floor(i / cols), c = i % cols; svgEl("rect", { x: gx + 10 + c * cw + 1, y: gy + 10 + r * ch + 1, width: cw - 3, height: ch - 3, rx: 2, fill: acc, "fill-opacity": 0.25 + 0.5 * Math.min(1, d / 64) }, svg); }
    if (C > 32) { const t = svgEl("text", { x: gx + gw / 2, y: gy + gh + 14, "text-anchor": "middle" }, svg); t.textContent = `(first 32 of ${C} groups shown)`; }
    box(525, 90, 135, 40, "1×1 conv", `${width} → 256`, hot);
    [[140, 165], [285, gx], [gx + gw, 525]].forEach(([a, b]) => svgEl("line", { x1: a, y1: 110, x2: b, y2: 110, stroke: line, "stroke-width": 1.4 }, svg));
    svgEl("path", { d: "M 80 130 C 80 222, 592 222, 592 132", fill: "none", stroke: css("--hot"), "stroke-width": 1.6, "stroke-dasharray": "5 3" }, svg);
    const s2 = svgEl("text", { x: 600, y: 160, "text-anchor": "start" }, svg); s2.textContent = "+ shortcut";
    $("#rxRes").innerHTML = [
      [`ResNeXt block (${C}×${d}d)`, comma(Wt) + " weights", `${(100 * Wt / BUD).toFixed(0)}% of the ResNet bottleneck (69,632)`],
      ["Middle width C·d", String(width), "channels in the grouped 3×3 (ResNet: 64)"],
      ["Multiply-adds at 56×56", big(Mac), "per block, per image"],
      ["3×3 share of weights", (100 * 9 * C * d * d / Wt).toFixed(0) + "%", "grouping keeps the 3×3 cheap as width grows"]
    ].map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
    // accuracy chart
    const a = $("#svgRxAcc"); a.innerHTML = "";
    const x0 = 60, x1 = 664, y0 = 14, y1 = 130, lo = 20.5, hi = 25.2, bw = (x1 - x0) / PAPER.length;
    const Y = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    [21, 22, 23, 24].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: line, "stroke-width": 0.6 }, a); const t = svgEl("text", { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, a); t.textContent = v + "%"; });
    PAPER.forEach(([pc, pd, e50, e101], i) => {
      const x = x0 + i * bw + bw * 0.2, w = bw * 0.28, cur = pc === C && (!match || pd === d || match);
      [[e50, acc, 0], [e101, hot, 1]].forEach(([e, col, j]) => {
        svgEl("rect", { x: x + j * (w + 4), y: Y(e), width: w, height: y1 - Y(e), rx: 2, fill: col, "fill-opacity": cur ? 1 : 0.45 }, a);
        const t = svgEl("text", { x: x + j * (w + 4) + w / 2, y: Y(e) - 4, "text-anchor": "middle", class: cur ? "ks-t" : "" }, a); t.textContent = e.toFixed(1);
      });
      const lb = svgEl("text", { x: x + w + 2, y: y1 + 15, "text-anchor": "middle", class: cur ? "ks-t" : "" }, a); lb.textContent = `${pc}×${pd}d`;
    });
    [["ResNeXt-50", acc], ["ResNeXt-101", hot]].forEach(([lab, c], j) => { svgEl("rect", { x: x0 + 360 + j * 130, y: y0 - 2, width: 12, height: 12, fill: c }, a); const t = svgEl("text", { x: x0 + 378 + j * 130, y: y0 + 8 }, a); t.textContent = lab; });
    const yl = svgEl("text", { x: x0, y: y0 + 8 }, a); yl.textContent = "top-1 error (paper, table 3)";
  }
  function init() {
    ["rxC", "rxD"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#rxMatch").addEventListener("change", render);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Wide ResNet", "WRN-d-k: stage widths 16k, 32k, 64k; d = 6N + 4. Cost ∝ k², activations ∝ k. WRN-28-10: 36.5 M params, 4.00% CIFAR-10 vs 4.92% for ResNet-1001. Dropout between the block's convs, never on the shortcut."],
  ["Why wide is fast", "Fewer sequential layers and larger kernels with higher arithmetic intensity. WRN-40-4 ≈ ResNet-1001's FLOPs (1.30 vs 1.49 G) and accuracy, 8× faster per mini-batch."],
  ["Stochastic depth", "Keep block ℓ with p_ℓ = 1 − (ℓ/L)(1 − p_L), p_L = 0.5; skip the branch otherwise. E[active] = (3L − 1)/4. Test: x + p_ℓ·F(x), or ÷ p_ℓ in training (inverted). ~25% faster training (per-batch skipping)."],
  ["Drop path today", "timm DropPath = stochastic depth with a mask per sample: branch computed, then masked, so no speed-up. Rate grows with model size (ConvNeXt-T/S/B/L: 0.1/0.4/0.5/0.5 on ImageNet-1K), shrinks with data (0.0–0.2 on ImageNet-22K)."],
  ["ResNeXt block", "Sum of C identical paths (1×1 to d, 3×3, 1×1 back) = wide 1×1 + 3×3 grouped conv (C groups) + 1×1. Only non-trivial for blocks of depth ≥ 3."],
  ["ResNeXt-50 32×4d", "25.0 M params, 4.2 G FLOPs, like ResNet-50. Top-1 error 23.9% → 22.2% as C goes 1 → 32 at matched cost; lower training error too. At 2× ResNet-101: 64×4d 20.4% vs ResNet-200 21.7%, wider 21.3%."],
  ["Grouped conv cost", "Weights and MACs = k²·C_in·C_out / g. g = C_in is depthwise. MACs per output value = k²·C_in/g: 36 for groups of 4 vs 576 for dense 64 ch → memory-bound, slower than FLOPs suggest (0.95 vs 0.70 s/batch)."],
  ["DenseNet connectivity", "x_ℓ = H_ℓ([x₀, …, x_{ℓ−1}]): concatenate, don't add. Layer ℓ reads k₀ + (ℓ − 1)k channels; block outputs k₀ + Lk; L(L+1)/2 connections."],
  ["DenseNet-BC and DenseNet-121", "Bottleneck BN-ReLU-1×1 (4k) → BN-ReLU-3×3 (k); transition BN-1×1 (θ = 0.5)-2×2 avg pool. DenseNet-121: blocks 6/12/24/16, k = 32, 8.0 M params, 2.8 G MACs, 74.4% top-1 (torchvision)."],
  ["DenseNet memory", "Naive: every concatenated input stored → quadratic in block depth (block 3 of DenseNet-121: 14,976 vs 1,024 channels' worth). Fix: shared buffer + recompute BN/ReLU (Pleiss 2017), or checkpointing."],
  ["ResNet-B / C / D", "B: stride on the 3×3, not the first 1×1 (= torchvision v1.5). C: three 3×3 convs replace the 7×7 stem. D: 2×2 avg pool before the shortcut's 1×1. Top-1 76.21 → 76.66 → 76.87 → 77.16, compute 3.86 → 4.33 G."],
  ["ResNet-RS", "ResNet-200: 79.0% → 82.2% from training and regularization alone, 83.4% with SE + ResNet-D. Scale depth when training is long enough to overfit, width for short training; raise resolution slowly. FLOPs and params do not predict latency or memory."]
];

/* ================= questions ================= */
const QS = [
  { id: "chans", type: "numeric", diff: 1,
    stem: "<p>A dense block has 256 input channels, growth rate 32 and 24 layers. How many channels does it output?</p>",
    answer: 1024, tol: 0, unit: "channels",
    mistakes: { 768: "Add the block input: 256 + 24 · 32.", 32: "That is what each layer adds. The block outputs the concatenation of everything.", 512: "After the next transition with θ = 0.5 it becomes 512; the block itself outputs 1,024." },
    explain: "<p>256 + 24 · 32 = 1,024. This is DenseNet-121's third block; the transition after it halves the channels to 512.</p>" },
  { id: "inl", type: "numeric", diff: 1,
    stem: "<p>In the same block (k₀ = 256, k = 32), how many input channels does layer 10 receive?</p>",
    answer: 544, tol: 0, unit: "channels",
    mistakes: { 576: "Layer ℓ receives the outputs of ℓ − 1 earlier layers: 256 + 9 · 32.", 320: "It receives all earlier layers, not just the previous one.", 288: "Layer 10 reads the block input too, not only the 9 earlier layers' outputs." },
    explain: "<p>k₀ + (ℓ − 1)k = 256 + 9 · 32 = 544.</p>" },
  { id: "concat", type: "single", diff: 1,
    stem: "<p>What is the key difference between how ResNet and DenseNet combine earlier features?</p>",
    options: [
      ["ResNet concatenates, DenseNet adds.", "The reverse."],
      ["ResNet adds the block's output to its input in the same channels; DenseNet concatenates all earlier feature maps, so they are passed on unchanged and the width grows.", "Correct."],
      ["DenseNet has no skip connections.", "It has a direct connection from every layer to every later layer in a block."],
      ["They are equivalent.", "Addition mixes features into shared channels; concatenation preserves them."]
    ], correct: [1],
    explain: "<p>Concatenation allows feature reuse and narrow layers, at the price of activation memory.</p>" },
  { id: "group", type: "numeric", diff: 1,
    stem: "<p>A 3×3 convolution maps 128 to 128 channels with 32 groups (no bias). How many weights does it have?</p>",
    answer: 4608, tol: 0, unit: "weights",
    mistakes: { 147456: "That is the ungrouped convolution. Divide by the number of groups.", 144: "That is one group (9 · 4 · 4). There are 32 groups.", 36864: "That divides by 4 instead of 32." },
    explain: "<p>9 · 128 · 128 / 32 = 4,608: each of the 32 groups is a 3×3 convolution from 4 to 4 channels, 144 weights.</p>" },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order of their first arXiv version, earliest first.</p>",
    items: ["ResNet", "Stochastic depth", "Wide Residual Networks", "DenseNet", "ResNeXt", "Bag of tricks (ResNet-B/C/D)", "ResNet-RS"],
    start: [4, 6, 2, 0, 5, 3, 1],
    explain: "<p>Dec 2015 → Mar 2016 → May 2016 → Aug 2016 → Nov 2016 → Dec 2018 → Mar 2021. Four of the five ResNet descendants appeared in 2016, the year after ResNet.</p>" },
  { id: "sd", type: "numeric", diff: 2,
    stem: "<p>Stochastic depth with 54 residual blocks and survival probability decaying linearly from 1 to p<sub>L</sub> = 0.5 (p<sub>ℓ</sub> = 1 − (ℓ/L)·0.5 for ℓ = 1…54). What is the expected number of active blocks per training step? Two decimals.</p>",
    answer: 40.25, tol: 0.01, unit: "blocks",
    mistakes: { 40.5: "That is exactly 3L/4. The exact sum is L − 0.5·(L + 1)/2 = 54 − 13.75.", 27: "That is p = 0.5 for every block (the uniform rule). Early blocks survive almost always.", 54: "That is the full depth used at test time." },
    explain: "<p>Σ p<sub>ℓ</sub> = 54 − 0.5 · (1 + 2 + … + 54)/54 = 54 − 0.5 · 55/2 = 40.25, about three quarters of the depth, so training is about 25% cheaper when dropped blocks are skipped.</p>" },
  { id: "equiv", type: "single", diff: 2,
    stem: "<p>How is a ResNeXt block with cardinality 32 and width 4 implemented efficiently?</p>",
    options: [
      ["As 32 separate small networks run in a loop", "Equivalent, but slow; the paper uses the grouped form (c)."],
      ["As a 1×1 conv to 128 channels, a 3×3 grouped conv with 32 groups, and a 1×1 conv back to 256 channels", "Correct."],
      ["As a depthwise convolution", "Depthwise means groups = channels (128 here); ResNeXt uses 32 groups of 4."],
      ["As an Inception module", "Inception's branches differ and are hand-designed; ResNeXt's are identical."]
    ], correct: [1],
    explain: "<p>The first 1×1 layers share their input, so they merge into one; the 3×3 layers each read their own path, so they form a grouped convolution; summing the last 1×1 layers equals one 1×1 on the concatenation.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p>This is meant to be the residual branch of a ResNeXt-50 (32×4d) block in the first stage. What is wrong?</p><pre><code>branch = nn.Sequential(\n    nn.Conv2d(256, 128, 1, bias=False), nn.BatchNorm2d(128), nn.ReLU(),\n    nn.Conv2d(128, 128, 3, padding=1, bias=False),\n    nn.BatchNorm2d(128), nn.ReLU(),\n    nn.Conv2d(128, 256, 1, bias=False), nn.BatchNorm2d(256))</code></pre>",
    options: [
      ["The first 1×1 should output 64 channels.", "That is ResNet-50. ResNeXt-50 32×4d widens the middle to 32 · 4 = 128."],
      ["The 3×3 convolution is missing groups=32; as written it is a dense 3×3 with 32 times the intended weights (147,456 instead of 4,608).", "Correct. The branch would have 212,992 weights, about 3 times ResNet-50's bottleneck (69,632)."],
      ["The last BatchNorm should be removed.", "It is standard, and it is the one often initialized with γ = 0 (lesson 3.5)."],
      ["Padding should be 0.", "Padding 1 keeps the 56×56 size, which the shortcut addition needs."]
    ], correct: [1],
    explain: "<p>Fix: <code>nn.Conv2d(128, 128, 3, padding=1, groups=32, bias=False)</code>. The branch then has 32,768 + 4,608 + 32,768 = 70,144 weights, close to ResNet's 69,632. The shortcut addition is applied outside this Sequential.</p>" },
  { id: "dpspeed", type: "single", diff: 2,
    stem: "<p>A colleague adds <code>drop_path_rate=0.3</code> (timm's DropPath with the usual linear schedule) to a 24-block model and expects training to get faster, as in the stochastic depth paper. What happens to the time per step?</p>",
    options: [
      ["It falls by about 15%, the average drop rate.", "That would need skipping. timm's DropPath computes the branch for every sample, then multiplies it by a per-sample 0 or 1/p mask."],
      ["It stays about the same: the branch is still computed for the whole batch and masked afterwards, so the change regularizes but does not save compute.", "Correct."],
      ["It falls by 30%, the drop rate.", "Even with per-batch skipping, the saving would be the average drop rate over blocks, about 15% for a linear schedule up to 0.3."],
      ["It doubles, because both the kept and dropped versions are computed.", "Only one branch output is computed and then scaled."]
    ], correct: [1],
    explain: "<p>The original paper drew one decision per block for each mini-batch and skipped dropped blocks entirely, saving about 25% at p<sub>L</sub> = 0.5. Modern drop path draws one value per sample: less noisy, every block is updated every step, but no compute is saved.</p>" },
  { id: "mem", type: "single", diff: 2,
    stem: "<p>DenseNet-121 has under a third of ResNet-50's parameters and fewer FLOPs, yet a naive implementation runs out of GPU memory at a smaller batch size. Why?</p>",
    options: [
      ["Its weights are stored in float64.", "No; weights are a small part of training memory either way."],
      ["Each layer allocates a new concatenated input tensor (plus its BN and ReLU outputs), so stored activations grow quadratically with block depth, even though the weights are few.", "Correct. Shared buffers with recomputation fix it."],
      ["A growth rate of 32 is too large for GPUs.", "Not the cause: each layer only adds 32 channels."],
      ["DenseNet uses larger kernels.", "It uses 1×1 and 3×3 kernels, like ResNet."]
    ], correct: [1],
    explain: "<p>Training memory is dominated by activations kept for the backward pass. In DenseNet-121's third block the stored concatenated inputs total about 15 times the block's output width.</p>" },
  { id: "wrnfast", type: "single", diff: 3,
    stem: "<p>WRN-40-4 needs about the same multiply-adds as ResNet-1001 per CIFAR image (1.30 G against 1.49 G) and reaches similar accuracy, but the WRN paper measured it about 8 times faster per mini-batch. What is the main reason?</p>",
    options: [
      ["It has fewer parameters.", "It has 8.9 M against 10.2 M, about the same. Parameters do not set the speed."],
      ["It runs 40 layers instead of 1,001. Each layer has to wait for the previous one, and its wider layers do more arithmetic per byte moved and per kernel launched, so the GPU is kept busy.", "Correct."],
      ["Wide networks need fewer training epochs.", "The comparison is time per mini-batch, not total training time."],
      ["It uses dropout, which skips computation.", "Dropout zeroes activations but does not skip the convolution's arithmetic."]
    ], correct: [1],
    explain: "<p>Total FLOPs only say how much arithmetic there is, not how efficiently it runs. Many small sequential layers pay launch and synchronization costs and cannot fill the GPU; fewer wide layers can.</p>" },
  { id: "rxint", type: "numeric", diff: 3,
    stem: "<p>Each output value of a 3×3 convolution is computed from 9 × (input channels per group) inputs. Compare ResNet-50's dense 3×3 in stage 1 (64 channels, 1 group) with ResNeXt-50's (128 channels, 32 groups). How many times more multiply-adds per output value does the dense layer do?</p>",
    answer: 16, tol: 0, unit: "×",
    mistakes: { 32: "That divides by the groups only. ResNeXt's layer is also twice as wide, so each group has 4 channels: 9·64 = 576 against 9·4 = 36.", 8: "Check: 576 / 36 = 16.", 2: "That is the ratio of the layers' widths (128 / 64), not of the work per output value." },
    explain: "<p>9 · 64 = 576 against 9 · 4 = 36: 16 times. The bytes read and written per output value are about the same, so the grouped layer has about one sixteenth of the arithmetic intensity, which is why it is memory-bound and slower than its FLOPs suggest.</p>" },
  { id: "tweak", type: "multi", diff: 3,
    stem: "<p>Which statements about the ResNet-B, C and D tweaks are true? Select all that apply.</p>",
    options: [
      ["In the original downsampling block, both the main path's first 1×1 and the shortcut's 1×1 have stride 2, so each reads only one input position in four.", "True: a 1×1 kernel with stride 2 only ever looks at the even rows and columns."],
      ["ResNet-B moves the main path's stride to the 3×3, which is what torchvision's ResNet-50 (v1.5) does.", "True."],
      ["ResNet-D adds parameters to the shortcut.", "False: the 2×2 average pool has no parameters, and the 1×1 keeps its shape. Only its stride changes, from 2 to 1."],
      ["ResNet-C replaces the 7×7 stem with three 3×3 convolutions, which costs more compute because they run at 112×112.", "True: about 0.24 G more multiply-adds (4.09 → 4.33 G)."],
      ["Together the three tweaks improved ResNet-50 by about 4 points of top-1.", "False: the tweaks gave 76.21% → 77.16%, about 1 point. The other 2 points of the 4 came from training refinements (cosine schedule, label smoothing, distillation, mixup)."]
    ], correct: [0, 1, 3],
    explain: "<p>The architecture tweaks are small and cheap; most of Bag of tricks' gain came from training. That is the theme ResNet-RS later measured more systematically.</p>" },
  { id: "rsnum", type: "numeric", diff: 3,
    stem: "<p>In ResNet-RS's additive study, ResNet-200 goes from 79.0% to 83.4% top-1. The last two steps are architecture changes (squeeze-and-excitation, then ResNet-D), reaching 82.9% and 83.4%. How many points came from training and regularization changes alone? One decimal.</p>",
    answer: 3.2, tol: 0.05, unit: "points",
    mistakes: { 4.4: "That is the total. Stop before the architecture changes: 82.2% − 79.0%.", 1.2: "That is the architecture's share (83.4 − 82.2).", 3.9: "SE is an architecture change; the training part ends at 82.2%." },
    explain: "<p>82.2 − 79.0 = 3.2 points from training methods (cosine schedule, EMA, label smoothing, stochastic depth, RandAugment, dropout on the classifier, lower weight decay), against 1.2 from architecture. Compare architectures only under the same recipe.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "dvr", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare ResNet, ResNeXt and DenseNet: how each combines features, their parameter, memory and speed costs, and when you would pick each.",
    model: `<p><b>Combination.</b> ResNet: \\(y = x + F(x)\\), addition into the same channels; width stays constant within a stage. ResNeXt: the same addition, but \\(F\\) is \\(C\\) parallel thin paths, implemented as a grouped 3×3. DenseNet: \\(x_\\ell = H_\\ell([x_0,\\dots,x_{\\ell-1}])\\), concatenation; each layer adds only \\(k\\) channels and sees all earlier features unchanged.</p>
<ul>
<li><b>Parameters:</b> DenseNet-121 has 8.0 M against ResNet-50's 25.6 M and ResNeXt-50's 25.0 M. DenseNet-201 (20 M) matched a ResNet-101 (44.5 M).</li>
<li><b>Accuracy at equal cost:</b> ResNeXt-50 32×4d 22.2% top-1 error against ResNet-50's 23.9% in the ResNeXt paper; torchvision's weights: 77.6% against 76.1%.</li>
<li><b>Memory:</b> DenseNet's naive implementation stores every concatenated input, quadratic in block depth; ResNeXt stores about 30% more activations than ResNet-50 because its middle layers are twice as wide.</li>
<li><b>Speed:</b> grouped convolutions and concatenations are memory-bound. ResNeXt-101 was 36% slower per mini-batch than ResNet-101 at similar FLOPs (0.95 vs 0.70 s); DenseNets run slower than their low FLOPs suggest.</li>
<li><b>Gradient flow:</b> all three have short paths from the loss to every layer.</li>
</ul>
<p><b>Pick:</b> ResNet (or a modern descendant) as the default: fast, well supported, best tooling for detection and segmentation necks. ResNeXt when accuracy per FLOP matters and the hardware handles grouped convolutions well. DenseNet when parameters matter more than throughput (small models, small datasets, some medical work), with a memory-efficient implementation.</p>`,
    must: ["Addition vs concatenation, and ResNeXt as grouped addition", "DenseNet: fewer parameters, more activation memory", "A justified choice for a stated constraint"],
    nice: ["Numbers (8 M vs 25.6 M; 22.2% vs 23.9%)", "Feature reuse / transfer use (CheXNet)"],
    senior: ["FLOPs vs memory-bound kernels and measured speed", "Memory-efficient DenseNet or checkpointing"],
    flags: ["Says DenseNet is strictly better because it has fewer parameters", "Confuses growth rate with depth", "Thinks ResNeXt is an Inception module"],
    follow: ["How would you implement DenseNet memory-efficiently?", "Where do U-Nets and FPNs sit on the add-or-concatenate choice?", "Why is ResNeXt slower at the same FLOPs?"] },
  { id: "rxmath", code: "M", label: "Derivation", diff: 2,
    prompt: "Show that a ResNeXt block (sum of C paths of 1×1 → 3×3 → 1×1 with width d) is equivalent to a bottleneck with a grouped 3×3 convolution, and compute its weights for C = 32, d = 4 at 256 channels. Why does the same trick give nothing new for a two-layer block?",
    model: `<p><b>Equivalence.</b> Path \\(i\\): \\(z_i = W^{(1)}_i x\\) (1×1, 256 → d), \\(u_i = \\sigma(K_i * \\sigma(z_i))\\) (3×3, d → d, with BN/ReLU), output \\(W^{(3)}_i u_i\\) (1×1, d → 256). Block: \\(y = x + \\sum_i W^{(3)}_i u_i\\).</p>
<ol>
<li>All \\(W^{(1)}_i\\) read the same \\(x\\): stacking them gives one 1×1 conv 256 → Cd whose output channels are grouped by path.</li>
<li>Each \\(K_i\\) reads only its own d channels and writes only its own: together, a 3×3 conv Cd → Cd with C groups (block-diagonal across channels).</li>
<li>Summing the last layers' outputs equals one 1×1 conv Cd → 256 on the concatenated paths: \\(\\sum_i W_i u_i = [W_1 \\cdots W_C]\\,[u_1; \\dots; u_C]\\).</li>
</ol>
<p>BN is per channel, so BN on the concatenated channels equals per-path BN. So the block is 1×1 (256→128) → grouped 3×3 (128→128, 32 groups) → 1×1 (128→256), plus the shortcut.</p>
<p><b>Weights:</b> \\(256\\cdot128 + 9\\cdot128\\cdot128/32 + 128\\cdot256 = 32{,}768 + 4{,}608 + 32{,}768 = 70{,}144\\), against ResNet's bottleneck \\(256\\cdot64 + 9\\cdot64^2 + 64\\cdot256 = 69{,}632\\). Same budget, twice the middle width, because grouping cuts the 3×3 cost by 32.</p>
<p><b>Two layers:</b> with 3×3 (256 → d) then 3×3 (d → 256), the first layers share their input and merge into one dense 3×3, and the second layers' outputs are summed and merge into another dense 3×3. No layer is private to a path at both ends, so nothing is grouped: it is just a wide basic block.</p>`,
    must: ["Shared-input 1×1s merge into one conv", "3×3 paths form a grouped conv", "Summed 1×1s equal one 1×1 on the concatenation", "70,144 weights"],
    nice: ["Comparison with 69,632", "BN per-channel argument"],
    senior: ["Explains the depth-2 case", "Explains why a wider middle at the same cost helps, and the hardware cost of grouping"],
    flags: ["Treats summation as concatenation without the 1×1 argument", "Forgets to divide by the number of groups"],
    follow: ["What happens when the number of groups equals the channels?", "Why are grouped convolutions slower per FLOP on GPUs?", "How would you choose C and d for a new stage width?"] },
  { id: "oom", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You switch a segmentation encoder from ResNet-50 to DenseNet-121 to save parameters. Training now runs out of GPU memory at half the previous batch size, and each step is slower. Explain and fix.",
    model: `<p><b>Why.</b> Parameters are not the memory bottleneck in training; saved activations are. In a naive DenseNet implementation, every layer concatenates all previous feature maps into a new tensor and stores it, plus BN and ReLU outputs on that wide input, for backpropagation. Memory per dense block grows quadratically with its depth: in the 24-layer block with k₀ = 256 and k = 32, the stored inputs sum to about 15 times the block's output width. At segmentation resolutions this dominates. Concatenations and BN on wide inputs are limited by memory bandwidth, so steps are slower despite fewer FLOPs.</p>
<ol>
<li><b>Memory-efficient DenseNet</b> (Pleiss et al.): one shared buffer per block for the concatenations, and recompute the cheap BN-ReLU in the backward pass. In torchvision: <code>memory_efficient=True</code>, which uses checkpointing.</li>
<li><b>Gradient checkpointing</b> per dense block in general.</li>
<li><b>Mixed precision</b> halves activation memory.</li>
<li>Smaller crops or a smaller growth rate, if accuracy allows.</li>
<li>Or reconsider the switch: parameters are rarely the constraint when training a segmentation model, and ResNet-50 is usually the faster, simpler choice.</li>
</ol>
<p><b>Verify</b> with a memory profiler (peak allocated memory per layer) before and after.</p>`,
    must: ["Activations, not parameters, dominate training memory", "Quadratic growth from concatenation", "Memory-efficient implementation or checkpointing"],
    nice: ["Mixed precision", "Memory-bound concatenations explain the slowness"],
    senior: ["Questions the motivation (parameters rarely the constraint)", "Profiles memory before changing things"],
    flags: ["Suggests reducing parameters further", "Blames the optimizer"],
    follow: ["How much compute does recomputation add?", "How would you estimate activation memory before training?", "What changes at inference time?"] },
  { id: "scale2x", code: "S", label: "System design", diff: 3,
    prompt: "Your team serves a ResNet-101 classifier on GPUs and has twice the compute budget for the next version. Should you go deeper, wider, or increase cardinality? Walk through how you would decide.",
    model: `<p><b>What each option costs</b> (this lesson's budget widget, 2× ResNet-101):</p>
<ul>
<li><b>Deeper</b> (about 200 layers): parameters and activations grow linearly, and twice as many layers run in sequence, which raises latency at small batch. ResNeXt paper: ResNet-200 21.7% top-1 error.</li>
<li><b>Wider</b> (bottleneck width 64 → about 100; only the inner layers grow, so 2× compute allows about 1.6× inner width): the fewest sequential layers and the highest arithmetic intensity, the least extra activation memory. ResNet-101 1×100d: 21.3%.</li>
<li><b>More cardinality</b> (ResNeXt-101 64×4d): the best accuracy, 20.4%, but grouped 3×3 layers with low arithmetic intensity and the most activation memory, so its measured speed will be below what FLOPs suggest.</li>
<li><b>Resolution</b> is a fourth option, especially for fine detail; scale it slowly (ResNet-RS, EfficientNet in lesson 5.3).</li>
</ul>
<p><b>What else matters.</b> The training recipe: a modern recipe gains more than any of these (ResNet-RS: +3.2 points on ResNet-200 from training alone). The regime: ResNet-RS found depth better when training is long enough to overfit and width better for short training. And the serving constraint: latency at batch 1 penalizes depth; throughput at large batch penalizes memory-bound layers.</p>
<p><b>How I'd decide.</b> Fix the metric (p95 latency or images per second per GPU, at the production batch size and precision). Update the training recipe first and re-measure the current model. Then train two or three candidates from proven families, measure accuracy against measured latency on the production GPU, and pick the best point on that curve, not the one with the best FLOPs.</p>`,
    must: ["Discusses depth, width and cardinality with their costs", "Uses evidence (ResNeXt table 4 or WRN)", "Decides by measured latency or throughput on the target hardware"],
    nice: ["Arithmetic intensity / memory-bound grouped convs", "Training recipe and resolution as alternatives"],
    senior: ["Fixes the recipe before comparing architectures", "Regime dependence (ResNet-RS: depth for long training, width for short)"],
    flags: ["Assumes deeper is always better", "Compares candidates by FLOPs only", "Ignores batch size and precision of serving"],
    follow: ["How do latency and throughput differ for these options?", "What would you change for a mobile target?", "Why does width cost grow quadratically while activations grow linearly?"] },
  { id: "rsdisc", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Summarize 'Revisiting ResNets: Improved Training and Scaling Strategies' (ResNet-RS, 2021). What did it claim, how convincing is the evidence, and what does it change about how you read architecture papers?",
    model: `<p><b>Claim.</b> Architecture gains are often confounded with changes to training methods and scaling strategies. Applied to ResNet, training and scaling matter more than the architecture changes, and the resulting ResNet-RS models match EfficientNets while running faster.</p>
<p><b>Evidence.</b> An additive study (table 1): ResNet-200 from 79.0% to 82.2% top-1 with training changes alone (cosine schedule, EMA, label smoothing, stochastic depth, RandAugment, lower weight decay), then 83.4% with squeeze-and-excitation and ResNet-D. Note that some steps alone hurt (longer training without regularization: −0.5), so order and combination matter. Scaling studies across training lengths: at 350 epochs depth scaling beats width scaling by a large margin, at 10 epochs width wins. Speed: ResNet-RS is 1.7–2.7× faster than EfficientNets on TPUs at similar accuracy; ResNet-RS-350 against EfficientNet-B6 at 84.0%: 2.7× faster on TPU, 3.3× on a V100, with 2.3× less training memory, despite 3.8× the parameters and 1.8× the FLOPs.</p>
<p><b>Limits.</b> Speed numbers depend on hardware and implementation (TPU, depthwise convolutions are a weak spot of accelerators). It is one architecture family; the recipe was tuned by the authors for their models. It does not say architecture never matters: SE and ResNet-D still added 1.2 points.</p>
<p><b>What it changes.</b> When a paper reports a gain, ask: same recipe? same epochs? same resolution? same hardware for speed? Report FLOPs, parameters, memory and measured latency separately. Re-tune regularization when scaling (they lowered weight decay to 4e-5 with heavy augmentation).</p>`,
    must: ["Training and scaling confound architecture comparisons", "The 79.0 → 82.2 → 83.4 decomposition", "Depth vs width depends on training length"],
    nice: ["Speed and memory vs EfficientNet despite more FLOPs", "Some changes only help in combination (longer training needs regularization)"],
    senior: ["Critiques the evidence (hardware dependence, one family)", "States concrete rules for reading papers: same recipe, measured latency"],
    flags: ["Concludes that architecture does not matter at all", "Treats FLOPs as speed"],
    follow: ["Which of the training changes would you try first on your own model, and why?", "How does this relate to 'ResNet strikes back' (lesson 10.6)?", "Why might depthwise convolutions be slow on TPUs?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m03-l06",
  setup() {
    Sd.init(); Rx.init(); Dn.init(); Tw.init(); Bg.init();
    Course.onTheme(() => { Sd.render(); Rx.render(); Dn.render(); Tw.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
