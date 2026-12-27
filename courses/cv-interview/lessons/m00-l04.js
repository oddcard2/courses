/* Lesson 0.4 · The first hierarchical vision network (the Neocognitron) */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* shared 16 × 16 pattern machinery: S1 line detectors, C-cell pooling, cosine */
const N = 16;
const blank = (n = N) => Array.from({ length: n }, () => new Array(n).fill(0));
const S1T = [
  [[0,0,0],[1,1,1],[0,0,0]], [[0,1,0],[0,1,0],[0,1,0]],
  [[1,0,0],[0,1,0],[0,0,1]], [[0,0,1],[0,1,0],[1,0,0]]
];
const S1N = ["—", "|", "\\", "/"];
/* thresholded cosine: an S-cell with threshold tau, output scaled to [0, 1] */
const fireAt = (cosv, tau) => Math.max(0, (cosv - tau) / (1 - tau));
function s1Maps(img, tau) {
  return S1T.map(t => {
    const out = blank();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      let dot = 0, ww = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
        const y = i + a - 1, x = j + b - 1; const v = y >= 0 && x >= 0 && y < N && x < N ? img[y][x] : 0;
        dot += v * t[a][b]; ww += v * v;
      }
      out[i][j] = ww ? fireAt(dot / (Math.sqrt(ww) * Math.sqrt(3)), tau) : 0;
    }
    return out;
  });
}
function shiftImg(img, dx, dy) {
  const n = img.length, o = blank(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const y = i - dy, x = j - dx; if (y >= 0 && x >= 0 && y < n && x < n) o[i][j] = img[y][x]; }
  return o;
}
function cosSim(a, b) { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; }
const flat = (x) => Array.isArray(x) ? x.flat(Infinity) : [x];
/* row-then-column random walk of at most one pixel: a small elastic deformation */
function deform(img, r) {
  const o = blank(); let off = 0;
  for (let i = 0; i < N; i++) { off = Math.max(-1, Math.min(1, off + (r() < 0.25 ? -1 : r() > 0.75 ? 1 : 0))); for (let j = 0; j < N; j++) { const x = j - off; if (x >= 0 && x < N) o[i][j] = img[i][x]; } }
  const o2 = blank(); off = 0;
  for (let j = 0; j < N; j++) { off = Math.max(-1, Math.min(1, off + (r() < 0.25 ? -1 : r() > 0.75 ? 1 : 0))); for (let i = 0; i < N; i++) { const y = i - off; if (y >= 0 && y < N) o2[i][j] = o[y][j]; } }
  return o2;
}
function paintMap(canvas, m, color) {
  const n = m.length, g = canvas.getContext("2d"), s = canvas.width / n;
  g.globalAlpha = 1; g.fillStyle = css("--sunk"); g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = Math.min(1, m[i][j]); if (v <= 0.01) continue;
    g.globalAlpha = 0.15 + 0.85 * v; g.fillStyle = color; g.fillRect(j * s, i * s, Math.ceil(s), Math.ceil(s));
  }
  g.globalAlpha = 1; g.strokeStyle = css("--line"); g.lineWidth = 0.5;
  for (let k = 0; k <= n; k++) { g.beginPath(); g.moveTo(k * s, 0); g.lineTo(k * s, n * s); g.stroke(); g.beginPath(); g.moveTo(0, k * s); g.lineTo(n * s, k * s); g.stroke(); }
}

/* ================= architecture schematic ================= */
function drawArch() {
  const svg = $("#svgArch"); if (!svg) return; svg.innerHTML = "";
  const layers = [
    ["U0", "input", 1, 92, "in"], ["US1", "S: learned", 4, 78, "s"], ["UC1", "C: fixed", 4, 56, "c"],
    ["US2", "S: learned", 6, 48, "s"], ["UC2", "C: fixed", 6, 34, "c"], ["US3", "S: learned", 8, 26, "s"], ["UC3", "one per class", 5, 12, "c"]
  ];
  const xs = [14, 140, 262, 368, 470, 562, 668], base = 175, off = 7;
  const fills = { in: css("--sunk"), s: css("--accent-soft"), c: css("--good-soft") };
  const strokes = { in: css("--muted"), s: css("--accent"), c: css("--good") };
  layers.forEach(([name, sub, n, s, kind], li) => {
    const x = xs[li], last = li === layers.length - 1;
    for (let k = n - 1; k >= 0; k--) {
      const y = base - s - (last ? k * (s + 4) : k * off);
      const xx = last ? x : x + k * off;
      svgEl("rect", { x: xx, y, width: s, height: s, rx: 3, fill: fills[kind], stroke: strokes[kind], "stroke-width": 1.2 }, svg);
    }
    txt(svg, { x: x + 30, y: base + 26, "text-anchor": "middle", class: "nc-t" }, name);
    txt(svg, { x: x + 30, y: base + 42, "text-anchor": "middle" }, sub);
    if (!last) {
      const x1 = x + s + (n - 1) * off + 6, x2 = xs[li + 1] - 6, y = base - 30;
      if (x2 > x1 + 4) {
        svgEl("line", { x1, y1: y, x2: x2 - 6, y2: y, stroke: css("--muted"), "stroke-width": 1.5 }, svg);
        svgEl("path", { d: `M${x2},${y} l-8,-4 v8 z`, fill: css("--muted") }, svg);
      }
    }
  });
  txt(svg, { x: 14, y: 16 }, "cell-planes per layer (each square = one shared-weight plane; counts are schematic)");
}

/* ================= mini neocognitron ================= */
const Mini = (function () {
  const M = 8;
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
  const tau = () => st.r / (1 + st.r);
  function pool(maps, n) {
    const m = n / 2;
    return maps.map(S => {
      const out = blank(m);
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
        let mx = 0, sum = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const y = 2 * i + a, x = 2 * j + b; if (y < 0 || x < 0 || y >= n || x >= n) continue;
          const w = a === 0 && b === 0 ? 1 : (a === 0 || b === 0 ? 0.5 : 0.25);
          mx = Math.max(mx, S[y][x]); sum += w * S[y][x];
        }
        /* "blur": weighted sum, then a saturating soft OR (one strong S-cell is nearly enough) */
        out[i][j] = st.mode === "max" ? mx : Math.min(1, 1.25 * sum / (0.25 + sum));
      }
      return out;
    });
  }
  function s2(C) {
    return S2T.map(t => {
      let tn = 0; t.forEach(p => p.forEach(r => r.forEach(v => { tn += v * v; })));
      const out = blank(M);
      for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) {
        let dot = 0, ww = 0;
        for (let p = 0; p < 4; p++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
          const y = i + a - 1, x = j + b - 1; const v = y >= 0 && x >= 0 && y < M && x < M ? C[p][y][x] : 0;
          dot += v * t[p][a][b]; ww += v * v;
        }
        out[i][j] = ww ? fireAt(dot / (Math.sqrt(ww) * Math.sqrt(tn)), tau()) : 0;
      }
      return out;
    });
  }
  function forward(img) {
    const S1 = s1Maps(img, tau()), C1 = pool(S1, N), S2 = s2(C1);
    const C2 = S2.map(m => Math.max(...m.flat()));
    return { S1, C1, S2, C2 };
  }
  /* similarity of each layer's output to the unshifted output, for shifts 0..4 px to the right */
  function curves(img) {
    const base = forward(img), outs = [0, 1, 2, 3, 4].map(d => forward(shiftImg(img, d, 0)));
    return ["S1", "C1", "S2", "C2"].map(key => outs.map(o => cosSim(flat(base[key]), flat(o[key]))));
  }
  function build() {
    const col = (title, sub, items) => `<div class="nc-col"><div class="nc-h"><b>${title}</b><span class="muted small">${sub}</span></div>${items}</div>`;
    const maps = (pre, names, size) => `<div class="nc-maps">` + names.map((nm, k) => `<figure class="nc-map"><canvas id="${pre}${k}" width="${size}" height="${size}" role="img" aria-label="${pre.startsWith("ncS1") ? "S1" : pre.startsWith("ncC1") ? "C1" : "S2"} map: ${nm}"></canvas><figcaption>${nm}</figcaption></figure>`).join("") + `</div>`;
    $("#ncNet").innerHTML =
      col("Input U0", "16×16 · draw here", `<canvas id="ncIn" class="nc-input" width="192" height="192" role="img" aria-label="Input grid, click or drag to draw"></canvas>`) +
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
    const x0 = 44, x1 = 404, y0 = 40, y1 = 170;
    const X0 = (d) => x0 + d / 4 * (x1 - x0), Y = (v) => y1 - v * (y1 - y0);
    [0, 0.5, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.8 }, svg);
      txt(svg, { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, v.toFixed(1));
    });
    for (let d = 0; d <= 4; d++) txt(svg, { x: X0(d), y: y1 + 16, "text-anchor": "middle" }, d + " px");
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 34, "text-anchor": "middle" }, "shift to the right → similarity to the unshifted output");
    const ys = curves(X);
    const colors = [css("--bad"), css("--hot"), css("--good"), css("--accent")];
    ["S1", "C1", "S2", "C2"].forEach((name, k) => {
      const color = colors[k];
      let d = ""; ys[k].forEach((v, i) => { d += (i ? "L" : "M") + X0(i).toFixed(1) + "," + Y(v).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: color, "stroke-width": 2.4 }, svg);
      ys[k].forEach((v, i) => svgEl("circle", { cx: X0(i), cy: Y(v), r: 3, fill: color }, svg));
      const lx = x0 + k * 84;
      svgEl("line", { x1: lx, y1: 14, x2: lx + 20, y2: 14, stroke: color, "stroke-width": 3 }, svg);
      txt(svg, { x: lx + 26, y: 18 }, name);
    });
  }
  function load(name) { X = blank(); PATTERNS[name](X); $$("#ncPresets button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.p === name))); render(); }
  function move(dir) { const [dy, dx] = [[0, -1], [-1, 0], [1, 0], [0, 1]][dir]; X = shiftImg(X, dx, dy); render(); }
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
    Object.keys(PATTERNS).forEach(name => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = name; b.dataset.p = name; b.setAttribute("aria-label", "Load pattern " + name); b.addEventListener("click", () => load(name)); box.appendChild(b); });
    $$("#ncMove button").forEach(b => b.addEventListener("click", () => move(+b.dataset.v)));
    $("#ncJitter").addEventListener("click", jitter);
    $("#ncClear").addEventListener("click", () => { X = blank(); $$("#ncPresets button").forEach(b => b.setAttribute("aria-pressed", "false")); render(); });
    $("#ncR").addEventListener("input", e => { st.r = +e.target.value; render(); });
    $("#ncMode").addEventListener("change", e => { st.mode = e.target.value; render(); });
    const cv = $("#ncIn"); let drawing = false, val = 1;
    const cell = (e) => { const r = cv.getBoundingClientRect(); return [Math.floor((e.clientY - r.top) / r.height * N), Math.floor((e.clientX - r.left) / r.width * N)]; };
    cv.addEventListener("pointerdown", e => { const [i, j] = cell(e); if (i < 0 || j < 0 || i >= N || j >= N) return; drawing = true; val = X[i][j] ? 0 : 1; X[i][j] = val; if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId); render(); });
    cv.addEventListener("pointermove", e => { if (!drawing) return; const [i, j] = cell(e); if (i < 0 || j < 0 || i >= N || j >= N || X[i][j] === val) return; X[i][j] = val; render(); });
    cv.addEventListener("pointerup", () => { drawing = false; });
    load("T");
  }
  return { init, render, forward, curves, load: (n) => { X = blank(); PATTERNS[n](X); }, set: (k, v) => { st[k] = v; }, patterns: PATTERNS, names: S2N, get X() { return X; } };
})();

/* ================= winner-take-all ================= */
const WTA = (function () {
  const W = 640, H = 320, COLORS = ["--accent", "--hot", "--good"];
  let pts = [], lab = [], units = [], trails = [], wins = [], n = 0, last = null, r = rng(11), timer = 0, data = 0, bad = false;
  function makeData() {
    const g = rng(5); pts = []; lab = [];
    const gauss = () => { const u = Math.max(1e-9, g()), v = g(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    if (data === 0) {
      [[150, 100], [470, 95], [320, 240]].forEach(([cx, cy], c) => { for (let i = 0; i < 70; i++) { pts.push([cx + 34 * gauss(), cy + 27 * gauss()]); lab.push(c); } });
    } else {
      /* two labelled classes: long horizontal stripes that differ only in height */
      for (let c = 0; c < 2; c++) for (let i = 0; i < 105; i++) { pts.push([30 + 580 * g(), (c ? 205 : 115) + 13 * gauss()]); lab.push(c); }
    }
  }
  function reset(b) {
    stop(); bad = b; r = rng(11);
    units = bad ? [[260, 160], [380, 170], [620, 305]] : [[90, 250], [560, 260], [330, 40]];
    trails = units.map(u => [u.slice()]); wins = [0, 0, 0]; n = 0; last = null; render();
  }
  const winner = (x) => { let best = 0, bd = Infinity; units.forEach((u, k) => { const d = (u[0] - x[0]) ** 2 + (u[1] - x[1]) ** 2; if (d < bd) { bd = d; best = k; } }); return best; };
  function step() {
    const x = pts[Math.floor(r() * pts.length)], best = winner(x);
    wins[best]++; n++;
    const lr = $("#wtaMq").checked ? 1 / (1 + wins[best]) : +$("#wtaLr").value, u = units[best];
    u[0] += lr * (x[0] - u[0]); u[1] += lr * (x[1] - u[1]);
    trails[best].push(u.slice()); if (trails[best].length > 80) trails[best].shift();
    last = { x, k: best };
  }
  function qerr() { let s = 0; pts.forEach(x => { s += Math.min(...units.map(u => (u[0] - x[0]) ** 2 + (u[1] - x[1]) ** 2)); }); return s / pts.length; }
  /* best accuracy of any rule that sees only the winning unit: majority label per unit */
  function winnerAcc() {
    const cnt = units.map(() => [0, 0, 0]);
    pts.forEach((x, i) => { cnt[winner(x)][lab[i]]++; });
    return cnt.reduce((s, c) => s + Math.max(...c), 0) / pts.length;
  }
  function render() {
    const cv = $("#wtaCanvas"), g = cv.getContext("2d");
    g.fillStyle = css("--surface"); g.fillRect(0, 0, W, H);
    g.strokeStyle = css("--muted"); g.fillStyle = css("--muted"); g.globalAlpha = 0.5; g.lineWidth = 1.3;
    pts.forEach(([x, y], i) => { g.beginPath(); g.arc(x, y, 2.8, 0, Math.PI * 2); if (data === 1 && lab[i]) g.stroke(); else g.fill(); });
    g.globalAlpha = 1;
    if (last) {
      g.strokeStyle = css(COLORS[last.k]); g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(last.x[0], last.x[1]); g.lineTo(units[last.k][0], units[last.k][1]); g.stroke(); g.setLineDash([]);
      g.fillStyle = css("--ink"); g.beginPath(); g.arc(last.x[0], last.x[1], 4.5, 0, Math.PI * 2); g.fill();
    }
    units.forEach((u, k) => {
      const c = css(COLORS[k]);
      g.strokeStyle = c; g.globalAlpha = 0.5; g.lineWidth = 1.5; g.beginPath();
      trails[k].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.globalAlpha = 1;
      g.fillStyle = c; g.strokeStyle = css("--surface"); g.lineWidth = 2;
      g.beginPath(); g.moveTo(u[0], u[1] - 10); g.lineTo(u[0] + 10, u[1]); g.lineTo(u[0], u[1] + 10); g.lineTo(u[0] - 10, u[1]); g.closePath(); g.fill(); g.stroke();
    });
    const dead = wins.map((w, k) => (n > 50 && w === 0 ? k + 1 : null)).filter(Boolean);
    const acc = data === 1 ? ` · class accuracy from the winner alone: <b>${Math.round(100 * winnerAcc())}%</b>` : "";
    $("#wtaInfo").innerHTML = `Inputs presented: <b>${n}</b> · mean squared distance to the winner: <b>${qerr().toFixed(0)}</b> px² · wins per unit: ${wins.join(" / ")}${acc}${dead.length ? ` · <b>unit ${dead.join(", ")} has never won: a dead unit</b>` : ""}`;
    $("#wtaLrOut").textContent = $("#wtaMq").checked ? "1/(1+wins)" : (+$("#wtaLr").value).toFixed(2);
    $("#wtaLr").disabled = $("#wtaMq").checked;
  }
  function stop() { if (timer) { clearInterval(timer); timer = 0; } const b = $("#wtaRun"); if (b) b.textContent = "Present 200"; }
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
    $("#wtaMq").addEventListener("change", render);
    segInit("wtaData", 0, v => { data = v; makeData(); reset(bad); });
    reset(false);
  }
  /* for checks: run k presentations from a start */
  function sim(opts) { data = opts.data || 0; makeData(); $("#wtaMq").checked = !!opts.mq; reset(!!opts.bad); for (let i = 0; i < opts.k; i++) step(); return { qerr: qerr(), wins: wins.slice(), acc: winnerAcc(), units: units.map(u => u.slice()) }; }
  return { init, render, stop, sim };
})();

/* ================= selectivity against tolerance ================= */
const Sel = (function () {
  const CLS = {
    "T": g => { for (let c = 4; c <= 11; c++) g[4][c] = 1; for (let r = 4; r <= 11; r++) g[r][8] = 1; },
    "⊥": g => { for (let c = 4; c <= 11; c++) g[11][c] = 1; for (let r = 4; r <= 11; r++) g[r][8] = 1; },
    "+": g => { for (let c = 4; c <= 11; c++) g[8][c] = 1; for (let r = 4; r <= 11; r++) g[r][8] = 1; },
    "L": g => { for (let r = 4; r <= 11; r++) g[r][5] = 1; for (let c = 5; c <= 11; c++) g[11][c] = 1; },
    "X": g => { for (let k = 0; k <= 7; k++) { g[4 + k][4 + k] = 1; g[4 + k][11 - k] = 1; } }
  };
  const NAMES = Object.keys(CLS);
  const RS = [0.5, 1, 1.5, 2, 3, 4, 6], BS = [0, 1, 2, 3], T1 = 0.6;
  const SETS = ["Clean", "Shifted 1–2 px", "Shifted 3–4 px", "Deformed"];
  const proto = NAMES.map(n => { const g = blank(); CLS[n](g); return g; });
  const st = { set: 3, ri: 2, b: 1 };
  const cache = {};
  function c1Maps(S, b) {
    return S.map(m => {
      const out = blank();
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        let s = 0;
        for (let a = -b; a <= b; a++) for (let c = -b; c <= b; c++) {
          const y = i + a, x = j + c; if (y < 0 || x < 0 || y >= N || x >= N) continue;
          s += m[y][x] * (b + 1 - Math.max(Math.abs(a), Math.abs(c))) / (b + 1);
        }
        out[i][j] = s / (0.5 + s);
      }
      return out;
    });
  }
  const feat = (img, b) => flat(c1Maps(s1Maps(img, T1), b));
  function testSet(kind) {
    const out = [], r = rng(7);
    NAMES.forEach((n, k) => {
      if (kind === 0) out.push([proto[k], k]);
      const lim = kind === 1 ? [1, 2] : [3, 4];
      if (kind === 1 || kind === 2) for (let dy = -lim[1]; dy <= lim[1]; dy++) for (let dx = -lim[1]; dx <= lim[1]; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) >= lim[0]) out.push([shiftImg(proto[k], dx, dy), k]); }
      if (kind === 3) for (let t = 0; t < 20; t++) out.push([deform(proto[k], r), k]);
    });
    return out;
  }
  /* cosines of every test image with every class template, per blur, for one test set */
  function data(kind) {
    if (cache[kind]) return cache[kind];
    const ts = testSet(kind);
    const per = BS.map(b => {
      const tpl = proto.map(p => feat(p, b));
      return { tpl, cos: ts.map(([img]) => tpl.map(t => cosSim(t, feat(img, b)))) };
    });
    return (cache[kind] = { ts, per });
  }
  /* outcome per image: 0 recognized, 1 ambiguous, 2 wrong, 3 rejected */
  function outcomes(kind, bi, r) {
    const d = data(kind), tau = r / (1 + r);
    return d.per[bi].cos.map((cs, i) => {
      const k = d.ts[i][1], fired = cs.map((c, j) => c > tau ? j : -1).filter(j => j >= 0);
      return !fired.length ? 3 : !fired.includes(k) ? 2 : fired.length > 1 ? 1 : 0;
    });
  }
  function rates(kind, bi, r) { const o = outcomes(kind, bi, r), c = [0, 0, 0, 0]; o.forEach(v => c[v]++); return c.map(v => v / o.length); }
  function closestPair(bi) {
    const tpl = data(0).per[bi].tpl; let best = [-1, 0, 0];
    for (let i = 0; i < tpl.length; i++) for (let j = i + 1; j < tpl.length; j++) { const c = cosSim(tpl[i], tpl[j]); if (c > best[0]) best = [c, i, j]; }
    return best;
  }
  function heat() {
    const svg = $("#n4SelHeat"); svg.innerHTML = "";
    const x0 = 64, y0 = 34, cw = 40, ch = 30;
    txt(svg, { x: x0 + RS.length * cw / 2, y: 14, "text-anchor": "middle" }, "% recognized exactly · columns: selectivity r · rows: C-cell blur");
    RS.forEach((r, i) => txt(svg, { x: x0 + i * cw + cw / 2, y: y0 + BS.length * ch + 16, "text-anchor": "middle" }, String(r)));
    txt(svg, { x: x0 + RS.length * cw / 2, y: y0 + BS.length * ch + 34, "text-anchor": "middle" }, "r (threshold r/(1+r))");
    BS.forEach((b, j) => {
      txt(svg, { x: x0 - 8, y: y0 + j * ch + ch / 2 + 4, "text-anchor": "end" }, "blur " + b);
      RS.forEach((r, i) => {
        const v = rates(st.set, j, r)[0], cur = i === st.ri && j === st.b;
        svgEl("rect", { x: x0 + i * cw + 1, y: y0 + j * ch + 1, width: cw - 2, height: ch - 2, rx: 3, fill: css("--good"), "fill-opacity": (0.08 + 0.85 * v).toFixed(2), stroke: cur ? css("--ink") : "none", "stroke-width": cur ? 2.5 : 0 }, svg);
        txt(svg, { x: x0 + i * cw + cw / 2, y: y0 + j * ch + ch / 2 + 4, "text-anchor": "middle", style: `fill:${css("--ink")};font-weight:${cur ? 700 : 400}` }, String(Math.round(100 * v)));
      });
    });
  }
  function examples() {
    const d = data(st.set), o = outcomes(st.set, st.b, RS[st.ri]), n = d.ts.length;
    const pick = n <= 10 ? d.ts.map((_, i) => i) : Array.from({ length: 10 }, (_, i) => Math.floor((i + 0.5) * n / 10));
    const LBL = ["✓ recognized", "? ambiguous", "✗ wrong", "– rejected"], CL = ["n4-ok", "n4-amb", "n4-bad", "n4-rej"];
    $("#n4SelEx").innerHTML = pick.map(i => `<figure class="n4-ex ${CL[o[i]]}"><canvas width="64" height="64" data-i="${i}" role="img" aria-label="Test image of ${NAMES[d.ts[i][1]]}, ${LBL[o[i]]}"></canvas><figcaption>${NAMES[d.ts[i][1]]} ${LBL[o[i]].split(" ")[0]}</figcaption></figure>`).join("");
    $$("#n4SelEx canvas").forEach(cv => paintMap(cv, d.ts[+cv.dataset.i][0], css("--ink")));
  }
  function render() {
    const r = RS[st.ri], tau = r / (1 + r), rt = rates(st.set, st.b, r), cp = closestPair(st.b);
    $("#n4SelRo").textContent = `${r} (fires above ${tau.toFixed(2)})`;
    const pc = (v) => Math.round(100 * v) + "%";
    $("#n4SelRes").innerHTML = [
      ["Recognized", rt[0], "only the right class cell fires"], ["Ambiguous", rt[1], "the right cell and others fire"],
      ["Wrong", rt[2], "only other cells fire"], ["Rejected", rt[3], "no cell fires"]
    ].map(([k, v, s]) => `<div class="res"><span class="k">${k}</span><span class="v">${pc(v)}</span><span class="s">${s}</span></div>`).join("");
    $("#n4SelInfo").textContent = `${SETS[st.set]}: ${data(st.set).ts.length} test images. Most similar class templates at blur ${BS[st.b]}: ${NAMES[cp[1]]} and ${NAMES[cp[2]]}, cosine ${cp[0].toFixed(2)}.`;
    heat(); examples();
  }
  function init() {
    segInit("n4SelSet", st.set, v => { st.set = v; render(); });
    segInit("n4SelB", st.b, v => { st.b = v; render(); });
    $("#n4SelR").value = st.ri;
    $("#n4SelR").addEventListener("input", e => { st.ri = +e.target.value; render(); });
    render();
  }
  return { init, render, rates, closestPair, data, RS, BS, NAMES };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Cell-plane", "An array of cells with identical input connections at shifted positions: a feature map with shared weights. Reinforcing one cell trains the whole plane."],
  ["S-cell", "Feature extractor: learned excitatory weights, divisive inhibition from a V-cell, rectified output. ≈ convolution + normalization + ReLU."],
  ["C-cell", "Fixed connections to S-cells of one plane over a neighbourhood, saturating output (a soft OR), fewer cells than the S-layer. ≈ pooling with a stride."],
  ["V-cell", "Root-mean-square of the inputs in the S-cell's window. Its inhibition divides the response by the input's strength, so the S-cell measures shape, not contrast."],
  ["Selectivity r", "The S-cell fires when cos(template, input) > r/(1 + r): 0.5 at r = 1, 0.8 at r = 4. High r: precise but brittle. Low r: tolerant but confusable. 1980: r = 4.0 in layer 1, 1.5 above."],
  ["How tolerance builds", "Each C-layer absorbs a slip of about one cell. Over stages the slips add up in input pixels: 1 + 2 + 4 = 7 px for three stages with stride 2, while every stage still checks how parts sit relative to each other."],
  ["1980 learning rule", "No labels, one layer at a time. In each small region the most active S-cell (the representative) is reinforced: Δa ∝ its input, Δb ∝ the input's norm. Planes that never win stay untrained."],
  ["WTA ≈ k-means", "Winner moves toward the input: w ← w + η(x − w). SGD on the quantization error; with η = 1/(1 + wins) it is MacQueen's online k-means. Failure mode: dead units that never win."],
  ["What LeCun et al. added (1989)", "End-to-end training with backpropagation: the gradient tells every layer, the first included, how to change to reduce the classification loss."],
  ["Jarrett et al. 2009", "Caltech-101, two stages: random filters with abs rectification, contrast normalization and average pooling 62.9%; the same random filters with pooling alone 8.8%. Nonlinearity mattered more than learning the filters."],
  ["Layer-wise pretraining (2006–2010)", "Train each layer without labels (RBMs, autoencoders), stack, fine-tune with backprop. Faded once ReLU, Xavier/He initialization and big labelled datasets let deep nets train from scratch."],
  ["The gap a local rule leaves", "A layer's update from its own input and output is the same for every task on the same images, so it cannot follow the gradient of a task loss. Backprop's δ = Wᵀδ ⊙ φ′ carries that task signal down."],
  ["Cognitron vs Neocognitron", "Cognitron (1975): unsupervised multilayer net, but what it learned at one position did not transfer to another. Neocognitron (1979–80): shared S-planes and C-cell pooling for shift tolerance."]
];

/* ================= quiz ================= */
const QS = [
  { id: "roles", type: "single", diff: 1,
    stem: "<p>What are the roles of S-cells and C-cells in the Neocognitron?</p>",
    options: [
      ["S-cells pool; C-cells extract features.", "It is the other way round: S for the simple-cell-like feature detectors, C for the complex-cell-like pooling."],
      ["S-cells extract features with learned weights; C-cells pool over nearby positions with fixed weights to add tolerance.", "Correct. S ≈ simple cells, C ≈ complex cells (lesson 0.3)."],
      ["S-cells handle colour; C-cells handle shape.", "The model works on binary or grey patterns; S and C are about feature extraction and tolerance, not colour."],
      ["Both learn their weights by backpropagation.", "There was no backpropagation; C-cell weights were fixed and S-cells learned without labels."]
    ], correct: [1],
    explain: "<p>Alternating feature extraction and pooling is the skeleton every CNN still uses.</p>" },
  { id: "plane", type: "single", diff: 1,
    stem: "<p>In modern terms, a Neocognitron <em>cell-plane</em> is:</p>",
    options: [
      ["A single neuron.", "A plane is a whole array of cells, one per position."],
      ["A feature map: cells that share the same input weights at different positions.", "Correct. That is weight sharing, i.e. a convolution."],
      ["A fully connected layer.", "Cells in a plane connect to a local window of the layer below, not to everything."],
      ["A batch of training images.", "Planes are part of the architecture, not the data."]
    ], correct: [1],
    explain: "<p>Shared weights within a plane are what make an S-layer shift-equivariant, and what let reinforcing one cell train the whole plane.</p>" },
  { id: "missing", type: "single", diff: 1,
    stem: "<p>What was the key ingredient the 1980 Neocognitron lacked compared with LeCun et al.'s 1989 network?</p>",
    options: [
      ["Weight sharing.", "The Neocognitron already shared weights within a cell-plane."],
      ["Pooling layers.", "C-cells were pooling layers."],
      ["End-to-end training of all layers with backpropagation.", "Correct. Its features were learned layer by layer without labels, so nothing tuned them to separate the classes."],
      ["A hierarchy of layers.", "It had three stages of S- and C-layers."]
    ], correct: [2],
    explain: "<p>Backpropagation made every layer's features serve the final classification (M5).</p>" },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Fukushima's analog threshold elements with a rectifying response", "Cognitron", "Neocognitron in Biological Cybernetics", "LeCun et al. train a shared-weight network with backpropagation", "HMAX (Riesenhuber &amp; Poggio)", "Deep belief networks start layer-wise pretraining"],
    start: [3, 5, 1, 4, 0, 2],
    explain: "<p>1969 → 1975 → 1980 → 1989 → 1999 → 2006.</p>" },
  { id: "c1size", type: "numeric", diff: 1,
    stem: "<p>In the first widget, a 16×16 S1 map is pooled by C1 with a 3×3 window, stride 2 and padding 1. What is C1's size (one side)?</p>",
    answer: 8, tol: 0, unit: "cells",
    mistakes: { 7: "That is without padding: ⌊(16 − 3)/2⌋ + 1 = 7.", 16: "Stride 2 halves the size.", 14: "That is stride 1 without padding." },
    explain: "<p>⌊(16 + 2 − 3)/2⌋ + 1 = 7 + 1 = 8, the output-size formula of lesson 0.5.</p>" },
  { id: "learn", type: "single", diff: 2,
    stem: "<p>How did the 1980 Neocognitron learn its S-cell weights?</p>",
    options: [
      ["Supervised gradient descent on a classification loss.", "That came later, with LeCun et al. (1989)."],
      ["Unsupervised competitive learning: in each region only the most strongly responding S-cell was reinforced.", "Correct. Reinforcing one cell trained its whole plane, because the plane shares weights."],
      ["The weights were set by hand to Gabor filters.", "The 1980 model self-organized; later versions trained with a teacher who chose the training patterns, but nobody hand-set Gabor filters."],
      ["Genetic algorithms.", "Not used."]
    ], correct: [1],
    explain: "<p>This is winner-take-all learning, closely related to online k-means (M4).</p>" },
  { id: "tau", type: "numeric", diff: 2,
    stem: "<p>Using M1, an S-cell with selectivity \\(r = 3\\) fires when the cosine similarity between its template and its input exceeds what value?</p>",
    answer: 0.75, tol: 0.005, unit: "",
    mistakes: { 0.25: "That is 1/(1 + r). The threshold is r/(1 + r).", 3: "r itself is not the threshold; a cosine never exceeds 1.", 0.333: "That is 1/r." },
    explain: "<p>r/(1 + r) = 3/4 = 0.75.</p>" },
  { id: "rhigh", type: "single", diff: 2,
    stem: "<p>What happens if you raise the selectivity \\(r\\) of the top S-cells in the selectivity widget, keeping the blur fixed?</p>",
    options: [
      ["They respond to more patterns, including distorted ones.", "Higher r raises the similarity threshold, so they respond to fewer."],
      ["They become more specific: ambiguous answers disappear first, then more and more test images are rejected because no cell fires.", "Correct. On the deformed set at blur 1, r = 1 recognizes 89%; r = 4 rejects 98%."],
      ["Their receptive fields grow.", "Receptive field size is set by the window, not by r."],
      ["Nothing; r only matters during training.", "r is part of the response equation at all times."]
    ], correct: [1],
    explain: "<p>Fukushima set r per layer, higher at the bottom (4.0) than above (1.5), to balance discrimination against tolerance.</p>" },
  { id: "wtabug", type: "code", diff: 2,
    stem: "<p>This is meant to be winner-take-all learning. What goes wrong?</p><pre><code>for x in data:\n    d = ((W - x) ** 2).sum(axis=1)   # distance to each unit\n    W += lr * (x - W)                # update</code></pre>",
    options: [
      ["Nothing; this is standard competitive learning.", "Competitive learning updates only the winner."],
      ["Every unit moves toward every input, so all units drift to the data mean; only <code>W[d.argmin()]</code> should be updated.", "Correct. The distances are computed and then ignored."],
      ["The distance should use absolute values instead of squares.", "Either distance picks a winner; the bug is that no winner is used."],
      ["The learning rate must be 1.", "With lr = 1 every unit would jump onto each input in turn, still all together."]
    ], correct: [1],
    explain: "<p>Fix: <code>k = d.argmin(); W[k] += lr * (x - W[k])</code>.</p>" },
  { id: "vcell", type: "single", diff: 2,
    stem: "<p>What does the V-cell's inhibitory input to an S-cell achieve?</p>",
    options: [
      ["It adds noise to prevent overfitting.", "It is deterministic."],
      ["A divisive normalization: the S-cell responds to the shape of the input pattern rather than its overall strength.", "Correct. The firing condition depends on cos(template, input), which does not change if the input is scaled (M1)."],
      ["It implements the pooling.", "Pooling is the C-cells' job."],
      ["It selects the training winner.", "Winner selection is a separate competition during learning."]
    ], correct: [1],
    explain: "<p>The same idea is divisive normalization in lesson 0.3 and local response normalization in AlexNet (2.4).</p>" },
  { id: "stripes", type: "numeric", diff: 3,
    stem: "<p>Two classes of 2D inputs lie in two long horizontal stripes: class A along \\(y = +1\\), class B along \\(y = -1\\), both spread uniformly over \\(x \\in [-10, 10]\\) with tiny noise. You run k-means (or winner-take-all) with 2 units and then classify each input using only which unit won. At the k-means solution, what is the best possible accuracy, in percent?</p>",
    answer: 50, tol: 3, unit: "%",
    mistakes: { 100: "That is what a classifier trained with the labels gets. k-means never sees the labels: it splits along the long x direction, where the spread (and so the quantization error saved) is largest.", 75: "Each unit wins half of the stripe length of both classes equally, so its majority vote is right half the time." },
    explain: "<p>Splitting along x reduces the squared error by far more than splitting along y (the spread in x is about 5.8 against 1 in y), so the two centroids sit near \\((-5, 0)\\) and \\((5, 0)\\). Each unit wins the same number of A and B inputs, so knowing the winner tells you nothing about the class: 50%. This is M5's point in miniature; the winner-take-all widget's stripes data shows 57% with three units.</p>" },
  { id: "tol4", type: "numeric", diff: 3,
    stem: "<p>Four Neocognitron-like stages each have a C-layer that tolerates a slip of ±1 cell of its S-layer, and every stage subsamples by 2. By M3, about how many input pixels of shift does the whole stack absorb?</p>",
    answer: 15, tol: 0, unit: "px",
    mistakes: { 4: "That adds one cell per stage without converting cells to input pixels; a cell of stage l spans 2^(l−1) pixels.", 8: "That is the last stage alone (p·j = 1·8).", 16: "Close, but the sum is 1 + 2 + 4 + 8 = 15." },
    explain: "<p>\\(\\Delta_{\\max} \\approx \\sum_l p_l j_l = 1 + 2 + 4 + 8 = 15\\) pixels, while each stage only lets neighbouring parts slip by one of its own cells.</p>" },
  { id: "jarrett", type: "single", diff: 3,
    stem: "<p>Jarrett et al. (2009), Caltech-101 with 30 training images per class, two stages with random (untrained) filters: 62.9% with absolute-value rectification, local contrast normalization and average pooling; 8.8% with average pooling alone. What is the best reading?</p>",
    options: [
      ["Learning filters is useless.", "Too strong: learned filters with fine-tuning reached 65.5%, and on NORB, with many labels, learned filters did clearly better than random ones."],
      ["The nonlinearities between stages (rectification, then normalization) mattered more than whether the filters were learned.", "Correct. Without rectification, average pooling lets positive and negative filter responses cancel, so a random filter bank keeps almost nothing; with it, even random filters give usable features."],
      ["Caltech-101 is too easy to tell methods apart.", "Rates from 8.8% to 65.5% on the same data are far apart."],
      ["Normalization alone explains the result.", "Normalization without rectification (N−PA) gave 19.6% with random filters; rectification was the largest single factor."]
    ], correct: [1],
    explain: "<p>Both ingredients were already in the Neocognitron: the rectified S-cell and the V-cell's divisive inhibition. The paper's other lessons: two stages beat one, and with few labels unsupervised pretraining plus supervised fine-tuning was best.</p>" },
  { id: "pretrain", type: "multi", diff: 3,
    stem: "<p>Layer-wise unsupervised pretraining (deep belief networks, stacked and denoising autoencoders, 2006–2010) helped deep networks train, then faded for supervised vision. Which statements are correct? Select all that apply.</p>",
    options: [
      ["Better initialization (Glorot and Bengio 2010, later He et al.) and ReLU removed much of the optimization difficulty that pretraining had worked around.", "Correct. Glorot, Bordes and Bengio (2011) reported that deep rectifier networks did well on purely supervised tasks without pretraining (lesson 3.3)."],
      ["Erhan et al. (2010) argued that pretraining works partly like a regularizer: it starts fine-tuning in a region of weights that generalizes better.", "Correct. It was a prior on where to start, not a better training objective."],
      ["Each layer was trained to model its own input, not to help the final task, so fine-tuning with backpropagation was still needed.", "Correct. Like Fukushima's rule, the greedy stage was local; the task signal came only from the fine-tuning."],
      ["It was shown never to help.", "Wrong. It did help in its time, especially with little labelled data; it was overtaken, not refuted."],
      ["Learning from unlabelled images was abandoned for good.", "Wrong. It came back as self-supervised learning, trained end to end (module 11)."]
    ], correct: [0, 1, 2],
    explain: "<p>Lessons 3.3, 11.1 and 11.4 pick this story up: the optimization job disappeared; the data job (using unlabelled images) did not.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Walk me through the Neocognitron paper in about three minutes: the problem, the architecture, how it learned, and why it matters today.",
    model: `<p><b>Problem.</b> Recognize patterns, handwritten characters, regardless of where they appear and despite moderate distortion. Fukushima's earlier Cognitron (1975) learned features without labels, but what it learned at one position did not carry over to another.</p>
<p><b>Architecture.</b> Built on Hubel and Wiesel's simple and complex cells: an input layer, then stages of an S-layer and a C-layer. Each layer is made of cell-planes; all cells in a plane share input weights, so each plane is one feature detector applied everywhere. S-cells extract features through learned excitatory weights, with divisive inhibition from a V-cell (the RMS of the inputs in the window) and a rectified output, so an S-cell fires when the input is similar enough to its template, whatever the contrast. C-cells pool S-cells of one plane over a neighbourhood with fixed weights and a saturating output, at lower resolution. In the 1980 simulation: a 16 × 16 input, three stages, 24 planes per layer, a last layer of single cells that see the whole input.</p>
<p><b>Tolerance.</b> Each C-layer tolerates a small displacement; stacking stages builds tolerance to large shifts and distortions while each stage still checks how neighbouring parts sit.</p>
<p><b>Learning.</b> Unsupervised, layer by layer, winner-take-all: in each region the most active S-cell is reinforced toward its input, which trains its whole plane. Related to online k-means. Trained on the digits 0 to 4 at random positions, 20 presentations each, every digit ended up driving its own top cell, also when shifted, distorted or noisy.</p>
<p><b>Why it matters.</b> It is the CNN architecture before backpropagation: weight sharing, pooling, rectification, normalization, hierarchy. LeCun et al. (1989) kept the structure and added end-to-end gradient training, which made the features task-specific. Its limits: features learned to describe the data rather than to separate classes, hand-set selectivity and window sizes per layer, and a ten-digit version that was hard to self-organize.</p>`,
    must: ["States the goal: shift- and distortion-tolerant recognition", "S-cells (learned features) and C-cells (fixed pooling), alternating", "Shared weights within cell-planes", "Unsupervised winner-take-all learning"],
    nice: ["V-cell divisive inhibition and the selectivity r", "Gradual tolerance across stages", "Link to Hubel and Wiesel", "Some detail of the 1980 experiment"],
    senior: ["Says precisely what backprop added (task-specific features at every layer)", "Names what came back later (rectification and normalization per Jarrett et al., learning without labels)"],
    flags: ["Says it was trained with backpropagation", "Confuses the S and C roles", "Claims a CNN owes it nothing, or that it was already a CNN in every respect"],
    follow: ["Why does gradual pooling keep shape information that global pooling loses?", "How would you train a Neocognitron today?", "What is the selectivity parameter, and how would you set it per layer?"] },
  { id: "scell", code: "M", label: "Derivation", diff: 3,
    prompt: "Starting from the S-cell equation, show that an S-cell whose weights are proportional to a learned template acts as a thresholded cosine-similarity detector. How does the selectivity r set the threshold, and what happens for weak and strong inputs?",
    model: `<p>Write the S-cell as \\(u_S = r\\,\\varphi\\big[\\frac{1+e}{1+h} - 1\\big] = r\\,\\varphi\\big[\\frac{e-h}{1+h}\\big]\\), with excitation \\(e = \\sum a\\,u_C\\) and inhibition \\(h = \\frac{r}{1+r}\\, b\\, v_C\\), where \\(v_C = \\lVert u\\rVert_c\\) is the weighted RMS of the inputs in the window.</p>
<p>Learning from one template \\(t\\) sets \\(a = q\\,c\\,t\\) and \\(b = q\\lVert t\\rVert_c\\) (the same factor \\(q\\)). Then \\(e = q\\langle t, u\\rangle_c\\) and \\(h = \\frac{r}{1+r}\\,q\\lVert t\\rVert_c\\lVert u\\rVert_c\\).</p>
<p>The output is positive iff \\(e > h\\), i.e. \\(\\cos(t,u) > \\frac{r}{1+r}\\): 0.5 for \\(r=1\\), 0.75 for \\(r=3\\), 0.8 for \\(r=4\\). Scaling the input scales \\(e\\) and \\(h\\) together, so contrast does not decide whether the cell fires.</p>
<p><b>Strong inputs</b> (\\(h \\gg 1\\)): \\(u_S \\approx r\\,\\varphi(e/h - 1)\\), a pure ratio: divisive normalization. <b>Weak inputs</b> (\\(h \\ll 1\\)): \\(u_S \\approx r\\,\\varphi(e - h)\\), a weighted sum minus an input-dependent threshold, rectified: close to convolution plus ReLU. The "1 +" terms keep the cell quiet for near-zero input instead of amplifying noise.</p>
<p>Trade-off: high \\(r\\) gives precise but brittle detectors; low \\(r\\) gives tolerant ones that confuse similar features. Fukushima used \\(r = 4.0\\) in the first layer and 1.5 above. In a CNN the bias, and the shift of a normalization layer, play the role of the threshold, and they are learned.</p>`,
    must: ["Rewrites the output as r·φ[(e − h)/(1 + h)]", "Uses a ∝ template and b ∝ the template's norm, with the same factor", "Derives cos(t, u) > r/(1 + r)"],
    nice: ["Contrast invariance", "Weak against strong input regimes", "Numeric thresholds for a few r"],
    senior: ["Connects to divisive normalization and LRN", "Explains the role of the 1 + terms", "Maps r to learned biases or normalization in CNNs"],
    flags: ["Treats r as a learning rate", "Drops the inhibition term and still claims contrast invariance"],
    follow: ["What happens to the threshold if the cell was reinforced by several different patterns?", "How would you make r learnable?", "What does BatchNorm do that this normalization does not?"] },
  { id: "lenet", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare the Neocognitron with LeCun et al.'s networks (1989 to LeNet-5). What exactly did the later work add, and what has the field since brought back from Fukushima?",
    model: `<p><b>Shared:</b> feature maps with shared weights, local receptive fields, alternating feature extraction and subsampling, a hierarchy that ends in class units.</p>
<p><b>What LeCun's group added:</b></p>
<ul>
<li><b>End-to-end gradient training</b> on a classification loss, so all layers, the early features included, are tuned to separate the classes.</li>
<li>A simpler, differentiable layer design: weighted sums with learned biases and smooth nonlinearities, subsampling layers with trainable coefficients, and no hand-set selectivity per layer.</li>
<li>Engineering: real datasets (zip codes, then MNIST), training procedures, and deployment in commercial cheque readers (lesson 2.1).</li>
</ul>
<p><b>What came back from Fukushima:</b></p>
<ul>
<li><b>Rectification:</b> ReLU replaced sigmoid and tanh (2010–2012), the same half-wave rectifier as the S-cell's φ.</li>
<li><b>Normalization:</b> AlexNet's local response normalization is divisive normalization; Jarrett et al. (2009) showed that rectification and local contrast normalization mattered more than learning the filters.</li>
<li><b>Max-like pooling:</b> HMAX and max pooling are the hard version of the C-cell's soft OR.</li>
<li><b>Learning without labels:</b> layer-wise pretraining (2006–2010), then self-supervised learning trained end to end (module 11).</li>
</ul>
<p>A balanced answer credits Fukushima with the architecture and LeCun's group with making it trainable for the task, and practical.</p>`,
    must: ["Identifies end-to-end backpropagation as the key addition", "Lists the shared architectural elements", "Names at least two ideas that returned later"],
    nice: ["Deployment and datasets", "No hand-set selectivity", "ReLU as a return to rectification"],
    senior: ["Explains why task-specific features matter (M5)", "Cites Jarrett et al. or the pretraining story with its reason for fading"],
    flags: ["Says LeNet invented weight sharing or pooling", "Says the Neocognitron used backpropagation"],
    follow: ["Why did ReLU take until 2010–2012 to become standard?", "Would layer-wise unsupervised pretraining help a CNN today? When?", "What would you change in LeNet if you rebuilt it now?"] },
  { id: "deadunits", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A teammate learns 256 patch features with online k-means (winner-take-all) for a small inspection model. After training, about a third of the centroids have won almost no patches, and the model on top is worse than expected. What happened, and how do you fix it?",
    model: `<p><b>Diagnosis: dead units.</b> Only the winner moves. A centroid that starts far from the data, or in a sparse region, never wins, so it never moves and never becomes useful: the winner-take-all widget's "one unit far away" start shows it. With 256 centroids, a third dead means only about 170 real features. Other suspects to check: patches not normalized (a few high-contrast patches dominate the distances), and very similar patches (flat background) taking most of the data.</p>
<p><b>Check:</b> plot the win counts per centroid and the distance from each centroid to its nearest patch; look at the dead centroids as images (often noise or blank).</p>
<p><b>Fixes, in order of effort:</b></p>
<ul>
<li><b>Initialize from data:</b> start centroids at random patches, or with k-means++, so every centroid starts where the data is.</li>
<li><b>Normalize and whiten patches</b> first (per-patch mean and contrast, then whitening), as Coates, Lee and Ng (2011) did; this also echoes the V-cell's normalization.</li>
<li><b>Revive dead units:</b> every few thousand updates, move centroids with almost no wins to randomly chosen patches, or to patches with the largest quantization error (the same trick used for dead codes in vector quantizers). Fukushima's later "add-if-silent" rule is related: create a new cell where no existing cell responds.</li>
<li><b>Use a batch k-means pass</b> for the final centroids, or a decreasing learning rate (\\(\\eta = 1/(1+\\text{wins})\\)) so each centroid settles on the mean of what it wins.</li>
</ul>
<p><b>The deeper limit:</b> even perfect k-means features describe the patches, not the defects. If defects are rare, few centroids will be spent on them. Train the model end to end on the labelled defects, or fine-tune the features, rather than freezing k-means features.</p>`,
    must: ["Identifies dead units: centroids that never win never move", "Proposes data-based initialization or re-seeding", "Checks win counts per centroid"],
    nice: ["Patch normalization or whitening", "Decreasing learning rate / batch k-means", "Connects to dead codes in vector quantizers"],
    senior: ["Points out that unsupervised features may ignore rare defects, and proposes end-to-end fine-tuning"],
    flags: ["Raises the learning rate as the fix", "Adds more centroids without fixing initialization"],
    follow: ["How would you tell whether the live centroids are useful for the defects?", "Would you choose k-means features or a self-supervised backbone here, and why?", "How does k-means++ choose its starting points?"] },
  { id: "meter", code: "S", label: "System design", diff: 3,
    prompt: "You must read digits on analog utility meters with a microcontroller (256 KB RAM, no GPU). You have 300 labelled crops and 50,000 unlabelled ones. Which ideas from this lesson would you use, and how would you design the system?",
    model: `<p><b>Constraints first.</b> 256 KB of RAM must hold the weights and the activations of the largest layer, so the model needs well under 100 K int8 parameters and small feature maps. Inputs: greyscale digit crops of perhaps 28 × 28 to 32 × 32.</p>
<p><b>Model.</b> A tiny CNN, Neocognitron- and LeNet-shaped: 2 or 3 convolution layers (8 to 32 channels, 3 × 3), ReLU, pooling after each, then a small classifier. Pooling at every stage gives the gradual shift and distortion tolerance that misaligned crops and wheel positions need. Activations: 32 × 32 × 8 int8 is 8 KB, fine.</p>
<p><b>Using the 50 K unlabelled crops.</b> Options in order of effort: (1) pseudo-labelling: train on the 300, label the unlabelled set, keep confident predictions, retrain, with strong augmentation (shifts, small rotations, blur, contrast); (2) k-means features on patches as the first layer (Coates, Lee and Ng 2011), a direct descendant of winner-take-all learning, then train the rest on the labels; (3) self-supervised pretraining of the small CNN on a workstation (contrastive or masked, module 11), then fine-tune. I would start with (1); it is simple and uses the end-to-end training that won over local rules.</p>
<p><b>Normalization.</b> Lighting varies a lot on meters, so normalize contrast per crop (the V-cell's idea); a BatchNorm folds into the convolution weights for deployment (lesson 3.4).</p>
<p><b>Deployment.</b> Train in float, quantize to int8 (quantization-aware if accuracy drops, lesson 5.4), run with a microcontroller inference library. Validate on held-out meters and lighting, not just held-out crops, and handle half-rolled digits (a wheel between two numbers) as a separate class or with logic across digits.</p>`,
    must: ["Respects the memory budget with a tiny CNN", "Uses pooling for tolerance to misalignment", "Proposes a way to use the unlabelled data"],
    nice: ["k-means or self-supervised features", "Pseudo-labelling with augmentation", "Per-crop contrast normalization", "int8 quantization"],
    senior: ["Estimates parameter and activation memory", "Validates on unseen meters and lighting", "Handles half-rolled digits"],
    flags: ["Proposes a large pretrained model on the device", "Ignores the unlabelled data", "No memory estimate at all"],
    follow: ["Accuracy is good offline but poor at night. What do you check?", "How would you choose between pseudo-labelling and self-supervised pretraining?", "How do you update the model on devices already in the field?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l04",
  setup() {
    drawArch(); Mini.init(); WTA.init(); Sel.init();
    Course.onTheme(() => { drawArch(); Mini.render(); WTA.render(); Sel.render(); });
    Course.onCleanup(WTA.stop);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
