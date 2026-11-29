/* Lesson 2.4 · AlexNet: the 2012 moment */
(function () {
"use strict";
const { $, $$, css, fmt, svgEl } = Course.util;

const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
const comma = (n) => Math.round(n).toLocaleString("en-US");
function gauss() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

/* ================= layer explorer ================= */
const Alex = (function () {
  // name, kind, cin, cout, k, outHW, groupedInPaper, stride/pad note, what follows, description
  const L = [
    ["conv1", "conv", 3, 96, 11, 55, false, "11×11, stride 4", "ReLU, LRN, max pool 3/2 → 27×27",
      "96 large filters with stride 4 shrink 227×227 to 55×55 at once. Large stride saves compute but skips pixels; ZFNet (lesson 2.5) found aliasing and dead filters here and used 7×7 with stride 2. Both GPUs see the whole image, 48 filters each."],
    ["conv2", "conv", 96, 256, 5, 27, true, "5×5, pad 2", "ReLU, LRN, max pool 3/2 → 13×13",
      "The most expensive layer: a 5×5 kernel at 27×27 resolution. In the paper each GPU's 128 filters see only the 48 conv1 maps on the same GPU, which halves both parameters and compute."],
    ["conv3", "conv", 256, 384, 3, 13, false, "3×3, pad 1", "ReLU",
      "The one convolution that communicates across GPUs: every filter sees all 256 conv2 maps."],
    ["conv4", "conv", 384, 384, 3, 13, true, "3×3, pad 1", "ReLU",
      "Grouped: each GPU's 192 filters see only the 192 conv3 maps on the same GPU."],
    ["conv5", "conv", 384, 256, 3, 13, true, "3×3, pad 1", "ReLU, max pool 3/2 → 6×6",
      "Grouped like conv4. Its 6×6×256 pooled output (9,216 values) is flattened for fc6."],
    ["fc6", "fc", 9216, 4096, 0, 1, false, "dense", "ReLU, dropout 0.5",
      "A single matrix of 9,216 × 4,096 weights holds most of the network's parameters but uses only a few percent of its compute: each weight is used once per image, while a conv weight is reused at every position."],
    ["fc7", "fc", 4096, 4096, 0, 1, false, "dense", "ReLU, dropout 0.5",
      "Its 4,096-dimensional output became the famous off-the-shelf image descriptor (DeCAF, 2014) used for retrieval and transfer."],
    ["fc8", "fc", 4096, 1000, 0, 1, false, "dense", "softmax over 1,000 classes",
      "The classifier. Replacing just this layer with a new one is the simplest form of fine-tuning."]
  ];
  let grouped = true, sel = 1;
  function stats(l) {
    const [name, kind, cin, cout, k, hw, g] = l;
    const groups = grouped && g ? 2 : 1;
    if (kind === "fc") return { params: cout * (cin + 1), macs: cout * cin, groups: 1, fan: cin };
    const fan = (cin / groups) * k * k;
    return { params: cout * (fan + 1), macs: hw * hw * cout * fan, groups, fan };
  }
  function render() {
    const S = L.map(stats);
    const P = S.reduce((a, s) => a + s.params, 0), M = S.reduce((a, s) => a + s.macs, 0);
    const Pfc = S.slice(5).reduce((a, s) => a + s.params, 0), Mconv = S.slice(0, 5).reduce((a, s) => a + s.macs, 0);
    const svg = $("#svgAlex"); svg.innerHTML = "";
    const xa = 92, xb = 392, W = 230, y0 = 44, rh = 30;
    const h1 = svgEl("text", { x: xa, y: 22, class: "ax-h" }, svg); h1.textContent = "share of parameters";
    const h2 = svgEl("text", { x: xb, y: 22, class: "ax-h" }, svg); h2.textContent = "share of compute (MACs)";
    [xa, xb].forEach(x => svgEl("line", { x1: x, y1: y0 - 10, x2: x, y2: y0 + rh * L.length - 6, stroke: css("--line") }, svg));
    L.forEach((l, i) => {
      const s = S[i], y = y0 + i * rh;
      const g = svgEl("g", { class: "ax-row", tabindex: 0, role: "button", "aria-label": `${l[0]}: ${(100 * s.params / P).toFixed(1)}% of parameters, ${(100 * s.macs / M).toFixed(1)}% of compute` }, svg);
      if (i === sel) svgEl("rect", { x: 2, y: y - 6, width: 676, height: rh - 2, rx: 6, fill: css("--accent-soft") }, g);
      else svgEl("rect", { x: 2, y: y - 6, width: 676, height: rh - 2, rx: 6, fill: "transparent" }, g);
      const t = svgEl("text", { x: 12, y: y + 12, class: "ax-n" }, g); t.textContent = l[0];
      const c = l[1] === "fc" ? css("--hot") : css("--accent");
      [[xa, s.params / P], [xb, s.macs / M]].forEach(([x, f]) => {
        svgEl("rect", { x, y, width: Math.max(1.5, f * W / 0.65), height: 16, rx: 3, fill: c, "fill-opacity": i === sel ? 1 : 0.75 }, g);
        const v = svgEl("text", { x: x + Math.max(1.5, f * W / 0.65) + 6, y: y + 12 }, g); v.textContent = (100 * f).toFixed(1) + "%";
      });
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    [["convolution", css("--accent")], ["dense", css("--hot")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: xa + k * 140, y: 286 - 10, width: 12, height: 12, rx: 2, fill: c }, svg);
      const t = svgEl("text", { x: xa + 18 + k * 140, y: 286 }, svg); t.textContent = lab;
    });
    const s = S[sel], l = L[sel];
    $("#axRes").innerHTML = [
      ["Total parameters", big(P), comma(P)],
      ["Compute per image", big(M) + " MACs", `≈ ${(2 * M / 1e9).toFixed(2)} GFLOPs forward`],
      ["Dense layers' share", (100 * Pfc / P).toFixed(0) + "% params", `but ${(100 * (M - Mconv) / M).toFixed(0)}% of compute`],
      ["Conv layers' share", (100 * Mconv / M).toFixed(0) + "% compute", `but ${(100 * (P - Pfc) / P).toFixed(0)}% of parameters`]
    ].map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("")
      + `<div class="res ax-desc"><span class="k">Selected: ${l[0]} · ${l[7]} · then ${l[8]}</span><span class="v">${comma(s.params)} params · ${big(s.macs)} MACs · ${s.groups > 1 ? "2 groups" : "no groups"}</span><span class="s">${l[9]}</span></div>`;
    const rows = L.map((l, i) => {
      const s = S[i];
      const out = l[1] === "fc" ? String(l[3]) : `${l[5]}×${l[5]}×${l[3]}`;
      const ker = l[1] === "fc" ? `${comma(l[2])} → ${comma(l[3])}` : `${l[4]}×${l[4]}×${s.fan / (l[4] * l[4])}`;
      return `<tr data-i="${i}" class="${i === sel ? "hl" : ""}"><td>${l[0]}</td><td>${l[7]}</td><td class="num">${ker}</td><td class="num">${s.groups}</td><td class="num">${out}</td><td class="num">${comma(s.params)}</td><td class="num">${comma(s.macs)}</td></tr>`;
    }).join("");
    $("#axTable").innerHTML = `<thead><tr><th>Layer</th><th>Op</th><th class="num">Filter / matrix</th><th class="num">Groups</th><th class="num">Output</th><th class="num">Params</th><th class="num">MACs</th></tr></thead><tbody>${rows}<tr class="tot"><td>Total</td><td></td><td></td><td></td><td></td><td class="num">${comma(P)}</td><td class="num">${comma(M)}</td></tr></tbody>`;
    $$("#axTable tbody tr[data-i]").forEach(tr => tr.addEventListener("click", () => { sel = +tr.dataset.i; render(); }));
  }
  function init() {
    $("#axGroups").addEventListener("change", e => { grouped = e.target.checked; render(); });
    render();
  }
  return { init, render };
})();

/* ================= augmentation ================= */
const Aug = (function () {
  // ImageNet RGB principal components (columns) and eigenvalues, pixels scaled to [0, 1]
  const VEC = [[-0.5675, 0.7192, 0.4009], [-0.5808, -0.0045, -0.8140], [-0.5836, -0.6948, 0.4203]];
  const VAL = [0.2175, 0.0188, 0.0045];
  let scene = null, ox = 16, oy = 16, flip = false, z = [0, 0, 0];
  function drawScene() {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d");
    let gr = g.createLinearGradient(0, 0, 0, 170); gr.addColorStop(0, "#5d8fd6"); gr.addColorStop(1, "#bcd5ef");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 170);
    g.fillStyle = "#f5d36b"; g.beginPath(); g.arc(52, 48, 22, 0, 2 * Math.PI); g.fill();
    g.fillStyle = "#ffffff"; [[150, 40, 16], [168, 34, 20], [188, 42, 15]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); });
    gr = g.createLinearGradient(0, 160, 0, 256); gr.addColorStop(0, "#6aa84f"); gr.addColorStop(1, "#3f7a32");
    g.fillStyle = gr; g.fillRect(0, 160, 256, 96);
    g.fillStyle = "#b03a2e"; g.fillRect(118, 112, 84, 66);
    g.fillStyle = "#6e2a22"; g.beginPath(); g.moveTo(110, 114); g.lineTo(160, 76); g.lineTo(210, 114); g.closePath(); g.fill();
    g.fillStyle = "#f4efe6"; g.fillRect(150, 140, 20, 38); g.fillRect(128, 124, 14, 12); g.fillRect(178, 124, 14, 12);
    g.fillStyle = "#6b4a2b"; g.fillRect(58, 130, 10, 46);
    g.fillStyle = "#2f6b2a"; g.beginPath(); g.arc(63, 118, 26, 0, 2 * Math.PI); g.fill();
    g.fillStyle = "#e8c547"; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(20 + i * 13, 216 + 10 * Math.sin(i * 1.7), 3, 0, 2 * Math.PI); g.fill(); }
    return c;
  }
  function render() {
    if (!scene) scene = drawScene();
    const crop = $("#agCrop").checked, fl = $("#agFlip").checked && flip, pca = $("#agPca").checked;
    const sig = parseFloat($("#agSig").value); $("#agSigOut").textContent = sig.toFixed(2);
    const x = crop ? ox : 16, y = crop ? oy : 16;
    const src = $("#agSrc").getContext("2d");
    src.drawImage(scene, 0, 0);
    src.save(); src.setLineDash([6, 4]); src.lineWidth = 2; src.strokeStyle = "#ffffff"; src.strokeRect(x + 1, y + 1, 222, 222);
    src.strokeStyle = "#111111"; src.lineDashOffset = 5; src.strokeRect(x + 1, y + 1, 222, 222); src.restore();
    const a = pca ? z.map(v => v * sig) : [0, 0, 0];
    const d = [0, 1, 2].map(r => 255 * (VEC[r][0] * a[0] * VAL[0] + VEC[r][1] * a[1] * VAL[1] + VEC[r][2] * a[2] * VAL[2]));
    const sd = scene.getContext("2d").getImageData(x, y, 224, 224);
    const out = $("#agOut").getContext("2d"), od = out.createImageData(224, 224);
    for (let r = 0; r < 224; r++) for (let c = 0; c < 224; c++) {
      const si = 4 * (r * 224 + (fl ? 223 - c : c)), oi = 4 * (r * 224 + c);
      for (let k = 0; k < 3; k++) od.data[oi + k] = Math.max(0, Math.min(255, sd.data[si + k] + d[k]));
      od.data[oi + 3] = 255;
    }
    out.putImageData(od, 0, 0);
    const sgn = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1);
    $("#agInfo").innerHTML = `crop offset <b>(${x}, ${y})</b> of 33 × 33 possible · flipped: <b>${fl ? "yes" : "no"}</b> · α = (${a.map(v => v.toFixed(2)).join(", ")}) · δ added to every pixel: R <b>${sgn(d[0])}</b>, G <b>${sgn(d[1])}</b>, B <b>${sgn(d[2])}</b> (0–255 scale)`;
  }
  function sample() {
    ox = Math.floor(Math.random() * 33); oy = Math.floor(Math.random() * 33);
    flip = Math.random() < 0.5; z = [gauss(), gauss(), gauss()];
    render();
  }
  function init() {
    $("#agSample").addEventListener("click", sample);
    ["agCrop", "agFlip", "agPca"].forEach(id => $("#" + id).addEventListener("change", render));
    $("#agSig").addEventListener("input", render);
    ox = 4; oy = 22; flip = true; z = [1.1, -1.4, 0.5];
    render();
  }
  return { init };
})();

/* ================= dropout ================= */
const Drop = (function () {
  const H = [0.9, 0.2, 1.4, 0.0, 0.6, 1.1, 0.3, 0.8, 1.7, 0.5, 0.0, 1.0];
  const Wt = [0.8, -0.5, 0.6, 0.9, -0.7, 0.4, 1.2, -0.3, 0.5, 0.7, -0.6, 0.3];
  const N = H.length, Y = H.reduce((a, h, i) => a + h * Wt[i], 0);
  let p = 0.5, mask = H.map(() => 1), ys = [], timer = null;
  const sdTheory = () => Math.sqrt(H.reduce((a, h, i) => a + (Wt[i] * h) ** 2, 0) * (1 - p) / p);
  function step() {
    mask = H.map(() => Math.random() < p ? 1 : 0);
    ys.push(H.reduce((a, h, i) => a + mask[i] * Wt[i] * h / p, 0));
  }
  function render() {
    $("#dpPOut").textContent = p.toFixed(2);
    const svg = $("#svgDrop"); svg.innerHTML = "";
    const ox = 320, oy = 140, last = ys.length ? ys[ys.length - 1] : null;
    H.forEach((h, i) => {
      const x = 40 + i * 51.8, y = 44, on = !ys.length || mask[i];
      svgEl("line", { x1: x, y1: y + 14, x2: ox, y2: oy - 16, stroke: on ? (Wt[i] > 0 ? css("--accent") : css("--hot")) : css("--line"), "stroke-width": on ? 0.8 + 1.6 * Math.abs(Wt[i]) : 1, "stroke-opacity": on ? 0.8 : 0.6 }, svg);
      svgEl("circle", { cx: x, cy: y, r: 14, fill: on ? css("--accent-soft") : css("--sunk"), stroke: on ? css("--accent") : css("--line"), "stroke-width": 1.5 }, svg);
      const t = svgEl("text", { x, y: y + 4, "text-anchor": "middle", class: on ? "dp-on" : "" }, svg); t.textContent = on ? h.toFixed(1) : "×";
      if (i === 0) { const l = svgEl("text", { x: 8, y: 16 }, svg); l.textContent = "hidden activations h (× = dropped)"; }
    });
    svgEl("circle", { cx: ox, cy: oy, r: 16, fill: css("--surface"), stroke: css("--ink"), "stroke-width": 1.5 }, svg);
    const ot = svgEl("text", { x: ox + 26, y: oy + 4 }, svg);
    ot.textContent = last === null ? `test-time output y = Σ wᵢhᵢ = ${Y.toFixed(2)}` : `this step: Σ wᵢmᵢhᵢ / p = ${last.toFixed(2)}`;
    // running average chart
    const c = $("#svgDropAvg"); c.innerHTML = "";
    const x0 = 46, x1 = 624, y0 = 14, y1 = 158, n = Math.max(200, ys.length);
    const sd = sdTheory(), lo = Y - 3 * sd, hi = Y + 3 * sd;
    const X = k => x0 + (k / n) * (x1 - x0), Yp = v => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0);
    [lo, Y, hi].forEach(v => { svgEl("line", { x1: x0, y1: Yp(v), x2: x1, y2: Yp(v), stroke: css("--line"), "stroke-width": 0.7 }, c); const t = svgEl("text", { x: x0 - 6, y: Yp(v) + 4, "text-anchor": "end" }, c); t.textContent = v.toFixed(1); });
    svgEl("line", { x1: x0, y1: Yp(Y), x2: x1, y2: Yp(Y), stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "5 4" }, c);
    ys.forEach((v, k) => svgEl("circle", { cx: X(k + 1), cy: Yp(v), r: 1.8, fill: css("--muted"), "fill-opacity": 0.5 }, c));
    if (ys.length) {
      let s = 0, d = "";
      ys.forEach((v, k) => { s += v; d += (k ? "L" : "M") + X(k + 1).toFixed(1) + " " + Yp(s / (k + 1)).toFixed(1); });
      svgEl("path", { d, fill: "none", stroke: css("--accent"), "stroke-width": 2 }, c);
    }
    const xt = svgEl("text", { x: x1, y: y1 + 15, "text-anchor": "end" }, c); xt.textContent = `training steps (0–${n})`;
    [["single step", css("--muted")], ["running average", css("--accent")], ["test-time output", css("--hot")]].forEach(([lab, col], k) => {
      svgEl("rect", { x: x0 + k * 160, y: 188, width: 12, height: 4, fill: col }, c);
      const t = svgEl("text", { x: x0 + 18 + k * 160, y: 194 }, c); t.textContent = lab;
    });
    const mean = ys.length ? ys.reduce((a, v) => a + v, 0) / ys.length : NaN;
    const emp = ys.length > 1 ? Math.sqrt(ys.reduce((a, v) => a + (v - mean) ** 2, 0) / (ys.length - 1)) : NaN;
    $("#dpInfo").innerHTML = ys.length
      ? `steps <b>${ys.length}</b> · running average <b>${mean.toFixed(3)}</b> vs test-time <b>${Y.toFixed(3)}</b> · spread of single steps: measured <b>${emp.toFixed(2)}</b>, theory √(Σ(wᵢhᵢ)²·(1−p)/p) = <b>${sd.toFixed(2)}</b> · units kept this step: <b>${mask.reduce((a, m) => a + m, 0)}/${N}</b>`
      : `Test-time output with every unit present: <b>${Y.toFixed(3)}</b>. Press a button to sample dropout masks.`;
  }
  function stop() { if (timer) { clearInterval(timer); timer = null; } }
  function init() {
    $("#dpP").addEventListener("input", e => { stop(); p = parseFloat(e.target.value); ys = []; mask = H.map(() => 1); render(); });
    $("#dpStep").addEventListener("click", () => { stop(); step(); render(); });
    $("#dpReset").addEventListener("click", () => { stop(); ys = []; mask = H.map(() => 1); render(); });
    $("#dpRun").addEventListener("click", () => {
      stop(); let left = 200;
      timer = setInterval(() => { for (let k = 0; k < 4 && left > 0; k++, left--) step(); render(); if (left <= 0) stop(); }, 30);
    });
    Course.onCleanup(stop);
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["AlexNet in numbers", "5 conv + 3 dense layers, ≈ 61 M parameters, 650 K neurons, ≈ 0.72 G MACs per image. ILSVRC 2012: 15.3% top-5 vs 26.2% for second place."],
  ["conv1", "96 filters of 11×11×3, stride 4: 227 → 55. The paper says 224, which gives 54: a known erratum."],
  ["Parameters vs compute", "Dense layers: ≈ 96% of parameters, ≈ 8% of compute. Convolutions: the reverse. fc6 alone ≈ 62% of parameters."],
  ["Why two GPUs", "A GTX 580 had 3 GB. Each layer was split in half; conv2, conv4, conv5 see only their own GPU's maps: grouped convolution with 2 groups."],
  ["ReLU", "max(0, a): gradient 1 when active, no saturation. Reached 25% CIFAR-10 training error 6× faster than tanh. Risk: dead units."],
  ["LRN", "Divide each activation by (k + α Σ neighbors²)^β over n = 5 adjacent channels; k = 2, α = 10⁻⁴, β = 0.75. Gave 1.2–1.4 points; dropped later."],
  ["Overlapping pooling", "3×3 windows, stride 2. −0.4% top-1, −0.3% top-5 vs 2×2 stride 2, and slightly less overfitting."],
  ["Augmentation", "Random 224 crops from 256×256 plus flips (≈ 2,048×). PCA color shift with α ~ N(0, 0.1²): over 1% top-1. Test: average of 10 crops."],
  ["Dropout", "Drop each unit in fc6, fc7 with probability 0.5. Test time: multiply by 0.5 (or inverted dropout: divide by keep-prob during training). About 2× the iterations to converge."],
  ["Training recipe", "SGD, batch 128, momentum 0.9, weight decay 0.0005, lr 0.01 ÷ 10 three times, ≈ 90 epochs, 5–6 days on two GTX 580s."],
  ["Initialization", "Weights N(0, 0.01²). Biases 1 in conv2, conv4, conv5 and dense layers (positive ReLU inputs early on), 0 elsewhere."],
  ["What survived", "Kept: ReLU, augmentation, GPUs, grouped convs (ResNeXt, MobileNet). Dropped: LRN, 11×11 stride-4 filters, huge dense heads."]
];

/* ================= questions ================= */
const QS = [
  { id: "where", type: "single", diff: 1,
    stem: "<p>Which AlexNet layer has the most parameters?</p>",
    options: [
      ["conv1, because its filters are 11×11", "Only 34,944 parameters: 96 filters × (363 + 1)."],
      ["conv2, the most expensive layer", "conv2 has the most compute, but only about 0.3 M parameters (grouped)."],
      ["fc6", "Correct. 9,216 × 4,096 weights ≈ 37.7 M, about 62% of the network."],
      ["fc8, because it has 1,000 outputs", "4,096 × 1,000 ≈ 4.1 M, far fewer than fc6."]
    ], correct: [2],
    explain: "Dense layers dominate the parameter count; convolutions dominate compute." },
  { id: "c1size", type: "numeric", diff: 1,
    stem: "<p>conv1 applies 11×11 filters with stride 4 and no padding to a 227×227 input. What is the output size (one side)?</p>",
    answer: 55, tol: 0, unit: "pixels",
    mistakes: { 54: "That is the result for a 224×224 input, the paper's stated size, which does not match its own 55×55 maps.", 56: "Check the formula ⌊(227 − 11)/4⌋ + 1.", 217: "You forgot the stride of 4." },
    explain: "⌊(227 − 11)/4⌋ + 1 = 54 + 1 = 55." },
  { id: "c1p", type: "numeric", diff: 1,
    stem: "<p>How many trainable parameters does conv1 have (96 filters of 11×11×3, one bias each)?</p>",
    answer: 34944, tol: 0, unit: "parameters",
    mistakes: { 34848: "Add one bias per filter.", 11616: "Each filter covers all 3 input channels: 11 · 11 · 3 = 363 weights.", 363: "That is one filter. There are 96." },
    explain: "96 · (11 · 11 · 3 + 1) = 96 · 364 = 34,944." },
  { id: "fc6p", type: "numeric", diff: 2,
    stem: "<p>fc6 maps the flattened 6×6×256 output of pool5 to 4,096 units. How many parameters does it have, including biases?</p>",
    answer: 37752832, tol: 0, unit: "parameters",
    mistakes: { 37748736: "Add 4,096 biases.", 1052672: "The input is 6 · 6 · 256 = 9,216 values, not 256.", 16781312: "That is fc7 (4,096 → 4,096)." },
    explain: "4,096 · (9,216 + 1) = 37,752,832." },
  { id: "erratum", type: "single", diff: 2,
    stem: "<p>The paper states a 224×224 input, yet conv1 (11×11, stride 4, no padding) produces 55×55 maps. What resolves this?</p>",
    options: [
      ["The network used dilated convolutions.", "Dilation came much later and was not used."],
      ["The arithmetic only works for 227×227 inputs (or 224 with extra padding); implementations use one of these.", "Correct. ⌊(224 − 11)/4⌋ + 1 = 54."],
      ["Pooling before conv1 changed the size.", "There is no pooling before conv1."],
      ["The 55 refers to a different layer.", "55×55×96 is conv1's stated output."]
    ], correct: [1],
    explain: "A well-known inconsistency; interviewers use it to check that candidates actually compute shapes." },
  { id: "groups", type: "multi", diff: 2,
    stem: "<p>In the original two-GPU AlexNet, which layers see only the feature maps on their own GPU? Select all that apply.</p>",
    options: [
      ["conv1", "conv1's input is the image, which both GPUs see in full."],
      ["conv2", "Correct."],
      ["conv3", "conv3 is the convolution that communicates across GPUs."],
      ["conv4", "Correct."],
      ["conv5", "Correct."],
      ["fc6", "The dense layers receive inputs from both GPUs."]
    ], correct: [1, 3, 4],
    explain: "These three are grouped convolutions with two groups, which halves their parameters and compute." },
  { id: "gparams", type: "numeric", diff: 2,
    stem: "<p>A 3×3 convolution maps 384 channels to 384 channels with <code>groups=2</code> and no bias. How many weights does it have?</p>",
    answer: 663552, tol: 0, unit: "weights",
    mistakes: { 1327104: "That is the ungrouped layer. With 2 groups each filter sees only 192 input channels.", 331776: "Each group has 192 filters, each seeing 192 channels: 2 · 192 · 192 · 9. Do not divide by 4." },
    explain: "384 filters × (384/2) channels × 9 = 663,552: half of the ungrouped 1,327,104. With g groups, weights and MACs shrink by a factor of g." },
  { id: "dscale", type: "single", diff: 1,
    stem: "<p>A layer is trained with standard (non-inverted) dropout with keep probability p. What must happen at test time?</p>",
    options: [
      ["Keep dropping units with probability 1 − p.", "That gives noisy predictions; dropout is turned off at test time."],
      ["Multiply the layer's outputs (or the next layer's weights) by p.", "Correct. This matches the expected input the next layer saw during training."],
      ["Divide the outputs by p.", "That is what inverted dropout does during training, not at test time with standard dropout."],
      ["Nothing.", "Then the next layer's inputs would be 1/p times larger on average than in training."]
    ], correct: [1],
    explain: "AlexNet multiplied outputs by 0.5. Inverted dropout moves the scaling into training so inference code needs no change." },
  { id: "dcode", type: "code", diff: 2,
    stem: "<p>A custom dropout layer gives good training loss but much worse accuracy in evaluation mode. What is wrong?</p><pre>def dropout(x, p_drop, training):\n    if not training:\n        return x\n    mask = (torch.rand_like(x) > p_drop).float()\n    return x * mask</pre>",
    options: [
      ["The mask should use &lt; instead of &gt;.", "Either comparison drops a fraction p_drop of units; that is not the bug."],
      ["The kept activations are not divided by (1 − p_drop), so evaluation inputs to the next layer are 1/(1 − p_drop) times larger than in training.", "Correct. Return x * mask / (1 - p_drop)."],
      ["Dropout must not be applied after ReLU.", "AlexNet applied it after ReLU in fc6 and fc7."],
      ["The mask should be shared across the batch.", "Independent masks per example are standard."]
    ], correct: [1],
    explain: "Either scale during training (inverted) or multiply by the keep probability at test time; this code does neither." },
  { id: "lrn", type: "single", diff: 2,
    stem: "<p>What does local response normalization compute?</p>",
    options: [
      ["It normalizes each channel by its mean and variance over the batch.", "That is batch normalization (2015)."],
      ["It divides each activation by a power of the sum of squared activations in neighboring channels at the same position.", "Correct. b = a / (k + α Σ a_j²)^β over n = 5 adjacent channels."],
      ["It subtracts the spatial mean of each feature map.", "That is a form of contrast normalization over space, not what AlexNet's LRN does."],
      ["It rescales the weights of each filter to unit norm.", "That is weight normalization."]
    ], correct: [1],
    explain: "A divisive normalization across channels, inspired by lateral inhibition. Later networks gained nothing from it." },
  { id: "relu", type: "single", diff: 1,
    stem: "<p>Why did ReLU make AlexNet train much faster than tanh units?</p>",
    options: [
      ["ReLU is a smooth function, so optimization is easier.", "ReLU is not differentiable at 0, and that is not the reason."],
      ["Its derivative is 1 for positive inputs, so it does not saturate and gradients do not shrink through active units.", "Correct."],
      ["ReLU outputs are bounded, which stabilizes training.", "ReLU outputs are unbounded above; that is one motivation for LRN."],
      ["ReLU removes the need for biases.", "AlexNet even set some biases to 1 to keep ReLUs active."]
    ], correct: [1],
    explain: "Figure 1 of the paper: 25% CIFAR-10 training error reached six times faster than with tanh." },
  { id: "mom", type: "numeric", diff: 2,
    stem: "<p>With momentum 0.9 and a gradient that stays constant over many steps, the steady-state step is how many times larger than a plain SGD step with the same learning rate?</p>",
    answer: 10, tol: 0.01, unit: "×",
    mistakes: { 0.9: "That is the momentum coefficient, not the gain.", 1.11: "That is 1/0.9. The geometric series gives 1/(1 − 0.9)." },
    explain: "v = 0.9 v − εg settles at v = −εg / (1 − 0.9) = −10εg." },
  { id: "par", type: "single", diff: 3,
    stem: "<p>Krizhevsky's 2014 \"one weird trick\" uses data parallelism for the convolutional layers and model parallelism for the dense layers. Why?</p>",
    options: [
      ["Dense layers cannot be computed in parallel.", "They can; matrix multiplication parallelizes well."],
      ["Convolutions have few parameters and much compute, so syncing their weights is cheap; dense layers have many parameters and little compute, so splitting the weights avoids huge synchronization traffic.", "Correct."],
      ["Data parallelism is only possible for convolutions.", "Any layer can be data-parallel; the question is communication cost."],
      ["It reduces the number of training epochs.", "It reduces communication, not epochs."]
    ], correct: [1],
    explain: "Communication cost scales with parameters, compute with MACs. The same parameter/compute asymmetry from the explorer decides the strategy." },
  { id: "bias1", type: "single", diff: 2,
    stem: "<p>AlexNet initialized the biases of several layers to 1 instead of 0. What was the stated reason?</p>",
    options: [
      ["To make the network output calibrated probabilities.", "Biases in hidden layers do not do this."],
      ["To give ReLUs positive inputs early in training, which accelerates learning.", "Correct. It also reduces the chance of units that never activate."],
      ["To compensate for dropout's scaling.", "Dropout scaling is handled at test time."],
      ["To act as weight decay.", "Unrelated."]
    ], correct: [1],
    explain: "A positive bias keeps ReLUs in their active region at the start, so gradients flow." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Nair & Hinton: rectified linear units for RBMs", "Cireşan et al.: GPU CNNs win a traffic-sign contest", "AlexNet wins ILSVRC", "ZFNet-style CNN (Clarifai) wins ILSVRC", "Batch normalization introduced"],
    start: [2, 4, 0, 3, 1],
    explain: "2010 → 2011 → 2012 → 2013 → 2015." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "walk", code: "W", label: "Why / mechanism", diff: 1,
    prompt: "Walk me through AlexNet. What made it work in 2012 when earlier CNNs had not won on large benchmarks?",
    model: `<p><b>Architecture:</b> five convolutional layers (11×11 stride 4, then 5×5, then three 3×3) with max pooling, followed by three dense layers (4,096, 4,096, 1,000-way softmax); about 60 M parameters, mostly in the dense layers.</p>
<p><b>What made it work</b>, in rough order of importance:</p>
<ol>
<li><b>Data:</b> ImageNet's 1.2 M labeled images were enough to train 60 M parameters without hopeless overfitting.</li>
<li><b>Compute:</b> two GPUs with hand-written CUDA convolutions made a week-long training run possible; on CPUs it would have taken months.</li>
<li><b>ReLU:</b> non-saturating units trained several times faster than tanh, which made a deeper network feasible in that time budget.</li>
<li><b>Regularization:</b> random crops and flips, PCA color augmentation, and dropout in the dense layers; without them the model overfits badly.</li>
<li>Smaller items: overlapping pooling and LRN (about 1–1.5 points together), test-time 10-crop averaging and a model ensemble.</li>
</ol>
<p><b>Why not earlier:</b> LeNet-style networks were limited by small datasets and compute, and hand-designed features with SVMs were competitive on the benchmarks of the time. AlexNet's ideas were mostly known; the scale was new.</p>
<p><b>Hindsight:</b> ReLU, augmentation and GPU training lasted; LRN, the large first-layer filters and the huge dense head were dropped within a few years.</p>`,
    must: ["Correct high-level architecture (5 conv + 3 FC, ≈ 60 M params)", "Data + GPU compute as enablers", "ReLU and the regularizers (augmentation, dropout)"],
    nice: ["Quantitative result (15.3% vs 26.2%)", "Grouped convs from the 2-GPU split", "Which ingredients were minor (LRN, overlapping pooling)"],
    senior: ["Separates lasting insights from period details", "Notes params in FC vs compute in conv"],
    flags: ["Claims AlexNet invented convolution or backpropagation", "Cannot name the regularization techniques"],
    follow: ["If you had to remove one ingredient, which would hurt most?", "Why is the first layer's stride 4 a problem?", "How would you modernize AlexNet with today's tools?"] },
  { id: "evalgap", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A colleague's classifier reaches 92% accuracy when evaluated with the model in training mode, but 61% in eval mode. What could cause this, and how do you find out?",
    model: `<p>The model behaves differently in the two modes, so look at the layers whose behavior depends on the mode: dropout and normalization.</p>
<ol>
<li><b>Dropout scaling:</b> a custom dropout that zeroes units during training but does not rescale (neither ÷ keep-prob in training nor × keep-prob at test) makes eval activations systematically larger. Check the implementation; compare mean activations per layer in both modes on the same batch.</li>
<li><b>BatchNorm running statistics:</b> running mean/variance that do not match the data: momentum too high for a short run, statistics frozen from another dataset, or very small batches. Training mode uses batch statistics, so it looks fine. Recompute statistics on training data (a forward pass in train mode without gradient updates) and re-evaluate.</li>
<li><b>Dropout–BatchNorm variance shift:</b> dropout before BatchNorm changes activation variance between modes; moving dropout after the last normalization often fixes it.</li>
<li><b>Preprocessing difference:</b> if the eval pipeline differs (center crop vs random crop, different normalization constants), the gap is not about mode at all. Run the same images through both modes to separate the two causes.</li>
</ol>
<p><b>Method:</b> fix one batch, run it in both modes, and compare per-layer activation statistics; the first layer where they diverge points to the cause. Also note that "92% in training mode" is a measurement with noisy dropout masks, so it is itself not a valid evaluation.</p>`,
    must: ["Identifies mode-dependent layers (dropout, BatchNorm)", "Dropout scaling bug", "BatchNorm running statistics"],
    nice: ["Per-layer activation comparison on a fixed batch", "Preprocessing mismatch as an alternative"],
    senior: ["Dropout-before-BN variance shift", "Recalibrating BN statistics as a test"],
    flags: ["Suggests evaluating in training mode", "Blames overfitting without checking the mode difference"],
    follow: ["How would you recalibrate BatchNorm statistics?", "Why does dropout before BatchNorm cause a train/test mismatch?", "What if the gap appears only with batch size 1?"] },
  { id: "budget", code: "M", label: "Derivation", diff: 3,
    prompt: "Estimate how long AlexNet's training took on two GTX 580s, and how long it would take on one modern data-center GPU. What becomes the bottleneck?",
    model: `<p><b>Work:</b> ≈ 0.72 G MACs = 1.45 GFLOPs per image forward; backward costs about twice the forward, so ≈ 4.3 GFLOPs per training image. 1.2 M images × 90 epochs ≈ 1.1 × 10⁸ images, so the total is about</p>
\\[ 4.3 \\times 10^{9} \\times 1.1 \\times 10^{8} \\approx 4.7 \\times 10^{17}\\ \\text{FLOPs}. \\]
<p><b>2012:</b> a GTX 580 peaks at about 1.6 TFLOPS in single precision, so two give ≈ 3.2 TFLOPS. At a realistic 30% utilization that is ≈ 10¹² FLOPS effective, so \\(4.7\\times10^{17} / 10^{12} \\approx 4.7\\times10^{5}\\) s ≈ 5.5 days, consistent with the reported 5–6 days.</p>
<p><b>Today:</b> a modern data-center GPU delivers on the order of 10¹⁵ FLOPS in BF16 for dense matrix math. Even at 30–40% utilization the arithmetic takes roughly 20–30 minutes.</p>
<p><b>Bottleneck:</b> now the input pipeline. 1.1 × 10⁸ images in 25 minutes is about 70,000 images per second to read, decode, crop and augment, which needs dozens of CPU cores, GPU decoding (e.g. DALI) or pre-processed data in a fast format. Small convolutions with few channels also use the GPU poorly, so actual utilization would be lower. AlexNet is now a small model; in practice people train it in well under an hour.</p>`,
    must: ["FLOPs per image ≈ 1.4 G forward, ×3 for training", "Total FLOPs ≈ 10¹⁷–10¹⁸", "Divides by realistic (not peak) throughput"],
    nice: ["Matches the reported 5–6 days", "Order-of-magnitude modern estimate"],
    senior: ["Identifies data loading / decoding as the new bottleneck", "Notes low utilization for small layers"],
    flags: ["Uses peak FLOPS without a utilization factor", "Forgets the backward pass", "Off by orders of magnitude"],
    follow: ["How would you check whether your training is data-loader bound?", "How does mixed precision change the estimate?", "How do you scale this to 8 GPUs, and what changes in the learning rate?"] },
  { id: "keep", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "If you designed an image classifier today, which of AlexNet's choices would you keep and which would you replace? Justify each.",
    model: `<p><b>Keep:</b></p>
<ul>
<li><b>ReLU-family activations</b> (ReLU, GELU, SiLU): non-saturating, cheap.</li>
<li><b>Data augmentation:</b> random resized crops and flips as a base, plus stronger policies (RandAugment, Mixup/CutMix) for large models.</li>
<li><b>SGD with momentum and weight decay</b>, still a strong baseline for CNNs; AdamW is the default for transformers. Replace hand-tuned step decay with warmup plus cosine schedule.</li>
<li><b>Grouped convolutions</b>, now a deliberate design (ResNeXt, depthwise in MobileNet) rather than a memory workaround.</li>
</ul>
<p><b>Replace:</b></p>
<ul>
<li><b>LRN → BatchNorm</b> (or LayerNorm/GroupNorm): normalization that stabilizes training of deep networks; LRN gave no benefit in later work.</li>
<li><b>11×11 stride-4 first layer → small-kernel stem</b> (stacked 3×3, or 7×7 stride 2, or a patchify stem): less aliasing, better features.</li>
<li><b>Large dense head → global average pooling + one linear layer</b>: removes ≈ 58 M parameters and overfitting, works at any input size.</li>
<li><b>Dropout in the body → mostly gone</b>; kept in heads and transformers, alongside stochastic depth and label smoothing.</li>
<li><b>Depth via residual connections</b>: AlexNet's 8 layers are shallow; ResNets train 50–150 layers.</li>
<li><b>Model-split GPUs → data parallelism and mixed precision.</b></li>
</ul>
<p>And the biggest change: start from a pretrained backbone rather than training from scratch, unless data is plentiful.</p>`,
    must: ["Keeps ReLU and augmentation with reasons", "Replaces LRN with BatchNorm-style normalization", "Replaces dense head with global average pooling"],
    nice: ["Small-kernel stem instead of 11×11 stride 4", "Residual connections", "Modern schedules / AdamW"],
    senior: ["Grouped conv as a deliberate efficiency tool", "Pretrained backbones as the default", "Mentions why each change helps, not just names"],
    flags: ["Keeps LRN", "Lists changes without justification"],
    follow: ["What does BatchNorm fix that LRN did not?", "When would you still use dropout?", "Would you use a CNN or a vision transformer, and why?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l04",
  setup() {
    Alex.init(); Aug.init(); Drop.init();
    Course.onTheme(() => { Alex.render(); Drop.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
