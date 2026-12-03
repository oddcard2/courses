/* Lesson 0.5 · Convolution from first principles */
(function () {
"use strict";
const { $, $$, css, fmt, compact, sci, svgEl, segInit } = Course.util;

/* ================= dense vs conv diagrams ================= */
function drawConnectivity() {
  const nIn = 7, nOut = 5;
  const xIn = i => 30 + i * 40, xOut = i => 70 + i * 40;
  const yIn = 160, yOut = 30;
  const colors = [css("--accent"), css("--hot"), css("--w3")];
  [["svgDense", true], ["svgConv", false]].forEach(([id, dense]) => {
    const svg = document.getElementById(id); svg.innerHTML = "";
    for (let o = 0; o < nOut; o++) {
      for (let i = 0; i < nIn; i++) {
        const m = i - o;
        if (dense) svgEl("line", { x1: xOut(o), y1: yOut, x2: xIn(i), y2: yIn, stroke: css("--muted"), "stroke-opacity": 0.35, "stroke-width": 1 }, svg);
        else if (m >= 0 && m < 3) svgEl("line", { x1: xOut(o), y1: yOut, x2: xIn(i), y2: yIn, stroke: colors[m], "stroke-width": 2 }, svg);
      }
    }
    for (let i = 0; i < nIn; i++) svgEl("circle", { cx: xIn(i), cy: yIn, r: 8, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    for (let o = 0; o < nOut; o++) svgEl("circle", { cx: xOut(o), cy: yOut, r: 8, fill: css("--accent-soft"), stroke: css("--accent"), "stroke-width": 1.2 }, svg);
    const t1 = svgEl("text", { x: 4, y: yIn + 26 }, svg); t1.textContent = "inputs x";
    const t2 = svgEl("text", { x: 4, y: yOut - 14 }, svg); t2.textContent = "outputs y";
  });
}

/* ================= conv stepper ================= */
const Stepper = (function () {
  const X = [[3,0,1,2,7,4],[1,5,8,9,3,1],[2,7,2,5,1,3],[0,1,3,1,7,8],[4,2,1,6,2,8],[2,4,5,2,3,9]];
  const KER = {
    vertical: [[1,0,-1],[1,0,-1],[1,0,-1]],
    horizontal: [[1,1,1],[0,0,0],[-1,-1,-1]],
    box: [[1,1,1],[1,1,1],[1,1,1]],
    identity: [[0,0,0],[0,1,0],[0,0,0]]
  };
  const N = 6, k = 3;
  const st = { kernel: "vertical", s: 1, p: 0, d: 1, flip: false, t: 0, filled: 0, timer: null };
  const elIn = $("#stIn"), elK = $("#stK"), elOut = $("#stOut");
  function kernel() {
    const K = KER[st.kernel];
    if (!st.flip) return K;
    return K.map((row, i) => row.map((_, j) => K[k - 1 - i][k - 1 - j]));
  }
  function geom() {
    const P = N + 2 * st.p, keff = st.d * (k - 1) + 1;
    const M = Math.floor((P - keff) / st.s) + 1;
    return { P, keff, M };
  }
  const xp = (r, c) => { const rr = r - st.p, cc = c - st.p; return (rr < 0 || cc < 0 || rr >= N || cc >= N) ? null : X[rr][cc]; };
  function outVal(i, j, K) {
    let s = 0, terms = [];
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) {
      const v = xp(i * st.s + m * st.d, j * st.s + n * st.d);
      const xv = v == null ? 0 : v;
      s += K[m][n] * xv; terms.push(`${xv}·${K[m][n] < 0 ? "(" + K[m][n] + ")" : K[m][n]}`);
    }
    return { s, terms };
  }
  function stop() { if (st.timer) { clearInterval(st.timer); st.timer = null; $("#stPlay").textContent = "Play"; } }
  function render() {
    const { P, keff, M } = geom();
    const K = kernel();
    $("#stPadLbl").textContent = st.p ? `+ padding ${st.p} → ${P}×${P}` : "";
    $("#stKLbl").textContent = st.d > 1 ? `3×3, d=${st.d} (covers ${keff}×${keff})` : "3×3";
    elIn.style.gridTemplateColumns = `repeat(${P}, var(--cell))`;
    elK.style.gridTemplateColumns = `repeat(${k}, var(--cell))`;
    elIn.innerHTML = ""; elK.innerHTML = ""; elOut.innerHTML = "";
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) {
      const c = document.createElement("div"); c.className = "cell k"; c.textContent = K[m][n]; elK.appendChild(c);
    }
    if (M < 1) {
      $("#stOutLbl").textContent = "(empty)";
      $("#stCalc").textContent = "The dilated kernel is larger than the padded input, so there is no valid position. Add padding or reduce dilation.";
      $("#stFormula").innerHTML = formulaHTML(P, keff, M);
      for (let r = 0; r < P; r++) for (let c = 0; c < P; c++) { const v = xp(r, c); const d = document.createElement("div"); d.className = "cell" + (v == null ? " pad" : ""); d.textContent = v == null ? 0 : v; elIn.appendChild(d); }
      return;
    }
    st.t = Math.min(st.t, M * M - 1);
    st.filled = Math.min(Math.max(st.filled, st.t + 1), M * M);
    const oi = Math.floor(st.t / M), oj = st.t % M;
    const taps = new Set();
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) taps.add((oi * st.s + m * st.d) + "," + (oj * st.s + n * st.d));
    const r0 = oi * st.s, c0 = oj * st.s;
    for (let r = 0; r < P; r++) for (let c = 0; c < P; c++) {
      const v = xp(r, c); const d = document.createElement("div");
      let cls = "cell" + (v == null ? " pad" : "");
      if (taps.has(r + "," + c)) cls += " tap";
      else if (r >= r0 && r < r0 + keff && c >= c0 && c < c0 + keff) cls += " span";
      d.className = cls; d.textContent = v == null ? 0 : v; elIn.appendChild(d);
    }
    $("#stOutLbl").textContent = `${M}×${M}`;
    elOut.style.gridTemplateColumns = `repeat(${M}, var(--cell))`;
    for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
      const idx = i * M + j; const d = document.createElement("button");
      d.type = "button";
      d.setAttribute("aria-label", `Output row ${i + 1}, column ${j + 1}`);
      if (idx < st.filled) { d.className = "cell out" + (idx === st.t ? " cur" : ""); d.textContent = outVal(i, j, K).s; }
      else { d.className = "cell out-empty"; d.textContent = "·"; }
      d.addEventListener("click", () => { stop(); st.t = idx; st.filled = Math.max(st.filled, idx + 1); render(); });
      elOut.appendChild(d);
    }
    const { s, terms } = outVal(oi, oj, K);
    $("#stCalc").innerHTML = `y[${oi},${oj}] = ${terms.join(" + ")} = <b>${s}</b>`;
    $("#stFormula").innerHTML = formulaHTML(P, keff, M);
  }
  function formulaHTML(P, keff, M) {
    return `H<sub>out</sub> = ⌊(6 + 2·${st.p} − ${st.d}·(3−1) − 1) / ${st.s}⌋ + 1 = ⌊${P - keff} / ${st.s}⌋ + 1 = <b>${Math.max(M, 0)}</b>`;
  }
  function step(dir) {
    const { M } = geom(); if (M < 1) return;
    st.t = Math.max(0, Math.min(M * M - 1, st.t + dir)); render();
  }
  function reset() { stop(); st.t = 0; st.filled = 1; render(); }
  function init() {
    $("#stKernel").addEventListener("change", e => { st.kernel = e.target.value; render(); });
    segInit("stS", 1, v => { st.s = v; reset(); });
    segInit("stP", 0, v => { st.p = v; reset(); });
    segInit("stD", 1, v => { st.d = v; reset(); });
    $("#stFlip").addEventListener("change", e => { st.flip = e.target.checked; render(); });
    $("#stPrev").addEventListener("click", () => { stop(); step(-1); });
    $("#stNext").addEventListener("click", () => { stop(); step(1); });
    $("#stReset").addEventListener("click", reset);
    $("#stAll").addEventListener("click", () => { stop(); const { M } = geom(); st.filled = M * M; render(); });
    $("#stPlay").addEventListener("click", () => {
      if (st.timer) { stop(); return; }
      const { M } = geom(); if (M < 1) return;
      if (st.t >= M * M - 1) { st.t = 0; st.filled = 1; }
      $("#stPlay").textContent = "Pause";
      st.timer = setInterval(() => {
        const g = geom();
        if (st.t >= g.M * g.M - 1) { stop(); return; }
        st.t++; render();
      }, 650);
    });
    reset();
  }
  return { init, stop };
})();

/* ================= image filter ================= */
const Filter = (function () {
  const PRESETS = [
    { id: "identity", name: "Identity", size: 3, vals: [0,0,0, 0,1,0, 0,0,0], scale: 1, mode: "clamp" },
    { id: "box", name: "Box blur", size: 3, vals: [1,1,1, 1,1,1, 1,1,1], scale: 1/9, mode: "clamp" },
    { id: "gauss", name: "Gaussian 5×5", size: 5, vals: [1,4,6,4,1, 4,16,24,16,4, 6,24,36,24,6, 4,16,24,16,4, 1,4,6,4,1], scale: 1/256, mode: "clamp" },
    { id: "sharpen", name: "Sharpen", size: 3, vals: [0,-1,0, -1,5,-1, 0,-1,0], scale: 1, mode: "clamp" },
    { id: "sobelx", name: "Sobel x", size: 3, vals: [-1,0,1, -2,0,2, -1,0,1], scale: 1, mode: "signed" },
    { id: "sobely", name: "Sobel y", size: 3, vals: [-1,-2,-1, 0,0,0, 1,2,1], scale: 1, mode: "signed" },
    { id: "laplace", name: "Laplacian", size: 3, vals: [0,1,0, 1,-4,1, 0,1,0], scale: 1, mode: "abs" },
    { id: "emboss", name: "Emboss", size: 3, vals: [-2,-1,0, -1,1,1, 0,1,2], scale: 1, mode: "clamp" }
  ];
  let gray = null, W = 320, H = 220, ker = null;
  const src = $("#fSrc"), dst = $("#fDst");
  function lcg(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function drawTest() {
    W = 320; H = 220; src.width = W; src.height = H; dst.width = W; dst.height = H;
    const g = src.getContext("2d");
    const grad = g.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, "#2b2b2b"); grad.addColorStop(1, "#c8c8c8");
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.fillStyle = "#f2f2f2"; g.beginPath(); g.arc(70, 70, 40, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#111"; g.fillRect(140, 30, 70, 70);
    g.fillStyle = "#6a6a6a"; g.beginPath(); g.moveTo(240, 105); g.lineTo(300, 105); g.lineTo(270, 40); g.closePath(); g.fill();
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? "#fafafa" : "#1a1a1a"; g.fillRect(20 + i * 8, 130 + j * 8, 8, 8); }
    g.fillStyle = "#e8e8e8"; g.font = "bold 46px sans-serif"; g.fillText("CV", 90, 175);
    g.strokeStyle = "#d0d0d0"; g.lineWidth = 1; g.beginPath(); g.moveTo(170, 205.5); g.lineTo(310, 150.5); g.stroke();
    const img = g.getImageData(0, 0, W, H); const r = lcg(7);
    for (let i = 0; i < img.data.length; i += 4) { const n = (r() - 0.5) * 10; for (let c = 0; c < 3; c++) img.data[i + c] = Math.max(0, Math.min(255, img.data[i + c] + n)); }
    g.putImageData(img, 0, 0);
    readGray();
  }
  function readGray() {
    const g = src.getContext("2d"); const d = g.getImageData(0, 0, W, H).data;
    gray = new Float32Array(W * H);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    // show grayscale input
    const out = g.createImageData(W, H);
    for (let p = 0; p < W * H; p++) { const v = gray[p]; out.data[4*p] = out.data[4*p+1] = out.data[4*p+2] = v; out.data[4*p+3] = 255; }
    g.putImageData(out, 0, 0);
  }
  function buildKernelGrid() {
    const box = $("#fKernel"); box.innerHTML = ""; box.style.gridTemplateColumns = `repeat(${ker.size}, auto)`;
    ker.vals.forEach((v, i) => {
      const inp = document.createElement("input"); inp.type = "number"; inp.step = "any"; inp.value = v; inp.id = "fk" + i;
      inp.setAttribute("aria-label", `Kernel row ${Math.floor(i / ker.size) + 1} column ${i % ker.size + 1}`);
      inp.addEventListener("input", () => { const n = parseFloat(inp.value); ker.vals[i] = isFinite(n) ? n : 0; markPreset(null); apply(); });
      box.appendChild(inp);
    });
    $("#fScale").value = +ker.scale.toPrecision(6);
  }
  function markPreset(id) { $$("#fPresets button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.id === id))); }
  function setPreset(p) {
    ker = { size: p.size, vals: p.vals.slice(), scale: p.scale };
    $("#fMode").value = p.mode; markPreset(p.id); buildKernelGrid(); apply();
  }
  function apply() {
    if (!gray) return;
    const size = ker.size, r = size >> 1, sc = ker.scale, reflect = $("#fPad").value === "reflect";
    const out = new Float32Array(W * H);
    const refl = (i, n) => { if (i < 0) i = -i; if (i >= n) i = 2 * n - 2 - i; return Math.max(0, Math.min(n - 1, i)); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0;
      for (let m = 0; m < size; m++) {
        let yy = y + m - r;
        if (yy < 0 || yy >= H) { if (!reflect) continue; yy = refl(yy, H); }
        for (let n = 0; n < size; n++) {
          let xx = x + n - r;
          if (xx < 0 || xx >= W) { if (!reflect) continue; xx = refl(xx, W); }
          s += ker.vals[m * size + n] * gray[yy * W + xx];
        }
      }
      out[y * W + x] = s * sc;
    }
    const mode = $("#fMode").value;
    let maxAbs = 1e-9; for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > maxAbs) maxAbs = a; }
    const g = dst.getContext("2d"); const img = g.createImageData(W, H);
    for (let p = 0; p < W * H; p++) {
      let v = out[p];
      if (mode === "abs") v = Math.abs(v) / maxAbs * 255;
      else if (mode === "signed") v = 128 + v / maxAbs * 127;
      v = Math.max(0, Math.min(255, v));
      img.data[4*p] = img.data[4*p+1] = img.data[4*p+2] = v; img.data[4*p+3] = 255;
    }
    g.putImageData(img, 0, 0);
    const sum = ker.vals.reduce((a, b) => a + b, 0) * sc;
    const note = Math.abs(sum - 1) < 1e-6 ? "preserves brightness" : Math.abs(sum) < 1e-6 ? "flat regions → 0 (edge detector)" : "changes overall brightness";
    $("#fInfo").textContent = `Output · ${size}×${size} kernel · sum of weights = ${+sum.toFixed(4)} (${note})`;
  }
  function init() {
    const box = $("#fPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.dataset.id = p.id; b.addEventListener("click", () => setPreset(p)); box.appendChild(b); });
    $("#fScale").addEventListener("input", e => { const n = parseFloat(e.target.value); ker.scale = isFinite(n) ? n : 1; markPreset(null); apply(); });
    $("#fPad").addEventListener("change", apply);
    $("#fMode").addEventListener("change", apply);
    $("#fResetImg").addEventListener("click", () => { drawTest(); apply(); });
    $("#fUpload").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f); const im = new Image();
      im.onload = () => {
        const s = Math.min(1, 360 / im.width, 280 / im.height);
        W = Math.max(8, Math.round(im.width * s)); H = Math.max(8, Math.round(im.height * s));
        src.width = W; src.height = H; dst.width = W; dst.height = H;
        src.getContext("2d").drawImage(im, 0, 0, W, H); URL.revokeObjectURL(url); readGray(); apply();
      };
      im.onerror = () => { $("#fInfo").textContent = "That file could not be read as an image. Try a JPEG or PNG."; };
      im.src = url;
    });
    drawTest(); setPreset(PRESETS[6]);
  }
  return { init };
})();

/* ================= groups diagram ================= */
function drawGroups(g) {
  const svg = $("#svgGroups"); svg.innerHTML = "";
  const C = 8, xIn = 90, xOut = 330, y0 = 22, dy = 29;
  const per = C / g;
  for (let b = 0; b < g; b++) {
    svgEl("rect", { x: 20, y: y0 + b * per * dy - 13, width: 380, height: per * dy - 3, rx: 6, fill: b % 2 ? css("--sunk") : css("--accent-soft"), "fill-opacity": 0.8 }, svg);
  }
  for (let o = 0; o < C; o++) {
    const grp = Math.floor(o / per);
    for (let c = grp * per; c < (grp + 1) * per; c++) {
      svgEl("line", { x1: xIn + 10, y1: y0 + c * dy, x2: xOut - 10, y2: y0 + o * dy, stroke: css("--accent"), "stroke-opacity": g === 1 ? 0.35 : 0.7, "stroke-width": 1.4 }, svg);
    }
  }
  for (let c = 0; c < C; c++) {
    svgEl("rect", { x: xIn - 10, y: y0 + c * dy - 10, width: 20, height: 20, rx: 4, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    svgEl("rect", { x: xOut - 10, y: y0 + c * dy - 10, width: 20, height: 20, rx: 4, fill: css("--surface"), stroke: css("--accent"), "stroke-width": 1.4 }, svg);
  }
  const a = svgEl("text", { x: 26, y: y0 + 4 }, svg); a.textContent = "in ch";
  const b = svgEl("text", { x: 354, y: y0 + 4 }, svg); b.textContent = "out";
  const params = C * (C / g) * 9;
  $("#gInfo").innerHTML = `params = C<sub>out</sub> · (C<sub>in</sub>/g) · k² = 8 · ${C / g} · 9 = <b>${params}</b> weights (${g === 1 ? "full" : (1 / g * 100).toFixed(1) + "% of full"}) · each output channel sees ${C / g} input channel${C / g > 1 ? "s" : ""}`;
}

/* ================= calculator ================= */
const Calc = (function () {
  const F = ["cH", "cW", "cCin", "cCout", "cK", "cS", "cP", "cD", "cG"];
  const PRESETS = [
    { name: "AlexNet conv1", v: [227, 227, 3, 96, 11, 4, 0, 1, 1] },
    { name: "ResNet stem", v: [224, 224, 3, 64, 7, 2, 3, 1, 1] },
    { name: "VGG 3×3 block", v: [56, 56, 256, 256, 3, 1, 1, 1, 1] },
    { name: "1×1 bottleneck", v: [56, 56, 256, 64, 1, 1, 0, 1, 1] },
    { name: "Depthwise 3×3", v: [112, 112, 32, 32, 3, 1, 1, 1, 32] },
    { name: "Dilated 3×3, d=2", v: [64, 64, 256, 256, 3, 1, 2, 2, 1] }
  ];
  function val(id) { const n = parseInt($("#" + id).value, 10); return isFinite(n) ? n : NaN; }
  function update() {
    const [H, W, Ci, Co, k, s, p, d, g] = F.map(val);
    const bias = $("#cBias").checked;
    const warn = $("#cWarn"); const res = $("#cResults");
    const bad = [H, W, Ci, Co, k, s, d, g].some(x => !(x >= 1)) || !(p >= 0);
    let msg = "";
    if (bad) msg = "Enter positive whole numbers (padding can be 0).";
    else if (Ci % g || Co % g) msg = `Groups must divide both channel counts: ${Ci} and ${Co} are not both divisible by ${g}.`;
    const keff = d * (k - 1) + 1;
    const Ho = Math.floor((H + 2 * p - keff) / s) + 1, Wo = Math.floor((W + 2 * p - keff) / s) + 1;
    if (!msg && (Ho < 1 || Wo < 1)) msg = `The kernel covers ${keff}×${keff}, which does not fit in the padded input. Add padding or shrink the kernel.`;
    warn.hidden = !msg; warn.textContent = msg;
    if (msg) { res.innerHTML = ""; $("#cFormula").innerHTML = ""; return; }
    const params = Co * ((Ci / g) * k * k + (bias ? 1 : 0));
    const macs = Ho * Wo * Co * (Ci / g) * k * k;
    const actBytes = Co * Ho * Wo * 4;
    const dense = (H * W * Ci) * (Ho * Wo * Co);
    const lossH = (H + 2 * p - keff) % s;
    const cells = [
      ["Output shape", `${Co}×${Ho}×${Wo}`, lossH ? `last ${lossH} padded row(s) never visited` : "every row visited"],
      ["Parameters", fmt(params), compact(params)],
      ["MACs", compact(macs), "per image"],
      ["FLOPs", compact(2 * macs), "≈ 2 × MACs"],
      ["Output activations", compact(actBytes).replace(/ ([KMGT])$/, " $1B"), "fp32, per image"],
      ["Dense equivalent", sci(dense), `${sci(Math.round(dense / params))}× more weights`]
    ];
    res.innerHTML = cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
    $("#cFormula").innerHTML = `H<sub>out</sub> = ⌊(${H} + 2·${p} − ${d}·(${k}−1) − 1)/${s}⌋ + 1 = <b>${Ho}</b> &nbsp;·&nbsp; params = ${Co}·(${Ci}/${g}·${k}·${k}${bias ? " + 1" : ""}) = <b>${fmt(params)}</b>`;
  }
  function load(v) { F.forEach((id, i) => { $("#" + id).value = v[i]; }); update(); }
  function init() {
    const box = $("#cPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => load(p.v)); box.appendChild(b); });
    F.forEach(id => $("#" + id).addEventListener("input", update));
    $("#cBias").addEventListener("change", update);
    load(PRESETS[1].v);
  }
  return { init };
})();

/* ================= receptive field ================= */
const RF = (function () {
  let layers = [];
  const PRESETS = [
    { name: "3 × (3×3, s1)", L: [[3,1,1],[3,1,1],[3,1,1]] },
    { name: "Strided 3×3 s2, s2, s1", L: [[3,2,1],[3,2,1],[3,1,1]] },
    { name: "ResNet stem: 7 s2 + pool 3 s2", L: [[7,2,1],[3,2,1]] },
    { name: "Dilated 1, 2, 4", L: [[3,1,1],[3,1,2],[3,1,4]] },
    { name: "Gridding: dilation 2, 2, 2", L: [[3,1,2],[3,1,2],[3,1,2]] }
  ];
  const KS = [1, 2, 3, 5, 7], SS = [1, 2, 3], DS = [1, 2, 4, 8];
  function opts(arr, cur) { return arr.map(v => `<option value="${v}"${v === cur ? " selected" : ""}>${v}</option>`).join(""); }
  function renderEditor() {
    const box = $("#rfLayers");
    box.innerHTML = layers.map((L, i) => `<div class="layer-row"><span class="lbl">L${i + 1}</span>
      <label class="check">k <select id="rfk${i}" data-i="${i}" data-f="0" aria-label="Layer ${i + 1} kernel">${opts(KS, L[0])}</select></label>
      <label class="check">s <select id="rfs${i}" data-i="${i}" data-f="1" aria-label="Layer ${i + 1} stride">${opts(SS, L[1])}</select></label>
      <label class="check">d <select id="rfd${i}" data-i="${i}" data-f="2" aria-label="Layer ${i + 1} dilation">${opts(DS, L[2])}</select></label>
      <button class="btn sm" type="button" data-rm="${i}" ${layers.length < 2 ? "disabled" : ""} aria-label="Remove layer ${i + 1}">Remove</button></div>`).join("");
    $$("select", box).forEach(s => s.addEventListener("change", () => { layers[+s.dataset.i][+s.dataset.f] = +s.value; draw(); }));
    $$("[data-rm]", box).forEach(b => b.addEventListener("click", () => { layers.splice(+b.dataset.rm, 1); renderEditor(); draw(); }));
    $("#rfAdd").disabled = layers.length >= 6;
  }
  function draw() {
    let r = 1, j = 1; const rows = [{ k: "", s: "", d: "", r: 1, j: 1 }];
    layers.forEach(([k, s, d]) => { r = r + (k - 1) * d * j; j = j * s; rows.push({ k, s, d, r, j }); });
    const tableHTML = `<thead><tr><th>Layer</th><th class="num">k</th><th class="num">s</th><th class="num">d</th><th class="num">jump j</th><th class="num">RF r</th></tr></thead><tbody>` +
      rows.map((rw, i) => `<tr><td>${i === 0 ? "input" : "L" + i}</td><td class="num">${rw.k}</td><td class="num">${rw.s}</td><td class="num">${rw.d}</td><td class="num">${rw.j}</td><td class="num">${rw.r}</td></tr>`).join("") + "</tbody>";
    if (r > 300) {
      $("#svgRF").innerHTML = ""; $("#svgRF").setAttribute("width", 0); $("#svgRF").setAttribute("height", 0);
      $("#rfLayerTable").innerHTML = tableHTML;
      $("#rfInfo").innerHTML = `Receptive field span = <b>${r}</b> input pixels, too wide to draw here. Final jump = ${j}.`;
      return;
    }
    const margin = Math.max(3, rows[rows.length - 1].j * 2);
    let N = Math.min(r + 2 * margin, 140); if (N < r) N = r;
    const lens = [N];
    layers.forEach(([k, s, d], i) => lens.push(Math.floor((lens[i] - d * (k - 1) - 1) / s) + 1));
    const L = layers.length, top = Math.floor((lens[L] - 1) / 2);
    const sets = new Array(L + 1).fill(null).map(() => new Set());
    sets[L].add(top);
    for (let l = L; l >= 1; l--) { const [k, s, d] = layers[l - 1]; sets[l].forEach(i => { for (let m = 0; m < k; m++) sets[l - 1].add(i * s + m * d); }); }
    const unit = Math.max(7, Math.min(16, 760 / N)), padX = 64, rowH = 54;
    const Wd = padX + N * unit + 12, Hd = (L + 1) * rowH + 10;
    const svg = $("#svgRF"); svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${Wd} ${Hd}`); svg.setAttribute("width", Wd); svg.setAttribute("height", Hd);
    const cx = (l, i) => padX + (i * rows[l].j + (rows[l].r - 1) / 2) * unit + unit / 2;
    const cy = l => Hd - 20 - l * rowH;
    for (let l = L; l >= 1; l--) {
      const [k, s, d] = layers[l - 1];
      sets[l].forEach(i => { for (let m = 0; m < k; m++) { const c = i * s + m * d; svgEl("line", { x1: cx(l, i), y1: cy(l), x2: cx(l - 1, c), y2: cy(l - 1), stroke: css("--accent"), "stroke-opacity": 0.55, "stroke-width": 1 }, svg); } });
    }
    for (let l = 0; l <= L; l++) {
      const t = svgEl("text", { x: 4, y: cy(l) + 4 }, svg); t.textContent = l === 0 ? "input" : "L" + l;
      const sz = Math.max(4, unit - 3);
      for (let i = 0; i < lens[l]; i++) {
        const on = sets[l].has(i), isTop = l === L && i === top;
        svgEl("rect", { x: cx(l, i) - sz / 2, y: cy(l) - sz / 2, width: sz, height: sz, rx: 2,
          fill: isTop ? css("--hot") : on ? css("--accent") : css("--sunk"), stroke: on ? "none" : css("--line"), "stroke-width": 0.8 }, svg);
      }
    }
    $("#rfLayerTable").innerHTML = tableHTML;
    const used = sets[0].size;
    $("#rfInfo").innerHTML = `Receptive field span = <b>${r}</b> input pixels · pixels actually used = <b>${used}</b>${used < r ? " · <b>" + (r - used) + " holes</b> inside the span" : ""} · final jump = ${j}`;
  }
  function init() {
    const box = $("#rfPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => { layers = p.L.map(x => x.slice()); renderEditor(); draw(); }); box.appendChild(b); });
    $("#rfAdd").addEventListener("click", () => { if (layers.length < 6) { layers.push([3, 1, 1]); renderEditor(); draw(); } });
    layers = PRESETS[1].L.map(x => x.slice()); renderEditor(); draw();
  }
  return { init, draw };
})();


/* ================= cheat sheet cards ================= */
const CARDS = [
  ["Output size formula", "H<sub>out</sub> = ⌊(H + 2p − d(k−1) − 1) / s⌋ + 1"],
  ["Parameters of a conv layer", "C<sub>out</sub> · (C<sub>in</sub>/g · k<sub>h</sub>k<sub>w</sub> + 1). Independent of image size."],
  ["MACs of a conv layer", "H<sub>out</sub>W<sub>out</sub> · C<sub>out</sub> · (C<sub>in</sub>/g) · k<sub>h</sub>k<sub>w</sub>; FLOPs ≈ 2 × MACs."],
  ["What frameworks call “convolution”", "Cross-correlation: the kernel is not flipped. Irrelevant for learned weights; matters when porting filters or deriving gradients."],
  ["Equivariant vs invariant", "Conv is equivariant: shift the input, the output shifts. Invariance needs pooling or global aggregation on top."],
  ["Receptive field recurrence", "r<sub>l</sub> = r<sub>l−1</sub> + (k<sub>l</sub>−1)·d<sub>l</sub>·j<sub>l−1</sub>, &nbsp;j<sub>l</sub> = j<sub>l−1</sub>·s<sub>l</sub>, starting from r = j = 1."],
  ["Two 3×3 vs one 5×5", "Same receptive field (5). 18C² vs 25C² weights (28% fewer) and one more nonlinearity."],
  ["Backward pass of a conv", "∂L/∂w = x ⋆ δ (correlation); ∂L/∂x = full convolution of δ with w = transposed conv. Backward ≈ 2× forward cost."],
  ["What a 1×1 conv does", "A dense layer applied at every pixel across channels: mixes channels and changes width; receptive field 1."],
  ["“Same” padding", "p = d(k−1)/2 for odd k and stride 1. TF “SAME” with stride 2 pads the extra pixel at the bottom/right."],
  ["Dilation", "Grows the receptive field with no extra parameters or downsampling. Stacking equal rates leaves holes (gridding)."],
  ["Effective receptive field", "Roughly Gaussian and much smaller than the theoretical field; center pixels dominate (Luo et al., 2016)."]
];

/* ================= quiz questions ================= */
const QS = [
  { id: "out28", type: "numeric", diff: 1,
    stem: "<p>A 32×32 single-channel image goes through a 5×5 convolution with stride 1 and no padding. What is the output width?</p>",
    answer: 28, tol: 0, unit: "pixels",
    mistakes: { 27: "You subtracted the full kernel size. The window fits at positions 0…27, which is 28 positions: 32 − 5 + 1.", 32: "That would need “same” padding p = 2. Here p = 0, so the output shrinks.", 30: "You subtracted only (k−1)/2 = 2. Without padding you lose k − 1 = 4 positions in total." },
    explain: "H<sub>out</sub> = ⌊(32 + 0 − 5)/1⌋ + 1 = 28." },
  { id: "params7x7", type: "numeric", diff: 2,
    stem: "<p>How many trainable parameters does <code>nn.Conv2d(3, 64, kernel_size=7, stride=2, padding=3, bias=True)</code> have?</p>",
    answer: 9472, tol: 0, unit: "parameters",
    mistakes: { 9408: "Close: you forgot the 64 bias terms.", 3200: "Each filter spans all 3 input channels, so it has 7·7·3 = 147 weights, not 49.", 3136: "You forgot both the input channels (×3) and the biases.", 147: "That is one filter. There are 64 filters." },
    explain: "64 · (3 · 7 · 7 + 1) = 64 · 148 = 9,472. Stride and padding change the output size, never the parameter count." },
  { id: "resnetstem", type: "single", diff: 2,
    stem: "<p>A 224×224 image passes through a 7×7 convolution with stride 2 and padding 3. What is the output spatial size?</p>",
    options: [
      ["109×109", "This is the no-padding result: ⌊(224 − 7)/2⌋ + 1 = 109. The layer pads by 3."],
      ["112×112", "Correct: ⌊(224 + 6 − 7)/2⌋ + 1 = ⌊223/2⌋ + 1 = 111 + 1 = 112. This is the ResNet stem."],
      ["111×111", "You dropped the final + 1, which counts the first window position."],
      ["224×224", "Padding 3 keeps the size only with stride 1. Stride 2 halves it."]
    ], correct: [1],
    explain: "Padding 3 = (7 − 1)/2 is “same” padding, so the output is exactly the input divided by the stride." },
  { id: "rf15", type: "single", diff: 2,
    stem: "<p>Three layers are stacked: 3×3 stride 2, then 3×3 stride 2, then 3×3 stride 1 (no dilation). What is the receptive field of one unit in the last layer?</p>",
    options: [
      ["7×7", "That ignores the strides: it is the answer for three stride-1 layers."],
      ["9×9", "Multiplying kernel sizes (3·3) is not how receptive fields combine."],
      ["15×15", "Correct: r = 3 (jump 2) → 3 + 2·2 = 7 (jump 4) → 7 + 2·4 = 15."],
      ["21×21", "You multiplied by the jump after updating it with the current stride. The growth of layer l uses the jump of the layer below it."]
    ], correct: [2],
    explain: "Use r<sub>l</sub> = r<sub>l−1</sub> + (k<sub>l</sub> − 1)·j<sub>l−1</sub> and j<sub>l</sub> = j<sub>l−1</sub>·s<sub>l</sub>. Try the “Strided” preset in the receptive field widget." },
  { id: "equiv", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["<code>torch.nn.Conv2d</code> computes cross-correlation, without flipping the kernel.", "True. All major frameworks do this."],
      ["With stride 1 and circular padding, a conv layer is exactly equivariant to circular shifts.", "True. Circular padding removes the border effect, so the proof from M3 holds exactly."],
      ["Zero padding makes a CNN's output independent of absolute position.", "False. Zero padding lets the network detect the border and learn absolute position."],
      ["A stride-2 convolution is equivariant to one-pixel shifts of the input.", "False. It is only equivariant to shifts that are multiples of 2; a one-pixel shift changes which pixels are sampled."],
      ["For a network trained from scratch, whether the kernel is flipped does not affect what it can learn.", "True. The network learns the flipped weights instead; the function class is identical."]
    ], correct: [0, 1, 4],
    explain: "Equivariance holds exactly only for stride 1 on infinite or circular signals. Borders, strides and pooling are where it breaks." },
  { id: "macs", type: "numeric", diff: 3,
    stem: "<p>A 3×3 convolution maps a 64×56×56 feature map to 64×56×56 (stride 1, padding 1, no bias, groups 1). How many multiply-accumulates (MACs) does it take per image? Answer in <b>millions</b>, one decimal place.</p>",
    answer: 115.6, tol: 0.15, unit: "million MACs",
    mistakes: { 231.2: "That is FLOPs (2 × MACs). The question asks for MACs.", 12.8: "You forgot the 3×3 kernel: multiply by k² = 9.", 1.8: "You forgot to sum over the 64 input channels." },
    explain: "MACs = H<sub>out</sub>W<sub>out</sub>·C<sub>out</sub>·C<sub>in</sub>·k² = 3,136 · 64 · 64 · 9 = 115,605,504 ≈ 115.6 M." },
  { id: "groups", type: "single", diff: 2,
    stem: "<p>How many weights (no bias) does <code>nn.Conv2d(64, 128, kernel_size=3, groups=4, bias=False)</code> have?</p>",
    options: [
      ["73,728", "That is the ungrouped count, 128·64·9. Groups divide it by 4."],
      ["18,432", "Correct: each of the 128 filters sees 64/4 = 16 channels: 128 · 16 · 9."],
      ["4,608", "You divided both the input and the output channels by 4. Only the channels each filter sees are divided."],
      ["1,152", "That is a depthwise-style count (128 · 9). With 4 groups each filter still sees 16 channels."]
    ], correct: [1],
    explain: "Grouped conv: params = C<sub>out</sub> · (C<sub>in</sub>/g) · k². Groups cut parameters and MACs by a factor of g." },
  { id: "codeout", type: "code", diff: 2,
    stem: "<p>What does the last line print?</p><pre>def out_size(n, k, s, p, d):\n    return (n + 2*p - d*(k - 1) - 1) // s + 1\n\nprint(out_size(64, 3, 2, 1, 2))</pre>",
    options: [
      ["30", "You dropped the + 1 at the end."],
      ["31", "Correct: 64 + 2 − 2·2 − 1 = 61; 61 // 2 = 30; 30 + 1 = 31."],
      ["32", "That is the result without dilation (d = 1): (64 + 2 − 2 − 1)//2 + 1 = 32."],
      ["33", "No combination of these arguments gives 33; check the order of operations."]
    ], correct: [1],
    explain: "With d = 2 a 3×3 kernel covers 5 pixels, so the padded input of 66 holds fewer stride-2 positions than without dilation." },
  { id: "codebug", type: "code", diff: 3,
    stem: "<p>This function should return the receptive field of a stack of layers. What is wrong with it?</p><pre>def receptive_field(layers):      # list of (k, s, d)\n    rf, jump = 1, 1\n    for k, s, d in layers:\n        jump = jump * s\n        rf = rf + (k - 1) * d * jump\n    return rf</pre>",
    options: [
      ["rf should start at 0, not 1.", "A unit in the input sees exactly one pixel, so r<sub>0</sub> = 1 is correct."],
      ["The jump is updated before it is used: the growth of a layer must use the previous layer's jump.", "Correct. Swap the two lines. As written, [(3,2,1),(3,2,1),(3,1,1)] returns 21 instead of 15."],
      ["The growth term should be (k − 1) · d · s, without the jump.", "The jump is what converts one step in the feature map into input pixels; dropping it ignores earlier strides."],
      ["Dilation should multiply the jump.", "Dilation spreads taps within one layer; it does not change the spacing of the output grid."]
    ], correct: [1],
    explain: "Correct order: rf += (k − 1)·d·jump, then jump *= s." },
  { id: "history", type: "order", diff: 1,
    stem: "<p>Put these milestones in chronological order, earliest first.</p>",
    items: ["Hubel &amp; Wiesel describe receptive fields in the visual cortex", "Fukushima's Neocognitron", "LeCun et al. train a conv net with backprop on zip codes", "LeNet-5 and gradient-based document recognition"],
    start: [2, 0, 3, 1],
    explain: "1962 → 1980 → 1989 → 1998. The Neocognitron had the architecture but no backprop; LeCun et al. added end-to-end gradient training." },
  { id: "backprop", type: "single", diff: 3,
    stem: "<p>For a stride-1 conv layer, the gradient of the loss with respect to the layer's <em>input</em> is:</p>",
    options: [
      ["The cross-correlation of the input with the upstream gradient.", "That is the gradient with respect to the weights."],
      ["A full convolution of the zero-padded upstream gradient with the kernel, i.e. a correlation with the 180°-rotated kernel.", "Correct. In matrix form ∂L/∂x = Wᵀδ, which is a transposed convolution."],
      ["The same correlation as the forward pass, applied to the upstream gradient with the unflipped kernel.", "The indices run the other way in the backward pass, so the kernel must be flipped."],
      ["The upstream gradient multiplied element-wise by the kernel.", "Shapes do not even match: δ is H<sub>out</sub>×W<sub>out</sub> and the kernel is k×k."]
    ], correct: [1],
    explain: "See M5: ∂L/∂x<sub>j</sub> = Σ<sub>m</sub> w<sub>m</sub> δ<sub>j−m</sub>." },
  { id: "dense", type: "single", diff: 1,
    stem: "<p>A dense layer maps a 224×224×3 image to a 224×224×64 output. Roughly how many weights does it need?</p>",
    options: [
      ["≈ 10³", "That is about what a 3×3 conv with 64 filters needs (1,792)."],
      ["≈ 10⁵", "Still far too small. Every one of 3.2 M outputs connects to every one of 150 K inputs."],
      ["≈ 10⁸", "Off by three orders of magnitude."],
      ["≈ 10¹¹", "Correct: 150,528 × 3,211,264 ≈ 4.8 × 10¹¹."]
    ], correct: [3],
    explain: "Local connectivity and weight sharing reduce this by a factor of about 2.7 × 10⁸." },
  { id: "onebyone", type: "multi", diff: 2,
    stem: "<p>Which statements about a 1×1 convolution are true? Select all that apply.</p>",
    options: [
      ["It is equivalent to the same dense layer applied independently at every pixel.", "True. It mixes channels at each position."],
      ["It can change the number of channels.", "True. That is its main use in bottleneck blocks."],
      ["Its receptive field of 1 makes it useless inside a deep network.", "False. It adds a nonlinearity and channel mixing cheaply; spatial context comes from other layers."],
      ["Its parameter count is C<sub>in</sub> · C<sub>out</sub> (+ C<sub>out</sub> biases).", "True. k² = 1."],
      ["It is translation invariant: shifting the input leaves the output unchanged.", "False. Like any conv it is equivariant: the output shifts with the input."]
    ], correct: [0, 1, 3],
    explain: "1×1 convs appear in Network-in-Network, Inception and every ResNet bottleneck." },
  { id: "stack33", type: "single", diff: 2,
    stem: "<p>Compare two stacked 3×3 conv layers with one 5×5 layer (C channels in and out, no bias, stride 1). Which is true?</p>",
    options: [
      ["Same receptive field (5×5), 28% fewer parameters, and one extra nonlinearity.", "Correct: 2 · 9C² = 18C² versus 25C², and a ReLU between the two layers."],
      ["Larger receptive field (6×6) and fewer parameters.", "Each 3×3 adds 2 to the receptive field: 1 + 2 + 2 = 5, not 6."],
      ["Same receptive field and the same number of parameters.", "18C² is less than 25C²."],
      ["Smaller receptive field (3×3) but fewer parameters.", "The second layer sees the first layer's 3×3 outputs, so the field grows to 5×5."]
    ], correct: [0],
    explain: "This is the VGG argument (lesson 3.1). Three 3×3 layers match a 7×7 with 27C² vs 49C²." }
];

/* ================= open-ended practice ================= */
const OES = [
  { id: "why-conv", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A colleague asks why we don't just feed pixels into a big MLP. Explain what convolution assumes about images, what those assumptions buy you, and when they break.",
    model: `<p>Convolution is a dense layer with two constraints, and each constraint is an assumption about images.</p>
<ul>
<li><b>Locality:</b> useful features depend on nearby pixels, so each output connects only to a k×k window. Most weights become zero.</li>
<li><b>Stationarity:</b> the same pattern can appear anywhere, so every position shares one kernel. This is what makes the layer translation <em>equivariant</em>: shift the input and the feature map shifts with it.</li>
<li><b>Hierarchy:</b> stacking layers builds larger patterns from smaller ones, and the receptive field grows with depth.</li>
</ul>
<p>What it buys: parameters no longer depend on image size. Mapping 224×224×3 to 224×224×64 costs about 4.8 × 10¹¹ weights densely and 1,792 with a 3×3 conv. Fewer parameters means much better sample efficiency, and a detector learned in one corner works in every corner without seeing examples there. Compute is also reused across positions, which maps well to GPUs.</p>
<p>Where it breaks: (1) when absolute position matters, such as aligned medical scans, document layouts or a fixed camera; fixes are coordinate channels or positional encodings. (2) Long-range dependencies need many layers, dilation, or attention. (3) Non-grid data (point clouds, graphs) has no regular neighborhood. (4) Rotation and scale are not built in, so we rely on augmentation or pyramids. Also, equivariance is only approximate in real CNNs because of strides, pooling and padding. With very large datasets, models with weaker priors such as ViTs catch up and overtake CNNs; the priors matter most when data is limited.</p>`,
    must: ["Names local connectivity (sparse weights)", "Names weight sharing / stationarity", "Says conv is equivariant, not invariant", "Quantifies the parameter savings or says parameters are independent of image size"],
    nice: ["Mentions hierarchy and growing receptive field", "Gives a concrete case where position matters and a fix (CoordConv, positional encoding)", "Mentions that rotation/scale need augmentation"],
    senior: ["Connects the strength of priors to data scale (CNN vs ViT)", "Points out equivariance is approximate because of stride, pooling and padding"],
    flags: ["Says convolution is translation <em>invariant</em>", "Explains the savings only by “small kernels” and forgets weight sharing", "Cannot give any order of magnitude"],
    follow: ["If convolution is only equivariant, where does a CNN classifier get translation invariance?", "How can a CNN know where in the image an object is?", "Why might a ViT beat a ResNet with 300 M training images but lose with 1 M?"] },
  { id: "backprop-derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradients of a 1D conv layer \\(y_i = b + \\sum_{m=0}^{k-1} w_m x_{i+m}\\) with respect to \\(b\\), \\(w\\) and \\(x\\). Show that the input gradient is a convolution, and say which one.",
    model: `<p>Let \\(\\delta_i = \\partial L/\\partial y_i\\) for \\(i = 0..n_y-1\\), with \\(n_y = n_x - k + 1\\).</p>
<ol>
<li><b>Bias.</b> \\(\\partial y_i / \\partial b = 1\\) for every \\(i\\), so \\(\\partial L/\\partial b = \\sum_i \\delta_i\\). Because the bias is shared, gradients accumulate over positions.</li>
<li><b>Weights.</b> \\(\\partial y_i/\\partial w_m = x_{i+m}\\), so \\(\\partial L/\\partial w_m = \\sum_i \\delta_i x_{i+m} = (x \\star \\delta)[m]\\): a valid cross-correlation of the input with the output gradient. Its length is \\(n_x - n_y + 1 = k\\), as it must be.</li>
<li><b>Input.</b> \\(x_j\\) appears in \\(y_i\\) when \\(m = j - i \\in [0, k-1]\\), so \\(\\partial L/\\partial x_j = \\sum_i \\delta_i w_{j-i} = \\sum_m w_m \\delta_{j-m}\\), with \\(\\delta\\) taken as zero outside its range. That is a <b>full true convolution</b> \\(\\delta_{\\text{pad}} * w\\) (pad \\(k-1\\) zeros on each side), equivalently a cross-correlation with the kernel rotated 180°. The output length is \\(n_y + k - 1 = n_x\\).</li>
<li><b>Matrix view.</b> Writing the layer as \\(y = Wx\\) with a Toeplitz \\(W\\), \\(\\partial L/\\partial x = W^\\top \\delta\\). So the backward pass of a convolution is a transposed convolution, the same operation decoders use to upsample.</li>
</ol>
<p>With stride \\(s\\), the input gradient needs \\(s-1\\) zeros inserted between entries of \\(\\delta\\) before the full convolution. Computing both the input and weight gradients costs about two forward passes, so training a conv layer costs roughly 3× its inference.</p>`,
    must: ["∂L/∂b = Σ δ", "∂L/∂w = correlation of x with δ, summed over positions", "∂L/∂x uses the flipped kernel (full convolution / rotated kernel)", "Gets the index ranges or output lengths right"],
    nice: ["States ∂L/∂x = Wᵀδ, i.e. a transposed convolution", "Explains what changes with stride (dilating δ)"],
    senior: ["Relates it to im2col: dW = δ·X_colᵀ and dX = col2im(Wᵀδ)", "Gives the forward/backward cost ratio"],
    flags: ["Uses the unflipped kernel for the input gradient", "Forgets to sum over positions for the shared weights", "Gets an input gradient with the wrong length"],
    follow: ["How does the input gradient change for stride 2?", "Why is the backward pass about twice the cost of the forward pass?", "Where is the operation that computes ∂L/∂x used in the forward direction of real models?"] },
  { id: "tf-port", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You port a CNN from TensorFlow to PyTorch and copy the weights. Predictions are close but not identical, and the per-pixel differences in early feature maps concentrate along the right and bottom edges. The model uses stride-2 convolutions with padding=\"SAME\". What is going on and how do you fix it?",
    model: `<p>The edge pattern points at padding. TensorFlow's "SAME" padding computes the total padding needed to get \\(\\lceil H/s \\rceil\\) outputs and, when that total is odd, puts the extra pixel at the bottom and right. For \\(H = 224\\), \\(k = 3\\), \\(s = 2\\): output 112, total padding \\((112-1)\\cdot 2 + 3 - 224 = 1\\), so TF pads 0 on top and 1 on the bottom. PyTorch's <code>padding=1</code> pads 1 on both sides, so every output window is shifted by one input pixel relative to TF. Interior outputs look similar because images are smooth, and the borders show the largest error.</p>
<p>Fix: set <code>padding=0</code> and apply <code>F.pad(x, (0, 1, 0, 1))</code> (left, right, top, bottom) before each such conv, or compute the asymmetric padding per layer from the input size. Then check the rest of the port:</p>
<ul>
<li><b>Weight layout:</b> TF stores conv kernels as HWIO, PyTorch as OIHW: <code>w.permute(3, 2, 0, 1)</code>. Depthwise kernels need their own mapping.</li>
<li><b>Input layout and preprocessing:</b> NHWC vs NCHW, RGB vs BGR, normalization constants.</li>
<li><b>BatchNorm epsilon:</b> TF/Keras defaults to 1e-3, PyTorch to 1e-5. Momentum is defined in opposite directions.</li>
</ul>
<p>Validate layer by layer: feed one fixed input, record activations in both frameworks, and find the first layer whose max absolute difference exceeds about 1e-5 in fp32. Add that comparison as a regression test.</p>`,
    must: ["Identifies TF “SAME” asymmetric padding with stride 2", "Fixes it with explicit asymmetric padding", "Mentions the kernel layout transpose (HWIO → OIHW)"],
    nice: ["Works the padding example with numbers", "Checks BN epsilon, input layout and preprocessing", "Compares activations layer by layer"],
    senior: ["Explains why the error is largest at the edges (a one-pixel shift of the sampling grid)", "Turns the comparison into a regression test with a tolerance"],
    flags: ["Blames floating-point noise without checking", "Suggests retraining in PyTorch instead of finding the cause", "Does not use the edge pattern as evidence"],
    follow: ["Would this happen with stride 1 and an odd kernel? Why?", "How do you find the first layer where the outputs diverge?", "What tolerance would you accept for fp32, and for fp16?"] },
  { id: "scratch-design", code: "S", label: "System design", diff: 3,
    prompt: "A factory wants to detect hairline scratches on metal sheets. Line-scan images are 4096×4096 grayscale; scratches are 2–3 px wide and up to 400 px long. Sketch the model design, focusing on resolution, strides and receptive field.",
    model: `<p><b>Clarify:</b> line speed (images per second), allowed false-reject rate, whether we need the scratch length (pass/fail by spec) or only presence, and how many labeled defects exist.</p>
<p><b>Resolution comes first.</b> Resizing 4096 px to 512 px makes a 2 px scratch a quarter of a pixel; it disappears. Work on full-resolution tiles (e.g. 512×512) with overlap. Avoid an aggressive stem: a stride-2 7×7 conv followed by a stride-2 pool turns a 2 px line into sub-pixel signal and aliases it into dots. Keep the first one or two stages at stride 1, or blur before downsampling.</p>
<p><b>Receptive field and context.</b> Telling a scratch from dust or grain needs context along the line, tens to hundreds of pixels. Use an encoder–decoder (U-Net/FPN style): a high-resolution branch keeps the thin structure and a downsampled branch with larger, possibly dilated, receptive field provides context. Elongated defects benefit from anisotropic kernels (1×k and k×1) or at least 90° rotation and flip augmentation. Remember the effective receptive field is smaller than the computed one.</p>
<p><b>Output:</b> a per-pixel scratch mask, then classical post-processing: threshold, connected components, skeletonize, measure length and compare with the spec. This gives an explainable pass/fail.</p>
<p><b>Tiling details:</b> zero padding at tile borders creates false positives, so overlap tiles by at least half the receptive field and discard the margins.</p>
<p><b>Data:</b> defects are rare, so synthesize scratches (draw blurred lines with realistic intensity) and consider anomaly detection trained on good parts as a first stage.</p>
<p><b>Compute check:</b> 4096² ≈ 16.8 M pixels ≈ 64 tiles of 512² before overlap. Size the model from the per-tile MACs and the line speed, and decide edge GPU vs server from that.</p>
<p><b>Metric:</b> per-defect recall at a fixed false-reject rate per sheet, weighted by the cost of a missed scratch vs a wrongly rejected sheet.</p>`,
    must: ["Keeps full resolution / tiles instead of resizing", "Explains why early strides lose thin structures", "Discusses receptive field and context for long defects", "Chooses a dense (segmentation-style) output"],
    nice: ["Tile overlap to avoid border artifacts", "Anisotropic kernels or rotation augmentation", "Synthetic defects or anomaly detection for rare data", "Classical post-processing to measure length"],
    senior: ["Picks a metric tied to the cost of escapes vs false rejects", "Estimates compute from image size and line speed", "Mentions effective vs theoretical receptive field"],
    flags: ["Resizes the full image to 224 or 640", "Proposes an off-the-shelf detector without any resolution reasoning", "Ignores how few defect samples there are"],
    follow: ["The line speed doubles. What do you change first?", "How do you choose the decision threshold?", "How would you get your first 50 labeled scratches?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l05",
  setup() {
    drawConnectivity();
    Stepper.init();
    Filter.init();
    segInit("gSeg", 1, drawGroups); drawGroups(1);
    Calc.init();
    RF.init();
    Course.onCleanup(Stepper.stop);
    Course.onTheme(() => {
      drawConnectivity();
      const g = $('#gSeg [aria-pressed="true"]');
      drawGroups(g ? Number(g.dataset.v) : 1);
      RF.draw();
    });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
