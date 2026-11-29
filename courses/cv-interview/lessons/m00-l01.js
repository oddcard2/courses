/* Lesson 0.1 · Images as tensors */
(function () {
"use strict";
const { $, $$, fmt, segInit } = Course.util;

/* ================= color helpers ================= */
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
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

/* ================= channel lab ================= */
const Lab = (function () {
  let W = 320, H = 220, px = null;
  const src = $("#labSrc"), dst = $("#labDst");
  const PATCHES = [[115,82,68],[194,150,130],[98,122,157],[87,108,67],[133,128,177],[103,189,170],
    [214,126,44],[80,91,166],[193,90,99],[94,60,108],[157,188,64],[224,163,46],
    [56,61,150],[70,148,73],[175,54,60],[231,199,31],[187,86,149],[8,133,161],
    [243,243,242],[200,200,200],[160,160,160],[122,122,121],[85,85,85],[52,52,52]];
  const ZOOM = { x: 0, y: 88, w: 80, h: 55 }; // crop shown in zoomed views
  function drawTest() {
    W = 320; H = 220; src.width = dst.width = W; src.height = dst.height = H;
    const g = src.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    const put = (x, y, c) => { const i = 4 * (y * W + x); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, [238, 238, 238]);
    for (let y = 0; y < 58; y++) for (let x = 0; x < W; x++) put(x, y, hsv2rgb(x / W * 360, 1 - y / 58 * 0.85, 1));
    for (let y = 60; y < 84; y++) for (let x = 0; x < W; x++) { const v = Math.round(Math.floor(x / (W / 16)) * 255 / 15); put(x, y, [v, v, v]); }
    PATCHES.forEach((c, i) => {
      const col = i % 6, row = Math.floor(i / 6), x0 = 4 + col * 32, y0 = 90 + row * 32;
      for (let y = y0; y < y0 + 30 && y < H; y++) for (let x = x0; x < x0 + 30; x++) put(x, y, c);
    });
    for (let y = 88; y < H; y++) for (let x = 200; x < W; x++) {
      const t = (y - 88) / (H - 88);
      let c = [40 + 140 * t, 90 + 120 * t, 170 + 70 * t];
      const dx = x - 280, dy = y - 120, r = Math.sqrt(dx * dx + dy * dy);
      if (r < 18) c = [255, 236, 170]; else if (r < 34) { const k = (r - 18) / 16; c = c.map((v, j) => v * k + [255, 236, 170][j] * (1 - k)); }
      put(x, y, c);
    }
    g.putImageData(img, 0, 0);
    px = d.slice();
  }
  const q = (v, bits) => { const L = (1 << bits) - 1; return Math.round(v / 255 * L) / L * 255; };
  function sample(x, y, bits) {
    const i = 4 * (y * W + x);
    return [q(px[i], bits), q(px[i + 1], bits), q(px[i + 2], bits)];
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
      switch (view) {
        case "rgb": c = [r, gg, b]; break;
        case "r": c = [r, r, r]; break;
        case "g": c = [gg, gg, gg]; break;
        case "b": c = [b, b, b]; break;
        case "luma": { const v = 0.299 * r + 0.587 * gg + 0.114 * b; c = [v, v, v]; break; }
        case "mean": { const v = (r + gg + b) / 3; c = [v, v, v]; break; }
        case "linear": c = [lin(r) * 255, lin(gg) * 255, lin(b) * 255]; break;
        case "h": { const v = rgb2hsv(r, gg, b)[0] / 360 * 255; c = [v, v, v]; break; }
        case "s": { const v = rgb2hsv(r, gg, b)[1] * 255; c = [v, v, v]; break; }
        case "v": { const v = rgb2hsv(r, gg, b)[2] * 255; c = [v, v, v]; break; }
        case "y": { const v = ycc(r, gg, b)[0]; c = [v, v, v]; break; }
        case "cb": { const v = ycc(r, gg, b)[1]; c = [v, v, v]; break; }
        case "cr": { const v = ycc(r, gg, b)[2]; c = [v, v, v]; break; }
        case "chroma420": { const k = 2 * (y * W + x); c = ycc2rgb(ycc(r, gg, b)[0], cbcr[k], cbcr[k + 1]); break; }
        case "bayer": { const ev = y % 2 === 0, ex = x % 2 === 0; c = ev && ex ? [r, 0, 0] : !ev && !ex ? [0, 0, b] : [0, gg, 0]; break; }
        default: c = [r, gg, b];
      }
      const i = 4 * (Y * W + X); o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2]; o[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    const notes = {
      rgb: "RGB as stored", r: "R channel as a grayscale image", g: "G channel as a grayscale image", b: "B channel as a grayscale image",
      luma: "Luma: 0.299 R + 0.587 G + 0.114 B", mean: "Plain average (R + G + B) / 3: blue looks too bright, yellow too dark",
      linear: "Linear light: sRGB decoded and shown without re-encoding, so midtones look dark",
      h: "Hue as gray (0° black → 360° white): reds jump between black and white because hue wraps around",
      s: "Saturation", v: "Value = max(R, G, B)", y: "Y (luma)", cb: "Cb: blue minus luma, 128 = no color", cr: "Cr: red minus luma, 128 = no color",
      chroma420: "Zoomed ×4: full-resolution luma, chroma averaged over 2×2 blocks (JPEG and video 4:2:0)",
      bayer: "Zoomed ×4: each raw pixel keeps only one color (RGGB); demosaicing interpolates the rest"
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
    const [h, s, v] = rgb2hsv(R, G, B), [Y, Cb, Cr] = ycc(R, G, B);
    $("#labPix").innerHTML = `(x, y) = (${x}, ${y}) · <b>RGB (${R.toFixed(0)}, ${G.toFixed(0)}, ${B.toFixed(0)})</b> · [0, 1] (${n01.join(", ")}) · ImageNet-normalized (${nn.join(", ")}) · HSV (${h.toFixed(0)}°, ${s.toFixed(2)}, ${v.toFixed(2)}) · YCbCr (${Y.toFixed(1)}, ${Cb.toFixed(1)}, ${Cr.toFixed(1)})`;
  }
  function init() {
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
  return { init };
})();

/* ================= layout explorer ================= */
const Layout = (function () {
  const HW = [[2, 3], [3, 3], [3, 4]];
  const st = { mode: 0, N: 1, C: 3, hw: 1, sel: [0, 1, 1, 2] };
  const dims = () => ({ N: st.N, C: st.C, H: HW[st.hw][0], W: HW[st.hw][1] });
  function off(n, c, h, w) {
    const { C, H, W } = dims();
    return st.mode === 0 ? ((n * C + c) * H + h) * W + w : ((n * H + h) * W + w) * C + c;
  }
  function strides() {
    const { C, H, W } = dims();
    return st.mode === 0 ? { names: ["N", "C", "H", "W"], s: [C * H * W, H * W, W, 1] } : { names: ["N", "H", "W", "C"], s: [H * W * C, W * C, C, 1] };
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
    const { names, s } = strides();
    const [n, c, h, w] = st.sel;
    const formula = st.mode === 0
      ? `((${n}·${C} + ${c})·${H} + ${h})·${W} + ${w}`
      : `((${n}·${H} + ${h})·${W} + ${w})·${C} + ${c}`;
    $("#layInfo").innerHTML = `element (n, c, h, w) = (${n}, ${c}, ${h}, ${w}) → offset = ${formula} = <b>${so}</b> · strides (${names.join(", ")}) = (${s.join(", ")})`;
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

/* ================= memory calculator ================= */
const Mem = (function () {
  const F = ["memN", "memC", "memD", "memH", "memW"];
  const PRESETS = [
    { name: "ImageNet batch, float32", v: [256, 3, 1, 224, 224], t: "4" },
    { name: "4K frame, uint8 RGB", v: [1, 3, 1, 2160, 3840], t: "1" },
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
    const cells = [
      ["Elements", fmt(el), "N·C·D·H·W"],
      ["Memory", human(bytes), fmt(Math.round(bytes)) + " bytes"],
      ["Same tensor in float32", human(el * 4), bpe === 4 ? "already float32" : `${(4 / bpe).toFixed(0)}× larger`],
      ["Per sample", human(bytes / v[0]), "one item of the batch"]
    ];
    $("#memRes").innerHTML = cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
  }
  function load(p) { F.forEach((id, i) => { $("#" + id).value = p.v[i]; }); $("#memT").value = p.t; update(); }
  function init() {
    const box = $("#memPresets");
    PRESETS.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = p.name; b.addEventListener("click", () => load(p)); box.appendChild(b); });
    F.forEach(id => $("#" + id).addEventListener("input", update));
    $("#memT").addEventListener("change", update);
    load(PRESETS[0]);
  }
  return { init };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["What OpenCV <code>imread</code> returns", "A <code>uint8</code> array, shape H×W×3, channels in <b>BGR</b> order. PIL and most training code use RGB."],
  ["Luma weights", "Y = 0.299 R + 0.587 G + 0.114 B (Rec. 601). Green dominates because brightness perception is most sensitive to green."],
  ["Bayer pattern", "RGGB: each sensor pixel sees one color, half of them green. Demosaicing interpolates the two missing colors."],
  ["Why JPEG uses YCbCr", "Brightness and color are separated, so chroma can be stored at lower resolution (4:2:0) with little visible loss."],
  ["NCHW offset of (n, c, h, w)", "((n·C + c)·H + h)·W + w. Strides (CHW, HW, W, 1)."],
  ["NHWC offset of (n, c, h, w)", "((n·H + h)·W + w)·C + c. Strides (HWC, WC, C, 1). Preferred by tensor cores and mobile NPUs."],
  ["Memory of a 224×224 RGB image", "150,528 bytes as uint8; 602,112 bytes as float32."],
  ["sRGB is not linear", "Stored values ≈ light^(1/2.2). Averaging 0 and 255 gives 128, but half the light is ≈ 188."],
  ["Quantization noise", "Step Δ = range / 2^b, error variance Δ²/12. Each bit adds ≈ 6 dB of SNR."],
  ["ImageNet normalization", "mean (0.485, 0.456, 0.406), std (0.229, 0.224, 0.225) on RGB in [0, 1]. Use whatever the weights were trained with."],
  ["Folding normalization", "w′ = w / σ<sub>c</sub>, b′ = b − Σ w μ<sub>c</sub> / σ<sub>c</sub>. Caveat: zero padding now means padding with 0 instead of μ."],
  ["CT windowing", "Map a Hounsfield range (level ± width/2) to 0…255. Soft tissue: level 40, width 400."]
];

/* ================= quiz ================= */
const QS = [
  { id: "bytes", type: "numeric", diff: 1,
    stem: "<p>How many bytes does one 224×224 RGB image take as <code>uint8</code>?</p>",
    answer: 150528, tol: 0, unit: "bytes",
    mistakes: { 50176: "That is one channel. Multiply by 3 channels.", 602112: "That is float32 (4 bytes per value). uint8 is 1 byte per value.", 1204224: "That is 8 bytes per value (float64)." },
    explain: "224 · 224 · 3 · 1 byte = 150,528 bytes ≈ 147 KiB. A batch of 256 in float32 is 256 · 602,112 bytes ≈ 147 MiB." },
  { id: "cv2", type: "single", diff: 1,
    stem: "<p>What does <code>cv2.imread(\"photo.jpg\")</code> return for a color JPEG?</p>",
    options: [
      ["A float32 array, shape (3, H, W), RGB", "OpenCV does not convert to float or to channels-first."],
      ["A uint8 array, shape (H, W, 3), BGR", "Correct. OpenCV's historical channel order is BGR; convert with cv2.cvtColor before using RGB-trained weights."],
      ["A uint8 array, shape (H, W, 3), RGB", "PIL returns RGB. OpenCV returns BGR."],
      ["A uint8 array, shape (W, H, 3), BGR", "NumPy image arrays are row-major: height first."]
    ], correct: [1],
    explain: "Channel order is one of the most common train/serve bugs. It costs a few points of accuracy rather than failing loudly, so it is easy to miss." },
  { id: "offset", type: "numeric", diff: 2,
    stem: "<p>A tensor of shape (N, C, H, W) = (2, 3, 4, 5) is stored contiguously in <b>NCHW</b>. What is the flat offset of element (n, c, h, w) = (1, 0, 2, 3)?</p>",
    answer: 73, tol: 0, unit: "elements",
    mistakes: { 99: "That is the NHWC offset: ((1·4 + 2)·5 + 3)·3 + 0 = 99.", 13: "You dropped the batch term n·C·H·W = 60." },
    explain: "((1·3 + 0)·4 + 2)·5 + 3 = (3·4 + 2)·5 + 3 = 14·5 + 3 = 73. Equivalently 1·60 + 0·20 + 2·5 + 3·1 with strides (60, 20, 5, 1)." },
  { id: "luma", type: "single", diff: 1,
    stem: "<p>Why does the standard grayscale conversion weight green most heavily (0.587)?</p>",
    options: [
      ["Bayer sensors have twice as many green pixels, so green is less noisy.", "The Bayer pattern doubles green for the same underlying reason, but the weights come from perception."],
      ["Human brightness perception is most sensitive to green light.", "Correct. Luma approximates perceived brightness, which is dominated by green."],
      ["Green is the middle channel, so it gets the largest weight by convention.", "There is no such convention; the weights are perceptual."],
      ["It compensates for gamma encoding, which darkens green the most.", "Gamma applies equally to all three channels."]
    ], correct: [1],
    explain: "A plain average makes saturated blue look too bright and yellow too dark. Try both in the channel lab." },
  { id: "srgb", type: "numeric", diff: 3,
    stem: "<p>You downscale a fine black (0) and white (255) checkerboard. Averaging sRGB values gives 128. What 8-bit sRGB value correctly represents half the light? Round to the nearest integer.</p>",
    answer: 188, tol: 2, unit: "(0–255)",
    mistakes: { 128: "That is the naive average of stored values. It decodes to only about 21% of the light.", 255: "That is full white. Half the light is less than that, but much more than 128.", 64: "Halving the stored value is the same mistake in the other direction: the curve is not linear." },
    explain: "Encode linear 0.5 with the sRGB curve: 1.055 · 0.5^(1/2.4) − 0.055 ≈ 0.735, and 0.735 · 255 ≈ 188. A pure 2.2 power curve gives ≈ 186, which is also accepted." },
  { id: "norm", type: "multi", diff: 2,
    stem: "<p>Which statements about per-channel input normalization (subtract mean, divide by std) are true? Select all that apply.</p>",
    options: [
      ["It keeps first-layer pre-activations and gradients in a similar range across channels, which helps optimization.", "True. It improves the conditioning of the first layer."],
      ["Pretrained weights expect the same normalization at inference as during training.", "True. A mismatch shifts every activation in the network."],
      ["It can be folded into the first conv layer's weights and bias.", "True, apart from a border effect from padding (see M4)."],
      ["With BatchNorm in the network, input normalization has no effect at all, even for pretrained weights.", "False. BN statistics were computed on normalized inputs; feeding raw inputs to a pretrained model changes its behavior."],
      ["The ImageNet mean and std are the correct values for any dataset.", "False. They are ImageNet statistics; use the values your weights were trained with, or your own dataset's statistics when training from scratch."]
    ], correct: [0, 1, 2],
    explain: "Normalization is a property of the model's training distribution, so it belongs with the model, ideally inside the exported graph." },
  { id: "yuv", type: "numeric", diff: 2,
    stem: "<p>How many bytes is one 1920×1080 frame in 8-bit YUV 4:2:0 (for example NV12)?</p>",
    answer: 3110400, tol: 0, unit: "bytes",
    mistakes: { 6220800: "That is 3 bytes per pixel (RGB or YUV 4:4:4). In 4:2:0 each chroma plane is a quarter size.", 4147200: "That is 4:2:2 (2 bytes per pixel).", 2073600: "That is the luma plane alone." },
    explain: "Luma: 1920·1080 = 2,073,600 bytes. Each chroma plane: 960·540 = 518,400. Total 2,073,600 + 2·518,400 = 3,110,400 bytes = 1.5 bytes per pixel." },
  { id: "transpose", type: "code", diff: 1,
    stem: "<p>What is the shape of <code>x</code>?</p><pre>img = np.zeros((480, 640, 3), dtype=np.uint8)   # H, W, C\nx = img.transpose(2, 0, 1)[None]</pre>",
    options: [
      ["(1, 3, 480, 640)", "Correct. transpose(2, 0, 1) moves channels first; [None] adds a batch dimension in front."],
      ["(1, 640, 480, 3)", "transpose takes the new order of existing axes: axis 2 (C), then 0 (H), then 1 (W)."],
      ["(3, 480, 640, 1)", "[None] inserts the new axis at the front, not at the end."],
      ["(1, 3, 640, 480)", "Height (axis 0) comes before width (axis 1) in the new order."]
    ], correct: [0],
    explain: "This is HWC → NCHW. The transpose only changes strides; the result is non-contiguous until copied." },
  { id: "bug", type: "code", diff: 2,
    stem: "<p>This preprocessing feeds an ImageNet-pretrained PyTorch model. Accuracy is a few points lower than in the paper. What is the most likely bug?</p><pre>img = cv2.imread(path)                        # uint8, H×W×3\nimg = cv2.resize(img, (224, 224))\nx = (img / 255.0 - MEAN) / STD               # MEAN, STD in RGB order\nx = torch.from_numpy(x.transpose(2, 0, 1)).float()[None]</pre>",
    options: [
      ["uint8 arithmetic wraps around in <code>img / 255.0</code>.", "Dividing by a float promotes to float64, so nothing wraps here."],
      ["cv2.resize expects (height, width), so the image is transposed.", "cv2.resize takes (width, height), but for a square 224×224 target that makes no difference."],
      ["The image is BGR but MEAN and STD (and the model) expect RGB.", "Correct. Red and blue are swapped and normalized with each other's statistics."],
      ["The transpose should be (2, 1, 0).", "(2, 0, 1) is the correct HWC → CHW permutation; (2, 1, 0) would also swap height and width."]
    ], correct: [2],
    explain: "Fix with img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB). Also check the resize: OpenCV's bilinear does not antialias when downscaling, unlike PIL's, which is a second, smaller source of skew." },
  { id: "pipeline", type: "order", diff: 2,
    stem: "<p>Order these steps of a typical camera-to-JPEG pipeline.</p>",
    items: ["Light passes the color filter array onto the sensor", "Analog-to-digital conversion produces RAW values", "Demosaicing fills in the two missing colors at each pixel", "A tone curve encodes the values as sRGB", "JPEG converts to YCbCr, subsamples chroma and quantizes DCT blocks"],
    start: [2, 4, 0, 3, 1],
    explain: "Real ISPs add white balance, denoising, color correction and sharpening around these steps. The point for interviews: what a network receives has been heavily processed, differently by every camera." },
  { id: "hue", type: "single", diff: 2,
    stem: "<p>A colleague averages the HSV hue of two pixels with hues 350° and 10° and gets 180°. What went wrong?</p>",
    options: [
      ["Nothing; 180° is the correct average.", "180° is cyan, the opposite of the red the two pixels share."],
      ["Hue is an angle; 350° and 10° are 20° apart, so the average should be computed on the circle (≈ 0°).", "Correct. Average the unit vectors (cos h, sin h) and take the angle."],
      ["Hue must be converted to linear light before averaging.", "Linearization applies to RGB intensities, not to hue angles."],
      ["The pixels should be averaged in YCbCr and the hue recomputed.", "That can work, but the specific error here is treating a circular quantity as linear."]
    ], correct: [1],
    explain: "The same wraparound makes raw hue a poor network input and breaks naive hue augmentation." },
  { id: "window", type: "single", diff: 2,
    stem: "<p>CT values are in Hounsfield units (air −1000, water 0, dense bone above +1000). To prepare a soft-tissue view with level 40 and width 400 for an 8-bit pipeline, you should:</p>",
    options: [
      ["Divide all values by 16 to fit 4,096 levels into 256.", "This keeps the whole range but leaves soft tissue (a few hundred HU) with very few gray levels."],
      ["Clip to −160 … 240 HU and map that range linearly to 0 … 255.", "Correct. Level ± width/2 = 40 ± 200."],
      ["Normalize each scan to zero mean and unit variance.", "Per-scan normalization depends on how much air and bone are in the field of view, so the same tissue gets different values across scans."],
      ["Clip negative values to 0 and keep 0 … 255 HU.", "That discards fat (≈ −100 HU) and throws away most of the useful soft-tissue range."]
    ], correct: [1],
    explain: "A common trick is three windows (lung, soft tissue, bone) as three input channels." },
  { id: "bits", type: "multi", diff: 2,
    stem: "<p>Which statements are true? Select all that apply.</p>",
    options: [
      ["A 10-bit channel has 1,024 levels.", "True: 2¹⁰ = 1024."],
      ["Uniform quantization error has standard deviation Δ/√12.", "True: variance Δ²/12."],
      ["Each extra bit improves the signal-to-noise ratio by about 6 dB.", "True: halving Δ cuts noise power by 4 (≈ 6.02 dB)."],
      ["float16 cannot represent all integers from 0 to 255 exactly.", "False. float16 represents every integer up to 2,048 exactly."],
      ["Converting 12-bit RAW to 8-bit loses no information if you scale by 1/16.", "False. 4,096 levels become 256; that is a 16-fold loss in precision."]
    ], correct: [0, 1, 2],
    explain: "Bit depth matters most in dark regions, medical and satellite data, and HDR scenes." },
  { id: "fold", type: "single", diff: 3,
    stem: "<p>The first conv layer has weights \\(w_{c,m,n}\\) and bias \\(b\\), and inputs are normalized per channel with \\(\\mu_c, \\sigma_c\\). Which weights and bias give the same output on <em>raw</em> inputs (ignoring borders)?</p>",
    options: [
      ["\\(w' = w\\,\\sigma_c\\), \\(b' = b + \\sum w\\,\\mu_c\\)", "That inverts the normalization in the wrong direction."],
      ["\\(w' = w/\\sigma_c\\), \\(b' = b - \\sum_{c,m,n} w_{c,m,n}\\,\\mu_c/\\sigma_c\\)", "Correct. Substitute (x − μ)/σ and collect the constant terms into the bias."],
      ["\\(w' = (w - \\mu_c)/\\sigma_c\\), \\(b' = b\\)", "Normalization is applied to the inputs, not the weights; the mean term ends up in the bias."],
      ["\\(w' = w/\\sigma_c\\), \\(b' = b\\)", "This forgets the mean shift, which becomes a constant added to every output."]
    ], correct: [1],
    explain: "At the borders, zero padding now pads raw zeros instead of the mean, so outputs near the edges differ slightly unless you pad with μ." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "skew", code: "D", label: "Debug scenario", diff: 3,
    prompt: "A classifier trained in Python (PIL loader, torchvision transforms) gets 92% on the validation set. The C++ service (OpenCV loader) gets 85% on the same images. Walk through your investigation.",
    model: `<p>A seven-point drop on identical images points at preprocessing, not at the model. I would make the two pipelines produce tensors I can compare directly, then find the first step where they diverge.</p>
<ol>
<li><b>Reproduce on a few files.</b> Dump the final input tensor from both pipelines for the same 20 images and compute max and mean absolute difference per channel. If the per-channel means look swapped, it is channel order.</li>
<li><b>Channel order.</b> OpenCV decodes to BGR; PIL to RGB. This alone typically costs a few points.</li>
<li><b>Resizing.</b> torchvision on PIL images uses antialiased bilinear; OpenCV's <code>INTER_LINEAR</code> does not antialias when downscaling, and pixel-center conventions differ. Also check the policy: resize-then-center-crop vs direct resize.</li>
<li><b>Decoding.</b> Different libjpeg builds and settings (DCT method, chroma upsampling) give slightly different pixels. PIL does not apply EXIF orientation unless asked; OpenCV does by default, so phone photos can arrive rotated in one pipeline.</li>
<li><b>Color mode and dtype.</b> Grayscale, CMYK or RGBA files; uint8 vs float rounding; normalization constants and their order.</li>
</ol>
<p>Fix: one preprocessing implementation for both, ideally exported inside the model graph (resize, normalize) so serving only decodes. Add a regression test that compares the two pipelines' tensors on a fixed image set with a tolerance, and monitor production input statistics (per-channel mean and std) against training.</p>`,
    must: ["Suspects preprocessing before the model", "Mentions BGR vs RGB", "Mentions resize implementation or interpolation/antialiasing differences", "Proposes comparing tensors from both pipelines on the same files"],
    nice: ["EXIF orientation", "JPEG decoder differences", "Normalization constants or order", "Crop/resize policy"],
    senior: ["Moves preprocessing into the exported model or a single shared library", "Adds a regression test and monitoring of input statistics"],
    flags: ["Suggests retraining or fine-tuning in C++ first", "Blames floating-point noise without measuring", "Has no method for finding the divergent step"],
    follow: ["The tensors match to 1e-3 but accuracy still differs. What next?", "How would you monitor this class of problem in production?", "Which of these differences would you fix in training instead of serving, and why?"] },
  { id: "whynorm", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "Why do we normalize input images, and does it still matter if the network has BatchNorm?",
    model: `<p>Two reasons, one about optimization and one about pretrained weights.</p>
<ul>
<li><b>Conditioning.</b> The first layer's gradient with respect to its weights is proportional to the inputs. Raw pixels in 0…255 with a large positive mean make those gradients large and all of the same sign, so the effective learning rate for the first layer is very different from the rest of the network and updates zig-zag. Centering and scaling puts inputs on a comparable scale per channel, which lets one learning rate work and speeds convergence. This is the same argument LeCun made for normalizing inputs to any network.</li>
<li><b>Matching the training distribution.</b> A pretrained model learned its weights and its BatchNorm running statistics on normalized inputs. Feeding a different scale shifts every activation; with frozen BN statistics at inference this hurts directly.</li>
</ul>
<p>With BatchNorm after the first conv, a model trained from scratch is much less sensitive, because BN re-normalizes the first layer's outputs. The first layer itself is still affected, and pretrained models still need the exact transform. Normalization costs almost nothing and can be folded into the first conv, so there is no reason to skip it; the real risk is inconsistency between training and serving.</p>`,
    must: ["Optimization/conditioning argument (gradient scale, same-sign inputs)", "Pretrained weights expect the training normalization", "Nuanced answer about BatchNorm (helps, does not remove the need)"],
    nice: ["Mentions folding into the first layer", "Mentions per-channel statistics"],
    senior: ["Points out frozen BN running statistics at inference", "Frames the real risk as train/serve consistency"],
    flags: ["“Networks need inputs in [0, 1]” with no reason", "Claims BatchNorm makes input scale irrelevant in all cases"],
    follow: ["Would you compute mean and std per image instead of over the dataset? Trade-offs?", "How does this change for 16-bit medical images?", "What happens to zero padding after folding normalization into the first conv?"] },
  { id: "ct", code: "S", label: "System design", diff: 3,
    prompt: "You need to fine-tune an ImageNet-pretrained 2D CNN to detect a finding in CT scans (16-bit Hounsfield units, 512×512 slices, 100–600 slices per scan). Design the input pipeline.",
    model: `<p><b>Clarify:</b> is the label per scan, per slice or a mask; which tissue the finding is in; scanner and slice-thickness variety; whether inference must be real time.</p>
<p><b>Intensity.</b> Convert stored values to HU with the DICOM rescale slope and intercept. Use windowing instead of naive scaling: for example three windows (lung −600/1500, soft tissue 40/400, bone 400/1800) stacked as the three channels. That gives the pretrained network a 3-channel input with contrast where it matters. Then apply the ImageNet normalization, since the weights expect it.</p>
<p><b>Geometry.</b> Resample to a consistent voxel spacing (slice thickness varies from about 0.6 to 5 mm across protocols). For context along the third axis, use 2.5D input: neighboring slices as extra channels (requires adapting the first conv), or aggregate per-slice features with a small sequence model for scan-level labels.</p>
<p><b>Storage and memory.</b> A 512×512×300 int16 volume is about 150 MiB; keep int16 on disk (compressed NumPy, zarr) and window on the fly so window choices can be changed without re-exporting. Sample slices or patches with oversampling of positives, because findings occupy a few slices.</p>
<p><b>Augmentation:</b> small rotations and scaling, flips only where anatomy allows, intensity jitter within the window, simulated noise for low-dose scans.</p>
<p><b>Validation:</b> split by patient, never by slice, and report per scanner and per protocol to catch domain shift.</p>`,
    must: ["Uses HU and windowing instead of dividing to 8 bits", "Explains how to get 3 channels for a pretrained model", "Handles slice spacing / resampling", "Splits by patient"],
    nice: ["2.5D or slice aggregation for 3D context", "Memory estimate and storage format", "Class imbalance / positive oversampling"],
    senior: ["Stratifies evaluation by scanner/protocol", "Keeps raw int16 and windows on the fly"],
    flags: ["Converts to 8-bit JPEG first", "Random slice-level train/test split", "Ignores slice thickness"],
    follow: ["The finding is 3–5 mm. Does your resampling preserve it?", "How would you adapt the first conv to 5 input channels without losing pretrained weights?", "Validation is great but a new hospital's scans fail. What do you check first?"] },
  { id: "foldderive", code: "M", label: "Derivation", diff: 3,
    prompt: "Show how to fold per-channel input normalization into the first conv layer. What breaks at the image border, and how would you fix it?",
    model: `<p>With \\(\\hat x_c = (x_c - \\mu_c)/\\sigma_c\\), the first conv computes \\(y = b + \\sum_{c,m,n} w_{c,m,n} \\hat x_c[i+m, j+n]\\). Substituting:</p>
\\[ y = \\Big(b - \\sum_{c,m,n} \\frac{w_{c,m,n}\\mu_c}{\\sigma_c}\\Big) + \\sum_{c,m,n} \\frac{w_{c,m,n}}{\\sigma_c}\\, x_c[i+m, j+n] \\]
<p>So \\(w'_{c,m,n} = w_{c,m,n}/\\sigma_c\\) and \\(b' = b - \\sum_{c,m,n} w_{c,m,n}\\mu_c/\\sigma_c\\) reproduce the output on raw inputs, removing a preprocessing pass (useful on edge devices, and the same algebra as folding BatchNorm).</p>
<p><b>The border.</b> The bias correction assumes every tap sees a real pixel. With zero padding, the original model padded the <em>normalized</em> input with 0, which corresponds to raw value \\(\\mu_c\\). The folded model pads raw input with 0, which in normalized terms is \\(-\\mu_c/\\sigma_c\\), so outputs within half a kernel of the border change. Fixes: pad the raw input with the per-channel mean (explicit pad op before the conv), or accept the small border difference and verify the accuracy impact. If the input is quantized to uint8 for an NPU, check that the new weights' range still quantizes well, since dividing by σ ≈ 0.22 scales weights up by about 4.5×.</p>`,
    must: ["Correct w′ = w/σ_c", "Correct b′ including the sum over all taps", "Identifies the padding mismatch"],
    nice: ["Gives a fix for the border (pad with μ)", "Connects to folding BatchNorm"],
    senior: ["Mentions quantization range of the new weights", "Explains the normalized-space value of raw zero padding"],
    flags: ["Folds the mean into the weights instead of the bias", "Forgets the sum over spatial taps in the bias"],
    follow: ["How do you fold a BatchNorm that comes after a conv?", "Can you fold normalization if the first layer is a ViT patch embedding?", "Does this work if the first layer has no bias term?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l01",
  setup() { Lab.init(); Layout.init(); Mem.init(); },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
