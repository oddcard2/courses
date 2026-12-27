/* Lesson 0.1 · Images as tensors */
(function () {
"use strict";
const { $, $$, css, fmt, segInit } = Course.util;
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span><span class="v">${r[1]}</span><span class="s">${r[2]}</span></div>`).join("");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* seeded random numbers: uniform and Gaussian */
function rngU(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(u) { let s = null; return () => { if (s !== null) { const v = s; s = null; return v; } let x = 0; while (x === 0) x = u(); const y = u(), r = Math.sqrt(-2 * Math.log(x)); s = r * Math.sin(2 * Math.PI * y); return r * Math.cos(2 * Math.PI * y); }; }

/* ================= colour helpers (values 0–255 unless noted) ================= */
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}
function hsv2rgb(h, s, v) {
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
const ycc = (r, g, b) => [0.299 * r + 0.587 * g + 0.114 * b, 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, 128 + 0.5 * r - 0.418688 * g - 0.081312 * b];
const ycc2rgb = (y, cb, cr) => [y + 1.402 * (cr - 128), y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128), y + 1.772 * (cb - 128)];
/* sRGB transfer function (IEC 61966-2-1): stored 0–255 → linear 0–1, and back */
const dec = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const enc = (L) => { L = clamp(L, 0, 1); return 255 * (L <= 0.0031308 ? 12.92 * L : 1.055 * Math.pow(L, 1 / 2.4) - 0.055); };
const DEC = new Float64Array(256); for (let i = 0; i < 256; i++) DEC[i] = dec(i);
function rgb2lab(r, g, b) {
  const R = dec(r), G = dec(g), B = dec(b);
  const X = 0.4124 * R + 0.3576 * G + 0.1805 * B, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = 0.0193 * R + 0.1192 * G + 0.9505 * B;
  const f = (t) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

/* Paint an interleaved RGB array (values 0–255) into a canvas. The pictures in this lesson's
   widgets are data, not decoration: their RGB values are fixed so that the numbers in the
   "What to notice" notes are the same in light and dark mode. Frames and backgrounds come from
   the theme through cv.css. */
function paintRGB(cv, w, h, a) {
  cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h), d = im.data;
  for (let i = 0; i < w * h; i++) { d[4 * i] = a[3 * i]; d[4 * i + 1] = a[3 * i + 1]; d[4 * i + 2] = a[3 * i + 2]; d[4 * i + 3] = 255; }
  g.putImageData(im, 0, 0);
}
function paintGray(cv, w, h, a) {
  const rgb = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++) rgb[3 * i] = rgb[3 * i + 1] = rgb[3 * i + 2] = a[i];
  paintRGB(cv, w, h, rgb);
}

/* ================= channel lab (kept; L*a*b* and luminance views added) ================= */
const Lab = (function () {
  let W = 320, H = 220, px = null;
  let src, dst;
  const PATCHES = [[115,82,68],[194,150,130],[98,122,157],[87,108,67],[133,128,177],[103,189,170],
    [214,126,44],[80,91,166],[193,90,99],[94,60,108],[157,188,64],[224,163,46],
    [56,61,150],[70,148,73],[175,54,60],[231,199,31],[187,86,149],[8,133,161],
    [243,243,242],[200,200,200],[160,160,160],[122,122,121],[85,85,85],[52,52,52]];
  const ZOOM = { x: 0, y: 88, w: 80, h: 55 };
  function testImage() {
    const d = new Uint8ClampedArray(4 * 320 * 220);
    const put = (x, y, c) => { const i = 4 * (y * 320 + x); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    for (let y = 0; y < 220; y++) for (let x = 0; x < 320; x++) put(x, y, [238, 238, 238]);
    for (let y = 0; y < 58; y++) for (let x = 0; x < 320; x++) put(x, y, hsv2rgb(x / 320 * 360, 1 - y / 58 * 0.85, 1));
    for (let y = 60; y < 84; y++) for (let x = 0; x < 320; x++) { const v = Math.round(Math.floor(x / 20) * 255 / 15); put(x, y, [v, v, v]); }
    PATCHES.forEach((c, i) => {
      const col = i % 6, row = Math.floor(i / 6), x0 = 5 + col * 32, y0 = 91 + row * 32;   // odd offsets: 4:2:0 blocks straddle the patch edges
      for (let y = y0; y < y0 + 30 && y < 220; y++) for (let x = x0; x < x0 + 30; x++) put(x, y, c);
    });
    for (let y = 88; y < 220; y++) for (let x = 200; x < 320; x++) {
      const t = (y - 88) / 132;
      let c = [40 + 140 * t, 90 + 120 * t, 170 + 70 * t];
      const dx = x - 280, dy = y - 120, r = Math.sqrt(dx * dx + dy * dy);
      if (r < 18) c = [255, 236, 170]; else if (r < 34) { const k = (r - 18) / 16; c = c.map((v, j) => v * k + [255, 236, 170][j] * (1 - k)); }
      put(x, y, c);
    }
    return d;
  }
  function drawTest() {
    W = 320; H = 220; src.width = dst.width = W; src.height = dst.height = H;
    px = testImage();
    const g = src.getContext("2d"), img = g.createImageData(W, H); img.data.set(px); g.putImageData(img, 0, 0);
  }
  const q = (v, bits) => { const L = (1 << bits) - 1; return Math.round(v / 255 * L) / L * 255; };
  function sample(x, y, bits) { const i = 4 * (y * W + x); return [q(px[i], bits), q(px[i + 1], bits), q(px[i + 2], bits)]; }
  /* value shown for one pixel in one per-pixel view */
  function view1(view, r, gg, b) {
    switch (view) {
      case "rgb": return [r, gg, b];
      case "r": return [r, r, r];
      case "g": return [gg, gg, gg];
      case "b": return [b, b, b];
      case "luma": { const v = 0.299 * r + 0.587 * gg + 0.114 * b; return [v, v, v]; }
      case "mean": { const v = (r + gg + b) / 3; return [v, v, v]; }
      case "lum709": { const v = enc(0.2126 * dec(r) + 0.7152 * dec(gg) + 0.0722 * dec(b)); return [v, v, v]; }
      case "linear": return [dec(r) * 255, dec(gg) * 255, dec(b) * 255];
      case "h": { const v = rgb2hsv(r, gg, b)[0] / 360 * 255; return [v, v, v]; }
      case "s": { const v = rgb2hsv(r, gg, b)[1] * 255; return [v, v, v]; }
      case "v": { const v = rgb2hsv(r, gg, b)[2] * 255; return [v, v, v]; }
      case "y": { const v = ycc(r, gg, b)[0]; return [v, v, v]; }
      case "cb": { const v = ycc(r, gg, b)[1]; return [v, v, v]; }
      case "cr": { const v = ycc(r, gg, b)[2]; return [v, v, v]; }
      case "labL": { const v = rgb2lab(r, gg, b)[0] / 100 * 255; return [v, v, v]; }
      case "laba": { const v = 128 + rgb2lab(r, gg, b)[1]; return [v, v, v]; }
      case "labb": { const v = 128 + rgb2lab(r, gg, b)[2]; return [v, v, v]; }
      default: return [r, gg, b];
    }
  }
  function render() {
    if (!px) return;
    const view = $("#labView").value, bits = +$("#labBits").value;
    $("#labBitsOut").textContent = bits;
    const g = dst.getContext("2d"), out = g.createImageData(W, H), o = out.data;
    const zoomed = view === "chroma420" || view === "bayer";
    let cbcr = null;
    if (view === "chroma420") {
      cbcr = new Float32Array(W * H * 2);
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        let sb = 0, sr = 0, n = 0;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          if (y + dy >= H || x + dx >= W) continue;
          const [r, gg, b] = sample(x + dx, y + dy, bits); const c = ycc(r, gg, b); sb += c[1]; sr += c[2]; n++;
        }
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          if (y + dy >= H || x + dx >= W) continue;
          const k = 2 * ((y + dy) * W + x + dx); cbcr[k] = sb / n; cbcr[k + 1] = sr / n;
        }
      }
    }
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      let x = X, y = Y;
      if (zoomed) { x = ZOOM.x + Math.floor(X / W * ZOOM.w); y = ZOOM.y + Math.floor(Y / H * ZOOM.h); }
      const [r, gg, b] = sample(x, y, bits);
      let c;
      if (view === "chroma420") { const k = 2 * (y * W + x); c = ycc2rgb(ycc(r, gg, b)[0], cbcr[k], cbcr[k + 1]); }
      else if (view === "bayer") { const ev = y % 2 === 0, ex = x % 2 === 0; c = ev && ex ? [r, 0, 0] : !ev && !ex ? [0, 0, b] : [0, gg, 0]; }
      else c = view1(view, r, gg, b);
      const i = 4 * (Y * W + X); o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; o[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    const notes = {
      rgb: "RGB as stored", r: "R channel as a grayscale image", g: "G channel as a grayscale image", b: "B channel as a grayscale image",
      luma: "Luma: 0.299 R′ + 0.587 G′ + 0.114 B′ on the stored (gamma-encoded) values",
      mean: "Plain average (R + G + B) / 3: blue looks too bright, yellow too dark",
      lum709: "Relative luminance: decode to linear light, 0.2126 R + 0.7152 G + 0.0722 B, re-encode for display",
      linear: "Linear light: sRGB decoded and shown without re-encoding, so midtones look dark",
      h: "Hue as gray (0° black → 360° white): reds jump between black and white because hue wraps around",
      s: "Saturation", v: "Value = max(R, G, B)", y: "Y (luma)", cb: "Cb: blue minus luma, 128 = no colour", cr: "Cr: red minus luma, 128 = no colour",
      labL: "CIE L*: lightness from 0 (black) to 100 (white), computed from linear light through a cube root",
      laba: "CIE a*: green (dark) to red (bright), 128 = neutral", labb: "CIE b*: blue (dark) to yellow (bright), 128 = neutral",
      chroma420: "Zoomed ×4: full-resolution luma, chroma averaged over 2×2 blocks (JPEG and video 4:2:0)",
      bayer: "Zoomed ×4: each raw pixel keeps only one colour (RGGB); demosaicking interpolates the rest"
    };
    $("#labInfo").textContent = notes[view] + (bits < 8 ? ` · quantized to ${bits} bits (${1 << bits} levels)` : "");
  }
  function inspect(e, canvas) {
    if (!px) return;
    const r = canvas.getBoundingClientRect();
    let x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const view = $("#labView").value;
    if (canvas === dst && (view === "chroma420" || view === "bayer")) { x = ZOOM.x + Math.floor(x / W * ZOOM.w); y = ZOOM.y + Math.floor(y / H * ZOOM.h); }
    const bits = +$("#labBits").value;
    const [R, G, B] = sample(x, y, bits);
    const n01 = [R, G, B].map(v => (v / 255).toFixed(3));
    const nn = [R, G, B].map((v, i) => ((v / 255 - MEAN[i]) / STD[i]).toFixed(2));
    const [h, s, v] = rgb2hsv(R, G, B), [Y, Cb, Cr] = ycc(R, G, B), [L, A, Bb] = rgb2lab(R, G, B);
    $("#labPix").innerHTML = `(x, y) = (${x}, ${y}) · <b>RGB (${R.toFixed(0)}, ${G.toFixed(0)}, ${B.toFixed(0)})</b> · [0, 1] (${n01.join(", ")}) · ImageNet-normalized (${nn.join(", ")}) · HSV (${h.toFixed(0)}°, ${s.toFixed(2)}, ${v.toFixed(2)}) · YCbCr (${Y.toFixed(1)}, ${Cb.toFixed(1)}, ${Cr.toFixed(1)}) · L*a*b* (${L.toFixed(1)}, ${A.toFixed(1)}, ${Bb.toFixed(1)})`;
  }
  function init() {
    src = $("#labSrc"); dst = $("#labDst");
    $("#labView").addEventListener("change", render);
    $("#labBits").addEventListener("input", render);
    [src, dst].forEach(c => c.addEventListener("pointermove", e => inspect(e, c)));
    $("#labReset").addEventListener("click", () => { drawTest(); render(); });
    $("#labUpload").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f), im = new Image();
      im.onload = () => {
        const s = Math.min(1, 360 / im.width, 280 / im.height);
        W = Math.max(8, Math.round(im.width * s)); H = Math.max(8, Math.round(im.height * s));
        src.width = dst.width = W; src.height = dst.height = H;
        const g = src.getContext("2d"); g.drawImage(im, 0, 0, W, H); URL.revokeObjectURL(url);
        px = g.getImageData(0, 0, W, H).data.slice();
        ZOOM.x = Math.floor(W / 2 - 40); ZOOM.y = Math.floor(H / 2 - 27); ZOOM.w = Math.min(80, W); ZOOM.h = Math.min(55, H);
        render();
      };
      im.onerror = () => { $("#labInfo").textContent = "That file could not be read as an image. Try a JPEG or PNG."; };
      im.src = url;
    });
    drawTest(); render();
  }
  return { init, PATCHES, view1 };
})();

/* ================= Bayer mosaic and demosaicking ================= */
const Bayer = (function () {
  const S = 96;
  const st = { scene: 0, period: 2, olpf: false, err: false };
  /* scene as interleaved RGB, values 0–1 */
  function scene(kind, period) {
    const a = new Float32Array(3 * S * S);
    const set = (x, y, r, g, b) => { const i = 3 * (y * S + x); a[i] = r; a[i + 1] = g; a[i + 2] = b; };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v;
      if (kind === 0) { v = 0.5 + 0.5 * Math.cos(2 * Math.PI * x / period); set(x, y, v, v, v); }
      else if (kind === 1) { const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5; v = 0.5 + 0.5 * Math.cos(Math.PI * (dx * dx + dy * dy) / S); set(x, y, v, v, v); }
      else if (kind === 2) {
        v = 1;
        if (x === 10 || x === 20 || x === 21 || (x >= 30 && x <= 32)) v = 0;          // vertical lines 1, 2 and 3 px wide
        if (y === 48 || y === 58 || y === 59) v = 0;                                     // horizontal lines 1 and 2 px wide
        const dx = x - 72, dy = y - 24; if (dx * dx + dy * dy <= 144) v = 0;            // disc
        if (y >= 70 && y < 90 && x >= 50 && x < 90 && ((x >> 1) + (y >> 1)) % 2 === 0) v = 0; // checker of 2-px squares
        set(x, y, v, v, v);
      } else {
        set(x, y, 1, 1, 1);
        if (x >= 8 && x < 40 && y >= 8 && y < 40) set(x, y, 0.85, 0.1, 0.1);
        if (x >= 56 && x < 88 && y >= 8 && y < 40) set(x, y, 0.1, 0.25, 0.85);
        if (x >= 8 && x < 88 && y >= 52 && y < 60) set(x, y, 0.1, 0.6, 0.15);
        if (y >= 66 && y < 90 && x >= 8 && x < 88 && x % 6 < 2) set(x, y, 0.85, 0.1, 0.1);
      }
    }
    return a;
  }
  const r101 = (i) => i < 0 ? -i : i >= S ? 2 * S - 2 - i : i;   // mirror without repeating the edge: keeps the CFA phase
  /* optical low-pass filter: each point split into four spots one pixel apart (a 2×2 average) */
  function olpf(a) {
    const o = new Float32Array(a.length);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) s += a[3 * (r101(y + dy) * S + r101(x + dx)) + c];
      o[3 * (y * S + x) + c] = s / 4;
    }
    return o;
  }
  const cfa = (x, y) => (y % 2 === 0) ? (x % 2 === 0 ? 0 : 1) : (x % 2 === 0 ? 1 : 2);   // RGGB
  function mosaic(a) { const m = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) m[y * S + x] = a[3 * (y * S + x) + cfa(x, y)]; return m; }
  /* bilinear demosaicking = normalized convolution of each colour's samples with [1 2 1]ᵀ[1 2 1] */
  const K = [1, 2, 1, 2, 4, 2, 1, 2, 1];
  function demosaic(m) {
    const o = new Float32Array(3 * S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const own = cfa(x, y);
      for (let c = 0; c < 3; c++) {
        if (c === own) { o[3 * (y * S + x) + c] = m[y * S + x]; continue; }
        let s = 0, w = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const yy = r101(y + j), xx = r101(x + i);
          if (cfa(xx, yy) !== c) continue;
          const k = K[(j + 1) * 3 + i + 1]; s += k * m[yy * S + xx]; w += k;
        }
        o[3 * (y * S + x) + c] = s / w;
      }
    }
    return o;
  }
  /* metrics against the sharp scene, ignoring a 2-pixel border */
  function metrics(out, ref) {
    let se = 0, n = 0, fc = 0, vis = 0, fcMax = 0;
    for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) {
      const i = 3 * (y * S + x);
      for (let c = 0; c < 3; c++) { const d = 255 * (out[i + c] - ref[i + c]); se += d * d; }
      const a = ycc(255 * out[i], 255 * out[i + 1], 255 * out[i + 2]), b = ycc(255 * ref[i], 255 * ref[i + 1], 255 * ref[i + 2]);
      const e = Math.hypot(a[1] - b[1], a[2] - b[2]);
      fc += e; if (e > 10) vis++; if (e > fcMax) fcMax = e; n++;
    }
    const mse = se / (3 * n);
    return { psnr: mse > 0 ? 10 * Math.log10(255 * 255 / mse) : Infinity, fc: fc / n, fcMax, vis: vis / n };
  }
  function compute(kind, period, useOlpf) {
    const sc = scene(kind, period), lens = useOlpf ? olpf(sc) : sc;
    const m = mosaic(lens), out = demosaic(m);
    return { sc, m, out, met: metrics(out, sc) };
  }
  function render() {
    $("#itBayPc").style.display = st.scene === 0 ? "" : "none";
    $("#itBayPo").textContent = st.period;
    const r = compute(st.scene, st.period, st.olpf);
    const to255 = (a) => a.map(v => clamp(255 * v, 0, 255));
    paintRGB($("#itBayScene"), S, S, to255(r.sc));
    const raw = new Float32Array(3 * S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) raw[3 * (y * S + x) + cfa(x, y)] = 255 * r.m[y * S + x];
    paintRGB($("#itBayRaw"), S, S, raw);
    if (st.err) {
      const e = new Float32Array(3 * S * S); for (let i = 0; i < e.length; i++) e[i] = clamp(4 * 255 * Math.abs(r.out[i] - r.sc[i]), 0, 255);
      paintRGB($("#itBayOut"), S, S, e);
    } else paintRGB($("#itBayOut"), S, S, to255(r.out));
    $("#itBayOutCap").textContent = st.err ? "Error ×4: |demosaicked − scene| per channel" : "After bilinear demosaicking";
    const m = r.met;
    $("#itBayRes").innerHTML = resHTML([
      ["PSNR against the scene", isFinite(m.psnr) ? m.psnr.toFixed(1) + " dB" : "∞", "higher is better; 2-px border excluded"],
      ["Mean false colour", m.fc.toFixed(1), "chroma error √(ΔCb² + ΔCr²), 0–255 units"],
      ["Worst pixel", m.fcMax.toFixed(0), "largest chroma error"],
      ["Visibly coloured pixels", (100 * m.vis).toFixed(1) + "%", "chroma error above 10"]
    ]);
  }
  function init() {
    segInit("itBayS", 0, v => { st.scene = v; render(); });
    $("#itBayP").addEventListener("input", e => { st.period = +e.target.value; render(); });
    $("#itBayOl").addEventListener("change", e => { st.olpf = e.target.checked; render(); });
    $("#itBayE").addEventListener("change", e => { st.err = e.target.checked; render(); });
    render();
  }
  return { init, compute };
})();

/* ================= resize and gamma bench ================= */
const Rs = (function () {
  const S = 96;
  const st = { pat: 1, s: 4, meth: 1, lin: false, ph: 0 };
  const METHODS = ["Nearest", "Bilinear, no antialias", "Area (box)", "Bilinear, antialiased"];
  /* input pattern, values 0–255 (stored sRGB), shifted right by ph pixels */
  function pattern(kind, ph) {
    const a = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const X = x - ph;
      let v;
      if (kind === 0) v = ((X + y) % 2 + 2) % 2 ? 0 : 255;                              // 1-px checkerboard
      else if (kind === 1) v = (((X - 12) % 24) + 24) % 24 === 0 ? 255 : 0;            // 1-px white lines every 24 px
      else { const dx = X - S / 2 + 0.5, dy = y - S / 2 + 0.5; v = 127.5 + 127.5 * Math.cos(Math.PI * (dx * dx + dy * dy) / S); } // zone plate
      a[y * S + x] = v;
    }
    return a;
  }
  /* weights of output sample i over input indices (integer factor s, half-pixel centres) */
  function taps(i, s, meth, n) {
    const t = [];
    if (meth === 0) t.push([Math.floor(i * s), 1]);
    else if (meth === 1) { const src = (i + 0.5) * s - 0.5, i0 = Math.floor(src), f = src - i0; t.push([i0, 1 - f], [i0 + 1, f]); }
    else if (meth === 2) for (let j = 0; j < s; j++) t.push([i * s + j, 1 / s]);
    else {
      const c = (i + 0.5) * s; let sum = 0; const tmp = [];
      for (let j = Math.floor(c - s - 1); j <= Math.ceil(c + s + 1); j++) { const w = Math.max(0, 1 - Math.abs(j + 0.5 - c) / s); if (w > 0) { tmp.push([j, w]); sum += w; } }
      tmp.forEach(p => t.push([p[0], p[1] / sum]));
    }
    return t.map(p => [clamp(p[0], 0, n - 1), p[1]]);
  }
  function resize(a, s, meth, lin) {
    const n = S / s, inp = lin ? a.map(v => dec(v)) : a.map(v => v / 255);
    const tmp = new Float32Array(n * S), out = new Float32Array(n * n);
    const T = []; for (let i = 0; i < n; i++) T.push(taps(i, s, meth, S));
    for (let y = 0; y < S; y++) for (let i = 0; i < n; i++) { let v = 0; for (const [j, w] of T[i]) v += w * inp[y * S + j]; tmp[y * n + i] = v; }
    for (let i = 0; i < n; i++) for (let x = 0; x < n; x++) { let v = 0; for (const [j, w] of T[i]) v += w * tmp[j * n + x]; out[i * n + x] = v; }
    return out.map(v => lin ? enc(v) : clamp(255 * v, 0, 255));
  }
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  const lightOf = (a) => a.reduce((s, v) => s + dec(clamp(v, 0, 255)), 0) / a.length;
  function analyse(pat, s, meth, lin, ph) {
    const inp = pattern(pat, ph), out = resize(inp, s, meth, lin);
    const ref = resize(inp, s, 3, true);                         // antialiased, in linear light
    let se = 0; for (let i = 0; i < out.length; i++) { const d = out[i] - ref[i]; se += d * d; }
    const peaks = [];
    for (let p = 0; p < s; p++) { const o = resize(pattern(1, p), s, meth, lin); peaks.push(Math.round(Math.max(...o))); }
    return { inp, out, outMean: mean(out), wantMean: enc(lightOf(inp)), light: lightOf(out) / lightOf(inp), rmse: Math.sqrt(se / out.length), peaks };
  }
  function render() {
    $("#itRsPo").textContent = st.ph;
    const r = analyse(st.pat, st.s, st.meth, st.lin, st.ph), n = S / st.s;
    paintGray($("#itRsIn"), S, S, r.inp);
    paintGray($("#itRsOut"), n, n, r.out);
    $("#itRsCap").textContent = `${METHODS[st.meth]} · ×1/${st.s} → ${n}×${n} · filtered in ${st.lin ? "linear light" : "stored sRGB values"}`;
    $("#itRsRes").innerHTML = resHTML([
      ["Output mean", r.outMean.toFixed(0), `a flat patch with the input's light: ${r.wantMean.toFixed(0)}`],
      ["Light kept", (100 * r.light).toFixed(0) + "%", "mean linear light, output ÷ input"],
      ["Difference from reference", r.rmse.toFixed(1), "RMS, 0–255; reference = antialiased in linear light"],
      ["Line peak at each shift", r.peaks.join(" · "), `lines pattern, input shifted 0 to ${st.s - 1} px`]
    ]);
  }
  function init() {
    segInit("itRsPat", st.pat, v => { st.pat = v; render(); });
    segInit("itRsS", st.s, v => { st.s = v; if (st.ph >= v) st.ph = 0; $("#itRsPh").max = v - 1; $("#itRsPh").value = st.ph; render(); });
    segInit("itRsM", st.meth, v => { st.meth = v; render(); });
    segInit("itRsL", 0, v => { st.lin = v === 1; render(); });
    $("#itRsPh").max = st.s - 1; $("#itRsPh").value = 0;
    $("#itRsPh").addEventListener("input", e => { st.ph = +e.target.value; render(); });
    render();
  }
  return { init, analyse, resize, pattern, taps };
})();

/* ================= preprocessing bug hunt ================= */
const Hunt = (function () {
  const SRC = 96, IN = 24, F = 4;
  const CLASSES = ["red · horizontal", "orange · horizontal", "blue · horizontal", "red · vertical"], NC = 4;
  const BUGS = [
    "x = normalize(resize(exif_transpose(rgb)) / 255)   # the training pipeline",
    "img = cv2.imread(path)            # BGR, never converted to RGB",
    "img = Image.open(path)            # orientation tag not applied",
    "x = F.interpolate(x, 24, mode=\"bilinear\")   # antialias=False",
    "img = img + 60                    # uint8 array: 220 + 60 wraps to 24",
    "x = (img - MEAN) / STD             # img still 0–255, not 0–1",
    "x = normalize(normalize(img / 255))   # once in the loader, once in the model",
    "img = camera.read_linear()        # linear light; the model was trained on sRGB"
  ];
  /* sensor noise: a fixed table of 4,099 Gaussian values, read from a random offset per image */
  const NOISE = (() => { const g = gauss(rngU(2)), t = new Float32Array(4099); for (let i = 0; i < t.length; i++) t[i] = g(); return t; })();
  /* one source image: uint8 RGB, SRC×SRC, upright */
  function makeImage(cls, u) {
    const horiz = cls !== 3;
    const P = 12 + Math.floor(u() * 13), phase = Math.floor(u() * P);
    const hi = 170 + 60 * u(), lo = 30 + 50 * u(), mid = 110 + 50 * u();
    const fg = cls === 1 ? [hi, mid, lo] : cls === 2 ? [lo + 10 * u(), lo + 10 * u(), hi] : [hi, lo + 10 * u(), lo + 10 * u()];
    const bg = 190 + 30 * u();
    const a = new Uint8ClampedArray(3 * SRC * SRC), off = Math.floor(u() * NOISE.length);
    for (let y = 0; y < SRC; y++) for (let x = 0; x < SRC; x++) {
      const t = horiz ? y : x, on = ((t + phase) % P) < P / 2, i = 3 * (y * SRC + x);
      for (let c = 0; c < 3; c++) a[i + c] = Math.round((on ? fg[c] : bg) + 8 * NOISE[(off + i + c) % NOISE.length]);
    }
    return a;
  }
  /* rotate by 90°: cw = true is what an EXIF orientation of 6 asks the viewer to do */
  function rot(a, cw) {
    const o = new Uint8ClampedArray(a.length);
    for (let y = 0; y < SRC; y++) for (let x = 0; x < SRC; x++) {
      const sx = cw ? y : SRC - 1 - y, sy = cw ? SRC - 1 - x : x;
      for (let c = 0; c < 3; c++) o[3 * (y * SRC + x) + c] = a[3 * (sy * SRC + sx) + c];
    }
    return o;
  }
  /* downscale by F per channel (values stay on the 0–255 scale); taps flattened for speed */
  const TAPS = {};
  function tapTable(aa) {
    if (TAPS[aa]) return TAPS[aa];
    const T = []; for (let i = 0; i < IN; i++) T.push(Rs.taps(i, F, aa ? 3 : 1, SRC));
    const L = Math.max(...T.map(t => t.length)), J = new Int32Array(IN * L), Wt = new Float32Array(IN * L);
    T.forEach((t, i) => t.forEach(([j, w], k) => { J[i * L + k] = j; Wt[i * L + k] = w; }));
    return (TAPS[aa] = { L, J, Wt });
  }
  function down(a, aa) {
    const { L, J, Wt } = tapTable(aa);
    const o = new Float32Array(3 * IN * IN), tmp = new Float32Array(3 * IN * SRC);
    for (let y = 0; y < SRC; y++) for (let i = 0; i < IN; i++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < L; k++) { const q = 3 * (y * SRC + J[i * L + k]), w = Wt[i * L + k]; r += w * a[q]; g += w * a[q + 1]; b += w * a[q + 2]; }
      const t = 3 * (y * IN + i); tmp[t] = r; tmp[t + 1] = g; tmp[t + 2] = b;
    }
    for (let i = 0; i < IN; i++) for (let x = 0; x < IN; x++) {
      let r = 0, g = 0, b = 0;
      for (let k = 0; k < L; k++) { const q = 3 * (J[i * L + k] * IN + x), w = Wt[i * L + k]; r += w * tmp[q]; g += w * tmp[q + 1]; b += w * tmp[q + 2]; }
      const t = 3 * (i * IN + x); o[t] = r; o[t + 1] = g; o[t + 2] = b;
    }
    return o;
  }
  /* stored file → model input (CHW, normalized). stored = { px: uint8 RGB, rotated: EXIF tag 6 present } */
  function pipeline(stored, bug) {
    let a = stored.px;
    if (bug === 1) { const b = new Uint8ClampedArray(a.length); for (let i = 0; i < a.length; i += 3) { b[i] = a[i + 2]; b[i + 1] = a[i + 1]; b[i + 2] = a[i]; } a = b; }
    if (stored.rotated && bug !== 2) a = rot(a, true);
    let f = Float32Array.from(a);
    if (bug === 4) f = f.map(v => (v + 60) % 256);
    if (bug === 7) f = f.map(v => 255 * DEC[v]);
    const r = down(f, bug !== 3).map(v => Math.round(clamp(v, 0, 255)));
    const x = new Float32Array(3 * IN * IN);
    for (let i = 0; i < IN * IN; i++) for (let c = 0; c < 3; c++) {
      const v = bug === 5 ? r[3 * i + c] : r[3 * i + c] / 255;
      let z = (v - MEAN[c]) / STD[c];
      if (bug === 6) z = (z - MEAN[c]) / STD[c];
      x[c * IN * IN + i] = z;
    }
    return x;
  }
  /* four summary features: the three channel means and an orientation score */
  function features(x) {
    const n = IN * IN, f = [0, 0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const o = c * n; let s = 0, dx = 0, dy = 0;
      for (let y = 0; y < IN; y++) for (let xx = 0; xx < IN; xx++) {
        s += x[o + y * IN + xx];
        if (xx < IN - 1) dx += Math.abs(x[o + y * IN + xx + 1] - x[o + y * IN + xx]);
        if (y < IN - 1) dy += Math.abs(x[o + (y + 1) * IN + xx] - x[o + y * IN + xx]);
      }
      f[c] = s / n; f[3] += (dy - dx) / (IN * (IN - 1));
    }
    return f;
  }
  const softmax = (z) => { const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
  const predict = (W, f) => softmax(W.map(w => w[4] + w[0] * f[0] + w[1] * f[1] + w[2] * f[2] + w[3] * f[3]));
  function statsOf(xs) {
    const n = IN * IN, m = [0, 0, 0], q = [0, 0, 0];
    for (const x of xs) for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) { const v = x[c * n + i]; m[c] += v; q[c] += v * v; }
    const N = xs.length * n;
    return m.map((s, c) => { const mu = s / N; return [mu, Math.sqrt(Math.max(0, q[c] / N - mu * mu))]; });
  }
  let data = null;
  function build() {
    if (data) return data;
    const u = rngU(1);
    const train = [], xs = [], test = [];
    for (let k = 0; k < 240; k++) { const cls = k % NC, x = pipeline({ px: makeImage(cls, u), rotated: false }, 0); xs.push(x); train.push({ cls, f: features(x) }); }
    for (let k = 0; k < 120; k++) {
      const cls = k % NC, img = makeImage(cls, u), side = Math.floor(k / NC) % 2 === 1;
      test.push({ cls, stored: { px: side ? rot(img, false) : img, rotated: side } });   // half are phone photos stored sideways with an EXIF tag
    }
    /* softmax regression on the four features, full-batch gradient descent (deterministic) */
    const W = CLASSES.map(() => [0, 0, 0, 0, 0]);
    for (let it = 0; it < 600; it++) {
      const G = CLASSES.map(() => [0, 0, 0, 0, 0]);
      for (const s of train) { const p = predict(W, s.f); for (let k = 0; k < NC; k++) { const d = p[k] - (k === s.cls ? 1 : 0); for (let j = 0; j < 4; j++) G[k][j] += d * s.f[j]; G[k][4] += d; } }
      for (let k = 0; k < NC; k++) for (let j = 0; j < 5; j++) W[k][j] -= 0.5 * (G[k][j] / train.length + (j < 4 ? 1e-3 * W[k][j] : 0));
    }
    data = { W, test, ref: statsOf(xs) };
    return data;
  }
  const cache = {};
  function evaluate(bug) {
    if (cache[bug]) return cache[bug];
    const d = build();
    let ok = 0, conf = 0, pt = 0; const xs = [], preds = [];
    for (const s of d.test) {
      const x = pipeline(s.stored, bug), p = predict(d.W, features(x)), k = p.indexOf(Math.max(...p));
      xs.push(x); preds.push([k, p[k]]);
      if (k === s.cls) ok++; conf += p[k]; pt += p[s.cls];
    }
    const n = d.test.length;
    return (cache[bug] = { acc: ok / n, conf: conf / n, ptrue: pt / n, stats: statsOf(xs), xs, preds });
  }
  /* what the model sees: undo the training normalization, ×255, clip */
  function toRGB(x) {
    const n = IN * IN, o = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[3 * i + c] = clamp(255 * (x[c * n + i] * STD[c] + MEAN[c]), 0, 255);
    return o;
  }
  const SHOW = [0, 5, 7];   // an upright red-horizontal, a sideways orange, a sideways red-vertical
  let bug = 0;
  function render() {
    const d = build(), r = evaluate(bug), base = evaluate(0);
    $("#itBhCode").textContent = BUGS[bug];
    SHOW.forEach((k, j) => {
      paintRGB($("#itBhImg" + j), IN, IN, toRGB(r.xs[k]));
      const [p, pr] = r.preds[k];
      $("#itBhCap" + j).innerHTML = `true: ${CLASSES[d.test[k].cls]}<br><b>model: ${CLASSES[p]} (${(100 * pr).toFixed(0)}%)</b>`;
    });
    const f2 = (v) => Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
    const row = (c, nm) => `<tr><td>${nm}</td><td class="num">${f2(d.ref[c][0])}</td><td class="num">${f2(r.stats[c][0])}</td><td class="num">${f2(d.ref[c][1])}</td><td class="num">${f2(r.stats[c][1])}</td></tr>`;
    $("#itBhStats").innerHTML = `<thead><tr><th>Channel</th><th class="num">mean, train</th><th class="num">mean, serve</th><th class="num">std, train</th><th class="num">std, serve</th></tr></thead><tbody>${row(0, "R")}${row(1, "G")}${row(2, "B")}</tbody>`;
    $("#itBhRes").innerHTML = resHTML([
      ["Accuracy, 120 test images", (100 * r.acc).toFixed(0) + "%", bug ? `without the bug: ${(100 * base.acc).toFixed(0)}%` : "4 classes; chance is 25%"],
      ["Mean confidence", (100 * r.conf).toFixed(0) + "%", "probability of the predicted class"],
      ["Mean probability of the true class", (100 * r.ptrue).toFixed(0) + "%", bug ? `without the bug: ${(100 * base.ptrue).toFixed(0)}%` : "the number to watch"]
    ]);
  }
  function init() {
    segInit("itBhBug", 0, v => { bug = v; render(); });
    $("#itBhRes").innerHTML = resHTML([["Fitting the toy classifier", "…", "240 training images, a fraction of a second"]]);
    const t = setTimeout(() => { if ($("#itBhCode")) render(); }, 40);
    Course.onCleanup(() => clearTimeout(t));
  }
  return { init, build, evaluate, features, BUGS, CLASSES, SHOW };
})();

/* ================= layout explorer (kept; PyTorch view added) ================= */
const Layout = (function () {
  const HW = [[2, 3], [3, 3], [3, 4]];
  const st = { mode: 0, N: 1, C: 3, hw: 1, sel: [0, 1, 1, 2] };
  const dims = () => ({ N: st.N, C: st.C, H: HW[st.hw][0], W: HW[st.hw][1] });
  function off(n, c, h, w) {
    const { C, H, W } = dims();
    return st.mode === 0 ? ((n * C + c) * H + h) * W + w : ((n * H + h) * W + w) * C + c;
  }
  /* strides listed in PyTorch's logical (N, C, H, W) order */
  function strides() {
    const { C, H, W } = dims();
    return st.mode === 0 ? [C * H * W, H * W, W, 1] : [H * W * C, 1, W * C, C];
  }
  function render() {
    const { N, C, H, W } = dims();
    const [sn, sc, sh, sw] = st.sel;
    if (sn >= N || sc >= C || sh >= H || sw >= W) st.sel = [0, Math.min(1, C - 1), Math.min(1, H - 1), Math.min(2, W - 1)];
    const so = off(...st.sel);
    let html = "";
    for (let n = 0; n < N; n++) {
      html += `<div class="lay-img"><span class="eyebrow">image n=${n}</span><div class="lay-chs">`;
      for (let c = 0; c < C; c++) {
        html += `<div class="lay-ch"><span class="eyebrow">c=${c}</span><div class="grid" style="grid-template-columns:repeat(${W}, var(--cell))">`;
        for (let h = 0; h < H; h++) for (let w = 0; w < W; w++) {
          const o = off(n, c, h, w);
          html += `<button type="button" class="cell ch${c}${o === so ? " sel" : ""}" data-k="${n},${c},${h},${w}" aria-label="n ${n}, c ${c}, h ${h}, w ${w}: offset ${o}">${o}</button>`;
        }
        html += `</div></div>`;
      }
      html += `</div></div>`;
    }
    $("#layLogical").innerHTML = html;
    const total = N * C * H * W, cells = new Array(total);
    for (let n = 0; n < N; n++) for (let c = 0; c < C; c++) for (let h = 0; h < H; h++) for (let w = 0; w < W; w++) cells[off(n, c, h, w)] = [n, c, h, w];
    $("#layMem").innerHTML = cells.map((k, o) => `<button type="button" class="mcell ch${k[1]}${o === so ? " sel" : ""}" data-k="${k.join(",")}" aria-label="address ${o}"><b>${o}</b><span>${N > 1 ? "n" + k[0] + " " : ""}c${k[1]}<br>${k[2]},${k[3]}</span></button>`).join("");
    $$("#lay [data-k]").forEach(b => b.addEventListener("click", () => { st.sel = b.dataset.k.split(",").map(Number); render(); }));
    const s = strides();
    const [n, c, h, w] = st.sel;
    const formula = st.mode === 0 ? `((${n}·${C} + ${c})·${H} + ${h})·${W} + ${w}` : `((${n}·${H} + ${h})·${W} + ${w})·${C} + ${c}`;
    const torch = st.mode === 0
      ? "x.is_contiguous() = True"
      : `x.is_contiguous() = ${C === 1 ? "True (with one channel both orders coincide)" : "False"} · x.is_contiguous(memory_format=torch.channels_last) = True`;
    $("#layInfo").innerHTML = `element (n, c, h, w) = (${n}, ${c}, ${h}, ${w}) → offset = ${formula} = <b>${so}</b><br>PyTorch view: x.shape = (${N}, ${C}, ${H}, ${W}) · x.stride() = (${s.join(", ")}) · ${torch}<br>one step along W moves <b>${s[3]}</b> address${s[3] > 1 ? "es" : ""}; one step along C moves <b>${s[1]}</b>`;
  }
  function init() {
    segInit("layMode", 0, v => { st.mode = v; render(); });
    segInit("layN", 1, v => { st.N = v; render(); });
    segInit("layC", 3, v => { st.C = v; render(); });
    segInit("layHW", 1, v => { st.hw = v; render(); });
    render();
  }
  return { init };
})();

/* ================= memory calculator (kept; presets added) ================= */
const Mem = (function () {
  const F = ["memN", "memC", "memD", "memH", "memW"];
  const PRESETS = [
    { name: "ImageNet batch, float32", v: [256, 3, 1, 224, 224], t: "4" },
    { name: "Same batch, uint8", v: [256, 3, 1, 224, 224], t: "1" },
    { name: "4K frame, uint8 RGB", v: [1, 3, 1, 2160, 3840], t: "1" },
    { name: "48 MP phone RAW in uint16", v: [1, 1, 1, 6000, 8000], t: "2" },
    { name: "CT volume, int16", v: [1, 1, 300, 512, 512], t: "2" },
    { name: "Sentinel-2 tile, 13 bands uint16", v: [1, 13, 1, 10980, 10980], t: "2" },
    { name: "1 min of 1080p30, uint8", v: [1, 3, 1800, 1080, 1920], t: "1" }
  ];
  const human = (b) => {
    const u = ["B", "KiB", "MiB", "GiB", "TiB"]; let i = 0, x = b;
    while (x >= 1024 && i < u.length - 1) { x /= 1024; i++; }
    return (i ? x.toFixed(x < 10 ? 2 : 1) : x) + " " + u[i];
  };
  function update() {
    const v = F.map(id => parseInt($("#" + id).value, 10));
    const bpe = parseFloat($("#memT").value);
    if (v.some(x => !(x >= 1))) { $("#memRes").innerHTML = `<div class="res"><span class="k">Check inputs</span><span class="s">Enter whole numbers of 1 or more.</span></div>`; return; }
    const el = v.reduce((a, b) => a * b, 1), bytes = el * bpe;
    $("#memRes").innerHTML = resHTML([
      ["Elements", fmt(el), "N·C·D·H·W"],
      ["Memory", human(bytes), fmt(Math.round(bytes)) + " bytes"],
      ["Same tensor in float32", human(el * 4), bpe === 4 ? "already float32" : `${(4 / bpe).toFixed(0)}× larger`],
      ["Per sample", human(bytes / v[0]), "one item of the batch"]
    ]);
  }
  function load(p, btn) {
    F.forEach((id, i) => { $("#" + id).value = p.v[i]; }); $("#memT").value = p.t;
    $$("#memPresets button").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    update();
  }
  function init() {
    const box = $("#memPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => load(p, b)); box.appendChild(b); });
    F.forEach(id => $("#" + id).addEventListener("input", () => { $$("#memPresets button").forEach(b => b.setAttribute("aria-pressed", "false")); update(); }));
    $("#memT").addEventListener("change", update);
    load(PRESETS[0], box.firstChild);
  }
  return { init, human };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["What OpenCV <code>imread</code> returns", "A <code>uint8</code> array, shape H × W × 3, channels in <b>BGR</b> order, with the EXIF orientation already applied. PIL and most training code use RGB."],
  ["Bayer pattern", "RGGB 2 × 2 tile: half the pixels green, a quarter red, a quarter blue. Demosaicking estimates the two missing colours; red and blue alias first, which shows as false colour and moiré."],
  ["What an ISP does", "Black level, white balance, demosaicking, colour matrix, denoising, sharpening, tone curve and gamma, compression. Tuned per device for people, so a new camera is a distribution shift."],
  ["Luma weights", "Y′ = 0.299 R′ + 0.587 G′ + 0.114 B′ (Rec. 601, on gamma-encoded values). Physical luminance uses linear values and 0.2126, 0.7152, 0.0722."],
  ["Why JPEG uses YCbCr", "It separates brightness from colour, so colour can be stored at a quarter of the samples (4:2:0) with little visible loss, and luma gets the finer quantization."],
  ["sRGB is not linear", "Stored values ≈ light<sup>1/2.2</sup>. Averaging 0 and 255 gives 128 (21% of the light); half the light is 188. Averaging stored values always darkens high-contrast detail."],
  ["Antialiased resizing", "Shrinking by s needs a low-pass filter about s pixels wide. Bilinear without antialias reads only 2 pixels per output pixel and aliases. PIL and torchvision Resize (≥ 0.17) antialias; interpolate, cv2 and tf default do not."],
  ["NCHW and NHWC strides", "NCHW: (CHW, HW, W, 1). NHWC in (N, C, H, W) index order: (HWC, 1, WC, C), what PyTorch reports for channels_last."],
  ["<code>permute</code> and <code>contiguous</code>", "permute is a free view with reordered strides; the data is copied only by <code>.contiguous()</code> or by the first kernel that needs a standard layout."],
  ["Memory of a 224 × 224 RGB image", "150,528 bytes as uint8; 602,112 as float32. A batch of 256: 36.8 MiB against 147 MiB."],
  ["ImageNet normalization", "Mean (0.485, 0.456, 0.406), std (0.229, 0.224, 0.225) on RGB in [0, 1]. Use whatever the weights were trained with."],
  ["Folding normalization", "w′ = w / σ<sub>c</sub>, b′ = b − Σ w μ<sub>c</sub> / σ<sub>c</sub>. Caveat: zero padding now pads black instead of the mean; pad raw input with μ."],
  ["Quantization noise", "Step Δ = range / 2<sup>b</sup>, error variance Δ²/12, about 6 dB of SNR per bit. JPEG: the same per DCT coefficient, with a step per frequency."],
  ["float16 and bfloat16", "float16 is exact for integers up to 2,048, bfloat16 only up to 256. Normalize 12- or 16-bit data before casting."]
];

/* ================= quiz ================= */
const QS = [
  { id: "bytes", type: "numeric", diff: 1,
    stem: "<p>How many bytes does one 224 × 224 RGB image take as <code>uint8</code>?</p>",
    answer: 150528, tol: 0, unit: "bytes",
    mistakes: { 50176: "That is one channel. Multiply by 3 channels.", 602112: "That is float32 (4 bytes per value). uint8 is 1 byte per value.", 1204224: "That is 8 bytes per value (float64)." },
    explain: "224 · 224 · 3 · 1 byte = 150,528 bytes, about 147 KiB. A batch of 256 is 36.8 MiB as uint8 and 147 MiB as float32." },
  { id: "cv2", type: "single", diff: 1,
    stem: "<p>What does <code>cv2.imread(\"photo.jpg\")</code> return for a colour JPEG?</p>",
    options: [
      ["A float32 array, shape (3, H, W), RGB", "OpenCV converts neither to float nor to channels-first."],
      ["A uint8 array, shape (H, W, 3), BGR", "Correct. OpenCV's channel order is BGR; convert with cv2.cvtColor before using RGB-trained weights."],
      ["A uint8 array, shape (H, W, 3), RGB", "PIL gives RGB. OpenCV gives BGR."],
      ["A uint8 array, shape (W, H, 3), BGR", "Image arrays are row-major: height first."]
    ], correct: [1],
    explain: "Channel order is one of the most common train–serve bugs. It costs accuracy without failing loudly, and the model often stays confident, so it is easy to miss." },
  { id: "luma", type: "single", diff: 1,
    stem: "<p>Why does the standard grayscale conversion weight green most heavily (0.587)?</p>",
    options: [
      ["Bayer sensors have twice as many green pixels, so green is less noisy.", "The Bayer pattern doubles green for the same underlying reason, but the weights come from perception, not from sensor noise."],
      ["Human brightness perception is most sensitive to green light.", "Correct. Luma approximates perceived brightness, which is dominated by green."],
      ["Green is the middle channel, so it gets the largest weight by convention.", "There is no such convention; the weights come from how bright each primary looks."],
      ["It compensates for gamma encoding, which darkens green the most.", "The same transfer curve applies to all three channels."]
    ], correct: [1],
    explain: "A plain average makes saturated blue look too bright and yellow too dark: in the channel lab, the blue patch is 89 as an average and 70 as luma." },
  { id: "transpose", type: "code", diff: 1,
    stem: "<p>What is the shape of <code>x</code>?</p><pre><code>img = np.zeros((480, 640, 3), dtype=np.uint8)   # H, W, C\nx = img.transpose(2, 0, 1)[None]</code></pre>",
    options: [
      ["(1, 3, 480, 640)", "Correct. transpose(2, 0, 1) moves channels first; [None] adds a batch dimension in front."],
      ["(1, 640, 480, 3)", "transpose takes the new order of the existing axes: axis 2 (C), then 0 (H), then 1 (W)."],
      ["(3, 480, 640, 1)", "[None] inserts the new axis at the front, not at the end."],
      ["(1, 3, 640, 480)", "Height (axis 0) comes before width (axis 1) in the new order."]
    ], correct: [0],
    explain: "This is HWC → NCHW. The transpose only changes strides; the result is a non-contiguous view until something copies it." },
  { id: "pipeline", type: "order", diff: 1,
    stem: "<p>Order these steps of a typical camera-to-JPEG pipeline.</p>",
    items: ["Light passes the colour filter array onto the sensor", "Analog-to-digital conversion produces raw values", "Demosaicking fills in the two missing colours at each pixel", "A tone curve encodes the values as sRGB", "JPEG converts to YCbCr, subsamples chroma and quantizes DCT blocks"],
    start: [2, 4, 0, 3, 1],
    explain: "Real ISPs add black-level correction, white balance, a colour matrix, denoising and sharpening around these steps. For interviews: what a network receives has been heavily processed, differently by every camera." },
  { id: "offset", type: "numeric", diff: 2,
    stem: "<p>A tensor of shape (N, C, H, W) = (2, 3, 4, 5) is stored contiguously in <b>NCHW</b>. What is the flat offset of element (n, c, h, w) = (1, 0, 2, 3)?</p>",
    answer: 73, tol: 0, unit: "elements",
    mistakes: { 99: "That is the NHWC offset: ((1·4 + 2)·5 + 3)·3 + 0 = 99.", 13: "You dropped the batch term n·C·H·W = 60." },
    explain: "((1·3 + 0)·4 + 2)·5 + 3 = (12 + 2)·5 + 3 = 73. Equivalently 1·60 + 0·20 + 2·5 + 3·1 with strides (60, 20, 5, 1)." },
  { id: "norm", type: "multi", diff: 2,
    stem: "<p>Which statements about per-channel input normalization (subtract mean, divide by standard deviation) are true? Select all that apply.</p>",
    options: [
      ["It keeps first-layer pre-activations and gradients in a similar range across channels, which helps optimization.", "True. First-layer gradients scale with the inputs; centering and scaling improves conditioning."],
      ["Pretrained weights expect the same normalization at inference as during training.", "True. A mismatch shifts every activation in the network, including against stored BatchNorm statistics."],
      ["It can be folded into the first convolution's weights and bias.", "True, apart from a border effect from padding (M4)."],
      ["With BatchNorm in the network, input normalization has no effect at all, even for pretrained weights.", "False. BatchNorm's running statistics were computed on normalized inputs; raw inputs change the pretrained model's behaviour."],
      ["The ImageNet mean and standard deviation are the right values for any dataset.", "False. They are ImageNet statistics; use the values your weights were trained with, or your own data's statistics when training from scratch."]
    ], correct: [0, 1, 2],
    explain: "Normalization belongs to the model's training distribution, so it belongs with the model, ideally inside the exported graph." },
  { id: "yuv", type: "numeric", diff: 2,
    stem: "<p>How many bytes is one 1920 × 1080 frame in 8-bit YUV 4:2:0 (for example NV12)?</p>",
    answer: 3110400, tol: 0, unit: "bytes",
    mistakes: { 6220800: "That is 3 bytes per pixel (RGB or YUV 4:4:4). In 4:2:0 each chroma plane is a quarter of the size.", 4147200: "That is 4:2:2 (2 bytes per pixel).", 2073600: "That is the luma plane alone." },
    explain: "Luma: 1920 · 1080 = 2,073,600 bytes. Each chroma plane: 960 · 540 = 518,400. Total 2,073,600 + 2 · 518,400 = 3,110,400 bytes, 1.5 bytes per pixel." },
  { id: "resize", type: "numeric", diff: 2,
    stem: "<p>You shrink an image by a factor of 4 with bilinear interpolation, <code>antialias=False</code> and half-pixel centres. Along one row, how many input pixels contribute to each output pixel?</p>",
    answer: 2, tol: 0, unit: "pixels",
    mistakes: { 4: "Four is what an area (box) filter reads: all the input pixels the output pixel covers. Bilinear without antialiasing ignores half of them.", 1: "One is nearest-neighbour. Bilinear interpolates between two neighbours.", 8: "About 8 is what antialiased bilinear reads at this factor: its triangle is stretched to 2s pixels." },
    explain: "Output pixel i samples input position (i + 0.5)·4 − 0.5 = 4i + 1.5, the midpoint of pixels 4i + 1 and 4i + 2. Pixels 4i and 4i + 3 get no weight, so a thin line there vanishes: the resize bench shows line peaks of 0 · 128 · 128 · 0 across shifts." },
  { id: "bug", type: "code", diff: 2,
    stem: "<p>This preprocessing feeds an ImageNet-pretrained PyTorch model. Accuracy is several points below the published number, and the model is still confident. What is the most likely bug?</p><pre><code>img = cv2.imread(path)                        # uint8, H×W×3\nimg = cv2.resize(img, (224, 224))\nx = (img / 255.0 - MEAN) / STD               # MEAN, STD in RGB order\nx = torch.from_numpy(x.transpose(2, 0, 1)).float()[None]</code></pre>",
    options: [
      ["uint8 arithmetic wraps around in <code>img / 255.0</code>.", "Dividing by a float promotes to float64, so nothing wraps here."],
      ["cv2.resize expects (height, width), so the image is transposed.", "cv2.resize takes (width, height), but for a square target that makes no difference."],
      ["The image is BGR, but MEAN and STD (and the model) expect RGB.", "Correct. Red and blue are swapped and normalized with each other's statistics."],
      ["The transpose should be (2, 1, 0).", "(2, 0, 1) is the correct HWC → CHW permutation; (2, 1, 0) would also swap height and width."]
    ], correct: [2],
    explain: "Fix with img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB). A second, smaller source of skew: cv2.resize's bilinear does not antialias when shrinking, unlike PIL's, and the squash to 224 × 224 may not match a training pipeline that resized and centre-cropped." },
  { id: "srgb", type: "numeric", diff: 3,
    stem: "<p>You downscale a fine black (0) and white (255) checkerboard by 2. Averaging sRGB values gives 128. What 8-bit sRGB value correctly represents half the light? Round to the nearest integer.</p>",
    answer: 188, tol: 2, unit: "(0–255)",
    mistakes: { 128: "That is the average of stored values. It decodes to only about 21% of the light.", 255: "That is full white. Half the light is less than that, but much more than 128.", 64: "Halving the stored value repeats the mistake in the other direction: the curve is not linear." },
    explain: "Encode linear 0.5 with the sRGB curve: 1.055 · 0.5<sup>1/2.4</sup> − 0.055 ≈ 0.735, and 0.735 · 255 ≈ 188. A pure 2.2 power curve gives about 186, which is also accepted." },
  { id: "bayer", type: "single", diff: 3,
    stem: "<p>A camera without an optical low-pass filter photographs gray fabric whose threads alternate white and black on every other pixel column, exactly aligned with the sensor. The sensor is RGGB and demosaicking is bilinear. What does the image show?</p>",
    options: [
      ["Sharp gray stripes, because green is sampled in every column.", "Green is sampled in every column, but red and blue only in every other column, so their channels cannot show the stripes, and the three channels disagree."],
      ["A flat, strongly coloured area (orange or azure, depending on which columns are white) with the stripes gone.", "Correct. Red sites all fall on one kind of column and blue sites on the other, so red is constant at one level and blue at the other, while green averages to the middle: (255, 128, 0) or (0, 128, 255)."],
      ["Gray stripes with thin colour fringes only at their edges.", "That is what wider stripes look like. At the grid's own Nyquist limit the red and blue channels alias completely."],
      ["A flat mid-gray.", "That is the result with an optical low-pass filter, which blurs the pattern away before the mosaic samples it."]
    ], correct: [1],
    explain: "Each colour plane has its own, sparser sampling grid. Detail above the red and blue planes' Nyquist limit aliases differently in each plane, and different errors in different planes look like colour. The Bayer widget shows a mean false colour of 122 for this case." },
  { id: "chlast", type: "code", diff: 3,
    stem: "<p>What does this print?</p><pre><code>x = torch.empty(2, 3, 4, 5).to(memory_format=torch.channels_last)\nprint(x.shape, x.stride())</code></pre>",
    options: [
      ["torch.Size([2, 3, 4, 5]) (60, 20, 5, 1)", "Those are the strides of the default contiguous NCHW layout. channels_last changes the strides."],
      ["torch.Size([2, 3, 4, 5]) (60, 1, 15, 3)", "Correct. The shape and index order stay (N, C, H, W); in memory C is innermost (stride 1), then W (stride C = 3), then H (stride WC = 15), then N (HWC = 60)."],
      ["torch.Size([2, 4, 5, 3]) (60, 15, 3, 1)", "PyTorch does not reorder the shape for channels_last; it keeps logical NCHW and changes only the strides."],
      ["torch.Size([2, 3, 4, 5]) (1, 2, 6, 24)", "That would put the batch innermost. In channels_last, the channels of one pixel are adjacent."]
    ], correct: [1],
    explain: "x.is_contiguous() is False here, while x.is_contiguous(memory_format=torch.channels_last) is True. Code that calls .contiguous() on such a tensor copies it back to NCHW, often undoing the point of channels_last." },
  { id: "fold", type: "single", diff: 3,
    stem: "<p>The first convolution has weights \\(w_{c,m,n}\\) and bias \\(b\\), and inputs are normalized per channel with \\(\\mu_c, \\sigma_c\\). Which weights and bias give the same output on <em>unnormalized</em> inputs (ignoring borders)?</p>",
    options: [
      ["\\(w' = w\\,\\sigma_c\\), \\(b' = b + \\sum w\\,\\mu_c\\)", "That inverts the normalization in the wrong direction."],
      ["\\(w' = w/\\sigma_c\\), \\(b' = b - \\sum_{c,m,n} w_{c,m,n}\\,\\mu_c/\\sigma_c\\)", "Correct. Substitute \\((x - \\mu)/\\sigma\\) and collect the constant terms into the bias."],
      ["\\(w' = (w - \\mu_c)/\\sigma_c\\), \\(b' = b\\)", "Normalization acts on the inputs, not the weights; the mean term ends up in the bias."],
      ["\\(w' = w/\\sigma_c\\), \\(b' = b\\)", "This forgets the mean shift, which becomes a constant added to every output."]
    ], correct: [1],
    explain: "At the borders, zero padding now pads raw zeros (black) instead of the mean, so outputs near the edges differ slightly unless you pad raw inputs with μ." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "skew", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A classifier trained in Python (PIL loader, torchvision transforms) gets 92% on the validation set. The C++ service (OpenCV loader) gets 85% on the same images. Walk through your investigation.",
    model: `<p>A seven-point drop on identical images points at preprocessing, not at the model. I would make both pipelines produce tensors I can compare directly, then find the first step where they diverge.</p>
<ol>
<li><b>Reproduce on a few files.</b> Dump the final input tensor from both pipelines for the same 20 to 50 images. Compare per-channel means and standard deviations, and the maximum and mean absolute difference. Swapped R and B means point to channel order; values 255 times too large to the value range; standard deviations around 4 to double normalization.</li>
<li><b>Channel order.</b> OpenCV decodes to BGR, PIL to RGB. Alone this can cost many points while the model stays confident.</li>
<li><b>Orientation.</b> OpenCV's imread applies the EXIF orientation tag by default; PIL's Image.open does not unless you call ImageOps.exif_transpose. Phone photos can arrive rotated in one pipeline only. Statistics do not reveal this; per-file differences do.</li>
<li><b>Resizing.</b> torchvision on PIL images (and on tensors since 0.17) antialiases; cv2.resize with INTER_LINEAR does not when shrinking, and conventions for pixel centres and rounding differ. Check the policy too: resize-then-centre-crop against a direct resize to a square.</li>
<li><b>Decoding and colour.</b> Different JPEG decoders (chroma upsampling, DCT method) give slightly different pixels; grayscale, CMYK, RGBA or 16-bit files may be handled differently.</li>
</ol>
<p>Then bisect: dump the tensor after each step in both pipelines and find the first divergence. Fix: one preprocessing implementation for both, ideally exported inside the model graph (resize, normalize) so the service only decodes; a regression test comparing both pipelines' tensors on a fixed image set with a tolerance; and production monitoring of input statistics plus a small labelled canary set from real devices.</p>`,
    must: ["Suspects preprocessing before the model", "Mentions BGR against RGB", "Mentions resize implementation or antialiasing differences", "Proposes comparing tensors from both pipelines on the same files"],
    nice: ["EXIF orientation, with the library difference", "Decoder differences", "Normalization constants, value range or order", "Crop or resize policy"],
    senior: ["Moves preprocessing into the exported model or one shared library", "Adds a regression test and input monitoring, and notes that statistics miss geometry bugs"],
    flags: ["Suggests retraining or fine-tuning in C++ first", "Blames floating-point noise without measuring", "Has no method for finding the divergent step"],
    follow: ["The tensors match to 1e-3 but accuracy still differs. What next?", "How would you monitor this class of problem in production?", "Which of these differences would you fix in training instead of serving, and why?"] },
  { id: "whynorm", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why do we normalize input images, and does it still matter if the network has BatchNorm?",
    model: `<p>Two reasons, one about optimization and one about pretrained weights.</p>
<ul>
<li><b>Conditioning.</b> A first-layer weight's gradient is the error signal times its input. Raw pixels from 0 to 255, all positive with a mean around 115, make those gradients large and of the same sign for all weights of a unit, so the first layer needs a different learning rate from the rest and its updates zigzag. Centering and scaling per channel fixes both. This is LeCun's classic argument for normalizing any network's inputs.</li>
<li><b>Matching the training distribution.</b> A pretrained model learned its weights, and its BatchNorm running statistics, on normalized inputs. A different scale shifts every activation; with frozen statistics at inference that hurts directly.</li>
</ul>
<p>With BatchNorm after the first convolution, a model trained from scratch is much less sensitive, because BatchNorm re-normalizes the first layer's outputs. The first layer itself is still affected, and pretrained models still need their exact transform. Normalization costs nothing and can be folded into the first convolution, so there is no reason to skip it; the real risk is inconsistency between training and serving.</p>`,
    must: ["Optimization or conditioning argument (gradient scale, same-sign inputs)", "Pretrained weights expect the training normalization", "Nuanced answer about BatchNorm (it helps, it does not remove the need)"],
    nice: ["Mentions folding into the first layer", "Mentions per-channel statistics"],
    senior: ["Points out frozen BatchNorm running statistics at inference", "Frames the real risk as train–serve consistency"],
    flags: ["“Networks need inputs in [0, 1]” with no reason", "Claims BatchNorm makes input scale irrelevant in all cases"],
    follow: ["Would you compute mean and standard deviation per image instead of over the dataset? Trade-offs?", "How does this change for 16-bit medical images?", "What happens to zero padding after folding normalization into the first convolution?"] },
  { id: "ct", code: "S", label: "System design", diff: 3,
    prompt: "You need to fine-tune an ImageNet-pretrained 2D CNN to detect a finding in CT scans (16-bit Hounsfield units, 512 × 512 slices, 100 to 600 slices per scan). Design the input pipeline.",
    model: `<p><b>Clarify:</b> is the label per scan, per slice or a mask; which tissue the finding is in; scanner and slice-thickness variety; whether inference must be fast.</p>
<p><b>Intensity.</b> Convert stored values to HU with the DICOM rescale slope and intercept. Use windowing, not naive scaling to 8 bits: for example three windows (lung −600/1500, soft tissue 40/400, bone 400/1800 as level/width) stacked as the three channels. That gives the pretrained network a 3-channel input with contrast where it matters. Then apply the ImageNet normalization, since the weights expect it. (For a 3D model trained from scratch, nnU-Net's recipe, clipping to foreground percentiles and z-scoring, is the usual alternative.)</p>
<p><b>Geometry.</b> Resample to a consistent voxel spacing, since slice thickness varies widely across protocols. For context along the third axis, use 2.5D input (neighbouring slices as extra channels, which needs the first-convolution surgery) or aggregate per-slice features with a small sequence model for scan-level labels.</p>
<p><b>Storage and memory.</b> A 512 × 512 × 300 int16 volume is 150 MiB; keep int16 on disk (compressed arrays, zarr) and window on the fly, so window choices can change without re-exporting. Never store 8-bit PNGs or JPEGs. Sample slices or patches with oversampling of positives, because findings occupy few slices.</p>
<p><b>Augmentation:</b> small rotations and scaling, flips only where anatomy allows, intensity jitter within the window, simulated noise for low-dose scans.</p>
<p><b>Validation:</b> split by patient, never by slice, and report per scanner and per protocol to catch domain shift.</p>`,
    must: ["Uses HU and windowing instead of dividing to 8 bits", "Explains how to get 3 channels for a pretrained model", "Handles slice spacing and resampling", "Splits by patient"],
    nice: ["2.5D or slice aggregation for 3D context", "Memory estimate and storage format", "Class imbalance and positive oversampling"],
    senior: ["Stratifies evaluation by scanner and protocol", "Keeps raw int16 and windows on the fly"],
    flags: ["Converts to 8-bit JPEG first", "Random slice-level train/test split", "Ignores slice thickness"],
    follow: ["The finding is 3 to 5 mm. Does your resampling preserve it?", "How would you adapt the first convolution to 5 input channels without losing the pretrained weights?", "Validation is great but a new hospital's scans fail. What do you check first?"] },
  { id: "foldderive", code: "M", label: "Derivation", diff: 3,
    prompt: "Show how to fold per-channel input normalization into the first convolution. What breaks at the image border, and how would you fix it?",
    model: `<p>With \\(\\hat x_c = (x_c - \\mu_c)/\\sigma_c\\), the first convolution computes \\(y = b + \\sum_{c,m,n} w_{c,m,n} \\hat x_c[i+m, j+n]\\). Substituting:</p>
\\[ y = \\Big(b - \\sum_{c,m,n} \\frac{w_{c,m,n}\\mu_c}{\\sigma_c}\\Big) + \\sum_{c,m,n} \\frac{w_{c,m,n}}{\\sigma_c}\\, x_c[i+m, j+n] \\]
<p>So \\(w'_{c,m,n} = w_{c,m,n}/\\sigma_c\\) and \\(b' = b - \\sum_{c,m,n} w_{c,m,n}\\mu_c/\\sigma_c\\) reproduce the output on raw inputs, removing a preprocessing pass (useful on edge devices; the same algebra as folding BatchNorm). For 0–255 inputs, use \\(255\\sigma_c\\) and \\(255\\mu_c\\).</p>
<p><b>The border.</b> The bias correction assumes every tap sees a real pixel. With zero padding, the original model padded the <em>normalized</em> input with 0, which is the raw value \\(\\mu_c\\). The folded model pads raw input with 0, which in normalized terms is \\(-\\mu_c/\\sigma_c\\) (about −2 for ImageNet), so outputs within half a kernel of the border change. Fixes: pad the raw input with the per-channel mean explicitly before the convolution, or measure the accuracy impact and accept it. If the model is quantized to int8, recalibrate: dividing by σ ≈ 0.22 scales the weights up about 4.4 times.</p>`,
    must: ["Correct w′ = w/σ_c", "Correct b′ including the sum over all taps", "Identifies the padding mismatch"],
    nice: ["Gives a fix for the border (pad with μ)", "Connects to folding BatchNorm"],
    senior: ["Mentions the quantization range of the new weights", "Gives the normalized-space value of raw zero padding"],
    flags: ["Folds the mean into the weights instead of the bias", "Forgets the sum over spatial taps in the bias"],
    follow: ["How do you fold a BatchNorm that comes after a convolution?", "Can you fold normalization if the first layer is a ViT patch embedding?", "Does this work if the first layer has no bias term?"] },
  { id: "parmar", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Parmar, Zhang and Zhu (CVPR 2022), \"On Aliased Resizing and Surprising Subtleties in GAN Evaluation\". What did they find, what is the mechanism, and what does it mean for someone shipping an image classifier?",
    model: `<p><b>Finding.</b> FID, the standard GAN metric, resizes images to 299 × 299 before computing Inception features. The authors showed that the resize function alone changes the score: resizing the same real FFHQ images with PyTorch's or TensorFlow's bilinear instead of PIL's bicubic gives an FID of about 4.3 between two versions of the same images, and a pretrained StyleGAN2 scores 2.98 with PIL bicubic but 7.45 with PyTorch or TensorFlow bilinear, while recent methods on FFHQ typically differ by less than 1. Saving images as JPEG at quality 75 (PIL's default) moved FID by about 21 against the PNG originals.</p>
<p><b>Mechanism.</b> PIL widens its filter with the downscaling factor (antialiasing); the PyTorch, TensorFlow and OpenCV functions they tested use a fixed-width filter, which aliases when shrinking by a large factor. JPEG at moderate quality removes fine low-contrast texture. Deep features are sensitive to exactly those high-frequency statistics, so a distribution distance accumulates the consistent shift.</p>
<p><b>Lessons for a classifier.</b> (1) Preprocessing is part of the model: the resize implementation, antialiasing and compression level must match between training and serving. (2) Prefer antialiased resizing for downscaling. (3) Treat compression as part of the data distribution; store datasets losslessly; augment with JPEG quality if deployment varies. (4) When comparing models or reproducing a paper, fix and report the preprocessing, or differences smaller than the preprocessing effect mean nothing. The authors released Clean-FID with a fixed, antialiased resize for this reason.</p>`,
    must: ["States that the resize implementation changes FID by more than typical method gaps", "Explains antialiasing (adaptive filter width) against fixed-width filters", "Draws the train–serve consistency lesson for classifiers"],
    nice: ["Mentions the JPEG quality result", "Gives rough numbers from the paper"],
    senior: ["Generalizes to benchmark comparisons and reproducibility", "Notes that features are sensitive to high-frequency statistics, which is why small pixel differences matter"],
    flags: ["Thinks the paper is only about GANs", "Claims bilinear is always wrong, without the downscaling-factor argument"],
    follow: ["Why does enlarging not need antialiasing?", "How would you test whether your own serving resize matches training?", "Would you expect a ViT or a CNN to be more sensitive to aliasing in its input, and why?"] }
];


/* ================= boot ================= */
Course.lesson({
  id: "m00-l01",
  setup() { Lab.init(); Bayer.init(); Rs.init(); Hunt.init(); Layout.init(); Mem.init(); },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
