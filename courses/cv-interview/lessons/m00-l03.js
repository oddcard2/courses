/* Lesson 0.3 · Biological inspiration */
(function () {
"use strict";
const { $, $$, css, svgEl } = Course.util;

/* ================= model neuron lab ================= */
const Neuron = (function () {
  const st = { type: "complex", theta: 0, lam: 8, sig: 3, gam: 0.5 };
  let W = 240, H = 160, stim = null, raf = 0;
  const RMAX = 15;
  const deg = (d) => d * Math.PI / 180;

  function kernels() {
    const { type, theta, lam, sig, gam } = st;
    if (type === "dog") {
      const sc = sig * 0.6, ss = sc * 2, r = Math.min(RMAX, Math.ceil(3 * ss)), K = 2 * r + 1;
      const k = new Float32Array(K * K);
      let s1 = 0, s2 = 0; const g1 = new Float32Array(K * K), g2 = new Float32Array(K * K);
      for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
        const y = a - r, x = b - r, d2 = x * x + y * y;
        g1[a * K + b] = Math.exp(-d2 / (2 * sc * sc)); g2[a * K + b] = Math.exp(-d2 / (2 * ss * ss));
        s1 += g1[a * K + b]; s2 += g2[a * K + b];
      }
      for (let i = 0; i < K * K; i++) k[i] = g1[i] / s1 - g2[i] / s2;
      return { r, K, lin: k };
    }
    const r = Math.min(RMAX, Math.ceil(3 * sig / Math.min(gam, 1))), K = 2 * r + 1;
    const ke = new Float32Array(K * K), ko = new Float32Array(K * K);
    const s = Math.sin(deg(theta)), c = Math.cos(deg(theta));
    let mean = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const y = a - r, x = b - r;
      const xp = x * s + y * c, yp = x * c - y * s;
      const env = Math.exp(-(xp * xp + gam * gam * yp * yp) / (2 * sig * sig));
      ke[a * K + b] = env * Math.cos(2 * Math.PI * xp / lam);
      ko[a * K + b] = env * Math.sin(2 * Math.PI * xp / lam);
      mean += ke[a * K + b];
    }
    mean /= K * K;
    let norm = 0;
    for (let i = 0; i < K * K; i++) { ke[i] -= mean; norm += Math.abs(ke[i]) + Math.abs(ko[i]); }
    for (let i = 0; i < K * K; i++) { ke[i] /= norm; ko[i] /= norm; }
    return { r, K, even: ke, odd: ko, lin: type === "odd" ? ko : ke };
  }

  function drawStimulus() {
    W = 240; H = 160;
    stim = new Float32Array(W * H);
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) stim[y * W + x] = v; };
    [0, 45, 90, 135].forEach((o, i) => {
      const s = Math.sin(deg(o)), c = Math.cos(deg(o)), x0 = 4 + i * 60;
      for (let y = 4; y < 60; y++) for (let x = x0; x < x0 + 56; x++) set(x, y, 0.8 * Math.cos(2 * Math.PI * (x * s + y * c) / 8));
    });
    for (let y = 70; y < 156; y++) for (let x = 4; x < 44; x++) {
      const d1 = Math.hypot(x - 24, y - 92), d2 = Math.hypot(x - 24, y - 134);
      if (d1 < 9) set(x, y, 0.9); if (d2 < 9) set(x, y, -0.9);
    }
    for (let y = 70; y < 156; y++) for (let x = 54; x < 104; x++) set(x, y, x < 79 ? -0.7 : 0.7);
    for (let y = 70; y < 156; y++) for (let x = 116; x < 119; x++) set(x, y, 0.9);
    for (let y = 110; y < 113; y++) for (let x = 128; x < 176; x++) set(x, y, -0.9);
    for (let y = 70; y < 128; y++) for (let x = 184; x < 236; x++) set(x, y, 0.8 * Math.cos(2 * Math.PI * y / 14));
  }

  function paintGray(canvas, arr, w, h, mode, max) {
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext("2d"), img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      let v = arr[i];
      v = mode === "signed" ? 128 + v / max * 127 : mode === "mag" ? v / max * 255 : 128 + v * 115;
      v = Math.max(0, Math.min(255, v));
      img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = v; img.data[4 * i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  function paintKernel(k) {
    const cv = $("#nrK"), K = k.K, arr = k.lin, g = cv.getContext("2d");
    let mx = 0; for (let i = 0; i < arr.length; i++) mx = Math.max(mx, Math.abs(arr[i]));
    const s = cv.width / K;
    g.fillStyle = css("--sunk"); g.fillRect(0, 0, cv.width, cv.height);
    const show = st.type === "complex" ? k.even : arr;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const v = show[a * K + b] / mx; if (Math.abs(v) < 0.02) continue;
      g.globalAlpha = Math.min(1, Math.abs(v)); g.fillStyle = v > 0 ? css("--good") : css("--bad");
      g.fillRect(b * s, a * s, Math.ceil(s), Math.ceil(s));
    }
    g.globalAlpha = 1;
    const caps = { dog: "Receptive field · green excitatory center, red inhibitory surround",
      even: "Receptive field · green excitatory, red inhibitory stripes",
      odd: "Receptive field · one excitatory and one inhibitory side: an edge detector",
      complex: "Even member of the quadrature pair (the odd one is shifted a quarter cycle)" };
    $("#nrKCap").textContent = `${K}×${K} px · ` + caps[st.type];
  }
  function respond(k) {
    const r = k.r, K = k.K, out = new Float32Array(W * H);
    const conv = (ker) => {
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
    };
    if (st.type === "complex") {
      const e = conv(k.even), o = conv(k.odd);
      for (let i = 0; i < W * H; i++) out[i] = Math.sqrt(e[i] * e[i] + o[i] * o[i]);
      return { arr: out, mode: "mag" };
    }
    return { arr: conv(k.lin), mode: "signed" };
  }
  function cellResponse(k, phi, psi) {
    const r = k.r, K = k.K, s = Math.sin(deg(phi)), c = Math.cos(deg(phi)), f = 1 / st.lam;
    let e = 0, o = 0, l = 0;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const y = a - r, x = b - r, gv = Math.cos(2 * Math.PI * f * (x * s + y * c) + psi);
      if (k.even) { e += k.even[a * K + b] * gv; o += k.odd[a * K + b] * gv; }
      l += k.lin[a * K + b] * gv;
    }
    if (st.type === "complex") return Math.sqrt(e * e + o * o);
    return Math.max(0, l);
  }
  function chart(svgId, xs, ys, xTicks, xLabel, marker) {
    const svg = $(svgId); svg.innerHTML = "";
    const x0 = 36, x1 = 308, y0 = 12, y1 = 128;
    const mx = Math.max(...ys, 1e-9);
    const X = (v) => x0 + (v - xs[0]) / (xs[xs.length - 1] - xs[0]) * (x1 - x0), Y = (v) => y1 - v / mx * (y1 - y0);
    [0, 0.5, 1].forEach(v => {
      svgEl("line", { x1: x0, y1: y1 - v * (y1 - y0), x2: x1, y2: y1 - v * (y1 - y0), stroke: css("--line"), "stroke-width": 0.8 }, svg);
      const t = svgEl("text", { x: x0 - 6, y: y1 - v * (y1 - y0) + 4, "text-anchor": "end" }, svg); t.textContent = v.toFixed(1);
    });
    xTicks.forEach(v => { const t = svgEl("text", { x: X(v), y: y1 + 15, "text-anchor": "middle" }, svg); t.textContent = v + "°"; });
    const tl = svgEl("text", { x: (x0 + x1) / 2, y: y1 + 32, "text-anchor": "middle" }, svg); tl.textContent = xLabel;
    let d = ""; xs.forEach((x, i) => { d += (i ? "L" : "M") + X(x).toFixed(1) + "," + Y(ys[i]).toFixed(1); });
    svgEl("path", { d: d + `L${X(xs[xs.length - 1])},${y1}L${X(xs[0])},${y1}Z`, fill: css("--accent"), "fill-opacity": 0.12, stroke: "none" }, svg);
    svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2.2 }, svg);
    if (marker !== null) svgEl("line", { x1: X(marker), y1: y0, x2: X(marker), y2: y1, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "3 3" }, svg);
  }
  function render() {
    raf = 0;
    const { type } = st;
    $$(".nr-gabor").forEach(el => { el.hidden = type === "dog" && !el.querySelector("#nrLam"); });
    $("#nrThetaOut").textContent = st.theta; $("#nrLamOut").textContent = st.lam;
    $("#nrSigOut").textContent = st.sig.toFixed(1); $("#nrGamOut").textContent = st.gam.toFixed(1);
    const k = kernels();
    paintKernel(k);
    paintGray($("#nrStim"), stim, W, H, "stim");
    const { arr, mode } = respond(k);
    let mx = 1e-9; for (let i = 0; i < arr.length; i++) mx = Math.max(mx, Math.abs(arr[i]));
    paintGray($("#nrResp"), arr, W, H, mode, mx);
    $("#nrRespCap").textContent = mode === "mag" ? "Response at every position · black = 0, white = strongest" : "Response at every position · gray = 0, white = excited, black = inhibited";
    const orients = []; for (let o = 0; o <= 180; o += 5) orients.push(o);
    const phases = []; for (let p = 0; p < 360; p += 30) phases.push(p * Math.PI / 180);
    const tune = orients.map(o => Math.max(...phases.map(p => cellResponse(k, o, p))));
    chart("#svgTune", orients, tune, [0, 45, 90, 135, 180], "grating orientation", type === "dog" ? null : st.theta);
    const pref = type === "dog" ? 0 : st.theta;
    const ps = []; for (let p = 0; p <= 360; p += 10) ps.push(p);
    chart("#svgPhase", ps, ps.map(p => cellResponse(k, pref, p * Math.PI / 180)), [0, 90, 180, 270, 360], "grating phase", null);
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
        const c = document.createElement("canvas"); c.width = 240; c.height = 160;
        const g = c.getContext("2d"), s = Math.max(240 / im.width, 160 / im.height);
        g.drawImage(im, (240 - im.width * s) / 2, (160 - im.height * s) / 2, im.width * s, im.height * s);
        URL.revokeObjectURL(url);
        const d = g.getImageData(0, 0, 240, 160).data; W = 240; H = 160; stim = new Float32Array(W * H);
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
  return { init, render: schedule, cancel: () => { if (raf) cancelAnimationFrame(raf); raf = 0; } };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Receptive field (neuroscience)", "The region of the visual field where a stimulus changes a neuron's firing. Deep learning borrowed the term."],
  ["ON-center cell, uniform light", "Almost no response: center excitation and surround inhibition cancel. The cell reports local contrast."],
  ["Simple cell", "Oriented bar or edge at a specific position; roughly linear; modeled by a Gabor filter."],
  ["Complex cell", "Same orientation preference, but tolerant to position and phase within a larger field; modeled by the energy model."],
  ["Energy model", "E = (g_even · I)² + (g_odd · I)² for a quadrature pair. For a grating, cos²φ + sin²φ = 1 makes E independent of phase."],
  ["Gabor parameters", "θ orientation, λ wavelength (f = 1/λ), σ envelope width, γ aspect ratio, ψ phase (0 = bar, π/2 = edge)."],
  ["DoG ≈ ?", "A scaled Laplacian of Gaussian: G(kσ) − G(σ) ≈ (k−1)σ²∇²G. Weights sum to zero."],
  ["Ventral stream", "Retina → LGN → V1 → V2 → V4 → IT: receptive fields grow, features get more complex, tolerance increases."],
  ["Biology → CNN", "Simple cell ≈ conv + ReLU; complex cell ≈ pooling; hierarchy ≈ depth; orientation columns ≈ channels; divisive normalization ≈ LRN."],
  ["Where the analogy breaks", "No exact weight sharing, no backprop, heavy feedback, foveation and eye movements, spikes, different failure modes."],
  ["Yamins et al. 2014", "CNNs trained to recognize objects predict IT neurons (top layers) and V4 neurons (middle layers) better than earlier models."],
  ["Divisive normalization", "r_i = x_iⁿ / (σⁿ + Σ_j x_jⁿ): contrast gain control and competition. AlexNet's LRN is this across channels."]
];

/* ================= quiz ================= */
const QS = [
  { id: "simple", type: "single", diff: 1,
    stem: "<p>What does a V1 <em>simple cell</em> respond to best?</p>",
    options: [
      ["A small spot of light anywhere in the visual field", "Spots drive retinal and LGN cells; V1 simple cells barely respond to them."],
      ["A bar or edge of a particular orientation at a particular position", "Correct. Hubel and Wiesel mapped separate excitatory and inhibitory stripes."],
      ["An oriented edge anywhere within a large region", "That describes a complex cell."],
      ["A specific object, such as a face", "Face-selective cells are found much later in the hierarchy, in IT."]
    ], correct: [1],
    explain: "A simple cell is close to a linear filter followed by a threshold, which is what conv + ReLU computes." },
  { id: "uniform", type: "single", diff: 1,
    stem: "<p>Uniform light covers the whole receptive field of an ON-center retinal ganglion cell. What happens?</p>",
    options: [
      ["It fires at its maximum rate.", "Only light restricted to the center gives a strong response."],
      ["Its response changes very little, because center excitation and surround inhibition cancel.", "Correct. The cell encodes local contrast, not absolute brightness."],
      ["It is completely silenced.", "Silencing comes from light on the surround alone."],
      ["It responds only if the light is moving.", "Center–surround cells respond to static spots too."]
    ], correct: [1],
    explain: "The DoG model has weights that sum to zero for the same reason." },
  { id: "complex", type: "single", diff: 2,
    stem: "<p>What distinguishes a complex cell from a simple cell?</p>",
    options: [
      ["It prefers a different orientation.", "Complex cells are orientation selective in the same way."],
      ["It keeps orientation selectivity but responds over a range of positions and to both bar polarities.", "Correct. That tolerance is what pooling gives in a CNN."],
      ["It responds to color instead of brightness.", "Color is handled by separate pathways; complex cells are defined by spatial tolerance."],
      ["It has a smaller receptive field.", "Complex cells usually have larger receptive fields."]
    ], correct: [1],
    explain: "Hubel and Wiesel proposed that complex cells pool simple cells of the same orientation at nearby positions." },
  { id: "pool", type: "single", diff: 1,
    stem: "<p>Which CNN component plays the role closest to complex cells?</p>",
    options: [
      ["The convolution filters", "Filters are the simple-cell analog."],
      ["Pooling over nearby positions of the same channel", "Correct. Pooling keeps the feature and drops its exact location."],
      ["The softmax layer", "Softmax is a decision stage with no cortical counterpart in this story."],
      ["Dropout", "Dropout is a training-time regularizer."]
    ], correct: [1],
    explain: "The Neocognitron (lesson 0.4) made this explicit with alternating S-cell and C-cell layers." },
  { id: "stream", type: "order", diff: 1,
    stem: "<p>Order the stages of the ventral stream, from the eye inward.</p>",
    items: ["Retina", "LGN (thalamus)", "V1", "V2", "V4", "IT (inferotemporal cortex)"],
    start: [2, 5, 0, 4, 1, 3],
    explain: "Receptive fields and tolerance grow along this order." },
  { id: "borrowed", type: "multi", diff: 2,
    stem: "<p>Which features of CNNs have a clear counterpart in the visual cortex? Select all that apply.</p>",
    options: [
      ["Local receptive fields", "Yes: every visual neuron has one."],
      ["A hierarchy with growing receptive fields", "Yes: V1 → V2 → V4 → IT."],
      ["Pooling for tolerance to small shifts", "Yes: complex cells."],
      ["Learning by backpropagating exact error gradients", "No known cortical mechanism does this."],
      ["The exact same weights reused at every position", "No: each neuron has its own synapses. Weight sharing is an engineering shortcut."]
    ], correct: [0, 1, 2],
    explain: "Biology inspired the architecture, not the learning rule." },
  { id: "freq", type: "numeric", diff: 1,
    stem: "<p>A Gabor filter has wavelength λ = 8 pixels. What is its preferred spatial frequency in cycles per pixel?</p>",
    answer: 0.125, tol: 0.001, unit: "cycles/px",
    mistakes: { 8: "That is the wavelength. Frequency is its inverse.", 0.785: "That is the angular frequency 2π/8 in radians per pixel." },
    explain: "f = 1/λ = 1/8 = 0.125 cycles per pixel." },
  { id: "energy", type: "single", diff: 2,
    stem: "<p>Why is the energy model \\(E = (g_e \\cdot I)^2 + (g_o \\cdot I)^2\\) insensitive to the phase of a grating at the preferred orientation?</p>",
    options: [
      ["Squaring removes the sign, so any filter output becomes phase-invariant.", "One squared filter still swings between 0 and its maximum as the grating moves."],
      ["The two outputs behave like \\(A\\cos\\phi\\) and \\(-A\\sin\\phi\\), and \\(\\cos^2 + \\sin^2 = 1\\).", "Correct. It needs a quadrature pair: same envelope and frequency, a quarter-cycle apart."],
      ["The envelope averages the grating to zero.", "Then the cell would not respond at all."],
      ["The odd filter cancels the even one.", "Their squared outputs add; they do not cancel."]
    ], correct: [1],
    explain: "See M3. The invariance is approximate and needs several cycles under the envelope." },
  { id: "alexnet", type: "single", diff: 1,
    stem: "<p>What do the first-layer filters of AlexNet (and most trained CNNs) mostly look like?</p>",
    options: [
      ["Random noise", "Trained first-layer filters are strikingly structured."],
      ["Oriented, Gabor-like edge and stripe detectors plus color-opponent blobs", "Correct. Sparse coding of natural images gives similar filters."],
      ["Small pictures of the training classes", "Class-like patterns appear only in deep layers, if anywhere."],
      ["Uniform averaging kernels", "A few filters are smooth, but most are oriented."]
    ], correct: [1],
    explain: "This convergence across brains, sparse coding and CNNs points to natural image statistics." },
  { id: "gaborcode", type: "code", diff: 2,
    stem: "<p>What does setting <code>psi = np.pi / 2</code> do to this filter?</p><pre>xr =  x * np.sin(theta) + y * np.cos(theta)\nyr =  x * np.cos(theta) - y * np.sin(theta)\ng  = np.exp(-(xr**2 + (gamma * yr)**2) / (2 * sigma**2)) \\\n     * np.cos(2 * np.pi * xr / lam + psi)</pre>",
    options: [
      ["Rotates the filter by 90°", "Rotation is controlled by theta."],
      ["Makes it odd-symmetric (a sine under the envelope), so it prefers edges rather than bars", "Correct. cos(u + π/2) = −sin(u)."],
      ["Doubles its preferred frequency", "Frequency is set by lam."],
      ["Makes it isotropic", "Isotropy would need gamma = 1 and no carrier; the phase does not affect it."]
    ], correct: [1],
    explain: "psi = 0 gives the even (bar) filter, psi = π/2 the odd (edge) filter. Together they form a quadrature pair." },
  { id: "divnorm", type: "single", diff: 2,
    stem: "<p>Divisive normalization computes \\(r_i = x_i^n / (\\sigma^n + \\sum_j x_j^n)\\) over neighboring units. What does it do, and where did it appear in CNNs?</p>",
    options: [
      ["It implements dropout; it appears in every ResNet.", "Dropout is random masking, unrelated to this formula."],
      ["Contrast gain control and competition between channels; AlexNet's local response normalization", "Correct. LRN divides each activation by the pooled activity of neighboring channels."],
      ["It whitens the input image; it is the ImageNet mean/std normalization.", "Input normalization uses fixed dataset statistics, not neighbors' activity."],
      ["It is identical to BatchNorm.", "BatchNorm standardizes with batch statistics and learns a scale and shift; it does not divide by neighbors' activity."]
    ], correct: [1],
    explain: "LRN fell out of use after BatchNorm, but normalization of some kind is in almost every modern network." },
  { id: "breaks", type: "multi", diff: 2,
    stem: "<p>Which statements describe real differences between the visual cortex and a standard CNN? Select all that apply.</p>",
    options: [
      ["Cortex has many feedback connections from higher to lower areas.", "True."],
      ["Cortex does not share identical weights across positions.", "True."],
      ["Cortex processes a uniform-resolution image in one glance.", "False. That describes the CNN; the eye has a fovea and moves several times a second."],
      ["CNNs are more susceptible to small adversarial perturbations than people.", "True."],
      ["V1 neurons have no receptive fields.", "False. The concept comes from them."]
    ], correct: [0, 1, 3],
    explain: "Similar accuracy on some tasks does not imply similar mechanisms." },
  { id: "yamins", type: "single", diff: 2,
    stem: "<p>What was the main finding of Yamins et al. (2014)?</p>",
    options: [
      ["CNNs copy the exact wiring of the visual cortex.", "No; the models were optimized for a task, not wired from anatomy."],
      ["CNNs optimized for object recognition predict responses of neurons in monkey IT (and V4, from middle layers) better than earlier models.", "Correct. Better task performance went with better neural prediction."],
      ["Monkeys learn with backpropagation.", "The paper says nothing about the brain's learning rule."],
      ["CNNs outperform monkeys on every visual task.", "That was not the claim, and it is not true."]
    ], correct: [1],
    explain: "It turned CNNs into the leading models of the ventral stream, which is now benchmarked by efforts such as Brain-Score." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "inspire", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "An interviewer asks: \"How did neuroscience influence the design of CNNs, and where does the analogy break down?\" Give a structured answer in about two minutes.",
    model: `<p><b>What carried over.</b></p>
<ul>
<li><b>Local receptive fields.</b> Kuffler (1953) and Hubel &amp; Wiesel (1959–62) showed visual neurons respond to small regions. CNN units see small windows.</li>
<li><b>Oriented feature detectors.</b> V1 simple cells act like oriented linear filters plus a threshold, conv + ReLU. Trained CNN first layers learn Gabor-like edges much like V1 fields.</li>
<li><b>Pooling for tolerance.</b> Complex cells respond to an orientation over a range of positions, as if pooling simple cells. That is pooling in CNNs.</li>
<li><b>Hierarchy.</b> V1 → V2 → V4 → IT: growing receptive fields, more complex features, more invariance. CNN depth follows the same pattern; Fukushima's Neocognitron (1980) built it explicitly.</li>
<li><b>Normalization.</b> Divisive normalization appears as AlexNet's LRN.</li>
</ul>
<p><b>Where it breaks.</b> Cortex has no exact weight sharing; it does not learn with backpropagated gradients; it has extensive feedback and recurrence; it uses a fovea and eye movements; neurons spike. CNNs also fail differently: adversarial examples, texture bias.</p>
<p><b>The modern link</b> goes both ways: task-optimized CNNs are the best predictors of ventral-stream neurons (Yamins et al., 2014), but beyond a point better ImageNet accuracy no longer means better brain prediction. My takeaway: biology suggested the priors; engineering choices since then are justified by data and compute, not by anatomy.</p>`,
    must: ["Local receptive fields", "Simple cells ↔ filters, complex cells ↔ pooling", "Hierarchy ↔ depth", "At least two concrete points where the analogy breaks"],
    nice: ["Gabor-like first-layer filters", "Divisive normalization / LRN", "Neocognitron as the bridge"],
    senior: ["Mentions Yamins et al. or Brain-Score and its limits", "Frames biology as motivation, not justification"],
    flags: ["Claims CNNs work like the brain", "Claims the brain uses backprop", "Cannot name a difference"],
    follow: ["Is weight sharing biologically plausible? What does the brain do instead?", "What experiment would show that a CNN and a human use different cues?", "Would adding feedback connections help a production detector?"] },
  { id: "energy-proof", code: "M", label: "Derivation", diff: 3,
    prompt: "Show that the energy model of a complex cell responds to a grating independently of its phase. Which properties of the two filters does the proof need, and when does it fail?",
    model: `<p>Let \\(g_e(x) = w(x)\\cos(2\\pi f x')\\) and \\(g_o(x) = w(x)\\sin(2\\pi f x')\\), same envelope \\(w\\), same frequency and orientation (a quadrature pair). The response is \\(E = \\langle g_e, I\\rangle^2 + \\langle g_o, I\\rangle^2\\).</p>
<p>For the grating</p>\\[ I = \\cos(2\\pi f x' + \\phi) = \\cos(2\\pi f x')\\cos\\phi - \\sin(2\\pi f x')\\sin\\phi \\]<p>the two filter outputs are</p>\\[ \\langle g_e, I\\rangle = \\cos\\phi\\!\\int\\! w\\cos^2 - \\sin\\phi\\!\\int\\! w\\cos\\sin \\]\\[ \\langle g_o, I\\rangle = \\cos\\phi\\!\\int\\! w\\sin\\cos - \\sin\\phi\\!\\int\\! w\\sin^2 \\]
<p>Using \\(\\cos^2 = (1+\\cos 2u)/2\\), \\(\\sin^2 = (1-\\cos 2u)/2\\), \\(\\sin\\cos = \\sin(2u)/2\\): when the envelope spans several cycles, the terms oscillating at \\(2f\\) integrate to almost zero, so \\(\\int w\\cos^2 \\approx \\int w\\sin^2 \\approx A = \\tfrac12\\int w\\) and the cross term \\(\\approx 0\\). Then \\(\\langle g_e, I\\rangle \\approx A\\cos\\phi\\), \\(\\langle g_o, I\\rangle \\approx -A\\sin\\phi\\), and \\(E \\approx A^2\\).</p>
<p><b>Needs:</b> matched envelopes and frequency, 90° phase offset, several cycles under the envelope (narrow bandwidth). <b>Fails</b> when the envelope is short (one cycle or less), when the even filter has a DC component (uniform brightness then leaks in), or for gratings away from the preferred frequency or orientation, where the two responses differ in amplitude. In practice complex cells also pool over position, which adds tolerance beyond phase.</p>`,
    must: ["Sets up a quadrature pair (same envelope, 90° offset)", "Expands the grating and gets A cos φ and −A sin φ", "Concludes E ≈ A² independent of φ"],
    nice: ["Justifies dropping the 2f terms (several cycles under the envelope)", "Mentions DC leakage of the even filter"],
    senior: ["States when it fails (short envelope, off-preferred stimuli)", "Relates to CNN pooling or to Hilbert pairs / analytic signals"],
    flags: ["Claims squaring a single filter is enough", "Ignores the envelope entirely without saying it is an approximation"],
    follow: ["What is the analytic signal, and how does it relate to this pair?", "How would you build a phase-invariant feature in a CNN layer?", "Why might phase invariance be undesirable for some tasks?"] },
  { id: "maxpool", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Is a max-pooling layer \"a complex cell\"? Compare the two carefully.",
    model: `<p><b>Similar in purpose:</b> both combine responses of simpler, position-specific detectors that share a feature preference, and keep the feature while discarding its exact position. Both increase tolerance and receptive field size.</p>
<p><b>Different in mechanism:</b></p>
<ul>
<li><b>Operation.</b> The classic energy model sums <em>squares</em> of a quadrature pair, which gives phase invariance at one location. Max pooling takes the maximum of rectified outputs over a spatial window. HMAX (Riesenhuber &amp; Poggio, 1999) argued for MAX as the cortical operation; the biology probably uses a mix.</li>
<li><b>Subsampling.</b> CNN pooling usually has a stride, which reduces resolution and causes aliasing (lesson 2.2). Complex cells do not "downsample" a grid.</li>
<li><b>Learned or fixed.</b> CNN pooling is fixed; what it pools over is set by the learned filters. Many modern networks replace pooling with strided convolutions, letting the network learn the pooling.</li>
<li><b>Invariance type.</b> Max pooling gives shift tolerance; it does not create phase invariance unless the channels below happen to form quadrature-like pairs.</li>
</ul>
<p>So: same role, different computation. It is a fair analogy for explaining pooling, not a claim of equivalence.</p>`,
    must: ["Shared role: tolerance to position while keeping the feature", "Energy model uses squared quadrature pair; max pool uses max over space", "Mentions stride/subsampling difference"],
    nice: ["HMAX and the MAX hypothesis", "Strided convs replacing pooling"],
    senior: ["Mentions aliasing / loss of equivariance from striding", "Distinguishes phase invariance from shift tolerance"],
    flags: ["Says they are the same thing", "Cannot describe what a complex cell does"],
    follow: ["Why did average pooling lose to max pooling in early CNNs?", "What does a strided conv learn that max pooling cannot?", "How would you build an energy-model layer in PyTorch?"] },
  { id: "textile", code: "S", label: "System design", diff: 3,
    prompt: "A textile factory wants to flag fabric defects. You have thousands of images of good fabric and about 40 images of defects of several kinds. Compare a classical Gabor filter bank approach with a deep-learning approach, and propose what you would build.",
    model: `<p><b>Gabor bank + anomaly scoring.</b> Fabric is a periodic texture, which Gabor filters describe well. Apply 4–8 orientations × 3 wavelengths, compute local energy maps, model their statistics on good fabric (mean and covariance per filter, or a Gaussian per location), and flag pixels whose responses are unlikely. Pros: needs no defect labels, fast, interpretable ("unusual energy at 90° and 6 px"), runs on cheap hardware. Cons: tuning per fabric type, struggles with subtle color defects and complex patterns, many false alarms near seams and lighting changes.</p>
<p><b>Deep learning.</b> With 40 defects, supervised training alone is risky. Better: anomaly detection on features from an ImageNet-pretrained CNN (PatchCore/PaDiM-style memory banks of good patches), trained only on good fabric; use the 40 defects for validation and threshold setting. Pros: robust features, handles varied patterns and color, state of the art on industrial anomaly benchmarks. Cons: needs a GPU or careful optimization, less interpretable, still needs per-fabric fitting.</p>
<p><b>Proposal.</b> Start with the pretrained-feature anomaly detector as the main model, keep a Gabor-energy baseline for comparison and for explanations to operators, and log every flagged patch for labeling. Once a few hundred defects are labeled, add a supervised classifier for defect type. Evaluate per defect type with recall at a fixed false-alarm rate per meter of fabric, tied to the cost of a missed defect versus a stopped line. Control lighting and camera setup, since texture statistics depend on them.</p>`,
    must: ["Recognizes the few-defect problem and suggests anomaly detection / one-class modeling", "Explains how a Gabor bank models texture", "Weighs interpretability/cost vs robustness"],
    nice: ["Pretrained-feature anomaly methods (PatchCore/PaDiM)", "Uses the 40 defects for validation/thresholds", "Lighting and setup control"],
    senior: ["Metric tied to cost (recall at fixed false alarms per meter)", "Plan to grow labels and add a supervised stage later"],
    flags: ["Trains a supervised CNN on 40 images without augmentation or pretraining concerns", "Ignores false alarms"],
    follow: ["Fabric type changes weekly. How does your system adapt?", "How do you choose the anomaly threshold?", "Operators distrust the model. What do you show them?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m00-l03",
  setup() {
    Neuron.init();
    Course.onTheme(Neuron.render);
    Course.onCleanup(Neuron.cancel);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
