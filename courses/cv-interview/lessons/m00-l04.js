/* Lesson 0.4 · The Neocognitron */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;

function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ================= architecture schematic ================= */
function drawArch() {
  const svg = $("#svgArch"); if (!svg) return; svg.innerHTML = "";
  const layers = [
    ["U₀", "input", 1, 92, "in"], ["U_S1", "S: learned", 4, 78, "s"], ["U_C1", "C: fixed", 4, 56, "c"],
    ["U_S2", "S: learned", 6, 48, "s"], ["U_C2", "C: fixed", 6, 34, "c"], ["U_S3", "S: learned", 8, 26, "s"], ["U_C3", "one per class", 5, 12, "c"]
  ];
  const xs = [14, 140, 262, 368, 470, 562, 668], base = 175, off = 7;
  const fills = { in: css("--sunk"), s: css("--accent-soft"), c: css("--good-soft") };
  const strokes = { in: css("--muted"), s: css("--accent"), c: css("--good") };
  layers.forEach(([name, sub, n, s, kind], li) => {
    const x = xs[li];
    for (let k = n - 1; k >= 0; k--) {
      const y = base - s - (kind === "c" && li === 6 ? k * (s + 4) : k * off);
      const xx = kind === "c" && li === 6 ? x : x + k * off;
      svgEl("rect", { x: xx, y, width: s, height: s, rx: 3, fill: fills[kind], stroke: strokes[kind], "stroke-width": 1.2 }, svg);
    }
    const lab = svgEl("text", { x: x + 30, y: base + 26, "text-anchor": "middle", class: "nc-t" }, svg);
    lab.textContent = name.replace("_", "");
    const sl = svgEl("text", { x: x + 30, y: base + 42, "text-anchor": "middle" }, svg); sl.textContent = sub;
    if (li < layers.length - 1) {
      const x1 = x + s + (n - 1) * off + 6, x2 = xs[li + 1] - 6, y = base - 30;
      if (x2 > x1 + 4) {
        svgEl("line", { x1, y1: y, x2: x2 - 6, y2: y, stroke: css("--muted"), "stroke-width": 1.5 }, svg);
        svgEl("path", { d: `M${x2},${y} l-8,-4 v8 z`, fill: css("--muted") }, svg);
      }
    }
  });
  const t = svgEl("text", { x: 14, y: 16 }, svg); t.textContent = "cell-planes per layer (each square = one shared-weight plane)";
}

/* ================= mini neocognitron ================= */
const Mini = (function () {
  const N = 16, M = 8;
  const S1T = [
    [[0,0,0],[1,1,1],[0,0,0]], [[0,1,0],[0,1,0],[0,1,0]],
    [[1,0,0],[0,1,0],[0,0,1]], [[0,0,1],[0,1,0],[1,0,0]]
  ];
  const S1N = ["—", "|", "\\", "/"];
  const tpl = (cells) => { const t = Array.from({ length: 4 }, () => Array.from({ length: 3 }, () => [0, 0, 0])); cells.forEach(([p, i, j]) => { t[p][i][j] = 1; }); return t; };
  const S2T = [
    tpl([[0,0,0],[0,0,1],[0,0,2],[1,1,1],[1,2,1]]),
    tpl([[1,0,0],[1,1,0],[1,2,0],[0,2,0],[0,2,1],[0,2,2]]),
    tpl([[0,1,0],[0,1,1],[0,1,2],[1,0,1],[1,1,1],[1,2,1]]),
    tpl([[2,0,0],[2,1,1],[2,2,2],[3,0,2],[3,1,1],[3,2,0]])
  ];
  const S2N = ["T-junction", "Corner ∟", "Cross +", "X crossing"];
  const PATTERNS = {
    T: (g) => { for (let c = 3; c <= 12; c++) g[3][c] = 1; for (let r = 3; r <= 12; r++) g[r][8] = 1; },
    L: (g) => { for (let r = 3; r <= 12; r++) g[r][4] = 1; for (let c = 4; c <= 11; c++) g[12][c] = 1; },
    "+": (g) => { for (let c = 3; c <= 12; c++) g[8][c] = 1; for (let r = 3; r <= 12; r++) g[r][8] = 1; },
    X: (g) => { for (let k = 0; k <= 9; k++) { g[3 + k][3 + k] = 1; g[3 + k][12 - k] = 1; } }
  };
  const st = { r: 1.5, mode: "blur", seed: 3 };
  let X = blank();
  function blank() { return Array.from({ length: N }, () => new Array(N).fill(0)); }
  const tau = () => st.r / (1 + st.r);
  const fire = (cos) => Math.max(0, (cos - tau()) / (1 - tau()));
  function s1(img) {
    return S1T.map(t => {
      const out = Array.from({ length: N }, () => new Array(N).fill(0));
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        let dot = 0, ww = 0;
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
          const y = i + a - 1, x = j + b - 1; const v = y >= 0 && x >= 0 && y < N && x < N ? img[y][x] : 0;
          dot += v * t[a][b]; ww += v * v;
        }
        out[i][j] = ww ? fire(dot / (Math.sqrt(ww) * Math.sqrt(3))) : 0;
      }
      return out;
    });
  }
  function pool(maps, n) {
    const m = n / 2;
    return maps.map(S => {
      const out = Array.from({ length: m }, () => new Array(m).fill(0));
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
        let mx = 0, sum = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const y = 2 * i + a, x = 2 * j + b; if (y < 0 || x < 0 || y >= n || x >= n) continue;
          const w = a === 0 && b === 0 ? 1 : (a === 0 || b === 0 ? 0.5 : 0.25);
          mx = Math.max(mx, S[y][x]); sum += w * S[y][x];
        }
        // "blur": weighted sum, then a saturating soft OR (one strong S-cell is nearly enough)
        out[i][j] = st.mode === "max" ? mx : Math.min(1, 1.25 * sum / (0.25 + sum));
      }
      return out;
    });
  }
  function s2(C) {
    return S2T.map(t => {
      let tn = 0; t.forEach(p => p.forEach(r => r.forEach(v => { tn += v * v; })));
      const out = Array.from({ length: M }, () => new Array(M).fill(0));
      for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
        let dot = 0, ww = 0;
        for (let p = 0; p < 4; p++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
          const y = i + a - 1, x = j + b - 1; const v = y >= 0 && x >= 0 && y < M && x < M ? C[p][y][x] : 0;
          dot += v * t[p][a][b]; ww += v * v;
        }
        out[i][j] = ww ? fire(dot / (Math.sqrt(ww) * Math.sqrt(tn))) : 0;
      }
      return out;
    });
  }
  function forward(img) {
    const S1 = s1(img), C1 = pool(S1, N), S2 = s2(C1);
    const C2 = S2.map(m => Math.max(...m.flat()));
    return { S1, C1, S2, C2 };
  }
  function shifted(img, dx) {
    const o = blank();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const x = j - dx; if (x >= 0 && x < N) o[i][j] = img[i][x]; }
    return o;
  }
  function cosSim(a, b) { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; }
  const flat = (x) => Array.isArray(x) ? x.flat(Infinity) : [x];

  function paintMap(canvas, m, color) {
    const n = m.length, g = canvas.getContext("2d"), s = canvas.width / n;
    g.fillStyle = css("--sunk"); g.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = Math.min(1, m[i][j]); if (v <= 0.01) continue;
      g.globalAlpha = 0.15 + 0.85 * v; g.fillStyle = color; g.fillRect(j * s, i * s, Math.ceil(s), Math.ceil(s));
    }
    g.globalAlpha = 1; g.strokeStyle = css("--line"); g.lineWidth = 0.5;
    for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, n * s); g.stroke(); g.beginPath(); g.moveTo(0, k * s); g.lineTo(n * s, k * s); g.stroke(); }
  }
  function build() {
    const col = (title, sub, items) => `<div class="nc-col"><div class="nc-h"><b>${title}</b><span class="muted small">${sub}</span></div>${items}</div>`;
    const maps = (pre, names, size) => `<div class="nc-maps">` + names.map((nm, k) => `<figure class="nc-map"><canvas id="${pre}${k}" width="${size}" height="${size}" aria-label="${nm}"></canvas><figcaption>${nm}</figcaption></figure>`).join("") + `</div>`;
    $("#ncNet").innerHTML =
      col("Input U₀", "16×16 · draw here", `<canvas id="ncIn" class="nc-input" width="192" height="192" aria-label="Input grid, click to draw"></canvas>`) +
      col("S1", "line detectors", maps("ncS1_", S1N, 96)) +
      col("C1", "pool 3×3, stride 2", maps("ncC1_", S1N, 96)) +
      col("S2", "combinations of C1", maps("ncS2_", S2N, 96)) +
      col("C2", "max over positions", `<div class="nc-bars" id="ncC2"></div>`);
  }
  function render() {
    $("#ncROut").textContent = st.r.toFixed(1); $("#ncTauOut").textContent = tau().toFixed(2);
    const out = forward(X);
    paintMap($("#ncIn"), X, css("--ink"));
    out.S1.forEach((m, k) => paintMap($("#ncS1_" + k), m, css("--accent")));
    out.C1.forEach((m, k) => paintMap($("#ncC1_" + k), m, css("--good")));
    out.S2.forEach((m, k) => paintMap($("#ncS2_" + k), m, css("--accent")));
    const top = Math.max(...out.C2);
    const found = out.C2.map((v, k) => (top > 0.15 && v >= 0.6 * top ? k : -1)).filter(k => k >= 0);
    const note = !found.length ? "No S2 feature passes the threshold. Lower r or draw clearer strokes."
      : "Detected: " + found.map(k => S2N[k]).join(", ") + (found.length > 1 ? ". Local features overlap (a cross contains corners and T-junctions), so a full Neocognitron adds stages that combine them." : "");
    $("#ncC2").innerHTML = out.C2.map((v, k) => `<div class="nc-bar${found.includes(k) ? " top" : ""}"><span>${S2N[k]}</span><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i><b>${v.toFixed(2)}</b></div>`).join("") +
      `<p class="small muted" id="ncNote">${note}</p>`;
    chart();
  }
  function chart() {
    const svg = $("#svgTol"); svg.innerHTML = "";
    const x0 = 60, x1 = 620, y0 = 24, y1 = 160;
    const X0 = (d) => x0 + d / 4 * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    [0, 0.5, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.8 }, svg);
      const t = svgEl("text", { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v.toFixed(1);
    });
    for (let d = 0; d <= 4; d++) { const t = svgEl("text", { x: X0(d), y: y1 + 16, "text-anchor": "middle" }, svg); t.textContent = d + " px"; }
    const tl = svgEl("text", { x: (x0 + x1) / 2, y: y1 + 34, "text-anchor": "middle" }, svg); tl.textContent = "shift of the pattern to the right → similarity of each layer's output to the unshifted output";
    const base = forward(X), outs = [0, 1, 2, 3, 4].map(d => forward(shifted(X, d)));
    const series = [["S1", "S1", css("--bad")], ["C1", "C1", css("--hot")], ["S2", "S2", css("--good")], ["C2", "C2", css("--accent")]];
    series.forEach(([key, name, color], k) => {
      const ys = outs.map(o => cosSim(flat(base[key]), flat(o[key])));
      let d = ""; ys.forEach((v, i) => { d += (i ? "L" : "M") + X0(i).toFixed(1) + "," + Y(v).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 2.4 }, svg);
      ys.forEach((v, i) => svgEl("circle", { cx: X0(i), cy: Y(v), r: 3, fill: color }, svg));
      const lx = x0 + k * 90;
      svgEl("line", { x1: lx, y1: 10, x2: lx + 20, y2: 10, stroke: color, "stroke-width": 3 }, svg);
      const t = svgEl("text", { x: lx + 26, y: 14 }, svg); t.textContent = name;
    });
  }
  function load(name) { X = blank(); PATTERNS[name](X); $$("#ncPresets button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.p === name))); render(); }
  function move(dir) {
    const [dy, dx] = [[0, -1], [-1, 0], [1, 0], [0, 1]][dir], o = blank();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const y = i - dy, x = j - dx; if (y >= 0 && x >= 0 && y < N && x < N) o[i][j] = X[y][x]; }
    X = o; render();
  }
  function jitter() {
    const r = rng(st.seed++), o = blank(); let off = 0;
    for (let i = 0; i < N; i++) {
      off = Math.max(-1, Math.min(1, off + (r() < 0.3 ? -1 : r() > 0.7 ? 1 : 0)));
      for (let j = 0; j < N; j++) { const x = j - off; if (x >= 0 && x < N) o[i][j] = X[i][x]; }
    }
    X = o; render();
  }
  function init() {
    build();
    const box = $("#ncPresets");
    Object.keys(PATTERNS).forEach(name => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = name; b.dataset.p = name; b.addEventListener("click", () => load(name)); box.appendChild(b); });
    $$("#ncMove button").forEach(b => b.addEventListener("click", () => move(+b.dataset.v)));
    $("#ncJitter").addEventListener("click", jitter);
    $("#ncClear").addEventListener("click", () => { X = blank(); $$("#ncPresets button").forEach(b => b.setAttribute("aria-pressed", "false")); render(); });
    $("#ncR").addEventListener("input", e => { st.r = +e.target.value; render(); });
    $("#ncMode").addEventListener("change", e => { st.mode = e.target.value; render(); });
    const cv = $("#ncIn"); let drawing = false, val = 1;
    const cell = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientY - r.top) / r.height * N), Math.floor((e.clientX - r.left) / r.width * N)]; };
    cv.addEventListener("pointerdown", e => { const [i, j] = cell(e); if (i < 0 || j < 0 || i >= N || j >= N) return; drawing = true; val = X[i][j] ? 0 : 1; X[i][j] = val; cv.setPointerCapture(e.pointerId); render(); });
    cv.addEventListener("pointermove", e => { if (!drawing) return; const [i, j] = cell(e); if (i < 0 || j < 0 || i >= N || j >= N || X[i][j] === val) return; X[i][j] = val; render(); });
    cv.addEventListener("pointerup", () => { drawing = false; });
    load("T");
  }
  return { init, render, forward, patterns: PATTERNS, blank, names: S2N };
})();

/* ================= winner-take-all ================= */
const WTA = (function () {
  const W = 640, H = 320, COLORS = ["--accent", "--hot", "--good"];
  let pts = [], units = [], trails = [], wins = [], n = 0, last = null, r = rng(11), timer = 0;
  function makeData() {
    const g = rng(5), centers = [[150, 100], [470, 95], [320, 240]];
    pts = [];
    centers.forEach(([cx, cy]) => { for (let i = 0; i < 70; i++) { const u = Math.max(1e-9, g()), v = g(); const R = Math.sqrt(-2 * Math.log(u)) * 34, a = 2 * Math.PI * v; pts.push([cx + R * Math.cos(a), cy + R * Math.sin(a) * 0.8]); } });
  }
  function reset(bad) {
    stop();
    units = bad ? [[260, 160], [380, 170], [620, 305]] : [[90, 250], [560, 260], [330, 40]];
    trails = units.map(u => [u.slice()]); wins = [0, 0, 0]; n = 0; last = null; render();
  }
  function step() {
    const x = pts[Math.floor(r() * pts.length)];
    let best = 0, bd = Infinity;
    units.forEach((u, k) => { const d = (u[0] - x[0]) ** 2 + (u[1] - x[1]) ** 2; if (d < bd) { bd = d; best = k; } });
    const lr = +$("#wtaLr").value, u = units[best];
    u[0] += lr * (x[0] - u[0]); u[1] += lr * (x[1] - u[1]);
    trails[best].push(u.slice()); if (trails[best].length > 80) trails[best].shift();
    wins[best]++; n++; last = { x, k: best };
  }
  function qerr() {
    let s = 0; pts.forEach(x => { s += Math.min(...units.map(u => (u[0] - x[0]) ** 2 + (u[1] - x[1]) ** 2)); });
    return s / pts.length;
  }
  function render() {
    const cv = $("#wtaCanvas"), g = cv.getContext("2d");
    g.fillStyle = css("--surface"); g.fillRect(0, 0, W, H);
    g.fillStyle = css("--muted"); g.globalAlpha = 0.45;
    pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); });
    g.globalAlpha = 1;
    if (last) { g.strokeStyle = css(COLORS[last.k]); g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(last.x[0], last.x[1]); g.lineTo(units[last.k][0], units[last.k][1]); g.stroke(); g.setLineDash([]);
      g.fillStyle = css("--ink"); g.beginPath(); g.arc(last.x[0], last.x[1], 4.5, 0, Math.PI * 2); g.fill(); }
    units.forEach((u, k) => {
      const c = css(COLORS[k]);
      g.strokeStyle = c; g.globalAlpha = 0.5; g.lineWidth = 1.5; g.beginPath();
      trails[k].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = c; g.strokeStyle = css("--surface"); g.lineWidth = 2;
      g.beginPath(); g.moveTo(u[0], u[1] - 10); g.lineTo(u[0] + 10, u[1]); g.lineTo(u[0], u[1] + 10); g.lineTo(u[0] - 10, u[1]); g.closePath(); g.fill(); g.stroke();
    });
    const dead = wins.map((w, k) => (n > 50 && w === 0 ? k + 1 : null)).filter(Boolean);
    $("#wtaInfo").innerHTML = `Inputs presented: <b>${n}</b> · mean squared distance to the winner: <b>${qerr().toFixed(0)}</b> px² · wins per unit: ${wins.join(" / ")}${dead.length ? ` · <b>unit ${dead.join(", ")} has never won: a dead unit</b>` : ""}`;
    $("#wtaLrOut").textContent = (+$("#wtaLr").value).toFixed(2);
  }
  function stop() { if (timer) { clearInterval(timer); timer = 0; const b = $("#wtaRun"); if (b) b.textContent = "Present 200"; } }
  function run() {
    if (timer) { stop(); return; }
    let left = 200; $("#wtaRun").textContent = "Pause";
    timer = setInterval(() => { for (let i = 0; i < 4 && left > 0; i++, left--) step(); render(); if (left <= 0) stop(); }, 30);
  }
  function init() {
    makeData();
    $("#wtaStep").addEventListener("click", () => { stop(); step(); render(); });
    $("#wtaRun").addEventListener("click", run);
    $("#wtaGood").addEventListener("click", () => reset(false));
    $("#wtaBad").addEventListener("click", () => reset(true));
    $("#wtaLr").addEventListener("input", render);
    reset(false);
  }
  return { init, render, stop };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Cell-plane", "An array of cells with identical input connections at shifted positions: a feature map with shared weights."],
  ["S-cell", "Feature extractor: learned excitatory weights, divisive inhibition from a V-cell, rectified output. ≈ conv + normalization + ReLU."],
  ["C-cell", "Fixed connections to S-cells of one plane over a neighborhood, saturating output, fewer cells. ≈ pooling with stride."],
  ["V-cell", "Computes the RMS activity in the S-cell's input window; its inhibition makes the response contrast-invariant."],
  ["Selectivity r", "S-cell fires when cos(template, input) > r / (1 + r). High r: precise but brittle. Low r: tolerant but less specific."],
  ["How tolerance builds", "Each C-layer absorbs a small shift; stacked stages add up to large shift and distortion tolerance while keeping part relations."],
  ["1980 learning rule", "Unsupervised, layer by layer, winner-take-all: only the strongest S-cell in each region (the representative) is reinforced."],
  ["WTA ≈ k-means", "Winner moves toward the input: w ← w + η(x − w). SGD on quantization error. Dead units if a unit never wins."],
  ["What LeCun added (1989)", "End-to-end training with backpropagation, so every layer's features serve the task."],
  ["Ideas that came back", "Divisive normalization (LRN), rectification, label-free feature learning (2006 pretraining, then self-supervised learning)."],
  ["Cognitron vs Neocognitron", "Cognitron (1975): unsupervised multilayer net, position-dependent. Neocognitron (1980): adds shared S-planes and C-cell pooling for shift tolerance."]
];

/* ================= quiz ================= */
const QS = [
  { id: "roles", type: "single", diff: 1,
    stem: "<p>What are the roles of S-cells and C-cells in the Neocognitron?</p>",
    options: [
      ["S-cells pool; C-cells extract features.", "It is the other way round."],
      ["S-cells extract features with learned weights; C-cells pool over nearby positions with fixed weights to add tolerance.", "Correct. S ≈ simple cells, C ≈ complex cells."],
      ["S-cells handle color; C-cells handle shape.", "The model works on binary or grayscale patterns; S and C are about feature extraction and tolerance."],
      ["Both learn weights by backpropagation.", "There was no backpropagation; C-cell weights were fixed."]
    ], correct: [1],
    explain: "Alternating feature extraction and pooling is the skeleton every CNN still uses." },
  { id: "plane", type: "single", diff: 1,
    stem: "<p>In modern terms, a Neocognitron <em>cell-plane</em> is:</p>",
    options: [
      ["A single neuron", "A plane is a whole array of cells."],
      ["A feature map: cells that share the same input weights at different positions", "Correct. That is weight sharing, i.e. a convolution."],
      ["A fully connected layer", "Cells in a plane connect to a local window, not to everything."],
      ["A batch of training images", "Planes are part of the architecture, not the data."]
    ], correct: [1],
    explain: "Shared weights within a plane is what made the S-layer shift-equivariant." },
  { id: "missing", type: "single", diff: 1,
    stem: "<p>What was the key ingredient the 1980 Neocognitron lacked compared with LeCun's 1989 network?</p>",
    options: [
      ["Weight sharing", "The Neocognitron already shared weights within a cell-plane."],
      ["Pooling layers", "C-cells were pooling layers."],
      ["End-to-end training of all layers with backpropagation", "Correct. Its features were learned layer by layer without labels."],
      ["A hierarchy of layers", "It had several stages."]
    ], correct: [2],
    explain: "Backprop made every layer's features serve the final classification." },
  { id: "learn", type: "single", diff: 2,
    stem: "<p>How did the 1980 Neocognitron learn its S-cell weights?</p>",
    options: [
      ["Supervised gradient descent on a classification loss", "That came later, with LeCun et al."],
      ["Unsupervised competitive learning: in each region, only the most strongly responding S-cell was reinforced", "Correct. Reinforcing one cell trained its whole plane, because the plane shares weights."],
      ["The weights were set by hand to Gabor filters", "Some later versions used hand-chosen training patterns, but the 1980 model self-organized."],
      ["Genetic algorithms", "Not used."]
    ], correct: [1],
    explain: "This is winner-take-all learning, closely related to online k-means (M4)." },
  { id: "tau", type: "numeric", diff: 2,
    stem: "<p>Using the result from M1, an S-cell with selectivity \\(r = 3\\) fires when the cosine similarity between its template and the input exceeds what value?</p>",
    answer: 0.75, tol: 0.005, unit: "",
    mistakes: { 0.25: "That is 1/(1 + r). The threshold is r/(1 + r).", 3: "r itself is not the threshold; similarities never exceed 1.", 0.333: "That is 1/r." },
    explain: "r/(1 + r) = 3/4 = 0.75." },
  { id: "rhigh", type: "single", diff: 2,
    stem: "<p>What happens if you raise the selectivity \\(r\\) of the S-cells?</p>",
    options: [
      ["They respond to more patterns, including distorted ones.", "Higher r raises the similarity threshold, so they respond to fewer."],
      ["They become more specific: only close matches fire, so tolerance to distortion drops.", "Correct. Try it in the widget with the Distort button."],
      ["Their receptive fields grow.", "Receptive field size is set by the window, not by r."],
      ["Nothing; r only matters during training.", "r is part of the response equation at all times."]
    ], correct: [1],
    explain: "Fukushima set r per layer to balance discrimination against tolerance." },
  { id: "survive", type: "multi", diff: 2,
    stem: "<p>Which Neocognitron ideas are still standard in CNNs? Select all that apply.</p>",
    options: [
      ["Shared weights within a feature map", "Yes: convolution."],
      ["Alternating feature extraction and pooling", "Yes, though strided convolutions often replace explicit pooling."],
      ["Rectification of responses", "Yes: ReLU."],
      ["Layer-wise winner-take-all learning without labels", "No. Standard CNNs train end to end with backprop."],
      ["Fixed, hand-set connections in every layer", "No. All layers except pooling learn their weights."]
    ], correct: [0, 1, 2],
    explain: "The architecture survived; the learning method did not." },
  { id: "c1size", type: "numeric", diff: 1,
    stem: "<p>In the widget, a 16×16 S1 map is pooled by C1 with a 3×3 window, stride 2 and padding 1. What is C1's size (one side)?</p>",
    answer: 8, tol: 0, unit: "cells",
    mistakes: { 7: "That is without padding: ⌊(16 − 3)/2⌋ + 1 = 7.", 16: "Stride 2 halves the size.", 14: "That is stride 1 without padding." },
    explain: "⌊(16 + 2 − 3)/2⌋ + 1 = 7 + 1 = 8, the same output-size formula as lesson 0.5." },
  { id: "wtabug", type: "code", diff: 2,
    stem: "<p>This is meant to be winner-take-all learning. What goes wrong?</p><pre>for x in data:\n    d = ((W - x) ** 2).sum(axis=1)   # distance to each unit\n    W += lr * (x - W)                # update</pre>",
    options: [
      ["Nothing; this is standard competitive learning.", "Competitive learning updates only the winner."],
      ["Every unit moves toward every input, so all units converge to the data mean; only <code>W[d.argmin()]</code> should be updated.", "Correct. The distances are computed and then ignored."],
      ["The distance should use the absolute value instead of squares.", "Either distance picks a winner; the bug is that no winner is used."],
      ["The learning rate must be 1.", "With lr = 1 every unit would jump onto each input in turn."]
    ], correct: [1],
    explain: "Fix: k = d.argmin(); W[k] += lr * (x - W[k])." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Cognitron", "Neocognitron", "LeCun et al.: shared-weight network trained with backprop", "HMAX (Riesenhuber &amp; Poggio)", "Jarrett et al.: what matters in multi-stage architectures"],
    start: [2, 4, 0, 3, 1],
    explain: "1975 → 1980 → 1989 → 1999 → 2009." },
  { id: "vcell", type: "single", diff: 2,
    stem: "<p>What does the V-cell's inhibitory input to an S-cell achieve?</p>",
    options: [
      ["It adds noise to prevent overfitting.", "It is deterministic."],
      ["A divisive normalization: the S-cell responds to the shape of the input pattern rather than its overall strength", "Correct. The response depends on cos(template, input), not on contrast (M1)."],
      ["It implements the pooling.", "Pooling is the C-cells' job."],
      ["It selects the training winner.", "Winner selection is a separate competition during learning."]
    ], correct: [1],
    explain: "The same idea appears as local response normalization in AlexNet." },
  { id: "ccell", type: "single", diff: 2,
    stem: "<p>How did C-cells combine S-cell outputs in the 1980 model?</p>",
    options: [
      ["A hard maximum over the neighborhood", "That is max pooling, popularized later (HMAX, modern CNNs)."],
      ["A fixed weighted sum over the neighborhood followed by a saturating nonlinearity, acting like a soft OR", "Correct. One strong S-cell is enough to drive the C-cell near its maximum."],
      ["A learned convolution", "C-cell connections were fixed."],
      ["A product of the S-cell outputs", "That would make the C-cell an AND, the opposite of tolerance."]
    ], correct: [1],
    explain: "The widget lets you compare this with max pooling." },
  { id: "why", type: "multi", diff: 2,
    stem: "<p>Which are good reasons the Neocognitron did not become the dominant approach in the 1980s? Select all that apply.</p>",
    options: [
      ["Its features were learned to describe the data, not to separate the classes.", "Yes."],
      ["Window sizes and selectivity had to be set by hand for each layer.", "Yes."],
      ["Data and compute were very limited.", "Yes."],
      ["It was not tolerant to shifts.", "No: shift tolerance was its main achievement."],
      ["It had no hierarchy.", "No: it was explicitly hierarchical."]
    ], correct: [0, 1, 2],
    explain: "Backprop, then large datasets and GPUs, removed these limits." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through the Neocognitron paper in about three minutes: the problem, the architecture, how it learned, and why it matters today.",
    model: `<p><b>Problem.</b> Recognize patterns, handwritten characters, regardless of their position and despite moderate distortion. Fukushima's earlier Cognitron learned features without labels but its responses depended on position.</p>
<p><b>Architecture.</b> Inspired by Hubel and Wiesel: an input layer followed by stages of S-layers and C-layers. Each layer is made of cell-planes; all cells in a plane share input weights, so each plane is one feature detector applied everywhere. S-cells extract features through learned excitatory weights with divisive inhibition from a V-cell and a rectified output. C-cells pool S-cells of one plane over a neighborhood with fixed weights and a saturating output, and have lower resolution. The last layer has one cell per category covering the whole input.</p>
<p><b>Tolerance.</b> Each C-layer tolerates a small displacement; stacking stages builds tolerance to large shifts and distortions while checking the relative position of parts at each level.</p>
<p><b>Learning.</b> Unsupervised, layer by layer, winner-take-all: in each region the most active S-cell is reinforced toward its input, which trains its whole plane. Related to online k-means.</p>
<p><b>Why it matters.</b> It is the CNN architecture before backprop: weight sharing, pooling, rectification, normalization, hierarchy. LeCun et al. (1989) kept the structure and added end-to-end gradient training, which made features task-specific. Its unsupervised-learning instinct returned as pretraining and later self-supervised learning. Limits: hand-set parameters per layer, features not optimized for discrimination.</p>`,
    must: ["States the goal: shift/distortion-tolerant recognition", "S-cells (learned features) and C-cells (fixed pooling)", "Shared weights within cell-planes", "Unsupervised winner-take-all learning"],
    nice: ["V-cell divisive inhibition", "Gradual tolerance across stages", "Link to Hubel & Wiesel"],
    senior: ["Says precisely what backprop added (task-specific features)", "Mentions what came back later (normalization, self-supervision)"],
    flags: ["Says it was trained with backpropagation", "Confuses S and C roles", "Claims it invented nothing a CNN has"],
    follow: ["Why does gradual pooling keep shape information that global pooling loses?", "How would you train a Neocognitron today?", "What is the selectivity parameter and how would you set it?"] },
  { id: "scell", code: "M", label: "Derivation", diff: 3,
    prompt: "Starting from the S-cell equation, show that an S-cell whose weights are proportional to a learned template acts as a thresholded cosine-similarity detector. How does the selectivity r set the threshold, and what happens for weak inputs?",
    model: `<p>The S-cell computes \\(u_S = r\\,\\varphi\\big[\\frac{1+e}{1+h} - 1\\big] = r\\,\\varphi\\big[\\frac{e-h}{1+h}\\big]\\), with excitation \\(e = \\sum a\\,u_C\\) and inhibition \\(h = \\frac{r}{1+r} b\\, v_C\\), where \\(v_C = \\lVert u\\rVert_c\\) is the weighted RMS of the inputs in the window.</p>
<p>Learning sets \\(a = c\\,t\\) and \\(b = \\lVert t\\rVert_c\\) for a template \\(t\\). Then \\(e = \\langle t, u\\rangle_c\\) and \\(h = \\frac{r}{1+r}\\lVert t\\rVert_c\\lVert u\\rVert_c\\).</p>
<p>The output is positive iff \\(e > h\\), i.e. \\(\\cos(t,u) = \\frac{\\langle t,u\\rangle_c}{\\lVert t\\rVert_c\\lVert u\\rVert_c} > \\frac{r}{1+r}\\). So the cell fires when the input is similar enough to its template, with threshold \\(r/(1+r)\\): 0.5 for \\(r=1\\), 0.75 for \\(r=3\\). The measure is invariant to scaling the input, so contrast does not matter.</p>
<p><b>Strong inputs</b> (\\(h \\gg 1\\)): \\(u_S \\approx r\\,\\varphi(e/h - 1)\\), a pure ratio, i.e. divisive normalization. <b>Weak inputs</b> (\\(h \\ll 1\\)): \\(u_S \\approx r\\,\\varphi(e - h)\\), a weighted sum minus an input-dependent threshold, rectified, close to conv + ReLU. The "1 +" terms keep the cell quiet for near-zero input instead of amplifying noise.</p>
<p>Trade-off: high \\(r\\) gives precise but brittle detectors; low \\(r\\) gives tolerant ones that may confuse similar features. Fukushima chose \\(r\\) per layer; in a CNN, learned biases and normalization play this role.</p>`,
    must: ["Rewrites the output as φ[(e − h)/(1 + h)]", "Uses a ∝ template and b = template norm", "Derives cos(t, u) > r/(1 + r)"],
    nice: ["Contrast invariance", "Weak vs strong input regimes", "Numeric examples of the threshold"],
    senior: ["Connects to divisive normalization / LRN", "Explains the role of the 1 + terms", "Maps r to biases/normalization in CNNs"],
    flags: ["Treats r as a learning rate", "Drops the inhibition term"],
    follow: ["How would you make r learnable?", "Is cosine similarity a good detector for natural image patches? Why or why not?", "What does BatchNorm do that this normalization does not?"] },
  { id: "lenet", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the Neocognitron with LeNet. What exactly did LeCun's work add, and what has the field since brought back from Fukushima?",
    model: `<p><b>Shared:</b> cell-planes / feature maps with shared weights, local receptive fields, alternating feature extraction and subsampling, a hierarchy that ends in class units.</p>
<p><b>What LeNet added:</b></p>
<ul>
<li><b>End-to-end gradient training</b> on a classification loss, so all layers, including the early features, are tuned to separate classes.</li>
<li>A simpler, differentiable layer design: conv with learned biases and smooth nonlinearities, subsampling layers with trainable coefficients, and no hand-set selectivity per layer.</li>
<li>Engineering: real datasets (zip codes, then MNIST), careful initialization and training procedures, and deployment in commercial check readers.</li>
</ul>
<p><b>What came back from Fukushima:</b></p>
<ul>
<li><b>Normalization</b>: divisive normalization as LRN in AlexNet; Jarrett et al. (2009) showed local contrast normalization matters a lot.</li>
<li><b>Rectification</b>: ReLU replaced sigmoids and tanh, closer to the Neocognitron's φ.</li>
<li><b>Learning without labels</b>: layer-wise unsupervised pretraining (2006), then self-supervised learning trained end to end (Module 11).</li>
<li><b>Max-like pooling</b>: HMAX and modern max pooling resemble the C-cell's soft OR.</li>
</ul>
<p>A balanced answer credits Fukushima with the architecture and LeCun with making it trainable and practical.</p>`,
    must: ["Identifies end-to-end backprop as the key addition", "Lists the shared architectural elements", "Names at least two ideas that returned later"],
    nice: ["Practical deployment / datasets", "No hand-set selectivity", "ReLU as a return to rectification"],
    senior: ["Explains why task-specific features matter", "Mentions Jarrett et al. or self-supervised learning"],
    flags: ["Says LeNet invented weight sharing or pooling", "Says the Neocognitron used backprop"],
    follow: ["Why did ReLU take until 2010–2012 to become standard?", "Would layer-wise unsupervised pretraining help a CNN today? When?", "What would you change in LeNet if you rebuilt it now?"] },
  { id: "meter", code: "S", label: "System design", diff: 3,
    prompt: "You must read digits on analog utility meters with a microcontroller (256 KB RAM, no GPU). You have 300 labeled crops and 50,000 unlabeled ones. Which ideas from this lesson would you use, and how would you design the system?",
    model: `<p><b>Constraints first.</b> 256 KB RAM must hold activations of one layer plus weights, so the model needs well under 100 K int8 parameters and small feature maps. Inputs: grayscale digit crops of perhaps 28×28 to 32×32.</p>
<p><b>Model.</b> A tiny CNN, Neocognitron/LeNet-shaped: 2–3 conv layers (8–32 channels, 3×3), ReLU, pooling after each, then a small classifier. Pooling at every stage gives the gradual shift and distortion tolerance that misaligned crops and wheel positions need. Estimated activations: 32×32×8 int8 ≈ 8 KB, fine.</p>
<p><b>Using the 50 K unlabeled crops.</b> Options in order of effort: (1) k-means features on patches as the first layer (Coates, Lee &amp; Ng, 2011), a direct descendant of winner-take-all learning, then train the rest on 300 labels; (2) self-supervised pretraining (SimCLR-style or masked reconstruction) of the small CNN on a workstation, then fine-tune; (3) pseudo-labeling: train on 300, label the unlabeled set, keep confident predictions, retrain. I would start with (3) plus strong augmentation (shifts, small rotations, blur, contrast), since it is simple and effective.</p>
<p><b>Normalization.</b> Lighting varies a lot on meters, so normalize contrast per crop (a V-cell idea); BatchNorm folds into the conv weights for deployment.</p>
<p><b>Deployment.</b> Train in float, quantize to int8 (quantization-aware if accuracy drops), run with a microcontroller inference library. Validate on held-out meters and lighting conditions, not just held-out crops, and handle half-rolled digits (a wheel between two numbers) as a separate class or with sequence logic across digits.</p>`,
    must: ["Respects the memory budget with a tiny CNN", "Uses pooling for tolerance to misalignment", "Proposes a way to use unlabeled data"],
    nice: ["k-means or self-supervised features", "Pseudo-labeling with augmentation", "Per-crop contrast normalization", "int8 quantization"],
    senior: ["Estimates parameter/activation memory", "Validates on unseen meters/lighting", "Handles half-rolled digits"],
    flags: ["Proposes a large pretrained model on the device", "Ignores the unlabeled data", "No memory estimate at all"],
    follow: ["Accuracy is good offline but poor at night. What do you check?", "How would you decide between pseudo-labeling and self-supervised pretraining?", "How do you update the model on devices already in the field?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l04",
  setup() {
    drawArch(); Mini.init(); WTA.init();
    Course.onTheme(() => { drawArch(); Mini.render(); WTA.render(); });
    Course.onCleanup(WTA.stop);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
