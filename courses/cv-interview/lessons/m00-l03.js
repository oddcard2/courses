/* Lesson 0.3 · Biological inspiration */
(function () {
"use strict";
const { $, $$, css, svgEl, segInit } = Course.util;
const deg = (d) => d * Math.PI / 180;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };

/* theme colour of a CSS variable as [r, g, b], for painting canvases */
const rgbOf = (function () {
  const c = document.createElement("canvas").getContext("2d");
  return (name) => {
    c.fillStyle = "#000"; c.fillStyle = css(name) || "#888";
    const v = c.fillStyle;
    if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
    const m = String(v).match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  };
})();
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
/* dark and light ends for grey images: the darker and the lighter of --ink and --surface,
   so a bright bar stays bright in both themes */
function greyEnds() { const a = rgbOf("--ink"), b = rgbOf("--surface"); return lum(a) < lum(b) ? [a, b] : [b, a]; }
const mix = (a, b, t) => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t);

/* paint a map: "grey" for v in [-max, max] (dark to light), "mag" for v in [0, max], "signed" as --bad / --good over --sunk */
function paint(cv, arr, w, h, mode, max) {
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), img = g.createImageData(w, h);
  const [dk, lt] = greyEnds(), bg = rgbOf("--sunk"), pos = rgbOf("--good"), neg = rgbOf("--bad");
  for (let i = 0; i < w * h; i++) {
    let c;
    if (mode === "grey") c = mix(dk, lt, Math.max(0, Math.min(1, 0.5 + 0.5 * arr[i] / (max || 1))));
    else if (mode === "mag") c = mix(dk, lt, Math.max(0, Math.min(1, arr[i] / (max || 1))));
    else { const v = Math.max(-1, Math.min(1, arr[i] / (max || 1))); c = mix(bg, v >= 0 ? pos : neg, Math.abs(v)); }
    const o = 4 * i; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
const absMax = (a) => { let m = 1e-12; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; };

/* seeded random numbers: uniform, Gaussian, Poisson */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussOf(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }
function poisson(u, lam) { if (lam <= 0) return 0; const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= u(); } while (p > L); return k - 1; }

/* small line chart in an SVG (viewBox 320 × 170): series = [{ys, col, dash, w, fill}] */
function lineChart(svg, xs, series, opt) {
  svg.innerHTML = "";
  const x0 = 40, x1 = 308, y0 = 18, y1 = 128;
  const ymax = opt.ymax || Math.max(1e-9, ...series.flatMap(s => s.ys));
  const ymin = opt.ymin || 0;
  const xa = opt.logx ? Math.log10(xs[0]) : xs[0], xb = opt.logx ? Math.log10(xs[xs.length - 1]) : xs[xs.length - 1];
  const X = (v) => x0 + ((opt.logx ? Math.log10(v) : v) - xa) / (xb - xa) * (x1 - x0);
  const Y = (v) => y1 - (v - ymin) / (ymax - ymin) * (y1 - y0);
  (opt.yticks || [ymin, (ymin + ymax) / 2, ymax]).forEach(v => {
    svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": 0.8 }, svg);
    txt(svg, { x: x0 - 6, y: Y(v) + 4, "text-anchor": "end" }, opt.yfmt ? opt.yfmt(v) : v.toFixed(1));
  });
  opt.xticks.forEach(v => txt(svg, { x: X(v), y: y1 + 15, "text-anchor": "middle" }, opt.xfmt ? opt.xfmt(v) : String(v)));
  txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle" }, opt.xlabel);
  series.forEach(s => {
    let d = ""; xs.forEach((x, i) => { d += (i ? "L" : "M") + X(x).toFixed(1) + "," + Y(Math.max(ymin, Math.min(ymax, s.ys[i]))).toFixed(1); });
    if (s.fill) svgEl("path", { d: d + `L${X(xs[xs.length - 1])},${y1}L${X(xs[0])},${y1}Z`, fill: css(s.col), "fill-opacity": 0.12, stroke: "none" }, svg);
    const p = { d, fill: "none", stroke: css(s.col), "stroke-width": s.w || 2.2 };
    if (s.dash) p["stroke-dasharray"] = s.dash;
    svgEl("path", p, svg);
  });
  if (opt.marker != null) svgEl("line", { x1: X(opt.marker), y1: y0, x2: X(opt.marker), y2: y1, stroke: css("--muted"), "stroke-width": 1.2, "stroke-dasharray": "3 3" }, svg);
  if (opt.legend) {
    let lx = x0 + 2;
    opt.legend.forEach(([col, label, dash]) => {
      const l = { x1: lx, y1: 6, x2: lx + 16, y2: 6, stroke: css(col), "stroke-width": 2.2 }; if (dash) l["stroke-dasharray"] = dash;
      svgEl("line", l, svg);
      const t = txt(svg, { x: lx + 20, y: 10, "text-anchor": "start" }, label); t.style.fontSize = "11px";
      lx += 28 + label.length * 6;
    });
  }
}

/* ================= model neuron lab ================= */
const Neuron = (function () {
  const st = { type: "complex", theta: 0, lam: 8, sig: 3, gam: 0.5 };
  const W = 240, H = 160, RMAX = 15;
  let stim = null, raf = 0;
  const SHIFTS = [-0.5, -0.25, 0, 0.25, 0.5]; /* max-pool positions, in wavelengths across the stripes */

  function kernels(p) {
    const { type, theta, lam, sig, gam } = p;
    if (type === "dog") {
      const sc = sig * 0.6, ss = sc * 2, r = Math.min(RMAX, Math.ceil(3 * ss)), K = 2 * r + 1;
      const k = new Float32Array(K * K), g1 = new Float32Array(K * K), g2 = new Float32Array(K * K);
      let s1 = 0, s2 = 0;
      for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
        const y = a - r, x = b - r, d2 = x * x + y * y;
        g1[a * K + b] = Math.exp(-d2 / (2 * sc * sc)); g2[a * K + b] = Math.exp(-d2 / (2 * ss * ss));
        s1 += g1[a * K + b]; s2 += g2[a * K + b];
      }
      let n = 0; for (let i = 0; i < K * K; i++) { k[i] = g1[i] / s1 - g2[i] / s2; n += k[i] * k[i]; }
      n = Math.sqrt(n); for (let i = 0; i < K * K; i++) k[i] /= n;
      return { r, K, lin: k };
    }
    const r = Math.min(RMAX, Math.ceil(3 * sig / Math.min(gam, 1))), K = 2 * r + 1;
    const ke = new Float32Array(K * K), ko = new Float32Array(K * K), env = new Float32Array(K * K);
    const s = Math.sin(deg(theta)), c = Math.cos(deg(theta));
    let mean = 0, wsum = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const y = a - r, x = b - r;
      const xp = x * c + y * s, yp = -x * s + y * c;   /* x' across the stripes, y' along them */
      const e = Math.exp(-(xp * xp + gam * gam * yp * yp) / (2 * sig * sig));
      env[a * K + b] = e; wsum += e;
      ke[a * K + b] = e * Math.cos(2 * Math.PI * xp / lam);
      ko[a * K + b] = e * Math.sin(2 * Math.PI * xp / lam);
      mean += ke[a * K + b];
    }
    /* remove the even filter's response to uniform light by subtracting a scaled envelope */
    const dc = mean / wsum;
    let norm = 0;
    for (let i = 0; i < K * K; i++) { ke[i] -= dc * env[i]; norm += ke[i] * ke[i] + ko[i] * ko[i]; }
    norm = Math.sqrt(norm / 2);
    for (let i = 0; i < K * K; i++) { ke[i] /= norm; ko[i] /= norm; }
    return { r, K, even: ke, odd: ko, lin: type === "odd" ? ko : ke };
  }

  function drawStimulus() {
    stim = new Float32Array(W * H);
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) stim[y * W + x] = v; };
    [0, 45, 90, 135].forEach((o, i) => {
      const s = Math.sin(deg(o)), c = Math.cos(deg(o)), x0 = 4 + i * 60;
      for (let y = 4; y < 60; y++) for (let x = x0; x < x0 + 56; x++) set(x, y, 0.8 * Math.cos(2 * Math.PI * (x * c + y * s) / 8));
    });
    for (let y = 70; y < 156; y++) for (let x = 4; x < 44; x++) {
      if (Math.hypot(x - 24, y - 92) < 9) set(x, y, 0.9);
      if (Math.hypot(x - 24, y - 134) < 9) set(x, y, -0.9);
    }
    for (let y = 70; y < 156; y++) for (let x = 54; x < 104; x++) set(x, y, x < 79 ? -0.7 : 0.7);
    for (let y = 70; y < 156; y++) for (let x = 116; x < 119; x++) set(x, y, 0.9);
    for (let y = 110; y < 113; y++) for (let x = 128; x < 176; x++) set(x, y, -0.9);
    for (let y = 70; y < 128; y++) for (let x = 184; x < 236; x++) set(x, y, 0.8 * Math.cos(2 * Math.PI * y / 14));
  }

  function conv(ker, K, r) {
    const o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0;
      for (let a = 0; a < K; a++) {
        const yy = y + a - r; if (yy < 0 || yy >= H) continue;
        const row = yy * W, kr = a * K;
        for (let b = 0; b < K; b++) { const xx = x + b - r; if (xx < 0 || xx >= W) continue; s += ker[kr + b] * stim[row + xx]; }
      }
      o[y * W + x] = s;
    }
    return o;
  }
  function respond(k, p) {
    if (p.type === "complex") {
      const e = conv(k.even, k.K, k.r), o = conv(k.odd, k.K, k.r), out = new Float32Array(W * H);
      for (let i = 0; i < W * H; i++) out[i] = e[i] * e[i] + o[i] * o[i];
      return { arr: out, mode: "mag" };
    }
    if (p.type === "maxpool") {
      const e = conv(k.even, k.K, k.r), out = new Float32Array(W * H);
      const c = Math.cos(deg(p.theta)), s = Math.sin(deg(p.theta));
      const offs = SHIFTS.map(f => [Math.round(f * p.lam * c), Math.round(f * p.lam * s)]);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let m = 0;
        for (const [dx, dy] of offs) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; m = Math.max(m, e[yy * W + xx]); }
        out[y * W + x] = m;
      }
      return { arr: out, mode: "mag" };
    }
    return { arr: conv(k.lin, k.K, k.r), mode: "signed" };
  }
  /* linear responses of the even, odd and chosen filter to a grating at orientation phi (deg), phase psi (rad), wavelength lam */
  function lin3(k, phi, psi, lam) {
    const r = k.r, K = k.K, s = Math.sin(deg(phi)), c = Math.cos(deg(phi)), f = 1 / lam;
    let e = 0, o = 0, l = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const y = a - r, x = b - r, gv = Math.cos(2 * Math.PI * f * (x * c + y * s) + psi), i = a * K + b;
      if (k.even) { e += k.even[i] * gv; o += k.odd[i] * gv; }
      l += k.lin[i] * gv;
    }
    return { e, o, l };
  }
  /* the cell's output to a grating: rectified linear (simple, DoG), energy, or max over shifted rectified even cells */
  function cellResponse(k, p, phi, psi) {
    if (p.type === "complex") { const v = lin3(k, phi, psi, p.lam); return v.e * v.e + v.o * v.o; }
    if (p.type === "maxpool") return Math.max(...SHIFTS.map(f => Math.max(0, lin3(k, phi, psi + 2 * Math.PI * f, p.lam).e)));
    return Math.max(0, lin3(k, phi, psi, p.lam).l);
  }
  /* phase curve and its ripple, (max − min) / max over one cycle at the preferred orientation */
  function phaseCurve(k, p) {
    const pref = p.type === "dog" ? 0 : p.theta, ps = [];
    for (let q = 0; q <= 360; q += 5) ps.push(q);
    const ys = ps.map(q => cellResponse(k, p, pref, deg(q)));
    const mx = Math.max(...ys), mn = Math.min(...ys);
    return { ps, ys, ripple: mx > 0 ? (mx - mn) / mx : 0 };
  }
  /* orientation tuning (best phase at each orientation) and its half-width at half height */
  function tuning(k, p) {
    const os = []; for (let o = 0; o <= 180; o += 2.5) os.push(o);
    const phases = []; for (let q = 0; q < 360; q += 15) phases.push(deg(q));
    const best = (o) => Math.max(...phases.map(q => cellResponse(k, p, o, q)));
    const ys = os.map(best);
    const pref = p.type === "dog" ? 0 : p.theta, top = best(pref);
    let hw = 90;
    for (let d = 0; d <= 90; d += 0.5) { if (best(pref + d) < top / 2) { hw = d; break; } }
    return { os, ys, hw };
  }
  function paintKernel(k) {
    const cv = $("#nrK"), K = k.K;
    const show = (st.type === "complex" || st.type === "maxpool") ? k.even : k.lin;
    paint(cv, show, K, K, "signed", absMax(show));
    const caps = { dog: "green excitatory centre, red inhibitory surround",
      even: "green excitatory, red inhibitory stripes: a bar detector",
      odd: "one excitatory and one inhibitory side: an edge detector",
      complex: "even member of the quadrature pair; the odd one is shifted a quarter cycle",
      maxpool: "the even simple cell, copied at 5 positions across the stripes" };
    $("#nrKCap").textContent = `${K}×${K} px · ` + caps[st.type];
  }
  function render() {
    raf = 0;
    const type = st.type, p = Object.assign({}, st);
    $$(".nr-gabor").forEach(el => { el.hidden = type === "dog"; });
    $("#nrThetaOut").textContent = st.theta; $("#nrLamOut").textContent = st.lam;
    $("#nrSigOut").textContent = st.sig.toFixed(1); $("#nrGamOut").textContent = st.gam.toFixed(1);
    const k = kernels(p);
    paintKernel(k);
    paint($("#nrStim"), stim, W, H, "grey", 1);
    const { arr, mode } = respond(k, p);
    paint($("#nrResp"), arr, W, H, mode, absMax(arr));
    $("#nrRespCap").textContent = mode === "mag" ? "Response at every position · dark = 0, light = strongest" : "Response at every position · grey = 0, green = excited, red = inhibited";
    const tu = tuning(k, p), tmax = Math.max(...tu.ys) || 1;
    lineChart($("#svgTune"), tu.os, [{ ys: tu.ys, col: "--accent", fill: true }], { xticks: [0, 45, 90, 135, 180], xfmt: v => v + "°", xlabel: "grating orientation", marker: type === "dog" ? null : st.theta, ymax: tmax, yticks: [0, tmax / 2, tmax], yfmt: v => (v / tmax).toFixed(1) });
    const ph = phaseCurve(k, p), ymax = Math.max(...ph.ys) || 1;
    const series = [{ ys: ph.ys, col: "--accent", fill: true }];
    let legend = null;
    if (type === "complex") {
      series.push({ ys: ph.ps.map(q => lin3(k, st.theta, deg(q), st.lam).e ** 2), col: "--good", dash: "4 3", w: 1.6 });
      series.push({ ys: ph.ps.map(q => lin3(k, st.theta, deg(q), st.lam).o ** 2), col: "--bad", dash: "4 3", w: 1.6 });
      legend = [["--good", "even²", "4 3"], ["--bad", "odd²", "4 3"], ["--accent", "energy"]];
    } else if (type === "maxpool") {
      series.push({ ys: ph.ps.map(q => Math.max(0, lin3(k, st.theta, deg(q), st.lam).e)), col: "--good", dash: "4 3", w: 1.6 });
      legend = [["--good", "one simple cell", "4 3"], ["--accent", "max of 5"]];
    }
    lineChart($("#svgPhase"), ph.ps, series, { xticks: [0, 90, 180, 270, 360], xfmt: v => v + "°", xlabel: "grating phase", ymax, yticks: [0, ymax / 2, ymax], yfmt: v => (v / ymax).toFixed(1), legend });
    const rip = 100 * ph.ripple < 10 ? (100 * ph.ripple).toFixed(1) : Math.round(100 * ph.ripple);
    $("#nrOut").textContent = type === "dog"
      ? `Orientation tuning varies by ${Math.round(100 * (1 - Math.min(...tu.ys) / tmax))}% from best to worst angle · phase ripple ${rip}%`
      : `Orientation half-width at half height ${tu.hw.toFixed(1)}° · phase ripple ${rip}% (0% = fully phase-invariant)`;
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(render); };
  function init() {
    drawStimulus();
    $("#nrType").addEventListener("change", e => { st.type = e.target.value; schedule(); });
    [["#nrTheta", "theta"], ["#nrLam", "lam"], ["#nrSig", "sig"], ["#nrGam", "gam"]].forEach(([id, key]) =>
      $(id).addEventListener("input", e => { st[key] = +e.target.value; schedule(); }));
    $("#nrReset").addEventListener("click", () => { drawStimulus(); schedule(); });
    $("#nrUpload").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"), s = Math.max(W / im.width, H / im.height);
        g.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s);
        URL.revokeObjectURL(url);
        const d = g.getImageData(0, 0, W, H).data; stim = new Float32Array(W * H);
        let mean = 0;
        for (let i = 0; i < W * H; i++) { stim[i] = (0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]) / 127.5 - 1; mean += stim[i]; }
        mean /= W * H; for (let i = 0; i < W * H; i++) stim[i] -= mean;
        schedule();
      };
      im.onerror = () => { $("#nrRespCap").textContent = "That file could not be read as an image. Try a JPEG or PNG."; };
      im.src = url;
    });
    render();
  }
  return { init, render: () => { if (stim) schedule(); }, cancel: () => { if (raf) cancelAnimationFrame(raf); raf = 0; }, _t: { kernels, cellResponse, phaseCurve, tuning, st } };
})();

/* ================= reverse correlation ================= */
const RC = (function () {
  const N = 12, P = N * N;
  const COUNTS = [100, 300, 1000, 3000, 10000, 30000];
  const CHECK = [30, 50, 100, 200, 300, 500, 1000, 2000, 3000, 5000, 10000, 20000, 30000];
  const CELLS = ["odd", "even", "dog", "complex"];
  const st = { cell: "odd", noise: "white", n: 2, seed: 1, whiten: false };
  let cache = null, raf = 0, Bm = null, B1 = null, Cs = null, scale = 1;

  function unit(a) { let n = 0; for (const v of a) n += v * v; n = Math.sqrt(n) || 1; return a.map(v => v / n); }
  /* the simulated cell's receptive field(s) on a 12 × 12 grid */
  function fields(cell) {
    const c = (N - 1) / 2, th = deg(30), lam = 6, sig = 2, gam = 0.7;
    const e = new Float64Array(P), o = new Float64Array(P), env = new Float64Array(P);
    let m = 0, ws = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x - c, dy = y - c, xp = dx * Math.cos(th) + dy * Math.sin(th), yp = -dx * Math.sin(th) + dy * Math.cos(th);
      const w = Math.exp(-(xp * xp + gam * gam * yp * yp) / (2 * sig * sig)), i = y * N + x;
      env[i] = w; ws += w; e[i] = w * Math.cos(2 * Math.PI * xp / lam); o[i] = w * Math.sin(2 * Math.PI * xp / lam); m += e[i];
    }
    for (let i = 0; i < P; i++) e[i] -= m / ws * env[i];
    if (cell === "dog") {
      const k = new Float64Array(P), g1 = new Float64Array(P), g2 = new Float64Array(P); let s1 = 0, s2 = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d2 = (x - c) ** 2 + (y - c) ** 2, i = y * N + x; g1[i] = Math.exp(-d2 / (2 * 1.2 * 1.2)); g2[i] = Math.exp(-d2 / (2 * 2.4 * 2.4)); s1 += g1[i]; s2 += g2[i]; }
      for (let i = 0; i < P; i++) k[i] = g1[i] / s1 - g2[i] / s2;
      return [unit(k)];
    }
    if (cell === "even") return [unit(e)];
    if (cell === "odd") return [unit(o)];
    return [unit(e), unit(o)];
  }
  /* correlated ("smooth") noise: white noise blurred by a 5-tap Gaussian (sigma 1 px), edges clamped, rescaled to unit variance */
  function blurSetup() {
    if (Bm) return;
    const k = [-2, -1, 0, 1, 2].map(d => Math.exp(-d * d / 2)), ks = k.reduce((a, b) => a + b, 0);
    B1 = []; for (let i = 0; i < N; i++) { const row = new Float64Array(N); for (let d = -2; d <= 2; d++) row[Math.min(N - 1, Math.max(0, i + d))] += k[d + 2] / ks; B1.push(row); }
    Bm = new Float64Array(P * P);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) Bm[(y * N + x) * P + yy * N + xx] = B1[y][yy] * B1[x][xx];
    let s = 0; const c = (N / 2) * N + N / 2; for (let j = 0; j < P; j++) s += Bm[c * P + j] ** 2;
    scale = 1 / Math.sqrt(s);
    /* stimulus covariance C = scale² B Bᵀ, for the correction */
    Cs = new Float64Array(P * P);
    for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) { let v = 0; for (let q = 0; q < P; q++) v += Bm[i * P + q] * Bm[j * P + q]; Cs[i * P + j] = v * scale * scale; }
  }
  function frame(g, out, smooth, w) {
    if (!smooth) { for (let i = 0; i < P; i++) out[i] = g(); return; }
    for (let i = 0; i < P; i++) w[i] = g();
    /* separable blur: rows, then columns (the same as Bm · w) */
    const t = new Float64Array(P);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let q = 0; q < N; q++) { const b = B1[x][q]; if (b) s += b * w[y * N + q]; } t[y * N + x] = s; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let q = 0; q < N; q++) { const b = B1[y][q]; if (b) s += b * t[q * N + x]; } out[y * N + x] = s * scale; }
  }
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  function corr(a, b) {
    let ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; } ma /= a.length; mb /= b.length;
    let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
  }
  /* solve (C + lam I) x = b by Cholesky */
  function solveReg(C, b, lam) {
    const L = new Float64Array(P * P);
    for (let i = 0; i < P; i++) for (let j = 0; j <= i; j++) {
      let s = C[i * P + j] + (i === j ? lam : 0); for (let k = 0; k < j; k++) s -= L[i * P + k] * L[j * P + k];
      L[i * P + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * P + j];
    }
    const y = new Float64Array(P); for (let i = 0; i < P; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * P + k] * y[k]; y[i] = s / L[i * P + i]; }
    const x = new Float64Array(P); for (let i = P - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < P; k++) s -= L[k * P + i] * x[k]; x[i] = s / L[i * P + i]; }
    return x;
  }
  /* largest eigenvectors of a symmetric matrix, by power iteration with deflation */
  function topEig(M, count) {
    const vs = [];
    for (let c = 0; c < count; c++) {
      const u = rngU(99 + c); let v = new Float64Array(P).map(() => u() - 0.5);
      for (let it = 0; it < 200; it++) {
        const w = new Float64Array(P);
        for (let i = 0; i < P; i++) { let s = 0; const r = i * P; for (let j = 0; j < P; j++) s += M[r + j] * v[j]; w[i] = s; }
        for (const q of vs) { const d = dot(w, q); for (let i = 0; i < P; i++) w[i] -= d * q[i]; }
        const n = Math.sqrt(dot(w, w)) || 1; v = w.map(x => x / n);
      }
      vs.push(v);
    }
    return vs;
  }
  /* average fraction of each true subunit that lies in the span of vs (1 = same subspace) */
  function subspaceMatch(ks, vs) {
    let tot = 0;
    ks.forEach(k => { let s = 0; vs.forEach(v => { const d = dot(k, v); s += d * d; }); tot += s / dot(k, k); });
    return tot / ks.length;
  }
  /* the experiment: noise frames, Poisson spikes from a rectified-linear cell (rate = [k·s]+)
     or an energy cell (rate = ((ke·s)² + (ko·s)²) / 2); STA and STC at every checkpoint */
  function simulate(cell, noise, seed) {
    const u = rngU(seed * 7919 + cell.length * 31 + (noise === "smooth" ? 5 : 0)), g = gaussOf(u);
    const ks = fields(cell), smooth = noise === "smooth", cx = cell === "complex";
    if (smooth) blurSetup();
    const sta = new Float64Array(P), C = cx ? new Float64Array(P * P) : null, s = new Float64Array(P), w = new Float64Array(P);
    let spikes = 0, t = 0; const out = {};
    for (const T of CHECK) {
      for (; t < T; t++) {
        frame(g, s, smooth, w);
        let rate;
        if (cx) { const a = dot(ks[0], s), b = dot(ks[1], s); rate = 0.5 * (a * a + b * b); }
        else rate = Math.max(0, dot(ks[0], s));
        const n = poisson(u, rate);
        if (!n) continue;
        spikes += n;
        for (let i = 0; i < P; i++) sta[i] += n * s[i];
        if (cx) for (let i = 0; i < P; i++) { const a = n * s[i], r = i * P; for (let j = 0; j <= i; j++) C[r + j] += a * s[j]; }
      }
      const a = sta.map(v => v / Math.max(1, spikes));
      const rec = { spikes, sta: a, r: Math.max(...ks.map(k => Math.abs(corr(a, k)))) };
      if (cx && spikes > 2) {
        /* spike-triggered covariance minus the stimulus covariance (the identity for white noise, Cs for smooth noise) */
        const M = new Float64Array(P * P);
        for (let i = 0; i < P; i++) for (let j = 0; j <= i; j++) { const v = C[i * P + j] / spikes - a[i] * a[j] - (smooth ? Cs[i * P + j] : (i === j ? 1 : 0)); M[i * P + j] = v; M[j * P + i] = v; }
        rec.eig = topEig(M, 2); rec.match = subspaceMatch(ks, rec.eig);
      }
      out[T] = rec;
    }
    return { ks, out };
  }
  const corrected = (sta) => { blurSetup(); return solveReg(Cs, sta, 0.05); };
  const key = () => st.cell + "|" + st.noise + "|" + st.seed;
  function render() {
    raf = 0;
    if (!cache || cache.key !== key()) cache = Object.assign(simulate(st.cell, st.noise, st.seed), { key: key() });
    const T = COUNTS[st.n], rec = cache.out[T], ks = cache.ks, cx = st.cell === "complex";
    const canFix = st.noise === "smooth" && !cx;
    $("#rcFixRow").hidden = !canFix;
    let est = rec.sta, label = "Spike-triggered average";
    if (canFix && st.whiten) { est = corrected(rec.sta); label = "STA corrected for the noise correlations"; }
    const r = Math.max(...ks.map(k => Math.abs(corr(est, k))));
    paint($("#rcTrue"), ks[0], N, N, "signed", absMax(ks[0]));
    paint($("#rcSta"), est, N, N, "signed", absMax(est));
    $("#rcStaCap").textContent = label;
    $("#rcTrueCap").textContent = cx ? "Hidden field: even subunit (the odd one is shifted a quarter cycle)" : "Hidden receptive field";
    $$(".rc-stc").forEach(el => { el.hidden = !cx; });
    if (cx && rec.eig) { paint($("#rcE1"), rec.eig[0], N, N, "signed", absMax(rec.eig[0])); paint($("#rcE2"), rec.eig[1], N, N, "signed", absMax(rec.eig[1])); }
    const xs = CHECK.slice(), series = [{ ys: xs.map(t => cache.out[t].r), col: "--accent" }], legend = [["--accent", "STA match"]];
    if (cx) { series.push({ ys: xs.map(t => cache.out[t].match || 0), col: "--hot", dash: "5 3" }); legend.push(["--hot", "STC match", "5 3"]); }
    lineChart($("#svgRc"), xs, series, { logx: true, xticks: [30, 100, 1000, 10000, 30000], xfmt: v => v >= 1000 ? (v / 1000) + "k" : String(v), xlabel: "noise frames shown (log scale)", ymax: 1, yticks: [0, 0.5, 1], marker: T, legend });
    const parts = [`${T.toLocaleString("en-US")} frames`, `${rec.spikes.toLocaleString("en-US")} spikes`, `STA match r = ${r.toFixed(2)}`];
    if (cx && rec.match != null) parts.push(`STC subspace match ${rec.match.toFixed(2)}`);
    $("#rcOut").textContent = parts.join(" · ");
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(render); };
  function init() {
    segInit("rcCell", CELLS.indexOf(st.cell), v => { st.cell = CELLS[v]; schedule(); });
    segInit("rcNoise", st.noise === "smooth" ? 1 : 0, v => { st.noise = v ? "smooth" : "white"; schedule(); });
    segInit("rcN", st.n, v => { st.n = +v; schedule(); });
    $("#rcFix").addEventListener("change", e => { st.whiten = e.target.checked; schedule(); });
    $("#rcSeed").addEventListener("click", () => { st.seed = st.seed % 5 + 1; $("#rcSeedOut").textContent = st.seed; schedule(); });
    render();
  }
  return { init, render: () => { if (cache) schedule(); }, cancel: () => { if (raf) cancelAnimationFrame(raf); raf = 0; }, _t: { simulate, fields, corr, corrected, COUNTS, CHECK } };
})();

/* ================= divisive normalization ================= */
const DN = (function () {
  /* 16 orientation channels; tuning exp(−K sin²(Δ/2)) with K = 8π²(σf)², σf = 3/8 (the neuron lab's default Gabor, round envelope) */
  const NCH = 16, K = 8 * Math.PI * Math.PI * 0.375 * 0.375;
  const st = { n: 2, c50: 0.2, cm: 0.5, om: 90, ct: 0.3, model: "norm" };
  const TH = Array.from({ length: NCH }, (_, j) => j * 180 / NCH);
  const wrap = (d) => { d = ((d % 180) + 180) % 180; return d > 90 ? d - 180 : d; };
  const T = (d) => Math.exp(-K * Math.sin(deg(wrap(d)) / 2) ** 2);
  const S = (n) => TH.reduce((a, th) => a + T(th) ** n, 0);
  /* every channel's response to a test grating (0°, contrast ct) plus a mask (orientation om, contrast cm);
     drive = (energy averaged over position)^(n/2); normalized: drive / (c50^n + pooled drive) */
  function pop(p, ct, cm, om) {
    const drive = TH.map(th => Math.pow((ct * T(th)) ** 2 + (cm * T(th - om)) ** 2, p.n / 2));
    if (p.model === "lin") return drive;
    const pool = drive.reduce((a, b) => a + b, 0) / S(p.n);
    return drive.map(v => v / (Math.pow(p.c50, p.n) + pool));
  }
  const prefResp = (p, ct, cm, om) => pop(p, ct, cm, om)[0];
  /* test contrast at which the preferred channel reaches half of its maximum */
  function halfC(p, cm, om) {
    const target = prefResp(p, 1e4, cm, om) / 2;
    let lo = 1e-4, hi = 1e4;
    for (let i = 0; i < 100; i++) { const m = Math.sqrt(lo * hi); if (prefResp(p, m, cm, om) < target) lo = m; else hi = m; }
    return Math.sqrt(lo * hi);
  }
  const total = (p, c) => pop(p, c, 0, 0).reduce((a, b) => a + b, 0);
  function render() {
    const p = st;
    $("#dnNOut").textContent = p.n.toFixed(1); $("#dnC50Out").textContent = Math.round(p.c50 * 100) + "%";
    $("#dnCmOut").textContent = Math.round(p.cm * 100) + "%"; $("#dnOmOut").textContent = p.om + "°"; $("#dnCtOut").textContent = Math.round(p.ct * 100) + "%";
    $$(".dn-normonly").forEach(el => { el.hidden = p.model === "lin"; });
    const cs = []; for (let e = -2; e <= 0.0001; e += 0.05) cs.push(Math.pow(10, e));
    const a = cs.map(c => prefResp(p, c, 0, 0)), b = cs.map(c => prefResp(p, c, p.cm, p.om));
    const ymax = p.model === "lin" ? Math.max(...a, ...b) : 1;
    lineChart($("#svgDnC"), cs, [{ ys: a, col: "--accent", fill: true }, { ys: b, col: "--hot", dash: "5 3" }],
      { logx: true, xticks: [0.01, 0.03, 0.1, 0.3, 1], xfmt: v => Math.round(v * 100) + "%", xlabel: "test contrast (log scale)", ymax, yticks: [0, ymax / 2, ymax], yfmt: v => v.toFixed(2), marker: p.ct, legend: [["--accent", "test alone"], ["--hot", "test + mask", "5 3"]] });
    const svg = $("#svgDnP"); svg.innerHTML = "";
    const r1 = pop(p, p.ct, 0, 0), r2 = pop(p, p.ct, p.cm, p.om);
    const pmax = Math.max(1e-9, ...r1, ...r2);
    const x0 = 40, x1 = 308, y0 = 18, y1 = 128, bw = (x1 - x0) / NCH;
    [0, 0.5, 1].forEach(v => { svgEl("line", { x1: x0, y1: y1 - v * (y1 - y0), x2: x1, y2: y1 - v * (y1 - y0), stroke: css("--line"), "stroke-width": 0.8 }, svg); txt(svg, { x: x0 - 6, y: y1 - v * (y1 - y0) + 4, "text-anchor": "end" }, (v * pmax).toFixed(2)); });
    TH.forEach((th, j) => {
      const h1 = r1[j] / pmax * (y1 - y0), h2 = r2[j] / pmax * (y1 - y0), x = x0 + j * bw;
      svgEl("rect", { x: x + 1, y: y1 - h1, width: bw / 2 - 1.5, height: Math.max(0, h1), fill: css("--accent") }, svg);
      svgEl("rect", { x: x + bw / 2 + 0.5, y: y1 - h2, width: bw / 2 - 1.5, height: Math.max(0, h2), fill: css("--hot") }, svg);
    });
    [0, 45, 90, 135].forEach(th => txt(svg, { x: x0 + (th / 180 * NCH + 0.5) * bw, y: y1 + 15, "text-anchor": "middle" }, th + "°"));
    txt(svg, { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle" }, "channel's preferred orientation");
    let lx = x0 + 2;
    [["--accent", "test alone"], ["--hot", "test + mask"]].forEach(([col, lab]) => { svgEl("rect", { x: lx, y: 2, width: 10, height: 8, fill: css(col) }, svg); const t = txt(svg, { x: lx + 14, y: 10, "text-anchor": "start" }, lab); t.style.fontSize = "11px"; lx += 24 + lab.length * 6; });
    const sup = 1 - prefResp(p, p.ct, p.cm, p.om) / prefResp(p, p.ct, 0, 0);
    const parts = [];
    if (p.model === "norm") {
      const past = prefResp(p, 1e-4, p.cm, p.om) >= prefResp(p, 1e4, p.cm, p.om) / 2;
      parts.push(`half-maximum contrast: ${(100 * halfC(p, 0, 0)).toFixed(1)}% alone, ` + (past ? "and the mask alone already drives the cell past half" : `${(100 * halfC(p, p.cm, p.om)).toFixed(1)}% with the mask`));
    }
    parts.push(Math.abs(sup) < 0.005 ? `at ${Math.round(p.ct * 100)}% test contrast the mask leaves the preferred channel's response unchanged`
      : `at ${Math.round(p.ct * 100)}% test contrast the mask ${sup > 0 ? "lowers" : "raises"} the preferred channel's response by ${Math.abs(100 * sup).toFixed(0)}%`);
    parts.push(`summed population response at 100% vs 10% contrast: ${(total(p, 1) / total(p, 0.1)).toFixed(1)}×`);
    $("#dnOut").textContent = parts.join(" · ");
  }
  function init() {
    segInit("dnModel", st.model === "lin" ? 1 : 0, v => { st.model = v ? "lin" : "norm"; render(); });
    [["#dnN", "n", 1], ["#dnC50", "c50", 100], ["#dnCm", "cm", 100], ["#dnOm", "om", 1], ["#dnCt", "ct", 100]].forEach(([id, k, div]) =>
      $(id).addEventListener("input", e => { st[k] = +e.target.value / div; render(); }));
    render();
  }
  return { init, render, _t: { pop, prefResp, halfC, total, st, T } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Receptive field (neuroscience)", "The region where a stimulus changes a neuron's firing, and the pattern of excitatory and inhibitory weights inside it. Hartline 1938; deep learning borrowed the term."],
  ["ON-centre cell, uniform light", "Almost no response: centre excitation and surround inhibition cancel (DoG weights sum to 0). The cell reports local contrast, band-pass."],
  ["Simple cell", "Oriented bar or edge at one position; roughly a linear filter plus threshold (conv + ReLU); fitted by a Gabor."],
  ["Complex cell", "Same orientation preference, tolerant to position and polarity; modelled by the energy of a quadrature pair."],
  ["Energy model", "E = (g_even·I)² + (g_odd·I)². For the preferred grating the outputs are A cos φ and −A sin φ, so E ≈ A² for any phase φ. Needs several cycles under the envelope."],
  ["Gabor parameters", "θ orientation, λ wavelength (f = 1/λ), σ envelope, γ aspect, ψ phase (0 = bar, π/2 = edge). Tuning amplitude ∝ exp(−8π²σ²f² sin²(Δθ/2))."],
  ["Spike-triggered average", "Mean of the noise frames before each spike. For white Gaussian noise and an LN cell, STA = a·k with a = E[z f(z)]/E[f(z)]. Correlated noise gives C·k."],
  ["Why the STA fails for complex cells", "s and −s give the same rate, so the average is 0. Use spike-triggered covariance: its top eigenvectors span the quadrature pair."],
  ["Ventral stream", "Retina → LGN → V1 → V2 → V4 → IT. Fields roughly double per area (0.21, 0.46, 0.84 × eccentricity for V1, V2, V4); IT about 10–25°; IT selective at about 100 ms."],
  ["Divisive normalization", "r_i = d_iⁿ / (σⁿ + Σ_j w_j d_jⁿ). Saturation cⁿ/(c₅₀ⁿ + cⁿ); an orthogonal mask raises c₅₀ to (c₅₀ⁿ + c_mⁿ)^(1/n). AlexNet's LRN and GDN are versions of it."],
  ["Yamins et al. 2014", "A CNN optimized only for categorization explained 48.5% of explainable IT variance (51.7% of V4) through a linear readout tested on new images; performance and predictivity correlated at r = 0.78."],
  ["Brain-Score 2018", "Mean of V4, IT and behavioural predictivity. Below 70% ImageNet top-1 it tracked accuracy (r = 0.92); above 70%, not at all."],
  ["Where the analogy breaks", "Feedback and recurrence, no backprop, no exact weight sharing, fovea and eye movements, spikes; texture bias (shape 22.1% for ResNet-50 vs 95.9% for people) and adversarial examples."]
];

/* ================= quiz ================= */
const QS = [
  { id: "simple", type: "single", diff: 1,
    stem: "<p>What does a V1 <em>simple cell</em> respond to best?</p>",
    options: [
      ["A small spot of light anywhere in the visual field", "Spots drive retinal and LGN cells; in V1 a spot covers too little of the excitatory stripe, or excitatory and inhibitory stripes together."],
      ["A bar or edge of a particular orientation at a particular position", "Correct. Hubel and Wiesel mapped separate excitatory and inhibitory stripes; the cell is a template for an oriented bar or edge."],
      ["An oriented edge anywhere within a large region, light or dark", "That describes a complex cell."],
      ["A specific object, such as a face", "Face-selective cells are found much later in the hierarchy, in IT."]
    ], correct: [1],
    explain: "A simple cell is close to a linear filter followed by a threshold, which is what a convolution plus a ReLU computes at one position." },
  { id: "uniform", type: "single", diff: 1,
    stem: "<p>Uniform light covers the whole receptive field of an ON-centre retinal ganglion cell. What happens?</p>",
    options: [
      ["It fires at its maximum rate.", "Only light restricted to the centre gives a strong response."],
      ["Its response changes very little, because centre excitation and surround inhibition cancel.", "Correct. The cell encodes local contrast, not absolute brightness."],
      ["It is completely silenced.", "Silencing comes from light on the surround alone."],
      ["It responds only if the light is moving.", "Centre–surround cells respond to static spots too."]
    ], correct: [1],
    explain: "The difference-of-Gaussians model has weights that sum to zero for the same reason (M1)." },
  { id: "stream", type: "order", diff: 1,
    stem: "<p>Order the stages of the ventral stream, from the eye inward.</p>",
    items: ["Retina", "LGN (thalamus)", "V1", "V2", "V4", "IT (inferotemporal cortex)"],
    start: [2, 5, 0, 4, 1, 3],
    explain: "Receptive field size, feature complexity and tolerance grow along this order, and each area responds about 10 ms after the one before." },
  { id: "freq", type: "numeric", diff: 1,
    stem: "<p>A Gabor filter has wavelength λ = 8 pixels. What is its preferred spatial frequency in cycles per pixel?</p>",
    answer: 0.125, tol: 0.001, unit: "cycles/px",
    mistakes: { 8: "That is the wavelength. Frequency is its inverse.", 0.785: "That is the angular frequency 2π/8 in radians per pixel." },
    explain: "f = 1/λ = 1/8 = 0.125 cycles per pixel." },
  { id: "stacx", type: "single", diff: 2,
    stem: "<p>You show white noise to a V1 complex cell for an hour and compute the spike-triggered average. It looks like noise, however long you record. Why?</p>",
    options: [
      ["The cell has no receptive field.", "It has one: a pair of oriented subunits. The method cannot see it."],
      ["The cell fires equally for a frame and its negative, so frames of opposite sign cancel in the average.", "Correct. An energy cell's rate depends on squared filter outputs; the STA gain E[z f(z)] is zero for an even f. Spike-triggered covariance finds the subunits."],
      ["White noise contains no oriented structure, so it cannot drive an oriented cell.", "White noise contains every pattern with equal power; the cell does fire, at the frames that happen to match its subunits."],
      ["You need correlated (natural) noise for complex cells.", "Correlated noise biases the estimate; it does not fix the sign symmetry."]
    ], correct: [1],
    explain: "In the widget the complex cell's STA match stays at 0.28 or below at every frame count, while the two STC directions reach a subspace match of 0.96 at 30,000 frames." },
  { id: "energy", type: "single", diff: 2,
    stem: "<p>Why is the energy model \\(E = (g_e \\cdot I)^2 + (g_o \\cdot I)^2\\) insensitive to the phase of a grating at the preferred orientation?</p>",
    options: [
      ["Squaring removes the sign, so any single filter output becomes phase-invariant.", "One squared filter still swings between 0 and its maximum as the grating moves (the widget's even² curve)."],
      ["The two outputs behave like \\(A\\cos\\phi\\) and \\(-A\\sin\\phi\\), and \\(\\cos^2 + \\sin^2 = 1\\).", "Correct. It needs a quadrature pair: same envelope and frequency, a quarter cycle apart, and several cycles under the envelope."],
      ["The envelope averages the grating to zero.", "Then the cell would not respond at all."],
      ["The odd filter cancels the even one.", "Their squared outputs add; nothing cancels."]
    ], correct: [1],
    explain: "See M3. In the widget the ripple is 1.5% at σ = 3, λ = 8, and 91% at σ = 1, where the envelope holds less than one cycle." },
  { id: "gaborcode", type: "code", diff: 2,
    stem: "<p>What does setting <code>psi = np.pi / 2</code> do to this filter?</p><pre>xr =  x * np.cos(theta) + y * np.sin(theta)\nyr = -x * np.sin(theta) + y * np.cos(theta)\ng  = np.exp(-(xr**2 + (gamma * yr)**2) / (2 * sigma**2)) \\\n     * np.cos(2 * np.pi * xr / lam + psi)</pre>",
    options: [
      ["Rotates the filter by 90°", "Rotation is controlled by theta."],
      ["Makes it odd-symmetric (a sine under the envelope), so it prefers edges rather than bars", "Correct. cos(u + π/2) = −sin(u), which is odd about the centre."],
      ["Doubles its preferred frequency", "Frequency is set by lam."],
      ["Makes it isotropic", "Isotropy would need gamma = 1 and no carrier; the phase does not affect it."]
    ], correct: [1],
    explain: "psi = 0 gives the even (bar) filter and psi = π/2 the odd (edge) filter. Together they form a quadrature pair, the input of the energy model." },
  { id: "staspk", type: "numeric", diff: 2,
    stem: "<p>With 400 spikes, each pixel of your spike-triggered average has a noise standard deviation of 0.05. How many spikes do you need to bring it down to 0.025, with the same cell and noise?</p>",
    answer: 1600, tol: 1, unit: "spikes",
    mistakes: { 800: "Halving the standard deviation needs four times the samples, not twice: the noise falls as 1/√N.", 200: "More data lowers the noise, so the count must go up." },
    explain: "The STA is a mean, so its noise standard deviation falls as 1/√N. Halving it needs 4 × 400 = 1,600 spikes. That is why the widget's match climbs quickly from 100 to 1,000 frames and slowly after." },
  { id: "breaks", type: "multi", diff: 2,
    stem: "<p>Which statements describe real differences between the primate visual cortex and a standard CNN? Select all that apply.</p>",
    options: [
      ["Most connections between visual areas are reciprocal, with feedback alongside feedforward paths.", "True (Felleman and Van Essen 1991)."],
      ["Cortex does not reuse identical weights at every position.", "True. Each neuron has its own synapses; weight sharing is an engineering shortcut."],
      ["Cortex processes a uniform-resolution image in one glance.", "False. That describes the CNN; the eye has a fovea and moves between fixations of about 200 to 500 ms."],
      ["ImageNet CNNs rely on texture far more than people do on cue-conflict images.", "True: about 22% shape decisions for a ResNet-50 against about 96% for people."],
      ["V1 neurons have no receptive fields.", "False. The concept comes from them."]
    ], correct: [0, 1, 3],
    explain: "Similar accuracy on some tasks does not imply similar mechanisms." },
  { id: "yamins2", type: "single", diff: 2,
    stem: "<p>Yamins et al. (2014) report that their model's top layer explains 48.5% of the explainable variance of IT sites. How was that number obtained?</p>",
    options: [
      ["The network was trained to reproduce the recorded IT responses.", "No. Its filters were optimized only for object categorization; neural data never touched them."],
      ["A linear map from model features to each site was fitted on some images and tested on held-out images; explained variance was divided by the site's repeatable (noise-ceiling) variance.", "Correct. That is the standard neural-predictivity procedure."],
      ["They correlated the model's class probabilities with the monkeys' choices.", "That is a behavioural comparison, part of later benchmarks such as Brain-Score, not this number."],
      ["They counted how many model units had the same orientation tuning as V1 cells.", "The 48.5% is about IT, and no tuning curves were matched."]
    ], correct: [1],
    explain: "Name the procedure before quoting the number: linear readout, held-out images, noise ceiling. A flexible linear map means predictivity shows shared information, not identical computation." },
  { id: "mpripple", type: "numeric", diff: 3,
    stem: "<p>A model complex cell takes the maximum of 5 half-wave rectified copies of one even simple cell, placed a quarter wavelength apart across its stripes. You slide the preferred grating across it. What is the phase ripple, (max − min) / max, in percent?</p>",
    answer: 29.3, tol: 0.5, unit: "%",
    mistakes: { 0: "That would be the energy model with a long envelope. The max of copies 90° apart dips between them.", 100: "That is a single rectified simple cell, which drops to zero for half the phases.", 70.7: "That is the minimum as a fraction of the peak (cos 45°); the ripple is 1 − 0.707." },
    explain: "The copies see the grating at phases 90° apart, so one of them is always within 45° of its peak: the minimum of the maximum is cos 45° = 0.707 of the peak, a 29.3% ripple. The neuron lab measures 29%." },
  { id: "masknum", type: "numeric", diff: 3,
    stem: "<p>A normalized cell has n = 2 and semi-saturation contrast c<sub>50</sub> = 20%. An orthogonal mask of 50% contrast adds to the normalization pool but not to the cell's drive. At what test contrast does the cell now reach half of its maximum response? Give a percentage.</p>",
    answer: 53.9, tol: 0.5, unit: "%",
    mistakes: { 70: "Contrasts do not add linearly here: with n = 2 the squares add, √(0.2² + 0.5²).", 20: "The mask enters the denominator, so the half-maximum point moves.", 50: "Close, but the cell's own semi-saturation constant still counts: √(0.04 + 0.25)." },
    explain: "r = c²/(c₅₀² + c_m² + c²), which is the same curve with c₅₀' = √(0.2² + 0.5²) = 0.539. The curve shifts right on a log axis: a contrast-gain change. The widget shows 53.9%." },
  { id: "corrnoise", type: "multi", diff: 3,
    stem: "<p>You estimate a simple cell's receptive field by reverse correlation with natural images instead of white noise. Which statements are true? Select all that apply.</p>",
    options: [
      ["For an LN cell, the STA estimates C·k, the field smeared by the image covariance C.", "True (M4)."],
      ["Recording ten times longer removes the bias.", "False. More data estimates C·k more precisely; it never turns it into k. In the widget the smooth-noise STA stalls near a match of 0.86."],
      ["Multiplying the STA by a regularized inverse of C, (C + λI)⁻¹, reduces the bias.", "True. That is ridge regression of the response on the stimulus."],
      ["The correction is free: it is better than the plain STA at every amount of data.", "False. Undoing C amplifies noise along low-variance directions; in the widget the corrected estimate is worse at 1,000 frames and better at 30,000."],
      ["Natural images are a bad idea for any receptive field mapping.", "False. They drive higher areas much better than noise does; you just need a regression that accounts for their correlations."]
    ], correct: [0, 2],
    explain: "This is the bias–variance trade-off of regularized regression, and the reason model-to-brain comparisons with natural images fit regularized linear maps." },
  { id: "bscore", type: "single", diff: 3,
    stem: "<p>In the 2018 Brain-Score paper, what happened to the link between ImageNet accuracy and brain-likeness?</p>",
    options: [
      ["It stayed strong for every model: more accurate models were always more brain-like.", "No. That held only up to a point."],
      ["Below about 70% top-1 the two correlated strongly (r = 0.92); above it the correlation was not significant.", "Correct. Better engineering stopped buying better brain models, which is a hint that the remaining gains come from different cues or mechanisms."],
      ["There was never any correlation; CNNs are unrelated to the brain.", "Too strong in the other direction: below 70% the correlation was 0.92, and task-trained CNNs are among the best predictors of V4 and IT."],
      ["Accuracy and Brain-Score were anti-correlated: the best models were the least brain-like.", "The paper reports no significant correlation above 70%, not a negative one."]
    ], correct: [1],
    explain: "The top of the 2018 leaderboard was DenseNet-169 (0.549), CORnet-S (0.544) and ResNet-101 (0.542), far from a perfect score; CORnet-S, a shallow recurrent network, was near the top." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "inspire", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "An interviewer asks: \"Are CNNs brain-like? How did neuroscience shape them, and where does the analogy break?\" Give a structured answer in about two minutes.",
    model: `<p><b>What carried over.</b></p>
<ul>
<li><b>Local receptive fields.</b> Kuffler (1953) and Hubel and Wiesel (1959, 1962) showed that visual neurons respond to small regions with structured excitatory and inhibitory weights. CNN units see small windows through kernels.</li>
<li><b>Oriented filters plus a threshold.</b> Simple cells act like oriented linear filters followed by a threshold: convolution plus ReLU. Trained first layers learn Gabor-like filters, as do sparse coding and ICA on natural images, so this reflects image statistics.</li>
<li><b>Pooling for tolerance.</b> Complex cells keep the orientation and drop the exact position and phase; pooling plays that role, though the classic model is a sum of squares, not a max.</li>
<li><b>Hierarchy and normalization.</b> V1 → V2 → V4 → IT with growing fields and tolerance, as with depth; divisive normalization appears as AlexNet's LRN and GDN.</li>
</ul>
<p><b>Measured similarity.</b> Task-trained CNNs are among the best predictors of V4 and IT responses: Yamins et al. (2014) explained about half the explainable IT variance with a linear readout tested on new images, and performance and predictivity correlated. Brain-Score (2018) found this link disappears above about 70% ImageNet top-1.</p>
<p><b>Where it breaks.</b> Feedback and recurrence (most connections are reciprocal; hard images take about 30 ms longer in IT), no backpropagation and no exact weight sharing, a fovea and eye movements, spikes. Behaviour differs too: texture bias (22% shape decisions for a ResNet-50 against 96% for people) and adversarial examples.</p>
<p><b>Takeaway.</b> Biology supplied the priors and still supplies testable hypotheses (V1 front ends improved adversarial robustness in VOneNet); engineering choices are justified by data and compute, not anatomy.</p>`,
    must: ["Local receptive fields; simple cells ↔ conv + ReLU; complex cells ↔ pooling", "Hierarchy ↔ depth", "At least two concrete points where the analogy breaks", "A measured result (neural predictivity) rather than a slogan"],
    nice: ["Gabor-like first layers explained by image statistics", "Divisive normalization and LRN", "Brain-Score decoupling above about 70% top-1"],
    senior: ["Explains how predictivity is measured and its caveats", "Avoids overclaiming in both directions; names a biology-inspired idea that measurably helps (VOneNet, recurrence)"],
    flags: ["Claims CNNs work like the brain", "Claims CNNs have nothing to do with the brain", "Claims the brain uses backprop", "Cannot name a difference"],
    follow: ["Is weight sharing biologically plausible? What does the brain do instead?", "What experiment would show that a CNN and a person use different cues?", "Would adding recurrence help a production detector, and how would you test it?"] },
  { id: "energy-proof", code: "M", label: "Derivation", diff: 3,
    prompt: "Show that the energy model of a complex cell responds to a grating independently of its phase. Which properties of the two filters does the proof need, and when does it fail?",
    model: `<p>Let \\(g_e = w(\\mathbf{x})\\cos(2\\pi f x')\\) and \\(g_o = w(\\mathbf{x})\\sin(2\\pi f x')\\): same envelope \\(w\\), frequency and orientation, a quarter cycle apart (a quadrature pair). The response is \\(E = \\langle g_e, I\\rangle^2 + \\langle g_o, I\\rangle^2\\).</p>
<p>For the grating</p>\\[ I = \\cos(2\\pi f x' + \\phi) \\]\\[ = \\cos(2\\pi f x')\\cos\\phi - \\sin(2\\pi f x')\\sin\\phi \\]<p>the outputs are</p>\\[ \\langle g_e, I\\rangle = \\cos\\phi\\!\\int\\! w\\cos^2 - \\sin\\phi\\!\\int\\! w\\cos\\sin \\]\\[ \\langle g_o, I\\rangle = \\cos\\phi\\!\\int\\! w\\sin\\cos - \\sin\\phi\\!\\int\\! w\\sin^2 \\]
<p>With \\(\\cos^2 = (1+\\cos 2u)/2\\), \\(\\sin^2 = (1-\\cos 2u)/2\\) and \\(\\sin\\cos = \\sin(2u)/2\\): when the envelope spans several cycles, the terms at \\(2f\\) integrate to almost zero, so \\(\\int w\\cos^2 \\approx \\int w\\sin^2 \\approx A = \\tfrac12\\int w\\) and the cross term \\(\\approx 0\\). Then \\(\\langle g_e, I\\rangle \\approx A\\cos\\phi\\), \\(\\langle g_o, I\\rangle \\approx -A\\sin\\phi\\), and \\(E \\approx A^2\\).</p>
<p><b>Needs:</b> matched envelopes and frequency, a 90° offset, several cycles under the envelope, no response to uniform light. <b>Fails</b> when the envelope is short (in the lesson's widget, ripple 1.5% at σ = 3 px, 29% at σ = 2, 91% at σ = 1 for λ = 8), when the even filter has a DC response, or for gratings away from the preferred frequency or orientation, where the amplitudes differ. Equivalently, E is the squared magnitude of a complex Gabor's output, which discards phase.</p>`,
    must: ["Sets up a quadrature pair (same envelope, 90° offset)", "Expands the grating and gets A cos φ and −A sin φ", "Concludes E ≈ A² independent of φ"],
    nice: ["Justifies dropping the 2f terms (several cycles under the envelope)", "Mentions the DC response of the even filter"],
    senior: ["States when it fails, with a sense of how fast (short envelopes)", "Relates it to the magnitude of a complex filter or to CNN pooling"],
    flags: ["Claims squaring a single filter is enough", "Ignores the envelope without saying it is an approximation"],
    follow: ["What is the analytic signal, and how does it relate to this pair?", "How would you build a phase-invariant feature in a CNN layer?", "Why might phase invariance be undesirable for some tasks, such as precise edge localization?"] },
  { id: "maxpool", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Is a max-pooling layer \"a complex cell\"? Compare the two carefully, with a number if you can.",
    model: `<p><b>Similar in purpose:</b> both combine simpler, position-specific detectors with the same feature preference and keep the feature while discarding its exact position. Both enlarge the receptive field and increase tolerance.</p>
<p><b>Different in mechanism:</b></p>
<ul>
<li><b>Operation.</b> The energy model sums the <em>squares</em> of a quadrature pair at one location, which gives phase invariance. Max pooling takes the maximum of rectified copies of one filter over a window. Five copies a quarter wavelength apart leave a 29% ripple (1 − cos 45°) as a grating slides across: tolerance, not invariance. HMAX (Riesenhuber and Poggio 1999) proposed a MAX operation as a model of how cortex builds tolerance.</li>
<li><b>Subsampling.</b> CNN pooling usually has a stride, which subsamples the map and breaks exact shift equivariance (lesson 2.2). Complex cells do not subsample a grid.</li>
<li><b>Learned or fixed.</b> Pooling is fixed; what it pools is set by the filters below. Many modern networks replace it with strided convolutions, which learn their own pooling.</li>
</ul>
<p>So: same role, different computation. It is a fair analogy to explain pooling, not an equivalence.</p>`,
    must: ["Shared role: tolerance to position while keeping the feature", "Energy model is a sum of squares of a quadrature pair; max pooling is a max over space", "Mentions the stride / subsampling difference"],
    nice: ["HMAX and the MAX proposal", "Strided convolutions replacing pooling"],
    senior: ["Quantifies the difference (residual ripple of a max over shifted copies)", "Distinguishes phase invariance from shift tolerance, and links striding to aliasing"],
    flags: ["Says they are the same thing", "Cannot describe what a complex cell does"],
    follow: ["Why did max pooling beat average pooling in early CNNs?", "What does a strided convolution learn that max pooling cannot?", "How would you build an energy-model layer in PyTorch?"] },
  { id: "yaminspaper", code: "P", label: "Paper discussion", diff: 3,
    prompt: "Discuss Yamins et al. (2014), \"Performance-optimized hierarchical models predict neural responses in higher visual cortex\". What did they do, what does the result mean, and what would you criticize?",
    model: `<p><b>What they did.</b> Recorded multi-unit sites in monkey V4 (128) and IT (168) while the animals viewed 5,760 images of rendered 3D objects in eight categories, at varied position, size and pose, on randomly chosen natural backgrounds. Built hierarchical convolutional models and optimized them only for object categorization. For each neural site, fitted a linear map from model features to responses on some images and tested it on held-out images.</p>
<p><b>Results.</b> The top layer explained 48.5% of the explainable IT variance, and an intermediate layer 51.7% of V4, far above earlier models. Across many models, categorization performance correlated with IT predictivity (r = 0.78). The penultimate layer matched V4 better than the top or bottom layers, and each layer up predicted IT better: the model's hierarchy lined up with the brain's.</p>
<p><b>What it means.</b> Optimizing for a behaviourally relevant task, without neural data, produced representations that linearly span much of what V4 and IT encode. It made task-trained CNNs the default model of the ventral stream and started the "goal-driven modelling" approach.</p>
<p><b>Criticism.</b> (1) A linear readout with many features is flexible, so predictivity shows shared information, not identical computation. (2) About half the explainable variance is still unexplained. (3) The images were rendered objects on unrelated backgrounds; rankings can change on natural photographs. (4) The later Brain-Score result showed that more accuracy stopped buying predictivity above about 70% top-1. (5) It says nothing about learning rules; later self-supervised models matched supervised ones (Zhuang et al. 2021).</p>`,
    must: ["Describes the linear readout tested on held-out images", "Gives the main result (about half the explainable IT variance; performance correlates with predictivity)", "At least two criticisms"],
    nice: ["Layer-to-area correspondence (middle layers ↔ V4, top ↔ IT)", "Noise ceiling and what 'explainable variance' means"],
    senior: ["Connects to Brain-Score's decoupling and to self-supervised models", "Distinguishes shared information from shared mechanism"],
    flags: ["Says the network was trained on neural data", "Concludes the brain is a CNN"],
    follow: ["How would you design a test that separates two models with equal predictivity?", "Why might a self-supervised model predict IT as well as a supervised one?", "What does RSA measure that a linear readout does not?"] },
  { id: "textile", code: "S", label: "System design", diff: 3,
    prompt: "A textile factory wants to flag fabric defects. You have thousands of images of good fabric and about 40 images of defects of several kinds. Compare a classical Gabor-energy approach with a deep-learning approach, and propose what you would build.",
    model: `<p><b>Gabor energy + anomaly scoring.</b> Fabric is a periodic texture, which Gabor filters describe well. Apply quadrature pairs at 4–8 orientations × 3 wavelengths, compute local energy maps (phase-invariant, so the weave position does not matter), model their statistics on good fabric (mean and covariance per filter, or per location), and flag pixels whose energies are unlikely. Pros: no defect labels needed, fast, interpretable ("unusual energy at 90° and 6 px"), runs on cheap hardware. Cons: tuning per fabric type, weak on subtle colour defects and complex patterns, false alarms near seams and lighting changes.</p>
<p><b>Deep learning.</b> With 40 defects, supervised training alone is risky. Better: anomaly detection on features from an ImageNet-pretrained CNN (memory banks of good-patch features, PatchCore or PaDiM style), fitted only on good fabric; use the 40 defects for validation and thresholds. Pros: robust features, handles varied patterns and colour, strong on industrial anomaly benchmarks. Cons: needs a GPU or careful optimization, less interpretable, still fitted per fabric.</p>
<p><b>Proposal.</b> The pretrained-feature anomaly detector as the main model; the Gabor-energy baseline for comparison and for explanations to operators; every flagged patch logged for labelling. Once a few hundred defects are labelled, add a supervised classifier for defect type. Evaluate per defect type with recall at a fixed false-alarm rate per metre of fabric, tied to the cost of a missed defect against a stopped line. Control lighting and camera setup, since texture statistics depend on them, and normalize local contrast (a divisive step) so slow lighting changes do not trigger alarms.</p>`,
    must: ["Recognizes the few-defect problem and proposes anomaly detection / one-class modelling", "Explains how a Gabor bank models texture, and why energy (phase invariance) helps", "Weighs interpretability and cost against robustness"],
    nice: ["Pretrained-feature anomaly methods (PatchCore, PaDiM)", "Uses the 40 defects for validation and thresholds", "Lighting control and contrast normalization"],
    senior: ["Metric tied to cost (recall at fixed false alarms per metre)", "Plan to grow labels and add a supervised stage later"],
    flags: ["Trains a supervised CNN on 40 images without discussing the risk", "Ignores false alarms"],
    follow: ["Fabric type changes weekly. How does your system adapt?", "How do you choose the anomaly threshold?", "Operators distrust the model. What do you show them?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l03",
  setup() {
    RC.init(); Neuron.init(); DN.init();
    Course.onTheme(() => { RC.render(); Neuron.render(); DN.render(); });
    Course.onCleanup(() => { RC.cancel(); Neuron.cancel(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
