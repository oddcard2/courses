/* Lesson 0.5 · Convolution from first principles (two HTML parts, one script) */
(function () {
"use strict";
const { $, $$, css, fmt, compact, sci, svgEl, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, color) => { const t = svgEl("text", attrs, svg); t.textContent = s; if (color) t.style.fill = color; if (attrs["font-size"]) t.style.fontSize = attrs["font-size"] + "px"; return t; };
const pct = (v) => (100 * v).toFixed(1) + "%";

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= dense vs conv diagrams ================= */
function drawConnectivity() {
  const nIn = 7, nOut = 5;
  const xIn = i => 30 + i * 40, xOut = i => 70 + i * 40;
  const yIn = 160, yOut = 30;
  const colors = [css("--accent"), css("--hot"), css("--w3")];
  [["#svgDense", true], ["#svgConv", false]].forEach(([id, dense]) => {
    const svg = $(id); if (!svg) return; svg.innerHTML = "";
    for (let o = 0; o < nOut; o++) for (let i = 0; i < nIn; i++) {
      const m = i - o;
      if (dense) svgEl("line", { x1: xOut(o), y1: yOut, x2: xIn(i), y2: yIn, stroke: css("--muted"), "stroke-opacity": 0.35, "stroke-width": 1 }, svg);
      else if (m >= 0 && m < 3) svgEl("line", { x1: xOut(o), y1: yOut, x2: xIn(i), y2: yIn, stroke: colors[m], "stroke-width": 2 }, svg);
    }
    for (let i = 0; i < nIn; i++) svgEl("circle", { cx: xIn(i), cy: yIn, r: 8, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    for (let o = 0; o < nOut; o++) svgEl("circle", { cx: xOut(o), cy: yOut, r: 8, fill: css("--accent-soft"), stroke: css("--accent"), "stroke-width": 1.2 }, svg);
    txt(svg, { x: 4, y: yIn + 26 }, "inputs x");
    txt(svg, { x: 4, y: yOut - 14 }, "outputs y");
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
  let elIn, elK, elOut;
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
    let s = 0; const terms = [];
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) {
      const v = xp(i * st.s + m * st.d, j * st.s + n * st.d);
      const xv = v == null ? 0 : v;
      s += K[m][n] * xv; terms.push(`${xv}·${K[m][n] < 0 ? "(" + K[m][n] + ")" : K[m][n]}`);
    }
    return { s, terms };
  }
  function stop() { if (st.timer) { clearInterval(st.timer); st.timer = null; const b = $("#stPlay"); if (b) b.textContent = "Play"; } }
  function cell(cls, text) { const d = document.createElement("div"); d.className = cls; d.textContent = text; return d; }
  function render() {
    const { P, keff, M } = geom();
    const K = kernel();
    $("#stPadLbl").textContent = st.p ? `+ padding ${st.p} → ${P}×${P}` : "";
    $("#stKLbl").textContent = st.d > 1 ? `3×3, d=${st.d} (covers ${keff}×${keff})` : "3×3";
    elIn.style.gridTemplateColumns = `repeat(${P}, var(--cell))`;
    elK.style.gridTemplateColumns = `repeat(${k}, var(--cell))`;
    elIn.innerHTML = ""; elK.innerHTML = ""; elOut.innerHTML = "";
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) elK.appendChild(cell("cell k", K[m][n]));
    if (M < 1) {
      $("#stOutLbl").textContent = "(empty)";
      $("#stCalc").textContent = "The dilated kernel is larger than the padded input, so there is no valid position. Add padding or reduce dilation.";
      $("#stFormula").innerHTML = formulaHTML(P, keff, M);
      for (let r = 0; r < P; r++) for (let c = 0; c < P; c++) { const v = xp(r, c); elIn.appendChild(cell("cell" + (v == null ? " pad" : ""), v == null ? 0 : v)); }
      return;
    }
    st.t = Math.min(st.t, M * M - 1);
    st.filled = Math.min(Math.max(st.filled, st.t + 1), M * M);
    const oi = Math.floor(st.t / M), oj = st.t % M;
    const taps = new Set();
    for (let m = 0; m < k; m++) for (let n = 0; n < k; n++) taps.add((oi * st.s + m * st.d) + "," + (oj * st.s + n * st.d));
    const r0 = oi * st.s, c0 = oj * st.s;
    for (let r = 0; r < P; r++) for (let c = 0; c < P; c++) {
      const v = xp(r, c);
      let cls = "cell" + (v == null ? " pad" : "");
      if (taps.has(r + "," + c)) cls += " tap";
      else if (r >= r0 && r < r0 + keff && c >= c0 && c < c0 + keff) cls += " span";
      elIn.appendChild(cell(cls, v == null ? 0 : v));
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
    const lost = M >= 1 ? (P - keff) % st.s : 0;
    return `H<sub>out</sub> = ⌊(6 + 2·${st.p} − ${st.d}·(3−1) − 1) / ${st.s}⌋ + 1 = ⌊${P - keff} / ${st.s}⌋ + 1 = <b>${Math.max(M, 0)}</b>` +
      (lost ? ` · the last ${lost} padded row${lost > 1 ? "s" : ""} and column${lost > 1 ? "s" : ""} are never visited` : "");
  }
  function step(dir) {
    const { M } = geom(); if (M < 1) return;
    st.t = Math.max(0, Math.min(M * M - 1, st.t + dir)); render();
  }
  function reset() { stop(); st.t = 0; st.filled = 1; render(); }
  function init() {
    elIn = $("#stIn"); elK = $("#stK"); elOut = $("#stOut");
    $("#stKernel").addEventListener("change", e => { st.kernel = e.target.value; render(); });
    segInit("stS", 1, v => { st.s = Number(v); reset(); });
    segInit("stP", 0, v => { st.p = Number(v); reset(); });
    segInit("stD", 1, v => { st.d = Number(v); reset(); });
    $("#stFlip").addEventListener("change", e => { st.flip = e.target.checked; render(); });
    $("#stPrev").addEventListener("click", () => { stop(); step(-1); });
    $("#stNext").addEventListener("click", () => { stop(); step(1); });
    $("#stReset").addEventListener("click", reset);
    $("#stAll").addEventListener("click", () => { stop(); const { M } = geom(); if (M >= 1) { st.filled = M * M; render(); } });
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
/* The test image is computed as grayscale data (values 0–255), not drawn with colours. */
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
  let gray = null, W = 320, H = 220, ker = null, src, dst;
  function testImage() {
    W = 320; H = 220;
    const g = new Float32Array(W * H);
    // the letters "CV" as a coverage mask from an offscreen canvas (any colour works; only alpha is read)
    const mc = document.createElement("canvas"); mc.width = W; mc.height = H;
    const mg = mc.getContext("2d"); mg.fillStyle = css("--ink") || "currentColor"; mg.font = "bold 46px sans-serif"; mg.fillText("CV", 90, 175);
    const mask = mg.getImageData(0, 0, W, H).data;
    const r = rngU(7);
    const inTri = (x, y) => { // triangle (240,105) (300,105) (270,40)
      if (y > 105 || y < 40) return false; const half = 30 * (y - 40) / 65; return Math.abs(x - 270) <= half; };
    const segDist = (px, py) => { const ax = 170, ay = 205.5, bx = 310, by = 150.5, dx = bx - ax, dy = by - ay;
      let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t));
      return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let v = 43 + (200 - 43) * x / (W - 1);                                   // brightness ramp
      if ((cx - 70) ** 2 + (cy - 70) ** 2 <= 1600) v = 242;                     // disc
      if (x >= 140 && x < 210 && y >= 30 && y < 100) v = 17;                    // square
      if (inTri(cx, cy)) v = 106;                                               // triangle
      if (x >= 20 && x < 68 && y >= 130 && y < 178) v = ((Math.floor((x - 20) / 8) + Math.floor((y - 130) / 8)) % 2) ? 250 : 26; // checkerboard
      const a = mask[4 * (y * W + x) + 3] / 255; v = v * (1 - a) + 232 * a;     // letters
      const cov = Math.max(0, 1 - segDist(cx, cy)); v = v * (1 - cov) + 208 * cov; // 1-pixel scratch
      v += (r() - 0.5) * 10;                                                    // a little noise
      g[y * W + x] = Math.max(0, Math.min(255, v));
    }
    return g;
  }
  function showGray(cv, arr) {
    cv.width = W; cv.height = H;
    const g = cv.getContext("2d"), img = g.createImageData(W, H);
    for (let p = 0; p < W * H; p++) { const v = arr[p]; img.data[4*p] = img.data[4*p+1] = img.data[4*p+2] = v; img.data[4*p+3] = 255; }
    g.putImageData(img, 0, 0);
  }
  function useTest() { gray = testImage(); showGray(src, gray); }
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
  function idx(i, n, mode) {
    if (i >= 0 && i < n) return i;
    if (mode === "zero") return -1;
    if (mode === "replicate") return i < 0 ? 0 : n - 1;
    if (mode === "circular") return ((i % n) + n) % n;
    let j = i; if (j < 0) j = -j; if (j >= n) j = 2 * n - 2 - j; return Math.max(0, Math.min(n - 1, j)); // reflect
  }
  function filter(img, w, h, k, pad) {
    const size = k.size, r = size >> 1, out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let m = 0; m < size; m++) { const yy = idx(y + m - r, h, pad); if (yy < 0) continue;
        for (let n = 0; n < size; n++) { const xx = idx(x + n - r, w, pad); if (xx < 0) continue; s += k.vals[m * size + n] * img[yy * w + xx]; } }
      out[y * w + x] = s * k.scale;
    }
    return out;
  }
  function frameStats(out, w, h, b) {
    let sb = 0, nb = 0, si = 0, ni = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = x < b || y < b || x >= w - b || y >= h - b; if (e) { sb += out[y * w + x]; nb++; } else if (x >= 2 * b && y >= 2 * b && x < w - 2 * b && y < h - 2 * b) { si += out[y * w + x]; ni++; } }
    return { border: sb / nb, inner: si / ni };
  }
  function apply() {
    if (!gray) return;
    const pad = $("#fPad").value, out = filter(gray, W, H, ker, pad);
    const mode = $("#fMode").value;
    let maxAbs = 1e-9; for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > maxAbs) maxAbs = a; }
    const disp = new Float32Array(W * H);
    for (let p = 0; p < W * H; p++) {
      let v = out[p];
      if (mode === "abs") v = Math.abs(v) / maxAbs * 255;
      else if (mode === "signed") v = 128 + v / maxAbs * 127;
      disp[p] = Math.max(0, Math.min(255, v));
    }
    showGray(dst, disp);
    const sum = ker.vals.reduce((a, b) => a + b, 0) * ker.scale;
    const note = Math.abs(sum - 1) < 1e-6 ? "preserves brightness" : Math.abs(sum) < 1e-6 ? "flat regions → 0 (edge detector)" : "changes overall brightness";
    $("#fInfo").textContent = `Output · ${ker.size}×${ker.size} kernel · sum of weights = ${+sum.toFixed(4)} (${note})`;
    const fs = frameStats(out, W, H, 2);
    $("#fStats").innerHTML = `Mean output value: outer 2-pixel frame <b>${fs.border.toFixed(1)}</b> · interior <b>${fs.inner.toFixed(1)}</b> (before display scaling)`;
  }
  function noteNumbers() { // box blur, zero padding, on the test image: the numbers quoted in "What to notice"
    const t = testImage(), box = { size: 3, vals: [1,1,1,1,1,1,1,1,1], scale: 1 / 9 };
    const z = frameStats(filter(t, 320, 220, box, "zero"), 320, 220, 2), r = frameStats(filter(t, 320, 220, box, "reflect"), 320, 220, 2);
    const el = $("#fNote0"); if (el) el.textContent = `about ${z.border.toFixed(0)} with zero padding, against ${r.border.toFixed(0)} with Reflect`;
  }
  function init() {
    src = $("#fSrc"); dst = $("#fDst");
    const box = $("#fPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.dataset.id = p.id; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => setPreset(p)); box.appendChild(b); });
    $("#fScale").addEventListener("input", e => { const n = parseFloat(e.target.value); ker.scale = isFinite(n) ? n : 1; markPreset(null); apply(); });
    $("#fPad").addEventListener("change", apply);
    $("#fMode").addEventListener("change", apply);
    $("#fResetImg").addEventListener("click", () => { useTest(); apply(); });
    $("#fUpload").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f); const im = new Image();
      im.onload = () => {
        const s = Math.min(1, 360 / im.width, 280 / im.height);
        W = Math.max(8, Math.round(im.width * s)); H = Math.max(8, Math.round(im.height * s));
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"); g.drawImage(im, 0, 0, W, H); URL.revokeObjectURL(url);
        const d = g.getImageData(0, 0, W, H).data; gray = new Float32Array(W * H);
        for (let i = 0, p = 0; i < d.length; i += 4, p++) gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        showGray(src, gray); apply();
      };
      im.onerror = () => { $("#fInfo").textContent = "That file could not be read as an image. Try a JPEG or PNG."; };
      im.src = url;
    });
    useTest(); setPreset(PRESETS[6]); noteNumbers();
  }
  return { init, filter, testImage, frameStats };
})();

/* ================= groups diagram ================= */
function drawGroups(g) {
  const svg = $("#svgGroups"); if (!svg) return; svg.innerHTML = "";
  const C = 8, xIn = 90, xOut = 330, y0 = 22, dy = 29;
  const per = C / g;
  for (let b = 0; b < g; b++) svgEl("rect", { x: 20, y: y0 + b * per * dy - 13, width: 380, height: per * dy - 3, rx: 6, fill: b % 2 ? css("--sunk") : css("--accent-soft"), "fill-opacity": 0.8 }, svg);
  for (let o = 0; o < C; o++) {
    const grp = Math.floor(o / per);
    for (let c = grp * per; c < (grp + 1) * per; c++) svgEl("line", { x1: xIn + 10, y1: y0 + c * dy, x2: xOut - 10, y2: y0 + o * dy, stroke: css("--accent"), "stroke-opacity": g === 1 ? 0.35 : 0.7, "stroke-width": 1.4 }, svg);
  }
  for (let c = 0; c < C; c++) {
    svgEl("rect", { x: xIn - 10, y: y0 + c * dy - 10, width: 20, height: 20, rx: 4, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.2 }, svg);
    svgEl("rect", { x: xOut - 10, y: y0 + c * dy - 10, width: 20, height: 20, rx: 4, fill: css("--surface"), stroke: css("--accent"), "stroke-width": 1.4 }, svg);
  }
  txt(svg, { x: 26, y: y0 + 4 }, "in");
  txt(svg, { x: 354, y: y0 + 4 }, "out");
  const params = C * (C / g) * 9;
  $("#gInfo").innerHTML = `params = C<sub>out</sub> · (C<sub>in</sub>/g) · k² = 8 · ${C / g} · 9 = <b>${params}</b> weights (${g === 1 ? "full" : (100 / g).toFixed(1) + "% of full"}) · each output channel sees ${C / g} input channel${C / g > 1 ? "s" : ""}`;
}

/* segmented buttons whose values are strings (Course.util.segInit passes numbers) */
function segStr(id, initial, onChange) {
  const btns = $$("#" + id + " button");
  const set = (v) => btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v))));
  btns.forEach(b => b.addEventListener("click", () => { set(b.dataset.v); onChange(b.dataset.v); }));
  set(initial);
}

/* ================= calculator ================= */
const Calc = (function () {
  const F = ["cH", "cW", "cCin", "cCout", "cKh", "cKw", "cSh", "cSw", "cP", "cD", "cG"];
  const PRESETS = [
    { name: "ResNet stem", v: [224, 224, 3, 64, 7, 7, 2, 2, 3, 1, 1] },
    { name: "AlexNet conv1", v: [227, 227, 3, 96, 11, 11, 4, 4, 0, 1, 1] },
    { name: "VGG 3×3 block", v: [56, 56, 256, 256, 3, 3, 1, 1, 1, 1, 1] },
    { name: "Stride-2 3×3", v: [224, 224, 32, 64, 3, 3, 2, 2, 1, 1, 1] },
    { name: "1×1 bottleneck", v: [56, 56, 256, 64, 1, 1, 1, 1, 0, 1, 1] },
    { name: "Depthwise 3×3", v: [112, 112, 32, 32, 3, 3, 1, 1, 1, 1, 32] },
    { name: "Dilated 3×3, d=2", v: [64, 64, 256, 256, 3, 3, 1, 1, 2, 2, 1] },
    { name: "Text line, stride (2, 1)", v: [32, 256, 64, 128, 3, 3, 2, 1, 1, 1, 1] }
  ];
  function val(id) { const n = parseInt($("#" + id).value, 10); return isFinite(n) ? n : NaN; }
  /* one axis: output size, padding before/after, positions never visited */
  function axis(n, k, s, p, d, same) {
    const keff = d * (k - 1) + 1;
    if (same) { const o = Math.ceil(n / s), t = Math.max((o - 1) * s + keff - n, 0), a = Math.floor(t / 2); return { o, a, b: t - a, lost: 0, keff }; }
    const o = Math.floor((n + 2 * p - keff) / s) + 1;
    return { o, a: p, b: p, lost: o >= 1 ? (n + 2 * p - keff) % s : 0, keff };
  }
  function update() {
    const [H, W, Ci, Co, kh, kw, sh, sw, p, d, g] = F.map(val);
    const bias = $("#cBias").checked, same = $("#cSame").checked;
    const warn = $("#cWarn"), res = $("#cResults");
    let msg = "";
    if ([H, W, Ci, Co, kh, kw, sh, sw, d, g].some(x => !(x >= 1)) || !(p >= 0)) msg = "Enter positive whole numbers (padding can be 0).";
    else if (Ci % g || Co % g) msg = `Groups must divide both channel counts: ${Ci} and ${Co} are not both divisible by ${g}.`;
    const ah = msg ? null : axis(H, kh, sh, p, d, same), aw = msg ? null : axis(W, kw, sw, p, d, same);
    if (!msg && (ah.o < 1 || aw.o < 1)) msg = `The kernel covers ${ah.keff}×${aw.keff}, which does not fit in the padded input. Add padding or shrink the kernel.`;
    warn.hidden = !msg; warn.textContent = msg;
    if (msg) { res.innerHTML = ""; $("#cFormula").innerHTML = ""; return; }
    const Ho = ah.o, Wo = aw.o, kk = kh * kw;
    const params = Co * ((Ci / g) * kk + (bias ? 1 : 0));
    const macs = Ho * Wo * Co * (Ci / g) * kk;
    const actBytes = Co * Ho * Wo * 4;
    const dense = (H * W * Ci) * (Ho * Wo * Co);
    const lostTxt = [ah.lost ? `last ${ah.lost} padded row${ah.lost > 1 ? "s" : ""}` : "", aw.lost ? `last ${aw.lost} padded column${aw.lost > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
    const padTxt = same ? `TF SAME: top ${ah.a}, bottom ${ah.b}, left ${aw.a}, right ${aw.b}` : `p = ${p} on every side`;
    res.innerHTML = resHTML([
      ["Output shape", `${Co}×${Ho}×${Wo}`, lostTxt ? lostTxt + " never visited" : "every row and column visited"],
      ["Padding", same ? `${ah.a}/${ah.b} · ${aw.a}/${aw.b}` : String(p), padTxt],
      ["Parameters", fmt(params), compact(params)],
      ["MACs", compact(macs), `FLOPs ≈ ${compact(2 * macs)}`],
      ["Output activations", compact(actBytes) + "B", "fp32, per image"],
      ["Dense equivalent", sci(dense), `${sci(Math.round(dense / params))}× more weights`]
    ]);
    const hf = same ? `H<sub>out</sub> = ⌈${H}/${sh}⌉ = <b>${Ho}</b>` : `H<sub>out</sub> = ⌊(${H} + 2·${p} − ${d}·(${kh}−1) − 1)/${sh}⌋ + 1 = <b>${Ho}</b>`;
    $("#cFormula").innerHTML = `${hf} &nbsp;·&nbsp; params = ${Co}·(${Ci}/${g}·${kh}·${kw}${bias ? " + 1" : ""}) = <b>${fmt(params)}</b>`;
  }
  function load(v) { F.forEach((id, i) => { $("#" + id).value = v[i]; }); update(); }
  function init() {
    const box = $("#cPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => load(p.v)); box.appendChild(b); });
    F.forEach(id => $("#" + id).addEventListener("input", update));
    $("#cBias").addEventListener("change", update);
    $("#cSame").addEventListener("change", update);
    load(PRESETS[0].v);
  }
  return { init, axis };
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
  /* field, jump and the set of input pixels a top unit really reads */
  function trace(Ls) {
    let r = 1, j = 1; const rows = [{ k: "", s: "", d: "", r: 1, j: 1, add: "" }];
    Ls.forEach(([k, s, d]) => { const add = (k - 1) * d * j; r += add; j *= s; rows.push({ k, s, d, r, j, add }); });
    const used = new Set([0]); let cur = new Set([0]);
    for (let l = Ls.length - 1; l >= 0; l--) { const [k, s, d] = Ls[l]; const nx = new Set(); cur.forEach(i => { for (let m = 0; m < k; m++) nx.add(i * s + m * d); }); cur = nx; }
    return { rows, r, j, used: cur.size };
  }
  function draw() {
    const T = trace(layers), rows = T.rows, r = T.r, j = T.j;
    const tableHTML = `<thead><tr><th>Layer</th><th class="num">k</th><th class="num">s</th><th class="num">d</th><th class="num">adds</th><th class="num">jump j</th><th class="num">field r</th></tr></thead><tbody>` +
      rows.map((rw, i) => `<tr><td>${i === 0 ? "input" : "L" + i}</td><td class="num">${rw.k}</td><td class="num">${rw.s}</td><td class="num">${rw.d}</td><td class="num">${rw.add === "" ? "" : "+" + rw.add}</td><td class="num">${rw.j}</td><td class="num">${rw.r}</td></tr>`).join("") + "</tbody>";
    const svg = $("#svgRF");
    if (r > 300) {
      svg.innerHTML = ""; svg.setAttribute("width", 0); svg.setAttribute("height", 0);
      $("#rfLayerTable").innerHTML = tableHTML;
      $("#rfInfo").innerHTML = `Receptive field = <b>${r}</b> input pixels, too wide to draw here. Final jump = ${j}.`;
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
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${Wd} ${Hd}`); svg.setAttribute("width", Wd); svg.setAttribute("height", Hd);
    const cx = (l, i) => padX + (i * rows[l].j + (rows[l].r - 1) / 2) * unit + unit / 2;
    const cy = l => Hd - 20 - l * rowH;
    for (let l = L; l >= 1; l--) {
      const [k, s, d] = layers[l - 1];
      sets[l].forEach(i => { for (let m = 0; m < k; m++) { const c = i * s + m * d; svgEl("line", { x1: cx(l, i), y1: cy(l), x2: cx(l - 1, c), y2: cy(l - 1), stroke: css("--accent"), "stroke-opacity": 0.55, "stroke-width": 1 }, svg); } });
    }
    for (let l = 0; l <= L; l++) {
      txt(svg, { x: 4, y: cy(l) + 4 }, l === 0 ? "input" : "L" + l);
      const sz = Math.max(4, unit - 3);
      for (let i = 0; i < lens[l]; i++) {
        const on = sets[l].has(i), isTop = l === L && i === top;
        svgEl("rect", { x: cx(l, i) - sz / 2, y: cy(l) - sz / 2, width: sz, height: sz, rx: 2,
          fill: isTop ? css("--hot") : on ? css("--accent") : css("--sunk"), stroke: on ? "none" : css("--line"), "stroke-width": 0.8 }, svg);
      }
    }
    $("#rfLayerTable").innerHTML = tableHTML;
    const used = sets[0].size;
    $("#rfInfo").innerHTML = `Receptive field = <b>${r}</b> input pixels · pixels actually read = <b>${used}</b>${used < r ? " · <b>" + (r - used) + " holes</b> inside the span" : ""} · final jump = ${j}`;
  }
  function init() {
    const box = $("#rfPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => { layers = p.L.map(x => x.slice()); renderEditor(); draw(); }); box.appendChild(b); });
    $("#rfAdd").addEventListener("click", () => { if (layers.length < 6) { layers.push([3, 1, 1]); renderEditor(); draw(); } });
    layers = PRESETS[1].L.map(x => x.slice()); renderEditor(); draw();
  }
  return { init, draw, trace };
})();

/* ================= equivariance check ================= */
const Eq = (function () {
  const N = 64, MARGIN = 8, L = N + 2 * MARGIN, CH = [1, 4, 4, 1];
  const STRIDES = { s1: [1, 1, 1], s2: [1, 2, 1], s4: [2, 2, 1] };
  /* a scene longer than the window: two bumps, a plateau and (optionally) a fine texture near the right edge */
  function scene(tex) {
    const u = new Float64Array(L);
    for (let i = 0; i < L; i++) {
      const x = i - MARGIN;
      u[i] = 0.9 * Math.exp(-((x - 14) ** 2) / 8) + 0.7 * Math.exp(-((x - 44) ** 2) / 3)
        + (x >= 26 && x < 36 ? 0.6 : 0) + (tex ? 0.35 : 0) * Math.cos(2 * Math.PI * x / 2.6) * Math.exp(-((x - 54) ** 2) / 40);
    }
    return u;
  }
  /* fixed random 3-tap kernels, He-scaled, seed 1 */
  const WB = (function () {
    const g = gauss(rngU(1)), W = [], B = [];
    for (let l = 0; l < 3; l++) {
      const ci = CH[l], co = CH[l + 1], sc = Math.sqrt(2 / (ci * 3)), w = [], b = [];
      for (let o = 0; o < co; o++) { const row = []; for (let c = 0; c < ci; c++) row.push([g() * sc, g() * sc, g() * sc]); w.push(row); }
      for (let o = 0; o < co; o++) b.push(0.05 * g());
      W.push(w); B.push(b);
    }
    return { W, B };
  })();
  function conv(x, w, b, s, pad) {
    const ci = x.length, n = x[0].length, co = w.length, p = pad === "none" ? 0 : 1;
    const m = Math.floor((n + 2 * p - 3) / s) + 1, y = [];
    for (let o = 0; o < co; o++) {
      const r = new Float64Array(m);
      for (let i = 0; i < m; i++) {
        let acc = b[o];
        for (let c = 0; c < ci; c++) for (let k = 0; k < 3; k++) {
          const j = i * s + k - p;
          const v = (j < 0 || j >= n) ? (pad === "circular" ? x[c][(j + n) % n] : 0) : x[c][j];
          acc += w[o][c][k] * v;
        }
        r[i] = acc;
      }
      y.push(r);
    }
    return y;
  }
  function net(x, st, pad) {
    let h = [x];
    for (let l = 0; l < 3; l++) { h = conv(h, WB.W[l], WB.B[l], STRIDES[st][l], pad); if (l < 2) h = h.map(r => r.map(v => Math.max(0, v))); }
    return h[0];
  }
  function input(u, t, mode) {
    const x = new Float64Array(N);
    for (let i = 0; i < N; i++) x[i] = mode === "wrap" ? u[MARGIN + (((i - t) % N) + N) % N] : u[MARGIN + i - t];
    return x;
  }
  function stack(st) { let r = 1, j = 1; STRIDES[st].forEach(s => { r += 2 * j; j *= s; }); return { r, S: j }; }
  /* compare f(T_t x) with T_{t/S} f(x), linearly interpolated when t/S is fractional */
  function measure(st, pad, mode, t, interior, tex) {
    const u = scene(tex), x0 = input(u, 0, mode), xt = input(u, t, mode);
    const y0 = net(x0, st, pad), yt = net(xt, st, pad), M = y0.length, { r, S } = stack(st);
    const band = interior && pad !== "none" ? Math.ceil(((r - 1) / 2) / S) : 0;
    const d = t / S, d0 = Math.floor(d), fr = d - d0, circ = pad === "circular" && mode === "wrap";
    const rms0 = Math.sqrt(y0.reduce((a, v) => a + v * v, 0) / M);
    let se = 0, n = 0, maxe = 0; const ref = new Array(M).fill(null);
    for (let i = band; i < M - band; i++) {
      let ja = i - d0, jb = i - d0 - 1;
      if (circ) { ja = ((ja % M) + M) % M; jb = ((jb % M) + M) % M; }
      if (ja < band || ja >= M - band || (fr > 0 && (jb < band || jb >= M - band))) continue;
      ref[i] = (1 - fr) * y0[ja] + (fr > 0 ? fr * y0[jb] : 0);
      const e = yt[i] - ref[i]; se += e * e; n++; maxe = Math.max(maxe, Math.abs(e));
    }
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    return { x0, xt, y0, yt, ref, M, S, r, band, rel: n ? Math.sqrt(se / n) / rms0 : 0, maxe, n, gapRel: Math.abs(mean(yt) - mean(y0)) / rms0, exact: t % S === 0 };
  }
  const st = { s: "s1", p: "circular", m: "wrap", t: 1, int: false, tex: true };
  function render() {
    const svg = $("#svgEq"); if (!svg) return; svg.innerHTML = "";
    const R = measure(st.s, st.p, st.m, st.t, st.int, st.tex);
    const x0 = 56, x1 = 664, X = (i) => x0 + (i + 0.5) / N * (x1 - x0);
    const line = (vals, xs, Y, color, dash, w) => { let d = ""; vals.forEach((v, i) => { if (v == null) return; d += (d && vals[i - 1] != null ? "L" : "M") + xs(i).toFixed(1) + "," + Y(v).toFixed(1); }); svgEl("path", { d, fill: "none", stroke: color, "stroke-width": w || 2, "stroke-dasharray": dash || "none" }, svg); };
    // panel A: input
    let lo = Infinity, hi = -Infinity; [R.x0, R.xt].forEach(a => a.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    const YA = (v) => 112 - (v - lo) / (hi - lo || 1) * 78;
    svgEl("rect", { x: x0, y: 28, width: x1 - x0, height: 90, fill: css("--sunk"), rx: 4 }, svg);
    line(Array.from(R.x0), X, YA, css("--muted"), "4 3", 1.6);
    line(Array.from(R.xt), X, YA, css("--accent"), null, 2);
    txt(svg, { x: 4, y: 76 }, "input");
    txt(svg, { x: x0, y: 18 }, "— original x", css("--muted"));
    txt(svg, { x: x0 + 130, y: 18 }, `— shifted by t = ${st.t}`, css("--accent"));
    // panel B: outputs, placed under the input position each output is centred on
    const off = st.p === "none" ? (R.r - 1) / 2 : 0;
    const XO = (i) => x0 + (i * R.S + off + R.S / 2) / N * (x1 - x0);
    lo = Infinity; hi = -Infinity; [R.yt, R.ref].forEach(a => a.forEach(v => { if (v == null) return; lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    Array.from(R.y0).forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const YB = (v) => 272 - (v - lo) / (hi - lo || 1) * 100;
    svgEl("rect", { x: x0, y: 162, width: x1 - x0, height: 120, fill: css("--sunk"), rx: 4 }, svg);
    for (let i = 0; i < R.M; i++) if (R.ref[i] == null) { const a = XO(i - 0.5), b = XO(i + 0.5); svgEl("rect", { x: Math.max(x0, a), y: 162, width: Math.max(0, Math.min(x1, b) - Math.max(x0, a)), height: 120, fill: css("--line"), "fill-opacity": 0.6 }, svg); }
    line(R.ref, XO, YB, css("--muted"), "4 3", 1.8);
    line(Array.from(R.yt), XO, YB, css("--hot"), null, 2);
    for (let i = 0; i < R.M; i++) if (R.ref[i] != null && R.M <= 64) svgEl("line", { x1: XO(i), y1: YB(R.ref[i]), x2: XO(i), y2: YB(R.yt[i]), stroke: css("--bad"), "stroke-width": 1.2, "stroke-opacity": 0.8 }, svg);
    txt(svg, { x: 4, y: 226 }, "output");
    txt(svg, { x: x0, y: 150 }, "— f(x) shifted by t/S (expected)", css("--muted"));
    txt(svg, { x: x0 + 260, y: 150 }, "— f(shifted x)", css("--hot"));
    txt(svg, { x: x0 + 400, y: 150 }, "| gap", css("--bad"));
    txt(svg, { x: x0 + 450, y: 150 }, "grey: not compared");
    const shiftOut = R.S === 1 ? `${st.t}` : `${st.t}/${R.S} = ${(st.t / R.S).toFixed(2).replace(/\.00$/, "")}`;
    $("#eqRes").innerHTML = resHTML([
      ["Feature error", pct(R.rel), "RMS gap ÷ RMS of the output"],
      ["Pooled output change", pct(R.gapRel), "global average, same scale"],
      ["Expected output shift", shiftOut, R.exact ? "whole samples: exact case possible" : "not a whole number of samples"],
      ["Outputs compared", `${R.n} of ${R.M}`, `total stride S = ${R.S}, receptive field ${R.r}`]
    ]);
  }
  function fillNotes() {
    $$("[data-eq]").forEach(el => {
      const [s, p, m, t, i, kind] = el.dataset.eq.split(",");
      const R = measure(s, p, m, +t, i === "1", kind !== "n");
      el.textContent = pct(kind === "g" ? R.gapRel : R.rel);
    });
  }
  function init() {
    segStr("eqS", st.s, v => { st.s = v; render(); });
    segStr("eqP", st.p, v => { st.p = v; render(); });
    segStr("eqM", st.m, v => { st.m = v; render(); });
    $("#eqT").addEventListener("input", e => { st.t = +e.target.value; $("#eqTo").textContent = st.t; render(); });
    $("#eqInt").addEventListener("change", e => { st.int = e.target.checked; render(); });
    $("#eqTex").addEventListener("change", e => { st.tex = e.target.checked; render(); });
    $("#eqT").value = st.t; $("#eqTo").textContent = st.t;
    fillNotes(); render();
  }
  return { init, render, measure };
})();

/* ================= convolution as a matrix ================= */
const CM = (function () {
  const CFG = {
    1: { H: 1, Wd: 6, kh: 1, kw: 3, w: [1, 2, -1], x: [3, 1, 4, 1, 5, 9], dl: [1, -1, 2, 0, 1, -2] },
    2: { H: 4, Wd: 4, kh: 3, kw: 3, w: [-1, 0, 1, -2, 0, 2, -1, 0, 1], x: [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3], dl: [1, -1, 2, 0, 1, -2, 0, 1, 2, 1, -1, 0, 0, 1, 1, -1] }
  };
  const SUB = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈"];
  const st = { dim: 1, s: 1, p: 0, v: "f", sel: null };
  /* matrix of tap indices (null = structural zero) for cross-correlation with zero padding */
  function build(c, s, p) {
    const ph = c.H > 1 ? p : 0, sh = c.H > 1 ? s : 1;
    const mh = Math.floor((c.H + 2 * ph - c.kh) / sh) + 1, mw = Math.floor((c.Wd + 2 * p - c.kw) / s) + 1;
    const rows = mh * mw, cols = c.H * c.Wd, C = Array.from({ length: rows }, () => new Array(cols).fill(null));
    for (let oi = 0; oi < mh; oi++) for (let oj = 0; oj < mw; oj++) for (let a = 0; a < c.kh; a++) for (let b = 0; b < c.kw; b++) {
      const r = oi * sh + a - ph, q = oj * s + b - p;
      if (r >= 0 && r < c.H && q >= 0 && q < c.Wd) C[oi * mw + oj][r * c.Wd + q] = a * c.kw + b;
    }
    return { C, rows, cols, mh, mw, ph, sh };
  }
  const val = (c, B, i, j) => B.C[i][j] == null ? 0 : c.w[B.C[i][j]];
  function slide(c, B, s, p) { // the sliding window, computed directly
    const y = [];
    for (let oi = 0; oi < B.mh; oi++) for (let oj = 0; oj < B.mw; oj++) {
      let a = 0;
      for (let u = 0; u < c.kh; u++) for (let v = 0; v < c.kw; v++) { const r = oi * B.sh + u - B.ph, q = oj * s + v - p; if (r >= 0 && r < c.H && q >= 0 && q < c.Wd) a += c.w[u * c.kw + v] * c.x[r * c.Wd + q]; }
      y.push(a);
    }
    return y;
  }
  function recipe(c, B, d, s, p) { // backward recipe: dilate δ by the stride, pad by k−1−p, correlate with the flipped kernel
    const Dh = (B.mh - 1) * B.sh + 1, Dw = (B.mw - 1) * s + 1, qh = c.kh - 1 - B.ph, qw = c.kw - 1 - p;
    const at = (r, q) => { r -= qh; q -= qw; if (r < 0 || q < 0 || r >= Dh || q >= Dw || r % B.sh || q % s) return 0; return d[(r / B.sh) * B.mw + q / s]; };
    const out = [];
    for (let r = 0; r < c.H; r++) for (let q = 0; q < c.Wd; q++) {
      let a = 0;
      for (let u = 0; u < c.kh; u++) for (let v = 0; v < c.kw; v++) a += c.w[(c.kh - 1 - u) * c.kw + (c.kw - 1 - v)] * at(r + u, q + v);
      out.push(a);
    }
    return out;
  }
  function compute(dim, s, p) {
    const c = CFG[dim], B = build(c, s, p);
    const y = B.C.map((row, i) => row.reduce((a, _, j) => a + val(c, B, i, j) * c.x[j], 0));
    const d = c.dl.slice(0, B.rows);
    const g = new Array(B.cols).fill(0); B.C.forEach((row, i) => row.forEach((_, j) => { g[j] += val(c, B, i, j) * d[i]; }));
    const ys = slide(c, B, s, p), gr = recipe(c, B, d, s, p);
    const nnz = B.C.reduce((a, r) => a + r.filter(v => v != null).length, 0);
    const fan = B.C[0].map((_, j) => B.C.filter(r => r[j] != null).length);
    const errF = Math.max(...y.map((v, i) => Math.abs(v - ys[i]))), errB = Math.max(...g.map((v, i) => Math.abs(v - gr[i])));
    return { c, B, y, d, g, nnz, fan, errF, errB };
  }
  function render() {
    const svg = $("#svgCm"); if (!svg) return; svg.innerHTML = "";
    const R = compute(st.dim, st.s, st.p), { c, B } = R, back = st.v === "b";
    const nr = back ? B.cols : B.rows, nc = back ? B.rows : B.cols;
    const tap = (i, j) => back ? B.C[j][i] : B.C[i][j];
    const cs = st.dim === 2 ? 22 : 34, mx = 40, my = 30, gap = 18;
    const vecX = mx + nc * cs + gap + 14, outX = vecX + cs + gap + 14;
    const Wv = outX + cs + (back ? 52 : 10), Hv = my + Math.max(nr, nc) * cs + 20;
    svg.setAttribute("viewBox", `0 0 ${Wv} ${Hv}`);
    svg.style.minWidth = Math.min(Wv, 560) + "px";
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), soft = css("--accent-soft"), hot = css("--hot"), line = css("--line");
    const fs = st.dim === 2 ? 10.5 : 12.5;
    txt(svg, { x: mx, y: 18 }, back ? `Cᵀ (${nr}×${nc})` : `C (${nr}×${nc})`);
    for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
      const t = tap(i, j), x = mx + j * cs, y = my + i * cs, sel = st.sel && (st.sel[0] === i || st.sel[1] === j);
      const r = svgEl("rect", { x: x + 1, y: y + 1, width: cs - 2, height: cs - 2, rx: 3, fill: t == null ? css("--surface") : soft, stroke: sel ? hot : line, "stroke-width": sel ? 1.6 : 0.6, tabindex: 0, role: "button", "aria-label": `Row ${i + 1}, column ${j + 1}: ${t == null ? "zero" : "tap " + t}` }, svg);
      r.style.cursor = "pointer";
      const pick = () => { st.sel = st.sel && st.sel[0] === i && st.sel[1] === j ? null : [i, j]; render(); };
      r.addEventListener("click", pick);
      r.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
      if (t != null) { const tx = txt(svg, { x: x + cs / 2, y: y + cs / 2 + 4, "text-anchor": "middle", "font-size": fs }, st.dim === 1 ? "w" + SUB[t] : String(t), acc); tx.style.pointerEvents = "none"; }
    }
    if (st.dim === 2) { // block boundaries: blocks are (output row, input row) pairs
      const bw = c.Wd, bh = B.mw;
      const colStep = back ? bh : bw, rowStep = back ? bw : bh;
      for (let j = colStep; j < nc; j += colStep) svgEl("line", { x1: mx + j * cs, y1: my, x2: mx + j * cs, y2: my + nr * cs, stroke: muted, "stroke-width": 1.4 }, svg);
      for (let i = rowStep; i < nr; i += rowStep) svgEl("line", { x1: mx, y1: my + i * cs, x2: mx + nc * cs, y2: my + i * cs, stroke: muted, "stroke-width": 1.4 }, svg);
    }
    const vin = back ? R.d : c.x, vout = back ? R.g : R.y;
    const vec = (vals, x0, label, color) => {
      txt(svg, { x: x0 + cs / 2, y: 18, "text-anchor": "middle" }, label);
      vals.forEach((v, i) => {
        const sel = st.sel && ((x0 === vecX && st.sel[1] === i) || (x0 === outX && st.sel[0] === i));
        svgEl("rect", { x: x0 + 1, y: my + i * cs + 1, width: cs - 2, height: cs - 2, rx: 3, fill: css("--sunk"), stroke: sel ? hot : line, "stroke-width": sel ? 1.6 : 0.6 }, svg);
        txt(svg, { x: x0 + cs / 2, y: my + i * cs + cs / 2 + 4, "text-anchor": "middle", "font-size": fs }, String(+v.toFixed(2)), color);
      });
    };
    vec(vin, vecX, back ? "δ" : "x", ink);
    txt(svg, { x: vecX - gap + 2, y: my + Math.min(nr, nc) * cs / 2 }, "×");
    vec(vout, outX, back ? "Cᵀδ" : "y", back ? hot : acc);
    txt(svg, { x: outX - gap + 2, y: my + Math.min(nr, nc) * cs / 2 }, "=");
    if (back) R.fan.forEach((f, i) => { // how many outputs send gradient to input i
      const y = my + i * cs + cs / 2;
      svgEl("rect", { x: outX + cs + 6, y: y - 5, width: Math.max(1, f * 8), height: 10, fill: f ? hot : line, rx: 2 }, svg);
      txt(svg, { x: outX + cs + 10 + f * 8, y: y + 4, "font-size": 10 }, "×" + f);
    });
    const fanMin = Math.min(...R.fan), fanMax = Math.max(...R.fan);
    $("#cmRes").innerHTML = resHTML([
      ["Matrix", `${B.rows}×${B.cols}`, `output ${st.dim === 2 ? B.mh + "×" + B.mw : B.mw} · input ${st.dim === 2 ? c.H + "×" + c.Wd : c.Wd}`],
      ["Nonzeros", `${R.nnz} of ${B.rows * B.cols}`, `${c.w.length} distinct weights`],
      ["Dense layer, same shape", fmt(B.rows * B.cols), "free weights"],
      [back ? "Gradient fan-in" : "Check", back ? `${fanMin}–${fanMax}` : `${R.errF}`, back ? (fanMin === fanMax ? "every input equally" : fanMin === 0 ? "some inputs get no gradient" : "uneven: some inputs get more") : "max |Cx − sliding window|"]
    ]);
    $("#cmInfo").innerHTML = back
      ? `Cᵀδ = (${R.g.join(", ")}). The recipe of M5 (${st.s === 1 ? "no zeros inserted" : "insert one zero between δ entries"}, pad by k − 1 − p, correlate with the flipped kernel) gives the same vector: max difference <b>${R.errB}</b>.`
      : `y = Cx = (${R.y.join(", ")}): each row of C is one window position of the kernel.`;
  }
  function init() {
    segInit("cmDim", 1, v => { st.dim = v; st.sel = null; render(); });
    segInit("cmS", 1, v => { st.s = v; st.sel = null; render(); });
    segInit("cmP", 0, v => { st.p = v; st.sel = null; render(); });
    segStr("cmV", "f", v => { st.v = v; st.sel = null; render(); });
    render();
  }
  return { init, render, compute };
})();

/* ================= cheat sheet cards ================= */
const CARDS = [
  ["Output size, with dilation", "n<sub>out</sub> = ⌊(n + 2p − d(k−1) − 1) / s⌋ + 1. “Same” at stride 1: p = d(k−1)/2."],
  ["Parameters of a conv layer", "C<sub>out</sub> · (C<sub>in</sub>/g · k<sub>h</sub>k<sub>w</sub> + 1). Independent of image size."],
  ["MACs of a conv layer", "H<sub>out</sub>W<sub>out</sub> · C<sub>out</sub> · (C<sub>in</sub>/g) · k<sub>h</sub>k<sub>w</sub>; FLOPs ≈ 2 × MACs. Not a measure of latency."],
  ["What frameworks call “convolution”", "Cross-correlation: the kernel is not flipped. Irrelevant for learned weights; matters when porting filters or weights, and in the backward pass."],
  ["Receptive field and jump", "r<sub>l</sub> = r<sub>l−1</sub> + (k<sub>l</sub>−1)·d<sub>l</sub>·j<sub>l−1</sub>, j<sub>l</sub> = j<sub>l−1</sub>·s<sub>l</sub>, from r = j = 1. Each 3×3 adds 2 × jump; each pooling doubles the jump. VGG-16 conv5_3: 196."],
  ["Equivariant against invariant", "Conv is equivariant: shift the input, the features shift. Invariance comes from pooling over positions (global average pooling) or from augmentation."],
  ["When is a CNN exactly shift equivariant?", "Stride 1 and no borders (circular padding, or outputs away from the border). With total stride S, only for shifts that are multiples of S."],
  ["How does a CNN know absolute position?", "Zero padding marks the border; depth spreads that to every unit (Islam et al., 2020). Give position explicitly (CoordConv) if it matters."],
  ["Convolution as a matrix", "y = Cx with C (doubly block) Toeplitz: zeros = locality, constant diagonals = sharing. Circular padding makes C circulant, diagonalized by the DFT."],
  ["Backward pass of a conv", "∂L/∂w = x ⋆ δ (summed over positions); ∂L/∂x = Cᵀδ = full convolution of the stride-dilated δ with w (correlation with the rotated kernel): a transposed convolution."],
  ["TF “SAME” against PyTorch padding", "TF: output ⌈n/s⌉, extra pad pixel at bottom/right. PyTorch: symmetric p; padding=\"same\" only at stride 1. Same shape, shifted sampling grid."],
  ["Rotation equivariance", "Not given by convolution. Group convolutions (p4, p4m; Cohen &amp; Welling 2016) or rotation/flip augmentation. Useful where “up” has no meaning: microscopy, pathology, aerial."]
];

/* ================= quiz questions ================= */
const QS = [
  { id: "out28", type: "numeric", diff: 1,
    stem: "<p>A 32×32 single-channel image goes through a 5×5 convolution with stride 1 and no padding. What is the output width?</p>",
    answer: 28, tol: 0, unit: "pixels",
    mistakes: { 27: "You subtracted the full kernel size. The window fits at positions 0…27, which is 28 positions: 32 − 5 + 1.", 32: "That would need “same” padding p = 2. Here p = 0, so the output shrinks.", 30: "You subtracted only (k−1)/2 = 2. Without padding you lose k − 1 = 4 positions in total." },
    explain: "n<sub>out</sub> = ⌊(32 + 0 − 5)/1⌋ + 1 = 28." },
  { id: "resnetstem", type: "single", diff: 1,
    stem: "<p>A 224×224 image passes through a 7×7 convolution with stride 2 and padding 3. What is the output spatial size?</p>",
    options: [
      ["109×109", "This is the no-padding result: ⌊(224 − 7)/2⌋ + 1 = 109. The layer pads by 3."],
      ["112×112", "Correct: ⌊(224 + 6 − 7)/2⌋ + 1 = ⌊223/2⌋ + 1 = 111 + 1 = 112. This is the ResNet stem."],
      ["111×111", "You dropped the final + 1, which counts the first window position."],
      ["224×224", "Padding 3 keeps the size only with stride 1. Stride 2 halves it."]
    ], correct: [1],
    explain: "Padding 3 = (7 − 1)/2 is “same” padding, so for an even input the output is exactly the input divided by the stride." },
  { id: "dense", type: "single", diff: 1,
    stem: "<p>A dense layer maps a 224×224×3 image to a 224×224×64 output. Roughly how many weights does it need?</p>",
    options: [
      ["≈ 10³", "That is about what a 3×3 convolution with 64 filters needs (1,792)."],
      ["≈ 10⁵", "Still far too small. Every one of 3.2 M outputs connects to every one of 150 K inputs."],
      ["≈ 10⁸", "Off by three orders of magnitude. A locally connected layer without sharing would need about 8.7 × 10⁷."],
      ["≈ 10¹¹", "Correct: 150,528 × 3,211,264 ≈ 4.8 × 10¹¹, about 1.9 TB in fp32."]
    ], correct: [3],
    explain: "Local connectivity and weight sharing reduce this by a factor of about 2.7 × 10⁸." },
  { id: "params7x7", type: "numeric", diff: 2,
    stem: "<p>How many trainable parameters does <code>nn.Conv2d(3, 64, kernel_size=7, stride=2, padding=3, bias=True)</code> have?</p>",
    answer: 9472, tol: 0, unit: "parameters",
    mistakes: { 9408: "Close: you forgot the 64 bias terms.", 3200: "Each filter spans all 3 input channels, so it has 7·7·3 = 147 weights, not 49.", 3136: "You forgot both the input channels (×3) and the biases.", 147: "That is one filter. There are 64 filters." },
    explain: "64 · (3 · 7 · 7 + 1) = 64 · 148 = 9,472. Stride and padding change the output size, never the parameter count." },
  { id: "groups", type: "single", diff: 2,
    stem: "<p>How many weights (no bias) does <code>nn.Conv2d(64, 128, kernel_size=3, groups=4, bias=False)</code> have?</p>",
    options: [
      ["73,728", "That is the ungrouped count, 128·64·9. Groups divide it by 4."],
      ["18,432", "Correct: each of the 128 filters sees 64/4 = 16 channels: 128 · 16 · 9. PyTorch stores it as a (128, 16, 3, 3) tensor."],
      ["4,608", "You divided both the input and the output channels by 4. Only the channels each filter sees are divided."],
      ["1,152", "That is a depthwise-style count (128 · 9). With 4 groups each filter still sees 16 channels."]
    ], correct: [1],
    explain: "Grouped convolution: params = C<sub>out</sub> · (C<sub>in</sub>/g) · k². Groups cut parameters and MACs by a factor of g, not the size of the feature maps." },
  { id: "nnz", type: "numeric", diff: 1,
    stem: "<p>A 1D convolution with kernel size 3, stride 1 and no padding maps an input of 10 samples to 8 outputs. Written as <i>y = Cx</i>, how many entries of the matrix <i>C</i> are nonzero (for a kernel with no zero weights)?</p>",
    answer: 24, tol: 0, unit: "entries",
    mistakes: { 80: "That is every entry of the 8×10 matrix. Most of them are structural zeros: locality.", 3: "That is the number of distinct values (weight sharing). Each of the 8 rows holds all 3 of them.", 30: "C has one row per output (8), not per input (10)." },
    explain: "Each of the 8 rows holds the 3 kernel taps: 24 nonzeros out of 80, but only 3 distinct numbers. The zeros are locality; the repetition along diagonals is sharing." },
  { id: "history2", type: "order", diff: 1,
    stem: "<p>Put these milestones in chronological order, earliest first.</p>",
    items: ["Hubel &amp; Wiesel describe receptive fields in the visual cortex", "Fukushima's Neocognitron", "LeCun et al. train a shared-weight network with backprop on zip codes", "Chellapilla, Puri &amp; Simard unroll convolution into a matrix product", "Cohen &amp; Welling's group-equivariant CNNs"],
    start: [2, 0, 4, 1, 3],
    explain: "1962 → 1980 → 1989 → 2006 → 2016. The Neocognitron had the architecture but no backprop; LeCun et al. added end-to-end gradient training." },
  { id: "rf15", type: "single", diff: 2,
    stem: "<p>Three layers are stacked: 3×3 stride 2, then 3×3 stride 2, then 3×3 stride 1 (no dilation). What is the receptive field of one unit in the last layer?</p>",
    options: [
      ["7×7", "That ignores the strides: it is the answer for three stride-1 layers."],
      ["9×9", "Multiplying kernel sizes (3·3) is not how receptive fields combine."],
      ["15×15", "Correct: r = 3 (jump 2) → 3 + 2·2 = 7 (jump 4) → 7 + 2·4 = 15."],
      ["21×21", "You multiplied by the jump after updating it with the current stride. The growth of layer l uses the jump of the layer below it."]
    ], correct: [2],
    explain: "r<sub>l</sub> = r<sub>l−1</sub> + (k<sub>l</sub> − 1)·j<sub>l−1</sub> and j<sub>l</sub> = j<sub>l−1</sub>·s<sub>l</sub>. The last layer has stride 1 but adds the most (8), because it reads a grid with jump 4." },
  { id: "codebug", type: "code", diff: 3,
    stem: "<p>This function should return the receptive field of a stack of layers. What is wrong with it?</p><pre><code>def receptive_field(layers):      # list of (k, s, d)\n    rf, jump = 1, 1\n    for k, s, d in layers:\n        jump = jump * s\n        rf = rf + (k - 1) * d * jump\n    return rf</code></pre>",
    options: [
      ["rf should start at 0, not 1.", "A unit in the input sees exactly one pixel, so r<sub>0</sub> = 1 is correct."],
      ["The jump is updated before it is used: the growth of a layer must use the previous layer's jump.", "Correct. Swap the two lines. As written, [(3,2,1),(3,2,1),(3,1,1)] returns 21 instead of 15."],
      ["The growth term should be (k − 1) · d · s, without the jump.", "The jump converts one step in the feature map into input pixels; dropping it ignores earlier strides."],
      ["Dilation should multiply the jump.", "Dilation spreads taps within one layer; it does not change the spacing of the output grid."]
    ], correct: [1],
    explain: "Correct order: rf += (k − 1)·d·jump, then jump *= s." },
  { id: "equiv2", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["<code>torch.nn.Conv2d</code> computes cross-correlation, without flipping the kernel.", "True. PyTorch's documentation describes the operation as a cross-correlation."],
      ["With stride 1 and circular padding, a conv layer is exactly equivariant to circular shifts.", "True. Circular padding removes the border effect, so the proof in M3 holds exactly; the equivariance check widget shows 0.0%."],
      ["Zero padding makes a CNN's output independent of absolute position.", "False. The zeros mark the border, and the network can learn absolute position from them (Islam et al., 2020)."],
      ["A ReLU after a convolution destroys its shift equivariance.", "False. A pointwise function commutes with shifts, so the stack stays equivariant."],
      ["For a network trained from scratch, whether the kernel is flipped does not affect what it can learn.", "True. The network learns the flipped weights instead; the set of functions is identical."]
    ], correct: [0, 1, 4],
    explain: "Equivariance holds exactly only for stride 1 on infinite or circular signals. Borders, strides and pooling are where it breaks; pointwise nonlinearities are not." },
  { id: "strideeq", type: "single", diff: 2,
    stem: "<p>A backbone halves the resolution five times (total stride 32). Imagine it with circular padding everywhere, so that borders play no role. For which input shifts is its last feature map <i>guaranteed</i> to be an exact shifted copy of the original one?</p>",
    options: [
      ["Every shift: it is built from convolutions.", "Only stride-1 convolutions are equivariant to every shift. Each subsampling keeps every second position, and a 1-pixel shift changes which positions are kept."],
      ["Shifts by 1 pixel only, since small shifts are the easy case.", "A 1-pixel shift is the hard case: it is not a whole number of output positions at any strided layer."],
      ["Shifts by multiples of 2 pixels.", "That satisfies the first strided layer only. The second needs its own input shifted by a multiple of 2, so the image must shift by a multiple of 4, and so on."],
      ["Shifts by multiples of 32 pixels.", "Correct. With total stride S, the stack is equivariant to shifts by multiples of S, and the output moves by t/32 positions."]
    ], correct: [3],
    explain: "M3: a stride-s layer is equivariant to T<sub>t</sub> exactly when s divides t. Chaining layers multiplies the strides. Everything in between depends on how smooth the features are, which is why aliasing (lesson 2.2) matters." },
  { id: "macs", type: "numeric", diff: 3,
    stem: "<p>A 3×3 convolution maps a 64×56×56 feature map to 64×56×56 (stride 1, padding 1, no bias, groups 1). How many multiply–accumulates (MACs) does it take per image? Answer in <b>millions</b>, one decimal place.</p>",
    answer: 115.6, tol: 0.15, unit: "million MACs",
    mistakes: { 231.2: "That is FLOPs (2 × MACs). The question asks for MACs.", 12.8: "You forgot the 3×3 kernel: multiply by k² = 9.", 1.8: "You forgot to sum over the 64 input channels." },
    explain: "MACs = H<sub>out</sub>W<sub>out</sub>·C<sub>out</sub>·C<sub>in</sub>·k² = 3,136 · 64 · 64 · 9 = 115,605,504 ≈ 115.6 M." },
  { id: "backprop", type: "single", diff: 3,
    stem: "<p>For a stride-1 conv layer, the gradient of the loss with respect to the layer's <em>input</em> is:</p>",
    options: [
      ["The cross-correlation of the input with the upstream gradient.", "That is the gradient with respect to the weights."],
      ["A full convolution of the zero-padded upstream gradient with the kernel, i.e. a correlation with the 180°-rotated kernel.", "Correct. In matrix form ∂L/∂x = Cᵀδ, which is a transposed convolution."],
      ["The same correlation as the forward pass, applied to the upstream gradient with the unflipped kernel.", "The indices run the other way in the backward pass (x<sub>j</sub> is read by output i through tap j − i), so the kernel is flipped."],
      ["The upstream gradient multiplied element-wise by the kernel.", "Shapes do not even match: δ is H<sub>out</sub>×W<sub>out</sub> and the kernel is k×k."]
    ], correct: [1],
    explain: "See M5: ∂L/∂x<sub>j</sub> = Σ<sub>m</sub> w<sub>m</sub> δ<sub>j−m</sub>. With stride s, first insert s − 1 zeros between the entries of δ." },
  { id: "tfsame", type: "numeric", diff: 3,
    stem: "<p>TensorFlow, <code>padding=\"SAME\"</code>, a 224×224 input, a 7×7 kernel and stride 2. How many rows of zeros does TensorFlow add at the <b>bottom</b>?</p>",
    answer: 3, tol: 0, unit: "rows",
    mistakes: { 2: "That is the top. The total is odd, and TensorFlow puts the extra row at the bottom.", 5: "That is the total padding over top and bottom.", 6: "That is PyTorch's padding=3, which adds 3 on each side: one more than TensorFlow in total." },
    explain: "Output ⌈224/2⌉ = 112. Total padding max((112 − 1)·2 + 7 − 224, 0) = 5, split as 2 on top and 3 at the bottom. PyTorch's padding=3 gives the same 112×112 output from a grid shifted by one pixel." }
];

/* ================= open-ended practice ================= */
const OES = [
  { id: "why-conv", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "A colleague asks why we don't just feed pixels into a big MLP. Explain what convolution assumes about images, what those assumptions buy you, and when they break.",
    model: `<p>Convolution is a dense layer with two constraints, and each constraint is an assumption about images.</p>
<ul>
<li><b>Locality:</b> useful features depend on nearby pixels, so each output connects only to a k×k window. Most weights become zero.</li>
<li><b>Stationarity:</b> the same pattern can appear anywhere, so every position shares one kernel. This is what makes the layer shift <em>equivariant</em>: shift the input and the feature map shifts with it.</li>
<li><b>Hierarchy:</b> stacking layers builds larger patterns from smaller ones, and the receptive field grows with depth (each 3×3 adds 2 × the current jump).</li>
</ul>
<p>What it buys: parameters no longer depend on image size. Mapping 224×224×3 to 224×224×64 costs about 4.8 × 10¹¹ weights densely, 8.7 × 10⁷ with locality alone, and 1,792 with a 3×3 convolution. Fewer free parameters means far fewer examples needed, and a detector learned in one corner works in every corner without examples there. In fact, a layer that is linear and shift-equivariant must be a convolution, so the choice is forced once you accept the two assumptions.</p>
<p>Where it breaks: (1) when absolute position matters (aligned medical scans, document layouts, a fixed camera); fixes are coordinate channels or positional encodings. (2) Long-range dependencies need many layers, dilation or attention. (3) Non-grid data (point clouds, graphs) has no regular neighbourhood. (4) Rotation and scale are not built in, so we rely on augmentation, pyramids or group convolutions. And equivariance is only approximate in real CNNs: stride limits it to multiples of the total stride, and zero padding leaks position. With very large datasets, models with weaker priors such as ViTs catch up and overtake CNNs; the prior matters most when data is limited.</p>`,
    must: ["Names local connectivity (sparse weights)", "Names weight sharing / stationarity", "Says convolution is equivariant, not invariant", "Quantifies the savings or says parameters do not depend on image size"],
    nice: ["Mentions hierarchy and the growing receptive field", "Gives a concrete case where position matters and a fix (CoordConv, positional encoding)", "Mentions that rotation and scale need augmentation or special layers"],
    senior: ["Connects the strength of the prior to data scale (CNN against ViT)", "Points out that equivariance is approximate because of stride, pooling and padding"],
    flags: ["Says convolution is translation <em>invariant</em>", "Explains the savings only by “small kernels” and forgets weight sharing", "Cannot give any order of magnitude"],
    follow: ["If convolution is only equivariant, where does a CNN classifier get translation invariance?", "How can a CNN know where in the image an object is?", "Why might a ViT beat a ResNet with 300 M training images but lose with 1 M?"] },
  { id: "backprop-derive", code: "M", label: "Derivation", diff: 3,
    prompt: "Derive the gradients of a 1D conv layer \\(y_i = b + \\sum_{m=0}^{k-1} w_m x_{i+m}\\) with respect to \\(b\\), \\(w\\) and \\(x\\). Show that the input gradient is a convolution, say which one, and connect it to the matrix form of the layer.",
    model: `<p>Let \\(\\delta_i = \\partial L/\\partial y_i\\) for \\(i = 0..n_y-1\\), with \\(n_y = n_x - k + 1\\).</p>
<ol>
<li><b>Bias.</b> \\(\\partial y_i / \\partial b = 1\\) for every \\(i\\), so \\(\\partial L/\\partial b = \\sum_i \\delta_i\\). Because the bias is shared, gradients accumulate over positions.</li>
<li><b>Weights.</b> \\(\\partial y_i/\\partial w_m = x_{i+m}\\), so \\(\\partial L/\\partial w_m = \\sum_i \\delta_i x_{i+m} = (x \\star \\delta)[m]\\): a valid cross-correlation of the input with the output gradient. Its length is \\(n_x - n_y + 1 = k\\).</li>
<li><b>Input.</b> \\(x_j\\) appears in \\(y_i\\) when \\(m = j - i \\in [0, k-1]\\), so \\(\\partial L/\\partial x_j = \\sum_i \\delta_i w_{j-i} = \\sum_m w_m \\delta_{j-m}\\), with \\(\\delta\\) zero outside its range. That is a <b>full true convolution</b> \\(\\delta * w\\) (pad \\(k-1\\) zeros on each side), equivalently a cross-correlation with the kernel rotated 180°. Its length is \\(n_y + k - 1 = n_x\\).</li>
<li><b>Matrix view.</b> The layer is \\(y = Cx\\) with a Toeplitz \\(C\\) (\\(C_{ij} = w_{j-i}\\)). For any linear map, \\(\\partial L/\\partial x = C^\\top \\delta\\). Column \\(j\\) of \\(C\\) holds the taps that touched \\(x_j\\) in reverse order, which is why the kernel appears flipped. Multiplying by \\(C^\\top\\) is a transposed convolution, the operation decoders use to upsample.</li>
</ol>
<p>With stride \\(s\\), insert \\(s-1\\) zeros between the entries of \\(\\delta\\) before the full convolution; inputs no window reached get zero gradient, and with \\(k = 3, s = 2\\) the inputs alternate between receiving gradient from one and from two outputs. The input gradient and the weight gradient each cost about one forward pass, so a training step of the layer costs roughly three forward passes.</p>`,
    must: ["∂L/∂b = Σ δ", "∂L/∂w = correlation of x with δ, summed over positions", "∂L/∂x uses the flipped kernel (full convolution / rotated kernel)", "Gets the index ranges or output lengths right"],
    nice: ["States ∂L/∂x = Cᵀδ, a transposed convolution", "Explains what changes with stride (dilating δ)"],
    senior: ["Relates it to im2col: dW = Δ·X_colᵀ and dX = col2im(W_rowᵀ Δ)", "Gives the forward/backward cost ratio, or notes the uneven fan-in with stride 2"],
    flags: ["Uses the unflipped kernel for the input gradient", "Forgets to sum over positions for the shared weights", "Gets an input gradient with the wrong length"],
    follow: ["How does the input gradient change for stride 2?", "Why is the backward pass about twice the cost of the forward pass?", "Where is the operation that computes ∂L/∂x used in the forward direction of real models?"] },
  { id: "tf-port", code: "D", label: "Debug scenario", diff: 3,
    prompt: "You port a CNN from TensorFlow to PyTorch and copy the weights. Predictions are close but not identical, and the per-pixel differences in early feature maps concentrate along the right and bottom edges. The model uses stride-2 convolutions with padding=\"SAME\". What is going on and how do you fix it?",
    model: `<p>The edge pattern points at padding. TensorFlow's "SAME" padding chooses the total padding needed for \\(\\lceil n/s \\rceil\\) outputs and, when that total is odd, puts the extra pixel at the bottom and right. For \\(n = 224\\), \\(k = 3\\), \\(s = 2\\): output 112, total padding \\((112-1)\\cdot 2 + 3 - 224 = 1\\), so TF pads 0 on top and 1 at the bottom. PyTorch's <code>padding=1</code> pads 1 on both sides, so every output window starts one input pixel higher (and further left) than in TF. The shapes agree, which is why nothing crashes; interior outputs look similar because images are smooth, and the borders, where TF reads a zero and PyTorch reads a pixel or the other way round, show the largest error.</p>
<p>Fix: set <code>padding=0</code> and apply <code>F.pad(x, (0, 1, 0, 1))</code> (left, right, top, bottom) before each such convolution, or compute the asymmetric padding per layer from its input size. PyTorch's <code>padding="same"</code> does not help: it is not supported for strides other than 1. Then check the rest of the port:</p>
<ul>
<li><b>Weight layout:</b> TF stores kernels as HWIO, PyTorch as OIHW: <code>w.permute(3, 2, 0, 1)</code>. Depthwise kernels need their own mapping.</li>
<li><b>Input layout and preprocessing:</b> NHWC against NCHW, RGB against BGR, normalization constants.</li>
<li><b>BatchNorm epsilon:</b> Keras defaults to 1e-3, PyTorch to 1e-5; momentum is defined in opposite directions.</li>
</ul>
<p>Validate layer by layer: feed one fixed input, record activations in both frameworks, and find the first layer whose maximum absolute difference exceeds about 1e-5 in fp32. Keep that comparison as a regression test.</p>`,
    must: ["Identifies TF “SAME” asymmetric padding with stride 2", "Fixes it with explicit asymmetric padding", "Mentions the kernel layout transpose (HWIO → OIHW)"],
    nice: ["Works the padding example with numbers", "Checks BN epsilon, input layout and preprocessing", "Compares activations layer by layer"],
    senior: ["Explains why the error is largest at the edges (a one-pixel shift of the sampling grid)", "Turns the comparison into a regression test with a tolerance"],
    flags: ["Blames floating-point noise without checking", "Suggests retraining in PyTorch instead of finding the cause", "Does not use the edge pattern as evidence"],
    follow: ["Would this happen with stride 1 and an odd kernel? Why not?", "How do you find the first layer where the outputs diverge?", "What tolerance would you accept for fp32, and for fp16?"] },
  { id: "scratch-design", code: "S", label: "System design", diff: 3,
    prompt: "A factory wants to detect hairline scratches on metal sheets. Line-scan images are 4096×4096 grayscale; scratches are 2–3 px wide and up to 400 px long. Sketch the model design, focusing on resolution, strides, padding and receptive field.",
    model: `<p><b>Clarify:</b> line speed (images per second), allowed false-reject rate, whether we need the scratch length (pass/fail by spec) or only presence, and how many labelled defects exist.</p>
<p><b>Resolution comes first.</b> Resizing 4096 px to 512 px makes a 2 px scratch a quarter of a pixel; it disappears. Work on full-resolution tiles (for example 512×512) with overlap. Avoid an aggressive stem: a stride-2 7×7 convolution followed by a stride-2 pool turns a 2 px line into sub-pixel signal, and whether it survives depends on where it falls relative to the stride grid. Keep the first stages at stride 1, or blur before downsampling.</p>
<p><b>Receptive field and context.</b> Telling a scratch from dust or grain needs context along the line, tens to hundreds of pixels. Use an encoder–decoder (U-Net or FPN style): a high-resolution path keeps the thin structure and a downsampled path with a larger, possibly dilated, receptive field provides context. Elongated defects benefit from anisotropic kernels (1×k and k×1) and from 90° rotation and flip augmentation; the sheet has no preferred orientation. Remember that the effective receptive field is smaller than the computed one.</p>
<p><b>Output:</b> a per-pixel scratch mask, then classical post-processing: threshold, connected components, skeletonize, measure length and compare with the spec. This gives an explainable pass/fail.</p>
<p><b>Tiling and padding:</b> zero padding at tile borders creates false positives and seams, so overlap tiles by at least half the receptive field and discard the margins, or use reflect padding.</p>
<p><b>Data:</b> defects are rare, so synthesize scratches (blurred lines with realistic intensity) and consider anomaly detection trained on good parts as a first stage.</p>
<p><b>Compute check:</b> 4096² ≈ 16.8 M pixels ≈ 64 tiles of 512² before overlap. Size the model from the per-tile MACs and the line speed, and decide edge GPU or server from that.</p>
<p><b>Metric:</b> per-defect recall at a fixed false-reject rate per sheet, weighted by the cost of a missed scratch against a wrongly rejected sheet.</p>`,
    must: ["Keeps full resolution / tiles instead of resizing", "Explains why early strides lose thin structures", "Discusses receptive field and context for long defects", "Chooses a dense (segmentation-style) output"],
    nice: ["Tile overlap or padding choice to avoid border artefacts", "Anisotropic kernels or rotation augmentation", "Synthetic defects or anomaly detection for rare data", "Classical post-processing to measure length"],
    senior: ["Picks a metric tied to the cost of escapes against false rejects", "Estimates compute from image size and line speed", "Mentions effective against theoretical receptive field"],
    flags: ["Resizes the full image to 224 or 640", "Proposes an off-the-shelf detector without any resolution reasoning", "Ignores how few defect samples there are"],
    follow: ["The line speed doubles. What do you change first?", "How do you choose the decision threshold?", "How would you get your first 50 labelled scratches?"] },
  { id: "shift-paper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Azulay and Weiss (2019) report that moving an image by one pixel changes a standard ResNet-50's top-1 prediction for about a fifth of images in one of their test settings. A colleague says this contradicts the textbook claim that convolutions are translation equivariant. Discuss: is it a contradiction, what causes the effect, and what would you do about it in a product?",
    model: `<p><b>Not a contradiction, because the textbook claim has conditions.</b> A convolution with stride 1 on a signal without borders is exactly equivariant, and a global average on top makes it invariant. Real networks break both conditions. They subsample by a total factor of 32, and a strided layer is equivariant only to shifts by multiples of its stride: a one-pixel shift changes which positions are sampled at every strided layer. They also have borders and zero padding, which do not move with the content.</p>
<p><b>Why the effect is large.</b> Subsampling is only harmless if the feature maps are smooth at the scale of the stride, the condition of the sampling theorem. ReLU networks produce high-frequency features, so sampling them at a shifted grid gives different numbers (aliasing). The paper measured about 6% prediction flips for random crops and about 20% when a small image was moved on a black canvas, and found that augmentation helps mainly for images that resemble the training distribution. Zhang (2019) blurred before each subsampling and raised ResNet-50's consistency under shifts from 89.2% to 91.3% while also improving accuracy, which supports aliasing as a major cause but shows it is not the whole story.</p>
<p><b>In a product:</b> measure it first: run the model on shifted and re-cropped copies of validation images and report prediction flips or the variance of scores. Then choose fixes by cost: anti-aliased downsampling (BlurPool) if retraining is possible; shift and crop augmentation; test-time augmentation over a few shifts when latency allows; temporal smoothing for video. Also check the other direction: with zero padding the model can use absolute position (Islam et al., 2020), which may be a shortcut.</p>`,
    must: ["Separates equivariance (exact only at stride 1 without borders) from what a strided network does", "Names subsampling / stride as the main cause, with aliasing as the mechanism", "Proposes a way to measure the effect"],
    nice: ["Quotes the order of magnitude (5–20% flips)", "Mentions BlurPool and its partial effect", "Mentions borders and zero padding"],
    senior: ["Connects to the sampling theorem: features must be smooth at the scale of the stride", "Weighs fixes by cost (retraining, TTA latency) and mentions the position-leak side of padding"],
    flags: ["Claims CNNs are shift invariant by construction", "Says augmentation fully solves it", "Cannot explain why a stride-2 layer is not equivariant to a 1-pixel shift"],
    follow: ["Why does a global average pooling layer not rescue invariance here?", "What does BlurPool cost at inference?", "Would a ViT with 16×16 patches have the same problem? Why?"] }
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
    Eq.init();
    CM.init();
    Course.onCleanup(Stepper.stop);
    Course.onTheme(() => {
      drawConnectivity();
      const g = $('#gSeg [aria-pressed="true"]');
      drawGroups(g ? Number(g.dataset.v) : 1);
      RF.draw(); Eq.render(); CM.render();
    });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
