/* Lesson 8.3 · Triplet loss and hard mining */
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
const pct = (v, d = 0) => (100 * v).toFixed(d) + "%";
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function svgPt(svg, e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
const big = v => v >= 1e12 ? (v / 1e12).toFixed(1) + " T" : v >= 1e9 ? (v / 1e9).toFixed(1) + " B" : v >= 1e6 ? (v / 1e6).toFixed(1) + " M" : comma(v);

/* ================= mining in a batch ================= */
const Tm = (function () {
  const CEN = [0, 70, 150, 240], NAME = "ABCD", COL = ["--accent", "--hot", "--good", "--w3"], CX = 165, CY = 158, R = 118, ODD = 11;
  let pts = [], anchor = 0, wrong = 0;
  function setup() {
    const r = mulberry32(31); pts = [];
    for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) {
      let target = CEN[c] + (r() - 0.5) * 22;
      if (c === 2 && k === 3) target = 205;
      let start = r() * 360; while (start - target > 180) start -= 360; while (target - start > 180) start += 360;
      pts.push({ c, k, start, target });
    }
  }
  const pos = (p, t, i) => { const g = i === ODD && wrong ? 238 : p.target, a = ((1 - t) * p.start + t * g) * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
  function calc() {
    const t = +$("#s83T").value / 100, al = +$("#s83A").value;
    const X = pts.map((p, i) => pos(p, t, i)), n = X.length, D = X.map(a => X.map(b => Math.hypot(a[0] - b[0], a[1] - b[1])));
    const truth = (i) => i === ODD && wrong ? 3 : pts[i].c;
    const o = { t, al, X, D, n, easy: 0, semi: 0, hard: 0, sumAct: 0, nAct: 0, bh: 0, bhOdd: 0, sum: 0, bad: 0, sel: [] };
    for (let i = 0; i < n; i++) {
      let hp = -1, hn = -1;
      for (let p = 0; p < n; p++) { if (p === i || pts[p].c !== pts[i].c) continue; if (hp < 0 || D[i][p] > D[i][hp]) hp = p;
        for (let q = 0; q < n; q++) { if (pts[q].c === pts[i].c) continue; const dp = D[i][p], dn = D[i][q], l = dp - dn + al;
          if (dn >= dp + al) o.easy++; else if (dn > dp) o.semi++; else o.hard++;
          if (truth(i) !== truth(p) || truth(i) === truth(q)) o.bad++;
          if (l > 0) { o.sumAct += l; o.nAct++; } } }
      for (let q = 0; q < n; q++) if (pts[q].c !== pts[i].c && (hn < 0 || D[i][q] < D[i][hn])) hn = q;
      const l = Math.max(0, al + D[i][hp] - D[i][hn]); o.bh += l / n; o.sum += l; if (i === ODD || hp === ODD || hn === ODD) o.bhOdd += l;
      o.sel.push([hp, hn, l]);
    }
    o.badBH = o.sel.filter(([p, q], i) => truth(i) !== truth(p) || truth(i) === truth(q)).length;
    return o;
  }
  function render() {
    const o = calc(), { t, al, X, D, n } = o;
    $("#s83TOut").textContent = Math.round(100 * t) + "%"; $("#s83AOut").textContent = al.toFixed(2);
    const svg = $("#s83Tm"), [hpI, hnI] = o.sel[anchor], hpD = D[anchor][hpI], hnD = D[anchor][hnI]; svg.innerHTML = "";
    svgEl("circle", { cx: CX, cy: CY, r: R, fill: "none", stroke: css("--line") }, svg);
    const ax = CX + R * X[anchor][0], ay = CY + R * X[anchor][1], r1 = hpD * R, r2 = (hpD + al) * R;
    svgEl("path", { d: `M${ax + r2},${ay} a${r2},${r2} 0 1,0 ${-2 * r2},0 a${r2},${r2} 0 1,0 ${2 * r2},0 M${ax + r1},${ay} a${r1},${r1} 0 1,1 ${-2 * r1},0 a${r1},${r1} 0 1,1 ${2 * r1},0`, fill: css("--hot"), "fill-opacity": 0.13, "fill-rule": "evenodd" }, svg);
    const at = (i, k = 1) => [CX + R * k * X[i][0], CY + R * k * X[i][1]];
    [[hpI, "0"], [hnI, "4 3"]].forEach(([j, da]) => svgEl("line", { x1: ax, y1: ay, x2: at(j)[0], y2: at(j)[1], stroke: css("--ink"), "stroke-width": 1.4, "stroke-dasharray": da }, svg));
    X.forEach((p, i) => { const [x, y] = at(i), c = css(COL[pts[i].c]);
      svgEl("circle", { cx: x, cy: y, r: i === anchor ? 9 : 7, fill: c, stroke: i === anchor ? css("--ink") : css("--surface"), "stroke-width": i === anchor ? 2.5 : 1.5, style: "cursor:pointer" }, svg);
      if (i === hpI || i === hnI) svgEl("circle", { cx: x, cy: y, r: 12, fill: "none", stroke: css("--ink"), "stroke-width": 1.5, "stroke-dasharray": i === hnI ? "3 2" : "0" }, svg); });
    /* labels just outside the circle, pushed outward when two points are close */
    const ring = []; X.forEach((p, i) => { let k = 1.17; while (ring.some(q => Math.hypot(q[0] - R * k * p[0], q[1] - R * k * p[1]) < 13) && k < 1.36) k += 0.03; ring.push([R * k * p[0], R * k * p[1]]); if (k >= 1.36) return;
      txt(svg, { x: CX + R * k * p[0], y: CY + R * k * p[1] + 4, "text-anchor": "middle", "font-size": 11.5, "font-weight": 600, fill: css(COL[pts[i].c]) }, NAME[pts[i].c] + (i === ODD ? (wrong ? "!" : "*") : "")); });
    const s2 = $("#s83TmB"), tot = o.easy + o.semi + o.hard; s2.innerHTML = "";
    txt(s2, { x: 4, y: 14, "font-size": 12.5 }, "all " + tot + " triplets of the batch, by type");
    [["easy", o.easy, "--muted"], ["semi-hard", o.semi, "--hot"], ["hard", o.hard, "--bad"]].forEach(([l, v, c], k) => {
      const y = 26 + k * 34; txt(s2, { x: 4, y: y + 15, "font-size": 12.5 }, l);
      svgEl("rect", { x: 84, y, width: 192, height: 21, fill: "none", stroke: css("--line") }, s2);
      svgEl("rect", { x: 84, y, width: Math.max(1, 192 * v / tot), height: 21, fill: css(c), "fill-opacity": 0.8 }, s2);
      txt(s2, { x: 280, y: y + 15, "font-size": 12.5 }, String(v)); });
    const ty = dn => dn >= hpD + al ? "easy" : dn > hpD ? "semi-hard" : "hard", an = NAME[pts[anchor].c] + (pts[anchor].k + 1);
    [`anchor ${an}: farthest positive at ${hpD.toFixed(2)},`, `nearest negative at ${hnD.toFixed(2)}`, `batch-hard term, ${ty(hnD)}:`, `max(0, ${hpD.toFixed(2)} − ${hnD.toFixed(2)} + ${al.toFixed(2)}) = ${o.sel[anchor][2].toFixed(2)}`]
      .forEach((s, k) => txt(s2, { x: 4, y: 146 + k * 18, "font-size": 12 }, s));
    $("#s83TmRes").innerHTML = resCells([
      ["Violating the margin", `${o.nAct} of ${tot}`, `${pct(o.nAct / tot)} have a non-zero loss`],
      ["Mean over violating triplets", o.nAct ? (o.sumAct / o.nAct).toFixed(3) : "0", "batch-all, the ≠0 version"],
      ["Mean over all triplets", (o.sumAct / tot).toFixed(3), "batch-all, plain"],
      ["Batch-hard loss", o.bh.toFixed(3), `mean of 16 terms; ${o.sum > 0 ? pct(o.bhOdd / o.sum) : "0%"} of it involves ${wrong ? "C!" : "C*"}`],
      ["Terms with a wrong label", wrong ? `${o.badBH} of 16 / ${o.bad} of ${tot}` : "0", wrong ? `batch-hard ${pct(o.badBH / 16)}, all triplets ${pct(o.bad / tot, 1)}` : "every label is right"]
    ]);
  }
  function init() {
    setup();
    $("#s83Tm").addEventListener("click", e => {
      const p = svgPt($("#s83Tm"), e), t = +$("#s83T").value / 100; let best = -1, bd = 20;
      pts.forEach((q, i) => { const a = pos(q, t, i), d = Math.hypot(CX + R * a[0] - p.x, CY + R * a[1] - p.y); if (d < bd) { bd = d; best = i; } });
      if (best >= 0) { anchor = best; render(); }
    });
    $("#s83Prev").addEventListener("click", () => { anchor = (anchor + 15) % 16; render(); });
    $("#s83Next").addEventListener("click", () => { anchor = (anchor + 1) % 16; render(); });
    segInit("s83Odd", 0, v => { wrong = +v; render(); });
    ["#s83T", "#s83A"].forEach(s => $(s).addEventListener("input", render));
    render();
  }
  return { init, render, calc };
})();

/* ================= counting triplets ================= */
const Tc = (function () {
  function render() {
    const N = Math.round(Math.pow(10, +$("#s83N").value)), m = +$("#s83I").value, P = +$("#s83P").value, K = +$("#s83K").value;
    $("#s83NOut").textContent = comma(N); $("#s83IOut").textContent = m; $("#s83POut").textContent = P; $("#s83KOut").textContent = K;
    const C = Math.max(1, Math.floor(N / m)), Td = N * (m - 1) * Math.max(0, N - m), B = P * K, Tb = B * (K - 1) * (P - 1) * K, ep = N / B * Tb;
    $("#s83TcRes").innerHTML = resCells([
      ["Classes", comma(C), `${m} images each`],
      ["Triplets in the dataset", big(Td), "N (m − 1)(N − m)"],
      ["Triplets per batch", big(Tb), `${B} images: ${B} × ${K - 1} × ${(P - 1) * K}`],
      ["Seen in one epoch", Td > 0 ? (100 * Math.min(1, ep / Td)).toPrecision(2) + "%" : "–", `${big(N / B)} batches, at most ${big(ep)} triplets`],
      ["Distances per batch", comma(B * (B - 1) / 2), `one ${B} × ${B} matrix, symmetric`],
      ["Batch-hard terms", String(B), K <= m ? "one per anchor" : "K exceeds the images per class: sampled with repeats"]
    ]);
  }
  function init() { ["#s83N", "#s83I", "#s83P", "#s83K"].forEach(s => $(s).addEventListener("input", render)); render(); }
  return { init, render };
})();

/* ================= live lab: four mining rules, label noise, held-out classes ================= */
/* The core below is the exact code that was run in Node for seeds 1–5. */
const LabCore = (function () {
  const NU = 6, NV = 6, DX = 24, HID = 48, DE = 16;
  function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gaussOf(u) { return () => { let s = -6; for (let i = 0; i < 12; i++) s += u(); return s; }; }
  const ex = (x) => { if (x < -30) return 0; let y = 1 + x / 1024 * (1 + x / 2048 * (1 + x / 3072)); for (let i = 0; i < 10; i++) y *= y; return y; };
  const ln = (v) => { let y = 0; for (let i = 0; i < 40; i++) { const e = ex(y), d = 2 * (v - e) / (v + e); y += d; if (d < 1e-9 && d > -1e-9) break; } return y; };
  const soft = (x) => x / (1 + Math.abs(x));
  /* the "camera": a fixed random nonlinear map from (identity, nuisance) to a 24-number observation */
  function camera(seed) { const g = gaussOf(rngU(seed)), H = 32, n = NU + NV, A = new Float64Array(H * n), b = new Float64Array(H), B = new Float64Array(DX * H);
    for (let i = 0; i < A.length; i++) A[i] = g() * 0.6; for (let i = 0; i < H; i++) b[i] = g() * 0.5; for (let i = 0; i < B.length; i++) B[i] = g() * 0.5; return { H, n, A, b, B }; }
  function shoot(C, lat, g, noise, out, o) { const h = new Float64Array(C.H);
    for (let i = 0; i < C.H; i++) { let s = C.b[i]; for (let j = 0; j < C.n; j++) s += C.A[i * C.n + j] * lat[j]; h[i] = soft(s); }
    for (let k = 0; k < DX; k++) { let s = 0; for (let i = 0; i < C.H; i++) s += C.B[k * C.H + i] * h[i]; out[o + k] = s + noise * g(); } }
  function makeSet(C, nc, m, seed, D) { const u = rngU(seed), g = gaussOf(u), n = nc * m, X = new Float32Array(n * DX), y = new Int32Array(n), lat = new Float64Array(NU + NV);
    for (let c = 0; c < nc; c++) { const id = []; for (let j = 0; j < NU; j++) id.push(g());
      for (let k = 0; k < m; k++) { for (let j = 0; j < NU; j++) lat[j] = id[j] + D.intra * g(); for (let j = 0; j < NV; j++) lat[NU + j] = D.nuis * g(); shoot(C, lat, g, D.obs, X, (c * m + k) * DX); y[c * m + k] = c; } }
    return { n, nc, m, X, y }; }
  function fc(i, o, g, gain) { const W = new Float32Array(i * o), s = gain * Math.sqrt(2 / i); for (let k = 0; k < W.length; k++) W[k] = g() * s; const z = (n) => new Float32Array(n); return { i, o, W, b: z(o), gW: z(i * o), gb: z(o), mW: z(i * o), vW: z(i * o), mb: z(o), vb: z(o) }; }
  function makeNet(seed) { const g = gaussOf(rngU(seed)); return { L: [fc(DX, HID, g, 1), fc(HID, HID, g, 1), fc(HID, DE, g, 0.7)], t: 0, b1t: 1, b2t: 1 }; }
  function fF(L, X, n, relu) { const { W, b, i: I, o: O } = L, Y = new Float32Array(n * O); for (let r = 0; r < n; r++) { const yo = r * O; for (let o = 0; o < O; o++) Y[yo + o] = b[o]; for (let k = 0; k < I; k++) { const xv = X[r * I + k]; if (xv === 0) continue; const w0 = k * O; for (let o = 0; o < O; o++) Y[yo + o] += xv * W[w0 + o]; } if (relu) for (let o = 0; o < O; o++) if (Y[yo + o] < 0) Y[yo + o] = 0; } return Y; }
  /* rows with a zero input (a ReLU that is off) need no work: their gradient is zero anyway */
  function fB(L, X, n, dY) { const { W, i: I, o: O, gW, gb } = L, dX = new Float32Array(n * I); for (let r = 0; r < n; r++) { const yo = r * O; for (let o = 0; o < O; o++) gb[o] += dY[yo + o]; for (let k = 0; k < I; k++) { const xv = X[r * I + k], w0 = k * O; if (xv === 0) continue; let s = 0; for (let o = 0; o < O; o++) { const d = dY[yo + o]; gW[w0 + o] += xv * d; s += W[w0 + o] * d; } dX[r * I + k] = s; } } return dX; }
  function forward(net, X, n) { const [A, B, C] = net.L, a1 = fF(A, X, n, true), a2 = fF(B, a1, n, true), r = fF(C, a2, n, false), z = new Float32Array(n * DE), nr = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 1e-12; for (let k = 0; k < DE; k++) s += r[i * DE + k] * r[i * DE + k]; s = Math.sqrt(s); nr[i] = s; for (let k = 0; k < DE; k++) z[i * DE + k] = r[i * DE + k] / s; } return { X, n, a1, a2, r, z, nr }; }
  function backward(net, c, dz, norm) { const [A, B, C] = net.L, n = c.n; let dr = dz;
    if (norm) { dr = new Float32Array(n * DE); for (let i = 0; i < n; i++) { let d = 0; for (let k = 0; k < DE; k++) d += c.z[i * DE + k] * dz[i * DE + k]; for (let k = 0; k < DE; k++) dr[i * DE + k] = (dz[i * DE + k] - d * c.z[i * DE + k]) / c.nr[i]; } }
    const d2 = fB(C, c.a2, n, dr); for (let i = 0; i < d2.length; i++) if (c.a2[i] <= 0) d2[i] = 0; const d1 = fB(B, c.a1, n, d2); for (let i = 0; i < d1.length; i++) if (c.a1[i] <= 0) d1[i] = 0; fB(A, c.X, n, d1); }
  function adam(net, lr) { net.t++; net.b1t *= 0.9; net.b2t *= 0.999; const c1 = 1 - net.b1t, c2 = 1 - net.b2t;
    for (const L of net.L) for (const [P, G, M, V] of [[L.W, L.gW, L.mW, L.vW], [L.b, L.gb, L.mb, L.vb]]) for (let k = 0; k < P.length; k++) { const g = G[k]; M[k] = 0.9 * M[k] + 0.1 * g; V[k] = 0.999 * V[k] + 0.001 * g * g; P[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); G[k] = 0; } }
  /* one batch: pick triplets by the rule, return the loss, its gradient and the statistics */
  function triplets(E, n, y, yt, rule, al, sq, u, sm) {
    const D = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { let s = 0; for (let k = 0; k < DE; k++) { const v = E[i * DE + k] - E[j * DE + k]; s += v * v; } D[i * n + j] = D[j * n + i] = sq ? s : Math.sqrt(s + 1e-12); }
    const W = new Float64Array(n * n); /* dLoss/dD */
    let L = 0, terms = 0, act = 0, bad = 0, all = 0, allAct = 0;
    const add = (a, p, q) => { terms++; const x = D[a * n + p] - D[a * n + q], l = x + al; let w = 1; if (sm) { w = ex(x < 30 ? x : 30); L += ln(1 + w); w /= 1 + w; act++; } else { if (l <= 0) return; L += l; act++; } W[a * n + p] += w; W[a * n + q] -= w; if (yt[a] !== yt[p] || yt[a] === yt[q]) bad++; };
    for (let a = 0; a < n; a++) {
      const P = [], N = []; for (let j = 0; j < n; j++) if (j !== a) (y[j] === y[a] ? P : N).push(j);
      if (!P.length) continue;
      all += P.length * N.length; for (const p of P) { const lim = D[a * n + p] + al, o = a * n; for (let j = 0; j < N.length; j++) if (lim - D[o + N[j]] > 0) allAct++; }
      if (rule === "random") add(a, P[Math.floor(u() * P.length)], N[Math.floor(u() * N.length)]);
      else if (rule === "hard") { let p = P[0], q = N[0]; for (const j of P) if (D[a * n + j] > D[a * n + p]) p = j; for (const j of N) if (D[a * n + j] < D[a * n + q]) q = j; add(a, p, q); }
      else if (rule === "semi") for (const p of P) { let q = -1; const dp = D[a * n + p]; for (const j of N) { const d = D[a * n + j]; if (d > dp && d < dp + al && (q < 0 || d < D[a * n + q])) q = j; } if (q >= 0) add(a, p, q); else terms++; }
      else for (const p of P) for (const q of N) add(a, p, q);
    }
    const den = rule === "random" || rule === "hard" ? terms : Math.max(1, act), G = new Float32Array(n * DE);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const w = (W[i * n + j]) / den; if (w === 0) continue; const f = sq ? 2 * w : w / D[i * n + j]; for (let k = 0; k < DE; k++) { const v = f * (E[i * DE + k] - E[j * DE + k]); G[i * DE + k] += v; G[j * DE + k] -= v; } }
    return { loss: L / den, G, share: allAct / all, used: act, terms, bad: act ? bad / act : 0 };
  }
  /* retrieval on held-out classes, every image a query against all the others */
  function evaluate(E, n, y, m) { const R = m - 1; let r1 = 0, map = 0, sp = 0, np = 0, sn = 0, nn = 0; const mean = new Float64Array(DE);
    for (let i = 0; i < n * DE; i++) mean[i % DE] += E[i] / n; let sd = 0; for (let i = 0; i < n * DE; i++) { const v = E[i] - mean[i % DE]; sd += v * v / n; }
    let hr = 2; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { let q = 0; for (let k = 0; k < DE; k++) { const v = E[i * DE + k] - E[j * DE + k]; q += v * v; } if (q > hr * hr) hr = Math.sqrt(q); }
    const hp = new Float64Array(40), hn = new Float64Array(40);
    for (let i = 0; i < n; i++) { const d = new Float64Array(n), best = []; for (let j = 0; j < n; j++) { if (j === i) { d[j] = 1e9; continue; } let s = 0; for (let k = 0; k < DE; k++) { const v = E[i * DE + k] - E[j * DE + k]; s += v * v; } d[j] = Math.sqrt(s); const b = Math.min(39, Math.floor(d[j] / hr * 40)); if (y[i] === y[j]) { sp += d[j]; np++; hp[b]++; } else { sn += d[j]; nn++; hn[b]++; } }
      for (let r = 0; r < R; r++) { let q = -1; for (let j = 0; j < n; j++) if (d[j] < 1e9 && (q < 0 || d[j] < d[q])) q = j; best.push(q); d[q] = 1e9; }
      if (y[best[0]] === y[i]) r1++; let c = 0, ap = 0; best.forEach((j, r) => { if (y[j] === y[i]) { c++; ap += c / (r + 1); } }); map += ap / R; }
    return { r1: r1 / n, map: map / n, dp: sp / np, dn: sn / nn, spread: Math.sqrt(sd), hr, hp: Array.from(hp, v => v / np), hn: Array.from(hn, v => v / nn) }; }
  /* the same retrieval after rounding every coordinate to an 8-bit grid (step 1/127): it sees shrinking, Recall@K alone does not */
  const round8 = (E) => { const Q = new Float32Array(E.length); for (let i = 0; i < E.length; i++) Q[i] = Math.round(E[i] * 127) / 127; return Q; };
  const DEF = { intra: 0.25, nuis: 1.0, obs: 0.1, nc: 100, m: 20, hc: 40, hm: 10, P: 16, K: 4, al: 0.2, lr: 0.002, steps: 1500, sq: false, norm: true, sm: false, warm: 0, noise: 0 };
  function job(o0) { const o = Object.assign({}, DEF, o0), C = camera(900 + o.seed), tr = makeSet(C, o.nc, o.m, 100 + o.seed, o), te = makeSet(C, o.hc, o.hm, 500 + o.seed, o), u = rngU(7000 + o.seed), y = Int32Array.from(tr.y), un = rngU(3000 + o.seed);
    for (let i = 0; i < tr.n; i++) { const f = un(), c = Math.floor(un() * (o.nc - 1)); if (f < o.noise) y[i] = c >= tr.y[i] ? c + 1 : c; }
    const by = []; for (let c = 0; c < o.nc; c++) by.push([]); y.forEach((c, i) => by[c].push(i));
    const net = makeNet(40 + o.seed), n = o.P * o.K, X = new Float32Array(n * DX), yb = new Int32Array(n), yt = new Int32Array(n), J = { o, net, tr, te, s: 0, loss: [], share: [], bad: [], used: [] };
    const emb = (S) => { const c = forward(net, S.X, S.n); return o.norm ? c.z : c.r; };
    J.eval = () => { const E = emb(te), e = evaluate(E, te.n, te.y, te.m); e.r8 = evaluate(round8(E), te.n, te.y, te.m).r1; return e; };
    J.step = () => { const cl = []; while (cl.length < o.P) { const c = Math.floor(u() * o.nc); if (!cl.includes(c) && by[c].length >= o.K) cl.push(c); } let r = 0;
      for (const c of cl) { const pk = []; while (pk.length < o.K) { const i = by[c][Math.floor(u() * by[c].length)]; if (!pk.includes(i)) pk.push(i); } for (const i of pk) { X.set(tr.X.subarray(i * DX, (i + 1) * DX), r * DX); yb[r] = y[i]; yt[r] = tr.y[i]; r++; } }
      const c = forward(net, X, n), t = triplets(o.norm ? c.z : c.r, n, yb, yt, J.s < o.warm ? "semi" : o.rule, o.al, o.sq, u, o.sm && J.s >= o.warm); backward(net, c, t.G, o.norm); const f = J.s / o.steps; adam(net, o.lr * (f < 0.5 ? 1 : 2 * (1 - f) + 0.02)); J.s++;
      J.loss.push(t.loss); J.share.push(t.share); J.bad.push(t.bad); J.used.push(t.used); };
    return J; }
  return { job, evaluate, makeSet, camera, forward, makeNet, DEF, DE, DX };
})();

const Lab = (function () {
  const CFG = { random: { rule: "random" }, semi: { rule: "semi" }, hard: { rule: "hard" }, warm: { rule: "hard", warm: 500 }, soft: { rule: "hard", sm: true, norm: false }, all: { rule: "all" } };
  const NAME = { random: "random", semi: "semi-hard", hard: "batch-hard", warm: "semi-hard, then batch-hard", soft: "batch-hard, soft margin, not normalized", all: "batch-all" };
  const COL = { random: "--muted", semi: "--accent", hard: "--bad", warm: "--hot", soft: "--w3", all: "--good" };
  /* ranges over seeds 1–5 measured in Node with this exact code: [min, max] */
  const BANDS = {"random|0":{"r1":[0.618,0.752],"map":[0.374,0.492],"sp":[1.15,1.61],"r8":[0.618,0.76],"share":[0.0479,0.064],"bad":[0,0]},"random|0.1":{"r1":[0.583,0.698],"map":[0.322,0.413],"sp":[0.839,1.22],"r8":[0.583,0.7],"share":[0.19,0.228],"bad":[0.493,0.574]},"random|0.2":{"r1":[0.54,0.65],"map":[0.269,0.382],"sp":[0.696,0.997],"r8":[0.535,0.647],"share":[0.32,0.375],"bad":[0.666,0.694]},"random|0.3":{"r1":[0.445,0.605],"map":[0.206,0.309],"sp":[0.589,0.858],"r8":[0.455,0.608],"share":[0.447,0.539],"bad":[0.756,0.787]},"random|0.4":{"r1":[0.485,0.62],"map":[0.218,0.294],"sp":[0.557,0.758],"r8":[0.485,0.632],"share":[0.573,0.637],"bad":[0.791,0.841]},"semi|0":{"r1":[0.7,0.815],"map":[0.419,0.556],"sp":[1.28,1.75],"r8":[0.7,0.818],"share":[0.0236,0.0315],"bad":[0,0]},"semi|0.1":{"r1":[0.675,0.74],"map":[0.392,0.488],"sp":[1.29,1.75],"r8":[0.68,0.743],"share":[0.125,0.144],"bad":[0.296,0.339]},"semi|0.2":{"r1":[0.598,0.693],"map":[0.351,0.42],"sp":[1.28,1.76],"r8":[0.593,0.695],"share":[0.21,0.241],"bad":[0.497,0.517]},"semi|0.3":{"r1":[0.53,0.657],"map":[0.276,0.356],"sp":[1.28,1.76],"r8":[0.53,0.652],"share":[0.281,0.34],"bad":[0.616,0.647]},"semi|0.4":{"r1":[0.455,0.615],"map":[0.235,0.297],"sp":[1.28,1.77],"r8":[0.453,0.613],"share":[0.362,0.407],"bad":[0.716,0.743]},"hard|0":{"r1":[0.645,0.797],"map":[0.37,0.548],"sp":[0.0404,0.862],"r8":[0.563,0.813],"share":[0.0659,1],"bad":[0,0]},"hard|0.1":{"r1":[0.352,0.54],"map":[0.148,0.221],"sp":[0.0032,0.00452],"r8":[0.03,0.0625],"share":[1,1],"bad":[0.281,0.324]},"hard|0.2":{"r1":[0.3,0.398],"map":[0.093,0.142],"sp":[0.00183,0.00267],"r8":[0.02,0.0375],"share":[1,1],"bad":[0.453,0.491]},"hard|0.3":{"r1":[0.205,0.338],"map":[0.0637,0.103],"sp":[0.00125,0.00231],"r8":[0.0175,0.0375],"share":[1,1],"bad":[0.577,0.615]},"hard|0.4":{"r1":[0.182,0.278],"map":[0.051,0.0831],"sp":[0.00108,0.00206],"r8":[0.025,0.0275],"share":[1,1],"bad":[0.689,0.73]},"warm|0":{"r1":[0.672,0.807],"map":[0.423,0.55],"sp":[1.01,1.34],"r8":[0.68,0.805],"share":[0.0285,0.0533],"bad":[0,0]},"warm|0.1":{"r1":[0.502,0.667],"map":[0.247,0.353],"sp":[0.034,0.0522],"r8":[0.383,0.557],"share":[1,1],"bad":[0.317,0.352]},"warm|0.2":{"r1":[0.383,0.51],"map":[0.155,0.213],"sp":[0.0184,0.0262],"r8":[0.228,0.338],"share":[1,1],"bad":[0.493,0.52]},"warm|0.3":{"r1":[0.297,0.37],"map":[0.105,0.141],"sp":[0.0132,0.0191],"r8":[0.125,0.175],"share":[1,1],"bad":[0.605,0.654]},"warm|0.4":{"r1":[0.263,0.345],"map":[0.0844,0.107],"sp":[0.0122,0.0154],"r8":[0.0975,0.168],"share":[1,1],"bad":[0.715,0.734]},"soft|0":{"r1":[0.65,0.765],"map":[0.376,0.547],"sp":[0.295,0.641],"r8":[0.64,0.762],"share":[0.0105,0.0299],"bad":[0,0]},"soft|0.1":{"r1":[0.278,0.378],"map":[0.0905,0.124],"sp":[0.00263,0.00633],"r8":[0.03,0.0625],"share":[1,1],"bad":[0.255,0.285]},"soft|0.2":{"r1":[0.147,0.237],"map":[0.0454,0.0811],"sp":[0.00438,0.00733],"r8":[0.03,0.05],"share":[1,1],"bad":[0.43,0.477]},"soft|0.3":{"r1":[0.0925,0.165],"map":[0.0302,0.0474],"sp":[0.00275,0.00577],"r8":[0.02,0.0475],"share":[1,1],"bad":[0.558,0.611]},"soft|0.4":{"r1":[0.0425,0.163],"map":[0.0155,0.0576],"sp":[0.00307,0.00553],"r8":[0.02,0.04],"share":[1,1],"bad":[0.672,0.729]},"all|0":{"r1":[0.705,0.807],"map":[0.419,0.531],"sp":[1.25,1.73],"r8":[0.71,0.807],"share":[0.023,0.0311],"bad":[0,0]},"all|0.1":{"r1":[0.55,0.647],"map":[0.293,0.371],"sp":[1.13,1.49],"r8":[0.53,0.645],"share":[0.123,0.152],"bad":[0.51,0.558]},"all|0.2":{"r1":[0.485,0.603],"map":[0.234,0.338],"sp":[0.99,1.36],"r8":[0.49,0.605],"share":[0.221,0.267],"bad":[0.685,0.709]},"all|0.3":{"r1":[0.412,0.568],"map":[0.175,0.27],"sp":[0.917,1.35],"r8":[0.412,0.578],"share":[0.31,0.377],"bad":[0.773,0.805]},"all|0.4":{"r1":[0.432,0.545],"map":[0.179,0.237],"sp":[0.86,1.15],"r8":[0.438,0.55],"share":[0.405,0.495],"bad":[0.832,0.844]}};
  const EVERY = 125, RULES = ["random", "semi", "hard", "warm", "soft", "all"];
  let rule = "semi", noise = 0, seed = 1, J = null, raf = 0, t0 = 0, drawn = 0, queue = [];
  const runs = [];
  const key = (o) => `${o.rule}|${o.noise}|${o.seed}`, cur = () => ({ rule, noise, seed });
  function begin(o) {
    J = LabCore.job(Object.assign({ seed: o.seed, noise: o.noise }, CFG[o.rule])); J.k = o; J.ev = [Object.assign({ s: 0 }, J.eval())]; t0 = performance.now();
  }
  function start(list) { if (J) return; queue = list.slice(); begin(queue.shift()); buttons(true); render(); raf = requestAnimationFrame(frame); }
  function frame() {
    if (!J) return;
    const tf = performance.now(), total = J.o.steps;
    do { J.step(); if (J.s % EVERY === 0) J.ev.push(Object.assign({ s: J.s }, J.eval())); } while (J.s < total && performance.now() - tf < 32);
    if (J.s >= total) {
      const l = a => a.slice(-100).reduce((x, y) => x + y, 0) / 100, i = runs.findIndex(r => key(r.k) === key(J.k)); if (i >= 0) runs.splice(i, 1);
      runs.push({ k: J.k, ev: J.ev, share: J.share, loss: l(J.loss), end: l(J.share), bad: l(J.bad), sec: (performance.now() - t0) / 1000 }); if (runs.length > 8) runs.shift();
      if (queue.length) begin(queue.shift()); else { raf = 0; J = null; buttons(false); render(); return; }
    }
    if (performance.now() - drawn > 150) { render(); drawn = performance.now(); }
    raf = requestAnimationFrame(frame);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; J = null; queue = []; buttons(false); }
  function buttons(busy) { const a = $("#s83Run"); if (!a) return; a.disabled = busy; $("#s83All").disabled = busy; $("#s83Stop").disabled = !busy; a.textContent = busy ? "Training…" : "Train"; }
  const live = () => J ? { k: J.k, ev: J.ev, share: J.share, live: true } : null;
  function band(name, f) { const b = BANDS[rule + "|" + noise]; return b ? `seeds 1–5: ${f(b[name][0])} to ${f(b[name][1])}` : "not measured"; }
  const x2 = v => v >= 0.995 ? v.toFixed(1) + "×" : v >= 0.0995 ? v.toFixed(2) + "×" : v >= 0.00095 ? v.toFixed(3) + "×" : v.toFixed(4) + "×";
  function render() {
    const R = runs.find(r => key(r.k) === key(cur())), st = $("#s83Stat"), e = R ? R.ev[R.ev.length - 1] : null, u = R ? R.ev[0] : null;
    $("#s83NzO").textContent = pct(noise);
    if (J) st.textContent = `Training ${NAME[J.k.rule]}, ${pct(J.k.noise)} wrong labels, seed ${J.k.seed}: step ${J.s} of ${J.o.steps}, ${((performance.now() - t0) / 1000).toFixed(1)} s` + (queue.length ? ` (${queue.length} more to go)` : "");
    else if (R) st.textContent = `Trained ${NAME[rule]} in ${R.sec.toFixed(1)} s. Final training loss ${R.loss.toFixed(3)}` + (rule === "soft" ? " (a collapsed embedding gives ln 2 = 0.693)." : " (a collapsed embedding gives α = 0.200).");
    else st.textContent = `Not trained yet with these settings: ${NAME[rule]}, ${pct(noise)} wrong labels, seed ${seed}. Press Train.`;
    const p1 = v => pct(v, 1), p0 = v => pct(v, 0);
    $("#s83Res").innerHTML = resCells([
      ["Recall@1, new classes", R ? p1(e.r1) : "–", (u ? `untrained ${p1(u.r1)} · ` : "") + band("r1", p0)],
      ["MAP@R, new classes", R ? p1(e.map) : "–", (u ? `untrained ${p1(u.map)} · ` : "") + band("map", p0)],
      ["Spread of the embeddings", R ? x2(e.spread / u.spread) : "–", "untrained 1× · " + band("sp", x2)],
      ["Recall@1 after 8-bit rounding", R ? p1(e.r8) : "–", band("r8", p0)],
      ["Triplets violating the margin", R ? p1(R.end) : "–", "end of training · " + band("share", p0)],
      ["Chosen triplets with a wrong label", R ? p1(R.bad) : "–", "with non-zero loss · " + band("bad", p0)]
    ]);
    curves("#s83C1", "Recall@1 on new classes", r => r.ev.map(v => [v.s, v.r1]), [0, 0.25, 0.5, 0.75, 1], pct, v => v);
    const L10 = v => Math.log10(Math.max(1e-4, v));
    curves("#s83C2", "spread of the embeddings, untrained = 1", r => r.ev.map(v => [v.s, v.spread / r.ev[0].spread]), [0.001, 0.01, 0.1, 1, 10], v => String(v), v => (L10(v) + 3.6) / 4.7);
    curves("#s83C3", "share of triplets violating the margin", r => { const o = [], k = 25; for (let i = 0; i + k <= r.share.length; i += k) { let s = 0; for (let j = i; j < i + k; j++) s += r.share[j]; o.push([i + k / 2, s / k]); } return o; }, [0, 0.25, 0.5, 0.75, 1], pct, v => v);
    hist(live() || R);
  }
  function curves(id, title, get, ticks, fmt, map) {
    const svg = $(id); if (!svg) return; svg.innerHTML = ""; const mu = css("--muted"), x0 = 44, x1 = 322, y0 = 26, y1 = 166, X = s => x0 + s / 1500 * (x1 - x0), Y = v => y1 - Math.min(1.02, Math.max(0, map(v))) * (y1 - y0);
    txt(svg, { x: 4, y: 14, "font-size": 12.5 }, title);
    ticks.forEach(v => { svgEl("line", { x1: x0, x2: x1, y1: Y(v), y2: Y(v), stroke: css("--line"), "stroke-width": 0.7 }, svg); txt(svg, { x: x0 - 5, y: Y(v) + 4, "text-anchor": "end", "font-size": 11, fill: mu }, fmt(v)); });
    [0, 500, 1000, 1500].forEach(s => txt(svg, { x: X(s), y: y1 + 15, "text-anchor": s === 1500 ? "end" : "middle", "font-size": 11, fill: mu }, s === 1500 ? "step 1,500" : comma(s)));
    const list = runs.slice(); if (J) list.push(live());
    if (!list.length) { txt(svg, { x: (x0 + x1) / 2, y: 100, "text-anchor": "middle", "font-size": 12, fill: mu }, "press Train"); return; }
    list.forEach(r => { const pts = get(r); if (!pts.length) return; const sel = r.live || (!J && key(r.k) === key(cur()));
      svgEl("path", { d: pts.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(""), fill: "none", stroke: css(COL[r.k.rule]), "stroke-width": sel ? 2.8 : 1.5, "stroke-dasharray": r.k.noise > 0 ? "5 3" : "0", opacity: sel ? 1 : 0.75 }, svg); });
  }
  function hist(r) {
    const svg = $("#s83C4"); if (!svg) return; svg.innerHTML = ""; const mu = css("--muted"), x0 = 12, x1 = 322, y0 = 44, y1 = 166;
    txt(svg, { x: 4, y: 14, "font-size": 12.5 }, "distances between new-class images");
    svgEl("line", { x1: x0, x2: x1, y1, y2: y1, stroke: css("--line") }, svg);
    if (!r) { txt(svg, { x: 166, y: 100, "text-anchor": "middle", "font-size": 12, fill: mu }, "press Train"); return; }
    const e = r.ev[r.ev.length - 1], mx = Math.max(...e.hp, ...e.hn), w = (x1 - x0) / 40;
    [[e.hn, "--bad"], [e.hp, "--good"]].forEach(([h, c]) => h.forEach((v, i) => { if (v > 0) svgEl("rect", { x: x0 + i * w, y: y1 - v / mx * (y1 - y0), width: w - 0.6, height: v / mx * (y1 - y0), fill: css(c), "fill-opacity": 0.5 }, svg); }));
    [0, 0.5, 1].forEach(f => txt(svg, { x: x0 + f * (x1 - x0), y: y1 + 15, "text-anchor": f === 0 ? "start" : f === 1 ? "end" : "middle", "font-size": 11, fill: mu }, (f * e.hr).toFixed(1)));
    txt(svg, { x: 4, y: 31, "font-size": 11.5, fill: css("--good") }, `same class, mean ${e.dp.toFixed(e.dp < 0.1 ? 4 : 2)}`); txt(svg, { x: 326, y: 31, "text-anchor": "end", "font-size": 11.5, fill: css("--bad") }, `different, mean ${e.dn.toFixed(e.dn < 0.1 ? 4 : 2)}`);
  }
  function legend() { $("#s83Leg").innerHTML = Object.keys(CFG).map(k => `<span class="rs-key"><i style="border-top:4px solid ${css(COL[k])};width:16px"></i>${NAME[k]}</span>`).join("") + `<span class="rs-key"><i style="border-top:2px dashed ${css("--ink")};width:16px"></i>dashed: wrong labels in the training set</span>`; }
  function init() {
    segInit("s83Rule", 1, v => { rule = RULES[v]; render(); }); segInit("s83Seed", seed, v => { seed = +v; render(); });
    $("#s83Nz").addEventListener("input", e => { noise = +e.target.value / 10; render(); });
    $("#s83Run").addEventListener("click", () => start([cur()]));
    $("#s83All").addEventListener("click", () => start(["random", "semi", "hard", "all"].map(r => ({ rule: r, noise, seed }))));
    $("#s83Stop").addEventListener("click", () => { stop(); render(); });
    Course.onCleanup(stop); buttons(false); legend(); render();
  }
  return { init, render: () => { legend(); render(); }, runs };
})();

/* ================= distances on a sphere, and what each rule picks ================= */
const Sph = (function () {
  const Q = 4096, NA = 4000, COL = { random: "--muted", hardest: "--bad", semi: "--accent", dist: "--good" }, NM = { random: "random", hardest: "hardest", semi: "semi-hard", dist: "distance-weighted" };
  let n = 128, M = 68; const cache = {};
  const logq = (d, k) => (k - 2) * Math.log(d) + (k - 3) / 2 * Math.log(1 - d * d / 4);
  /* quantile table of the pairwise-distance density on the unit sphere in R^k */
  function table(k) {
    if (cache[k]) return cache[k]; const G = 40000, ds = [], ws = []; let mx = -1e9;
    for (let i = 0; i < G; i++) { const d = 2 * (i + 0.5) / G, l = logq(d, k); ds.push(d); ws.push(l); if (l > mx) mx = l; }
    let s = 0; for (let i = 0; i < G; i++) { ws[i] = Math.exp(ws[i] - mx); s += ws[i]; }
    const T = new Float64Array(Q), lw = new Float64Array(Q); let c = 0, j = 0, mean = 0;
    for (let i = 0; i < G; i++) { c += ws[i] / s; mean += ds[i] * ws[i] / s; while (j < Q && (j + 0.5) / Q <= c) T[j++] = ds[i]; } while (j < Q) T[j++] = 2;
    let sd = 0; for (let i = 0; i < G; i++) sd += (ds[i] - mean) ** 2 * ws[i] / s;
    let m2 = -1e9; for (let i = 0; i < Q; i++) { lw[i] = -logq(Math.min(1.99999, Math.max(0.5, T[i])), k); if (lw[i] > m2) m2 = lw[i]; }
    return cache[k] = { T, W: lw.map(v => Math.exp(v - m2)), mean, sd: Math.sqrt(sd) };
  }
  function sim(dap, al) {
    const { T, W } = table(n), u = rngU(5), out = { random: [], hardest: [], semi: [], dist: [] }, id = new Int32Array(M);
    for (let a = 0; a < NA; a++) { let mn = Q, sb = Q, tot = 0;
      for (let j = 0; j < M; j++) { const i = Math.floor(u() * Q); id[j] = i; if (i < mn) mn = i; const d = T[i]; if (d > dap && d < dap + al && i < sb) sb = i; tot += W[i]; }
      out.random.push(T[id[0]]); out.hardest.push(T[mn]); if (sb < Q) out.semi.push(T[sb]);
      let r = u() * tot, j = 0; while (j < M - 1 && (r -= W[id[j]]) > 0) j++; out.dist.push(T[id[j]]); }
    return out;
  }
  function render() {
    const dap = +$("#s83Dap").value, al = 0.2, S = sim(dap, al), tb = table(n), svg = $("#s83Sph"); $("#s83DapO").textContent = dap.toFixed(2); svg.innerHTML = "";
    const mu = css("--muted"), x0 = 14, x1 = 346, X = d => x0 + d / 2 * (x1 - x0), rows = ["random", "hardest", "semi", "dist"], H = 46, B = 80;
    svgEl("rect", { x: X(dap), y: 20, width: Math.max(0, X(Math.min(2, dap + al)) - X(dap)), height: rows.length * (H + 13) + 4, fill: css("--hot"), "fill-opacity": 0.14 }, svg);
    txt(svg, { x: Math.min(346, Math.max(120, X(dap + al))), y: 14, "text-anchor": "end", "font-size": 11.5, fill: css("--hot") }, "semi-hard band");
    rows.forEach((r, k) => { const y1 = 24 + H + k * (H + 13), h = new Float64Array(B); S[r].forEach(d => { h[Math.min(B - 1, Math.floor(d / 2 * B))]++; }); const mx = Math.max(1, ...h), w = (x1 - x0) / B;
      svgEl("line", { x1: x0, x2: x1, y1, y2: y1, stroke: css("--line") }, svg);
      h.forEach((v, i) => { if (v) svgEl("rect", { x: x0 + i * w, y: y1 - v / mx * (H - 6), width: w - 0.4, height: v / mx * (H - 6), fill: css(COL[r]), "fill-opacity": 0.85 }, svg); });
      txt(svg, { x: x0, y: y1 - H + 14, "font-size": 12, "font-weight": 600, fill: css(COL[r]) }, NM[r]); });
    const yb = 24 + rows.length * (H + 13) + 2; [0, 0.5, 1, 1.5, 2].forEach(d => txt(svg, { x: X(d), y: yb, "text-anchor": d === 0 ? "start" : d === 2 ? "end" : "middle", "font-size": 11, fill: mu }, d.toFixed(1)));
    txt(svg, { x: (x0 + x1) / 2, y: yb + 15, "text-anchor": "middle", "font-size": 11.5, fill: mu }, "distance from the anchor to the chosen negative");
    const sm = r => { const v = S[r].slice().sort((a, b) => a - b); return v.length ? { m: v.reduce((a, b) => a + b, 0) / v.length, a: v[Math.floor(0.05 * v.length)], b: v[Math.floor(0.95 * v.length)], n: v.length } : null; };
    const cell = r => { const s = sm(r); return s ? [NM[r], s.m.toFixed(2), `90% between ${s.a.toFixed(2)} and ${s.b.toFixed(2)}`] : [NM[r], "none", "no negative in the band"]; };
    const se = cell("semi"); se[2] = `${pct(S.semi.length / NA, S.semi.length && S.semi.length < NA * 0.02 ? 1 : 0)} of anchors find one` + (S.semi.length ? "; mean shown" : "");
    $("#s83SphRes").innerHTML = resCells([["All pairs", `${tb.mean.toFixed(3)} ± ${tb.sd.toFixed(3)}`, `limit: 1.414 ± ${(1 / Math.sqrt(2 * n)).toFixed(3)}`], cell("random"), cell("hardest"), se, cell("dist")]);
  }
  function init() { segInit("s83Dim", n, v => { n = +v; render(); }); segInit("s83M", M, v => { M = +v; render(); }); $("#s83Dap").addEventListener("input", render); render(); }
  return { init, render };
})();

/* ================= practice data ================= */
const CARDS = [
  ["Triplet loss", "[d(a,p) − d(a,n) + α]₊: the positive must be closer than the negative by α. It constrains the order of distances, not their size."],
  ["Easy, semi-hard, hard", "Easy: d(a,n) ≥ d(a,p) + α, loss 0. Semi-hard: right order, inside the margin, loss below α. Hard: wrong order, loss at least α. It describes a triplet under the current network, not an image."],
  ["Triplet gradients (squared distances)", "Positive: 2(f_p − f_a). Negative: 2(f_a − f_n). Anchor: 2(f_n − f_p). They sum to zero. The push on a negative fades as 2·d(a,n); with plain distances it has length 1."],
  ["P × K batch", "P classes with K images each. Triplets: PK·(K − 1)·(P − 1)K. For P = 18, K = 4: 72 images, 14,688 triplets, one distance matrix."],
  ["Batch-all and batch-hard", "Batch-all: every triplet, averaged over the violating ones. Batch-hard: per anchor, farthest positive and nearest negative. Hermans' LuNet at margin 0.2: random 41.7%, batch-all (≠0) 64.3%, batch-hard 65.3% mAP."],
  ["When does hard mining collapse?", "If the selected triplets are in the wrong order on average (mean of d⁺ − d⁻ above 0), shrinking all embeddings lowers the loss. Semi-hard triplets always have the right order, so they never pull toward collapse."],
  ["Signs of collapse", "Loss stuck at α (or ln 2 = 0.693 with the soft margin), 100% of triplets violating, spread and mean distances near 0. Recall@K does not show it: ranking ignores scale."],
  ["Wrong labels and batch-hard", "With a share ρ of wrong labels, a random positive pair is spoiled with probability 1 − (1 − ρ)², a batch-hard one with about 1 − (1 − ρ)^K. ρ = 10%, K = 4: 19% against 34%."],
  ["Distances on a sphere", "q(d) ∝ d^(n−2)(1 − d²/4)^((n−3)/2). Mean about √2, standard deviation about 1/√(2n): 0.0625 for n = 128. Distance-weighted sampling draws negatives with weight 1/q, capped."],
  ["N-pair to InfoNCE to proxies", "Triplet → log(1 + Σₙ e^(aᵀn − aᵀp)), a softmax over candidates → unit vectors and a temperature give InfoNCE → class vectors instead of images give Proxy-NCA and the normalized softmax."],
  ["Cross-batch memory", "Embeddings drift slowly after warm-up, so past batches can serve as extra pairs. Contrastive loss on Online Products: 64.0% → 77.8% Recall@1, for a few MB of vectors."],
  ["Recall@K and MAP@R", "Recall@K: share of queries with at least one correct result in the top K. MAP@R: precision averaged over the correct results among the R nearest, divided by R. Correct at ranks 1 and 10 of R = 10: Recall@1 100%, MAP@R 12%."],
  ["A Metric Learning Reality Check", "Same backbone, size, augmentation and class-level cross-validation for all losses: gains since 2006 are far smaller than claimed. CUB200 P@1: contrastive 68.1, ArcFace 67.5, triplet 64.2."]
];

const QS = [
  { id: "loss", type: "numeric", diff: 1,
    stem: "<p>Triplet loss with plain distances and margin α = 0.3: \\(d(a,p) = 0.7\\) and \\(d(a,n) = 0.8\\). What is the loss?</p>",
    answer: 0.2, tol: 0.001, unit: "",
    mistakes: { "0": "The order is right, but the margin is not met: the negative would have to be at 1.0 or beyond.", "0.4": "That adds the margin to d(a,n) − d(a,p). The formula is d(a,p) − d(a,n) + α.", "0.1": "That is d(a,n) − d(a,p), without the margin.", "0.15": "That uses squared distances: 0.49 − 0.64 + 0.3. The question asks for plain ones." },
    explain: "<p>\\([0.7 - 0.8 + 0.3]_+ = 0.2\\). The triplet is semi-hard, so its loss lies between 0 and α.</p>" },
  { id: "cat", type: "single", diff: 1,
    stem: "<p>With α = 0.2 and \\(d(a,p) = 0.5\\), which negative is semi-hard?</p>",
    options: [
      ["One at distance 0.40", "It is closer than the positive, so the order is wrong: a hard triplet, with loss 0.3."],
      ["One at distance 0.62", "Correct. It is farther than the positive (0.5) but not by the full margin (0.7). The loss is 0.08."],
      ["One at distance 0.75", "It is beyond 0.5 + 0.2 = 0.7, so the triplet is easy and gives no gradient."],
      ["Any negative the network confuses with the positive", "Semi-hard has an exact meaning: right order, inside the margin. A confused negative is usually a hard one."]
    ], correct: [1], explain: "<p>Semi-hard means \\(d(a,p) \\lt d(a,n) \\lt d(a,p) + \\alpha\\). FaceNet selected such negatives for all anchor–positive pairs.</p>" },
  { id: "pk", type: "numeric", diff: 1,
    stem: "<p>A batch has P = 8 classes with K = 4 images each. How many triplets (anchor, positive, negative) does it contain?</p>",
    answer: 2688, tol: 0.5, unit: "triplets",
    mistakes: { "32": "That is the number of anchors, and of batch-hard terms.", "96": "That is anchors × positives. Multiply by the 28 negatives of each anchor.", "896": "That is anchors × negatives. Multiply by the 3 positives.", "3584": "That uses 4 positives. The anchor is not its own positive: K − 1 = 3." },
    explain: "<p>\\(PK\\,(K-1)\\,(P-1)K = 32 \\cdot 3 \\cdot 28 = 2{,}688\\).</p>" },
  { id: "relative", type: "single", diff: 1,
    stem: "<p>What does the triplet loss ask for that the contrastive loss does not?</p>",
    options: [
      ["It asks only that positives come before negatives by a margin, so each class may keep its own spread", "Correct. The contrastive loss uses one absolute distance for all negatives and pulls all positives toward zero."],
      ["It asks for no negatives, only pairs of similar images", "It needs a negative in every term. Losses without negatives are lesson 11.3."],
      ["It asks for calibrated distances, so one global threshold works for every class", "The opposite. Only the order around each anchor is constrained, so distances of different anchors need not be comparable."],
      ["It asks for class labels, while the contrastive loss works with pairs", "Both work with pair information. A triplet can come from any 'a is more like p than n' statement."]
    ], correct: [0], explain: "<p>Relative constraints fit ranking. For verification with one threshold (8.1, 8.2) this freedom is a drawback.</p>" },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put one training step with batch-hard mining in order.</p>",
    items: ["Draw P classes and K images of each", "Embed all PK images in one forward pass", "Compute the PK × PK matrix of distances", "For each anchor, take the farthest positive and the nearest negative", "Average the hinge or soft-margin terms and backpropagate"],
    start: [2, 4, 0, 3, 1],
    explain: "<p>Everything after the forward pass works on one small matrix, which is why online mining costs almost nothing compared with the network.</p>" },
  { id: "gapcrit", type: "single", diff: 3,
    stem: "<p>You train with batch-hard triplets from random initialization. The mean of \\(d^+ - d^-\\) over the selected triplets is +0.4. What does the shrinking argument (M3) predict?</p>",
    options: [
      ["Shrinking all embeddings lowers the loss, so training is pulled toward a point where the loss equals α", "Correct. Near a small scale s the loss is α + s·x̄. With x̄ = +0.4 a smaller s means a smaller loss."],
      ["The loss will diverge, because positive values of d⁺ − d⁻ grow without limit", "On the unit sphere distances are at most 2. And the gradient reduces the loss; it does not make it grow."],
      ["Nothing special: the hinge is active, which is what mining is for", "Active is good, but the sign matters. Semi-hard triplets are active too, with d⁺ − d⁻ below 0, and those push the embeddings apart."],
      ["The embeddings will spread out, because negatives are pushed away", "Negatives are pushed, but positives are pulled over larger distances. On average over these triplets the pull wins."]
    ], correct: [0], explain: "<p>In the lab the untrained networks have +0.36 to +0.53 under batch-hard and −0.24 to −0.16 over all triplets. All batch-hard runs shrink at first, and on clean labels they come back once the mean turns negative.</p>" },
  { id: "recallscale", type: "single", diff: 2,
    stem: "<p>In the lab, a batch-hard run ends with its embeddings shrunk to 4% of their starting spread and a loss of exactly α, but Recall@1 on new classes has risen from 20% to 65%. How can both be true?</p>",
    options: [
      ["Recall@1 was computed on the training classes", "It is computed on 40 classes that were never trained on."],
      ["The loss is stuck because the learning rate is zero", "The network is changing: recall more than triples. The loss sits at α because all distances are near 0."],
      ["Recall@1 depends only on the order of distances, so it does not notice that all of them are tiny", "Correct. Inside the small cloud the classes are better separated than before, relative to its size. A fixed threshold or an 8-bit index would notice."],
      ["A loss of α means that every triplet meets the margin exactly", "Meeting the margin gives loss 0. A loss of α means d(a,p) ≈ d(a,n)."]
    ], correct: [2], explain: "<p>Always pair a ranking metric with a scale-sensitive one: the spread, mean distances, or recall after quantization.</p>" },
  { id: "noise", type: "numeric", diff: 2,
    stem: "<p>5% of the labels are wrong. In a batch with K = 8 images per class, what is the probability that at least one of the 8 images carrying an anchor's label is wrong, so that batch-hard is likely to build a wrong positive pair? Answer in percent.</p>",
    answer: 33.7, tol: 0.6, unit: "%",
    mistakes: { "5": "That is the chance for one image. Batch-hard needs all 8 to be right.", "40": "That adds 8 × 5%. Probabilities of independent events do not add like that: 1 − 0.95⁸.", "9.75": "That is a random pair: 1 − 0.95². Batch-hard searches all K images for the farthest.", "66.3": "That is the chance that all 8 are right." },
    explain: "<p>\\(1 - 0.95^8 = 33.7\\%\\). With K = 4 it is 18.5%, and for a random pair 9.75%. Larger K means harder positives and more exposure to noise.</p>" },
  { id: "avg", type: "single", diff: 2,
    stem: "<p>Late in training 2% of the triplets in a batch violate the margin. You use batch-all. What does averaging over only the violating triplets change?</p>",
    options: [
      ["Nothing, because the zero terms have no gradient anyway", "They have no gradient, but they count in the denominator. The mean over all triplets is 50 times smaller."],
      ["It turns batch-all into batch-hard", "Batch-hard keeps one triplet per anchor. Here all violating ones still count equally."],
      ["It removes the effect of wrong labels", "It strengthens it: triplets with wrong labels stay violated to the end, so their share among the non-zero terms grows."],
      ["It keeps the gradient of the informative triplets about 50 times larger than a mean over all triplets would", "Correct. 1/0.02 = 50. Hermans et al. saw 60.5% → 64.3% mAP from this change at margin 0.2."]
    ], correct: [3], explain: "<p>In the lab with 10% wrong labels, over half of the violating batch-all triplets contain a wrong label by the end of training.</p>" },
  { id: "sphere", type: "single", diff: 2,
    stem: "<p>Embeddings are 128-dimensional unit vectors, spread evenly. You draw negatives at random. What are they like?</p>",
    options: [
      ["Almost all are at distance about 1.41 ± 0.06, so they are easy and nearly identical in difficulty", "Correct. The mean is close to √2 and the standard deviation about 1/√(2·128) = 0.0625."],
      ["Their distances are uniform between 0 and 2", "In high dimension distances concentrate. Only in 3 dimensions is the spread wide (0.47)."],
      ["Most are close to the anchor, so random sampling is already hard mining", "Fewer than 1 in 1,000 is closer than 1.2."],
      ["Most are near distance 2, the opposite pole", "Opposite points are as rare as identical ones. Most directions are almost orthogonal."]
    ], correct: [0], explain: "<p>This is the starting point of distance-weighted sampling: weight each negative by the inverse of how common its distance is.</p>" },
  { id: "npair", type: "single", diff: 3,
    stem: "<p>Which steps turn the N-pair loss \\(\\log(1 + \\sum_n e^{f_a^\\top f_n - f_a^\\top f_p})\\) into InfoNCE?</p>",
    options: [
      ["Replace the sum by a maximum and add a margin", "That goes back toward a batch-hard triplet loss."],
      ["Replace the negatives by one learnable vector per class", "That gives a proxy loss or a normalized softmax classifier."],
      ["Normalize the embeddings to unit length and divide the similarities by a temperature", "Correct. The loss is already a softmax cross-entropy over the candidates; pull e^{−aᵀp} out of the sum to see it."],
      ["Remove the positive from the denominator", "The 1 inside the log is the positive. InfoNCE keeps it. Proxy-NCA is the one that leaves it out."]
    ], correct: [2], explain: "<p>Sohn did not normalize, because dot products of unit vectors without a temperature are too small as logits. The temperature solves that (lesson 11.2).</p>" },
  { id: "code", type: "code", diff: 3,
    stem: "<p>This batch-hard loss gives a value, but the model does not improve. What is wrong?</p><pre><code>D = torch.cdist(emb, emb)                      # B x B\nsame = labels[:, None] == labels[None, :]\nd_pos = (D * same).max(dim=1).values\nd_neg = (D * ~same).min(dim=1).values\nloss = F.relu(d_pos - d_neg + 0.2).mean()</code></pre>",
    options: [
      ["cdist returns plain distances, but the triplet loss needs squared ones", "Both forms are used. Hermans et al. prefer plain distances."],
      ["The masked entries become 0, so the minimum over negatives is always 0 (the anchor itself or a positive)", "Correct. Use a large value for the masked entries, for example D.masked_fill(same, float('inf')).min(dim=1). The max is safe, because 0 never wins against a real positive distance."],
      ["The diagonal must be removed before taking the max", "The diagonal is 0 and cannot be the farthest positive, unless the class has only one image in the batch."],
      ["relu must be replaced by softplus", "The hinge is fine. The gradient is wrong because d_neg is constant."]
    ], correct: [1], explain: "<p>With d_neg = 0 the loss is mean(d_pos) + 0.2. It only pulls positives together, and nothing pushes: a direct road to collapse. The loss then settles at the margin, 0.2.</p>" },
  { id: "eval", type: "multi", diff: 2,
    stem: "<p>Which of these make a comparison of two metric-learning losses fair? Select all that apply.</p>",
    options: [
      ["Same backbone, embedding size, image size and augmentation", "Correct. The pretrained backbone alone moved Recall@1 on CUB200 from 41.1% to 51.1%."],
      ["Hyperparameters of both losses searched with the same budget, on held-out classes", "Correct. Tuning one loss only, or tuning on the test set, was a main flaw found by the reality check."],
      ["Several runs with a confidence interval", "Correct. Many claimed gains are of the size of the variation between runs."],
      ["Best test accuracy over all epochs, reported for both", "This is feedback from the test set, even if both sides do it. It favours the noisier method."],
      ["A validation set of new images from the training classes", "It measures the wrong thing. The test asks about new classes, so validation must hold out classes."]
    ], correct: [0, 1, 2], explain: "<p>Musgrave et al. used cross-validation over classes, 50 rounds of search per loss, and 10 runs.</p>" },
  { id: "mapr", type: "numeric", diff: 3,
    stem: "<p>A query has R = 4 other images of its class. Among its 4 nearest neighbours, those at ranks 1 and 3 are correct. What is MAP@R? (Give a number between 0 and 1.)</p>",
    answer: 0.4167, tol: 0.006, unit: "",
    mistakes: { "0.5": "That is R-precision, 2 correct out of 4. MAP@R also uses their positions.", "0.8333": "That averages the precisions over the 2 correct results. MAP@R divides by R = 4, so missed images count.", "1": "That is Recall@1: the first result is correct." },
    explain: "<p>Precision at rank 1 is 1/1, at rank 3 it is 2/3. \\(\\text{MAP@}R = (1 + 2/3)/4 = 0.417\\).</p>" }
];

const OES = [
  { id: "oemine", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Explain the triplet loss and why it needs mining. Compare random, semi-hard, batch-all and batch-hard selection, and say when each fails.",
    model: "<p><b>Loss.</b> [d(a,p) − d(a,n) + α]₊ asks for an order with a margin, not for fixed distances, so classes may keep different spreads.</p><p><b>Why mining.</b> A dataset of 100,000 images in classes of 20 has about 1.9 · 10¹¹ triplets. After the first epochs almost all meet the margin and give zero gradient. In high dimension random negatives sit near distance √2, so random selection sees only easy ones. The useful triplets have to be found, and found again as the network changes.</p><p><b>In a P × K batch</b> one distance matrix holds PK(K − 1)(P − 1)K triplets. <b>Batch-all</b> uses all of them and must average over the violating ones, or its gradient fades. <b>Batch-hard</b> takes the farthest positive and nearest negative per anchor: a strong signal, but it seeks out wrong labels and can collapse the embedding. <b>Semi-hard</b> (FaceNet) takes negatives beyond the positive but inside the margin: stable, because the order is always right, but the band empties late in training.</p><p><b>Offline mining</b> over the whole set is costly, goes stale, and mostly finds label errors.</p>",
    must: ["States the loss as an order constraint with a margin", "Explains that most triplets are easy and give no gradient", "Describes batch-hard and semi-hard selection correctly"],
    nice: ["Averages batch-all over non-zero terms, and says why", "Counts the triplets of a P × K batch"],
    senior: ["Links the choice to label quality and to how good the starting features are"],
    flags: ["Says the hardest negatives are always best", "Thinks hard or easy is a fixed property of an image"],
    follow: ["Which K would you use, and why?", "Why does offline mining find label errors?", "What does distance-weighted sampling add?"] },
  { id: "oegrad", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradients of the triplet loss. Then show under which condition hard mining pulls the embedding toward a single point.",
    model: "<p><b>Gradients</b> for squared distances and an active triplet: ∂L/∂f_p = 2(f_p − f_a), ∂L/∂f_n = 2(f_a − f_n), ∂L/∂f_a = 2(f_n − f_p). They sum to zero. The push on the negative has length 2·d(a,n), so it fades for the closest negatives. With plain distances it has length 1.</p><p><b>At the collapsed point</b> f(x) = c all distances are 0, every triplet has loss α, and with squared distances all gradients are 0: a stationary point that is not a minimum.</p><p><b>Does it attract?</b> Scale the embeddings around c by a small s. All hinges are active, and the loss is α + s·x̄, where x̄ is the mean of d(a,p) − d(a,n) over the selected triplets. If x̄ is above 0, shrinking lowers the loss. Semi-hard triplets have x below 0 by definition, so they always push outward. Batch-hard takes a max minus a min, so x̄ is positive at the start of training, and stays positive if some positives are mislabelled.</p><p><b>So:</b> warm up with semi-hard or classification, use plain distances, clean the labels, and log x̄.</p>",
    must: ["Correct signs and factors of the three gradients", "Loss α at the collapsed point", "Shrinking helps when the selected triplets are in the wrong order on average"],
    nice: ["Compares squared and plain distances", "Notes that the gradients sum to zero"],
    senior: ["Notes the limit of the argument: the order inside the cloud improves too, so the scale can recover"],
    flags: ["Claims the loss is 0 at collapse", "Says that normalization makes collapse impossible"],
    follow: ["What value does the soft-margin loss take at collapse?", "Why can Recall@1 stay high during a shrink?", "How do the negatives of InfoNCE prevent collapse?"] },
  { id: "oedebug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "You fine-tune a product-retrieval model with batch-hard triplets, α = 0.2, on unit vectors. After 2,000 steps the loss sits at 0.200. Recall@1 on validation looks acceptable, but in the staging system, with an 8-bit index and a fixed distance threshold, almost everything matches everything. What happened, and what do you do?",
    model: "<p><b>Reading the signs.</b> A loss equal to α means d(a,p) ≈ d(a,n) for the selected triplets. Everything matching under a fixed threshold means that all distances are small. Recall@1 looks fine because it ignores scale. This is a collapsed, or strongly shrunken, embedding.</p><p><b>Confirm it.</b> Compute the spread of the embeddings, the mean positive and negative distances and the share of violating triplets (it will be near 100%), and compare Recall@1 before and after 8-bit rounding.</p><p><b>Find the cause.</b> Measure the mean of d⁺ − d⁻ over the mined triplets with the <i>starting</i> weights. If it is positive, batch-hard was pulling inward from step 1. Then look at the images that are most often the hardest positive or negative: the same item under two product ids, two items under one id, placeholder images. Check the sampler (K at least 2, no repeated image) and the mask code (a masked minimum that returns 0 gives the same symptom).</p><p><b>Fix.</b> Clean or merge the ids first. Restart from the pretrained weights with semi-hard mining or a proxy loss, and move to batch-hard only when d⁺ − d⁻ is negative on average. Add the spread to the dashboard and make the staging metric (recall in the real index) part of model selection.</p>",
    must: ["Identifies collapse from the loss being equal to α", "Explains why Recall@1 does not show it", "Names wrong labels or hard mining from weak features as the cause"],
    nice: ["Checks the masking code and the sampler", "Uses mining statistics to find bad product ids"],
    senior: ["Selects models with a metric that includes the real index and threshold"],
    flags: ["Only lowers the learning rate", "Rescales the embeddings and ships it"],
    follow: ["Would the soft margin have prevented it?", "How would you find duplicated product ids at scale?", "Which alert would have caught this in the first 200 steps?"] },
  { id: "oecompare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare triplet (batch-hard), N-pair or InfoNCE, cross-batch memory, and proxy or margin-softmax losses. Which would you choose for (a) 5 million labelled faces of 100,000 people, (b) 40,000 products with 3 photos each, (c) click logs that only say 'A is more similar to Q than B'?",
    model: "<p>The useful axis is <b>what each sample is compared with</b>.</p><ul><li><b>Batch-hard triplet:</b> two images of the batch, all the weight on the hardest. Needs P × K batches; sensitive to noise.</li><li><b>N-pair / InfoNCE:</b> all negatives of the batch with softmax weights; the temperature sets the hardness. Wants many negatives.</li><li><b>Cross-batch memory:</b> the same losses with thousands of stored embeddings; works because embeddings drift slowly after warm-up.</li><li><b>Proxies / margin softmax:</b> one learned vector per class; no mining, every class seen at each step; needs class labels and enough images per class; memory grows with the number of classes.</li></ul><p><b>(a)</b> 50 images per person and class labels: margin softmax (8.4). <b>(b)</b> 3 photos per product: a pair loss with a memory, or proxies with strong regularization; test both on held-out products. Merge duplicates first. <b>(c)</b> Only relative judgments: triplets are the natural fit, because there is no class to attach a proxy to; clicks are noisy, so avoid the hardest mining and weight by confidence.</p><p>In controlled comparisons well-tuned losses are mostly within a few points of each other, so label type, scale and noise should decide.</p>",
    must: ["Says what each loss compares a sample with", "A different, justified choice for each of the three cases", "Triplets for relative labels in (c)"],
    nice: ["Slow drift as the condition for a memory", "Memory cost of proxies with many classes"],
    senior: ["Uses the reality-check evidence to put data and backbone before the loss"],
    flags: ["Names one loss for all three cases", "Proposes a classifier for the click logs without defining classes"],
    follow: ["How large may the memory be before stale entries hurt?", "How would you handle new products every day?", "When would you add a triplet loss to a classifier?"] },
  { id: "oepaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "A new paper claims +4 points Recall@1 on CUB200 over the triplet loss with a new loss function. You are asked whether the team should switch. What do you look for in the paper, and what do you run yourself?",
    model: "<p><b>In the paper.</b> (1) Is the baseline equal? Backbone, embedding size, image size, augmentation, batch size, frozen BatchNorm. Backbone alone moved untrained features on CUB200 from 41% to 51%. (2) Was the triplet baseline tuned with the same budget, and with which mining rule? In Roth et al. the rule alone is worth 4 to 10 points. (3) How were epoch and hyperparameters chosen? Without held-out <i>classes</i>, the test set was probably used. (4) Is there a confidence interval over seeds? (5) Is there MAP@R, or only Recall@1? (6) Does it hold on Online Products, or only on two small sets?</p><p><b>Context.</b> In the reality check, the 2006 contrastive loss scored 68.1% P@1 on CUB200 and the best newer losses 67 to 68%, so 4 points over a <i>triplet</i> baseline (64.2%) is roughly the distance between the triplet loss and other well-tuned old losses.</p><p><b>What I run.</b> Our own data, split by class. Baselines: the current loss with tuned mining, a normalized softmax, and the new loss, with equal search budgets and at least three seeds. I measure recall in our real index, robustness to a few percent of wrong labels, and training cost. I would switch only if the gain is clear of the seed variation and worth the added complexity.</p>",
    must: ["Checks equal backbone, size and augmentation", "Checks tuning on held-out classes rather than on the test set", "Runs a fair comparison on the team's own data"],
    nice: ["Asks which mining rule the baseline used", "Asks for MAP@R and confidence intervals"],
    senior: ["Knows the reality-check numbers well enough to judge the size of the claim", "Includes noise tolerance and operating cost in the decision"],
    flags: ["Accepts the number because the paper is peer reviewed", "Dismisses the paper without a test"],
    follow: ["Why is CUB200 a weak basis for this decision?", "How many seeds do you need for a 1-point difference?", "What would convince you to change the backbone instead?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m08-l03",
  setup() {
    Tm.init(); Tc.init(); Lab.init(); Sph.init();
    Course.onTheme(() => { Tm.render(); Lab.render(); Sph.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
