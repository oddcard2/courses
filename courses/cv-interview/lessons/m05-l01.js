/* Lesson 5.1 · Depthwise separable convolutions */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;
const txt = (svg, attrs, s) => { const t = svgEl("text", attrs, svg); t.textContent = s; return t; };
const resCells = (cells) => cells.map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
const num = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " G" : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + " M" : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + " K" : String(Math.round(n));
const bytes = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " GB" : n >= 1e6 ? (n / 1e6).toFixed(1) + " MB" : (n / 1e3).toFixed(0) + " KB";

/* ================= cost calculator ================= */
const Cc = (function () {
  const HS = [14, 28, 56, 112, 224, 448], CS = [32, 64, 128, 256, 512, 1024], GS = [1, 2, 4, 8, 16, 32];
  let k = 3, s = 1;
  function render() {
    const H = HS[+$("#ccH").value], Ci = CS[+$("#ccCi").value], Co = CS[+$("#ccCo").value];
    let g = GS[+$("#ccG").value]; while (Ci % g || Co % g) g /= 2;
    $("#ccHOut").textContent = H; $("#ccCiOut").textContent = Ci; $("#ccCoOut").textContent = Co; $("#ccGOut").textContent = g;
    const Ho = Math.ceil(H / s), b = 2, A = Ho * Ho;
    const std = { p: k * k * Ci * Co, m: A * k * k * Ci * Co, t: b * (H * H * Ci + A * Co + k * k * Ci * Co) };
    const grp = { p: std.p / g, m: std.m / g, t: b * (H * H * Ci + A * Co + k * k * Ci * Co / g) };
    const dw = { p: k * k * Ci, m: A * k * k * Ci, t: b * (H * H * Ci + A * Ci + k * k * Ci) };
    const pw = { p: Ci * Co, m: A * Ci * Co, t: b * (A * Ci + A * Co + Ci * Co) };
    const sep = { p: dw.p + pw.p, m: dw.m + pw.m, t: dw.t + pw.t };
    const svg = $("#svgCc"); svg.innerHTML = "";
    const panels = [["Multiply–adds", "m", 20, 330], ["Memory traffic (FP16)", "t", 360, 670]];
    const rows = [["standard", [[std, css("--muted")]]], [`grouped, g = ${g}`, [[grp, css("--good")]]], ["separable", [[dw, css("--hot")], [pw, css("--accent")]]]];
    panels.forEach(([title, key, x0, x1]) => {
      txt(svg, { x: x0, y: 16, class: "ks-t" }, title);
      const max = Math.max(std[key], grp[key], sep[key]), lx = x0 + 104, W = x1 - lx - 62;
      rows.forEach(([lab, parts], r) => {
        const y = 34 + r * 46;
        txt(svg, { x: x0, y: y + 19 }, lab);
        let acc = 0;
        parts.forEach(([o, c]) => { const w = o[key] / max * W; svgEl("rect", { x: lx + acc, y, width: Math.max(0.8, w), height: 26, rx: 2, fill: c, "fill-opacity": 0.85 }, svg); acc += w; });
        const tot = parts.reduce((a, [o]) => a + o[key], 0);
        txt(svg, { x: lx + acc + 6, y: y + 18 }, key === "m" ? num(tot) : bytes(tot));
      });
    });
    [["depthwise", css("--hot")], ["pointwise 1×1", css("--accent")]].forEach(([l, c], i) => {
      svgEl("rect", { x: 20 + i * 130, y: 180, width: 12, height: 12, rx: 2, fill: c }, svg);
      txt(svg, { x: 38 + i * 130, y: 190 }, l);
    });
    const I = o => o.m / o.t;
    txt(svg, { x: 20, y: 218, class: "ks-t" }, "Arithmetic intensity (MACs per byte)");
    txt(svg, { x: 20, y: 238 }, `standard ${I(std).toFixed(0)} · depthwise ${I(dw).toFixed(1)} · pointwise ${I(pw).toFixed(0)} · separable overall ${I(sep).toFixed(0)}`);
    const ratio = sep.m / std.m;
    $("#ccRes").innerHTML = resCells([
      ["Standard", num(std.m) + " MACs", `${num(std.p)} parameters`],
      [`Grouped (g = ${g})`, num(grp.m) + " MACs", `${num(grp.p)} parameters · ${g}× fewer`],
      ["Depthwise separable", num(sep.m) + " MACs", k === 1 ? "with a 1×1 kernel the depthwise step is just a per-channel scale: no saving" : `${num(sep.p)} parameters · ${(1 / ratio).toFixed(1)}× fewer`],
      ["Ratio check", ratio.toFixed(3), `1/C_out + 1/k² = 1/${Co} + 1/${k * k} = ${(1 / Co + 1 / (k * k)).toFixed(3)}`],
      ["Traffic, standard ÷ separable", (std.t / sep.t).toFixed(2) + "×", (std.t / sep.t < 1 ? "the separable block moves more bytes" : "smaller than the MAC saving") + ": it is closer to memory-bound"]
    ]);
  }
  function init() {
    segInit("ccK", k, v => { k = v; render(); });
    segInit("ccS", s, v => { s = v; render(); });
    ["ccH", "ccCi", "ccCo", "ccG"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init, render };
})();

/* ================= MobileNet explorer ================= */
const Mb = (function () {
  const BLOCKS = [[64, 1], [128, 2], [128, 1], [256, 2], [256, 1], [512, 2], [512, 1], [512, 1], [512, 1], [512, 1], [512, 1], [1024, 2], [1024, 1]];
  function cost(a, r) {
    const ch = c => Math.round(c * a); let s = Math.ceil(r / 2), cin = ch(32);
    const layers = [{ name: "conv1", c1: s * s * 27 * cin, dw: 0, pw: 0 }]; let P = 27 * cin;
    BLOCKS.forEach(([co, st], i) => {
      const s2 = Math.ceil(s / st), c2 = ch(co);
      layers.push({ name: `b${i + 1}`, dw: s2 * s2 * 9 * cin, pw: s2 * s2 * cin * c2, size: s2 });
      P += 9 * cin + cin * c2; s = s2; cin = c2;
    });
    layers.push({ name: "fc", fc: cin * 1000 }); P += cin * 1000 + 1000;
    const tot = layers.reduce((acc, l) => acc + (l.c1 || 0) + (l.dw || 0) + (l.pw || 0) + (l.fc || 0), 0);
    return { layers, M: tot, P };
  }
  const ACC = { "1|224": 70.6, "1|192": 69.1, "1|160": 67.2, "1|128": 64.4, "0.75|224": 68.4, "0.5|224": 63.7, "0.25|224": 50.6, "0.5|160": 60.2 };
  const OTHERS = [["VGG-16", 15300, 71.5, 0, 18, "middle"], ["GoogLeNet", 1550, 69.8, 8, 14, "start"], ["MobileNet, full conv", 4866, 71.7, 0, 18, "middle"], ["SqueezeNet", 1700, 57.5, 8, 14, "start"], ["AlexNet", 720, 57.2, 8, 4, "start"]];
  let a = 1, r = 224;
  function render() {
    const C = cost(a, r);
    /* per-layer bars */
    const svg = $("#svgMbLayers"); svg.innerHTML = "";
    const L = C.layers, x0 = 56, x1 = 664, y0 = 22, y1 = 180;
    const maxV = Math.max(...L.map(l => (l.c1 || 0) + (l.dw || 0) + (l.pw || 0) + (l.fc || 0)));
    const top = Math.max(1e6, Math.ceil(maxV / 1e7) * 1e7), Y = v => y1 - v / top * (y1 - y0), bw = (x1 - x0) / L.length;
    [0, 0.5, 1].forEach(f => { svgEl("line", { x1: x0, y1: Y(top * f), x2: x1, y2: Y(top * f), stroke: css("--line"), "stroke-width": f ? 0.5 : 1 }, svg); txt(svg, { x: x0 - 6, y: Y(top * f) + 4, "text-anchor": "end" }, (top * f / 1e6).toFixed(top >= 2e7 ? 0 : 1) + "M"); });
    txt(svg, { x: x0, y: 12, class: "ks-t" }, "Multiply–adds per layer");
    L.forEach((l, i) => {
      const x = x0 + i * bw + bw * 0.18, w = bw * 0.64; let acc = 0;
      [["c1", "--muted"], ["dw", "--hot"], ["pw", "--accent"], ["fc", "--good"]].forEach(([key, c]) => {
        const v = l[key] || 0; if (!v) return;
        svgEl("rect", { x, y: Y(acc + v), width: w, height: Y(acc) - Y(acc + v), fill: css(c), "fill-opacity": 0.85 }, svg); acc += v;
      });
      txt(svg, { x: x + w / 2, y: y1 + 14, "text-anchor": "middle" }, l.name);
      if (l.size) txt(svg, { x: x + w / 2, y: y1 + 27, "text-anchor": "middle" }, String(l.size));
    });
    txt(svg, { x: x0 - 6, y: y1 + 27, "text-anchor": "end" }, "size");
    [["first 3×3 conv", "--muted"], ["depthwise", "--hot"], ["pointwise 1×1", "--accent"], ["fully connected", "--good"]].forEach(([l, c], i) => {
      svgEl("rect", { x: x0 + i * 150, y: y1 + 38, width: 11, height: 11, rx: 2, fill: css(c) }, svg);
      txt(svg, { x: x0 + 16 + i * 150, y: y1 + 47 }, l);
    });
    /* accuracy vs cost */
    const s2 = $("#svgMbAcc"); s2.innerHTML = "";
    const X0 = 56, X1 = 664, Y0 = 18, Y1 = 226, lo = Math.log10(30), hi = Math.log10(20000), alo = 45, ahi = 75;
    const X = m => X0 + (Math.log10(m) - lo) / (hi - lo) * (X1 - X0), YA = v => Y1 - (v - alo) / (ahi - alo) * (Y1 - Y0);
    [50, 55, 60, 65, 70, 75].forEach(v => { svgEl("line", { x1: X0, y1: YA(v), x2: X1, y2: YA(v), stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X0 - 6, y: YA(v) + 4, "text-anchor": "end" }, v + "%"); });
    [30, 100, 300, 1000, 3000, 10000].forEach(m => { svgEl("line", { x1: X(m), y1: Y0, x2: X(m), y2: Y1, stroke: css("--line"), "stroke-width": 0.5 }, s2); txt(s2, { x: X(m), y: Y1 + 15, "text-anchor": "middle" }, m >= 1000 ? (m / 1000) + "G" : m + "M"); });
    txt(s2, { x: (X0 + X1) / 2, y: Y1 + 34, "text-anchor": "middle" }, "multiply–adds (log scale)");
    txt(s2, { x: 12, y: (Y0 + Y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(Y0 + Y1) / 2})` }, "ImageNet top-1");
    OTHERS.forEach(([n, m, v, dx, dy, an]) => {
      svgEl("rect", { x: X(m) - 4, y: YA(v) - 4, width: 8, height: 8, fill: css("--muted") }, s2);
      txt(s2, { x: X(m) + dx, y: YA(v) + dy, "text-anchor": an }, n);
    });
    Object.entries(ACC).forEach(([key, v]) => {
      const [aa, rr] = key.split("|").map(Number), m = cost(aa, rr).M / 1e6;
      svgEl("circle", { cx: X(m), cy: YA(v), r: 4.5, fill: css("--accent"), "fill-opacity": 0.8 }, s2);
    });
    const cur = ACC[`${a}|${r}`], cm = C.M / 1e6;
    if (cur !== undefined) {
      svgEl("circle", { cx: X(cm), cy: YA(cur), r: 9, fill: "none", stroke: css("--hot"), "stroke-width": 2.5 }, s2);
      txt(s2, { x: X(cm) + 12, y: YA(cur) - 8, class: "ks-t" }, `α ${a}, ${r} px: ${cur}%`);
    } else {
      svgEl("line", { x1: X(cm), y1: Y0, x2: X(cm), y2: Y1, stroke: css("--hot"), "stroke-width": 2, "stroke-dasharray": "5 4" }, s2);
      txt(s2, { x: X(cm) + 6, y: YA(52), class: "ks-t" }, `α ${a}, ${r} px`);
      txt(s2, { x: X(cm) + 6, y: YA(52) + 15 }, "accuracy not reported");
    }
    svgEl("circle", { cx: X0 + 10, cy: Y1 + 30, r: 4.5, fill: css("--accent") }, s2); txt(s2, { x: X0 + 20, y: Y1 + 34 }, "MobileNet variants");
    svgEl("rect", { x: X1 - 128, y: Y1 + 26, width: 8, height: 8, fill: css("--muted") }, s2); txt(s2, { x: X1 - 116, y: Y1 + 34 }, "other networks");
    let dwM = 0, pwM = 0; L.forEach(l => { dwM += l.dw || 0; pwM += l.pw || 0; });
    const full = cost(1, 224);
    $("#mbRes").innerHTML = resCells([
      ["Multiply–adds", (C.M / 1e6).toFixed(0) + " M", `${(C.M / full.M).toFixed(2)} × the full model · α²ρ² = ${(a * a * (r / 224) ** 2).toFixed(2)}`],
      ["Parameters", (C.P / 1e6).toFixed(2) + " M", r !== 224 ? "unchanged by resolution" : `${(C.P / full.P).toFixed(2)} × the full model`],
      ["Pointwise share", (100 * pwM / C.M).toFixed(1) + "%", `depthwise ${(100 * dwM / C.M).toFixed(1)}% of multiply–adds`],
      ["ImageNet top-1", cur !== undefined ? cur.toFixed(1) + "%" : "—", cur !== undefined ? "reported in the MobileNet paper" : "this combination is not in the paper"]
    ]);
  }
  function init() {
    segInit("mbA", a, v => { a = v; render(); });
    segInit("mbR", r, v => { r = v; render(); });
    render();
  }
  return { init, render };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["Standard conv cost", "params k²·C_in·C_out; MACs H′W′·k²·C_in·C_out."],
  ["Depthwise conv", "One k×k filter per channel (groups = C_in): spatial filtering, no channel mixing. k²·C_in params."],
  ["Pointwise conv", "1×1 conv = per-pixel matrix multiply: mixes channels, no spatial context. C_in·C_out params."],
  ["Separable ratio", "1/C_out + 1/k². 3×3 → about 8–9× fewer MACs and parameters."],
  ["Grouped conv", "g groups: cost / g. g = 1 standard, g = C_in depthwise. AlexNet, ResNeXt."],
  ["MobileNet (2017)", "Conv + 13 separable blocks, 4.2 M params, 569 M MACs, 70.6% top-1 (VGG-16: 71.5%, 15.3 G MACs)."],
  ["Where MobileNet's cost goes", "1×1 convs: 95% of MACs, 75% of params. Depthwise: 3% of MACs."],
  ["Width multiplier α", "Channels × α → cost and params ≈ × α². 0.5 → 149 M MACs, 63.7%."],
  ["Resolution multiplier ρ", "Input × ρ → cost ≈ × ρ², params unchanged. 160 px → 290 M, 67.2%."],
  ["Factorized kernel", "Separable = full conv with K[o,i,u,v] = P[o,i]·D[i,u,v]: one spatial pattern per input channel."],
  ["Arithmetic intensity", "Depthwise ≈ k²/(2b) MACs/byte (~2 in FP16): memory-bound. Pointwise ≈ C/(2b): compute-bound."],
  ["Xception (2016)", "Inception 'taken to the extreme': depthwise separable convs, slightly better than Inception V3 at similar size."]
];

/* ================= questions ================= */
const QS = [
  { id: "ratio", type: "numeric", diff: 1,
    stem: "<p>A 3×3 convolution with 256 output channels is replaced by a depthwise separable one. By what factor does the number of multiply–adds drop? One decimal.</p>",
    answer: 8.7, tol: 0.05, unit: "×",
    mistakes: { 9: "That is the limit for very many output channels (ratio 1/k²). Include the 1/C_out term: 1/256 + 1/9.", 0.1: "That is the ratio of costs; the question asks for the reduction factor (its inverse)." },
    explain: "Ratio = 1/256 + 1/9 = 0.1150, so the reduction is 1/0.1150 ≈ 8.7×." },
  { id: "params", type: "numeric", diff: 1,
    stem: "<p>How many weights (no biases) does a depthwise separable 3×3 convolution from 128 to 256 channels have?</p>",
    answer: 33920, tol: 0.5, unit: "",
    mistakes: { 294912: "That is the standard 3×3 convolution: 9 × 128 × 256.", 32768: "That counts only the pointwise part; add the depthwise 9 × 128 = 1,152.", 2304: "Depthwise has one 3×3 filter per input channel (128), not per output channel." },
    explain: "Depthwise 9 × 128 = 1,152 plus pointwise 128 × 256 = 32,768: 33,920 in total, 8.7× fewer than 294,912." },
  { id: "macs", type: "numeric", diff: 2,
    stem: "<p>How many million multiply–adds does a standard 3×3 convolution from 128 to 128 channels need on a 56×56 map (stride 1, 'same' padding)? Round to the nearest million.</p>",
    answer: 462, tol: 1, unit: "M",
    mistakes: { 147: "That is the number of parameters in thousands (147,456); multiply by the 3,136 output positions.", 51: "That is the 1×1 (pointwise) cost: 3,136 × 128 × 128." },
    explain: "56² × 9 × 128 × 128 = 3,136 × 147,456 ≈ 462 M. The separable version needs 3.6 M + 51.4 M ≈ 55 M." },
  { id: "where", type: "single", diff: 1,
    stem: "<p>In MobileNet, which layers account for most of the multiply–adds?</p>",
    options: [
      ["The depthwise 3×3 convolutions", "Only about 3%."],
      ["The 1×1 pointwise convolutions (about 95%)", "Correct. They also hold 75% of the parameters."],
      ["The fully connected classifier", "0.2% of compute, though 24% of the parameters."],
      ["The first standard convolution", "About 2%."]
    ], correct: [1],
    explain: "That is why ShuffleNet attacked the pointwise layers with group convolutions (lesson 5.2)." },
  { id: "dwprop", type: "multi", diff: 2,
    stem: "<p>Which statements about depthwise convolutions are true? Select all that apply.</p>",
    options: [
      ["They do not mix information across channels.", "Correct: each output channel depends on one input channel."],
      ["A 3×3 depthwise layer on C channels has 9C weights.", "Correct."],
      ["In PyTorch they are nn.Conv2d with groups equal to the number of input channels.", "Correct."],
      ["On GPUs they usually run close to peak arithmetic throughput.", "No: with about k²/(2b) MACs per byte they are memory-bound."],
      ["They make the layer's receptive field smaller than a standard convolution's.", "The spatial extent is the same k×k."]
    ], correct: [0, 1, 2],
    explain: "The pointwise convolution that follows does all the channel mixing." },
  { id: "alpha", type: "single", diff: 1,
    stem: "<p>MobileNet's width multiplier is set to α = 0.5. Approximately how do multiply–adds and parameters change?</p>",
    options: [
      ["Both halve.", "Both C_in and C_out shrink, so the dominant pointwise term shrinks by α²."],
      ["Both drop to about a quarter.", "Correct: 569 M → 149 M MACs, 4.2 M → 1.3 M parameters."],
      ["MACs drop to a quarter, parameters are unchanged.", "That describes the resolution multiplier (with ρ = 0.5)."],
      ["Only the classifier shrinks.", "All layers shrink."]
    ], correct: [1],
    explain: "Parameters fall slightly less than α² because the classifier's 1,000 outputs and the input's 3 channels stay fixed." },
  { id: "rho", type: "single", diff: 1,
    stem: "<p>What does reducing MobileNet's input from 224 to 160 pixels do?</p>",
    options: [
      ["Halves parameters and multiply–adds.", "Parameters do not depend on input size."],
      ["Roughly halves multiply–adds ((160/224)² ≈ 0.51) and leaves parameters unchanged; accuracy drops from 70.6% to 67.2%.", "Correct."],
      ["Reduces multiply–adds by 160/224.", "Cost scales with the number of pixels, the square."],
      ["Has no effect on cost, because global pooling makes the network size-independent.", "Every convolution's cost scales with its spatial size."]
    ], correct: [1],
    explain: "The measured 290 M vs 569 M matches (160/224)² closely." },
  { id: "thin", type: "single", diff: 2,
    stem: "<p>The MobileNet paper compared a narrower network with a shallower one at about the same cost. What did it find?</p>",
    options: [
      ["The shallower network was 3 points better.", "The reverse."],
      ["The narrower one (α = 0.75, 68.4%) beat the shallower one (five 14×14 blocks removed, 65.3%) at about the same cost.", "Correct."],
      ["They were identical.", "There was a clear gap."],
      ["Neither could be trained.", "Both trained fine."]
    ], correct: [1],
    explain: "Depth was worth more than width at that budget, a theme EfficientNet later formalized (lesson 5.3)." },
  { id: "speed", type: "single", diff: 2,
    stem: "<p>Replacing standard convolutions with depthwise separable ones cut multiply–adds by 8×, but GPU latency improved only 1.5×. What is the main reason?</p>",
    options: [
      ["The measurement is wrong; latency is proportional to multiply–adds.", "It is not, especially on GPUs."],
      ["Depthwise layers have low arithmetic intensity, so they are limited by memory bandwidth rather than compute, and the separable block launches two kernels and writes an extra intermediate map.", "Correct."],
      ["Depthwise convolutions use more parameters.", "They use far fewer."],
      ["GPUs cannot run grouped convolutions.", "They can, just less efficiently."]
    ], correct: [1],
    explain: "On mobile CPUs the speed-up is usually closer to the MAC reduction; on GPUs and some NPUs it is much smaller." },
  { id: "code", type: "code", diff: 2,
    stem: "<p>What does this layer compute?</p><pre>layer = nn.Conv2d(64, 128, kernel_size=3, padding=1, groups=64)</pre>",
    options: [
      ["A depthwise separable convolution from 64 to 128 channels.", "There is no pointwise convolution; channels are never mixed."],
      ["A depthwise convolution with channel multiplier 2: each input channel gets two 3×3 filters, giving 128 outputs, with no mixing between input channels. 64 × 2 × 9 = 1,152 weights.", "Correct."],
      ["A standard convolution with 73,728 weights.", "That would need groups=1."],
      ["An error, because 128 is not equal to 64.", "Output channels must be divisible by groups, and 128 is."]
    ], correct: [1],
    explain: "Follow it with nn.Conv2d(128, C_out, 1) to make it separable." },
  { id: "wd", type: "single", diff: 2,
    stem: "<p>What did the MobileNet authors recommend for weight decay on depthwise filters?</p>",
    options: [
      ["Higher weight decay than elsewhere, because depthwise filters overfit.", "The opposite."],
      ["Very little or none, because these filters have very few parameters.", "Correct."],
      ["The same as for all other layers.", "They singled out depthwise filters."],
      ["L1 instead of L2.", "No."]
    ], correct: [1],
    explain: "They also used less data augmentation and regularization than for large models, since small models overfit less." },
  { id: "factor", type: "single", diff: 3,
    stem: "<p>Viewed as a full convolution, the kernel of a depthwise separable layer satisfies K[o, i, u, v] = P[o, i]·D[i, u, v]. What does this restriction mean?</p>",
    options: [
      ["The layer cannot change the number of channels.", "The pointwise part can map C_in to any C_out."],
      ["For each input channel, every output channel uses the same spatial filter, only scaled; a full convolution can use a different spatial pattern for every input–output pair.", "Correct."],
      ["The layer is linear while a full convolution is not.", "Both are linear."],
      ["The receptive field is 1×1.", "It is k×k."]
    ], correct: [1],
    explain: "A depthwise channel multiplier m allows m spatial patterns per input channel." },
  { id: "xcep", type: "single", diff: 2,
    stem: "<p>What was Xception's central idea?</p>",
    options: [
      ["Use 1×1 convolutions to reduce channels before 5×5 convolutions.", "That is GoogLeNet's bottleneck."],
      ["Treat Inception modules as partial separations of spatial and cross-channel correlations, and replace them with fully separated depthwise separable convolutions ('extreme Inception').", "Correct."],
      ["Add skip connections to Inception.", "Xception does use residual connections, but that is not its central idea."],
      ["Search the architecture automatically.", "That is NAS (lesson 5.3)."]
    ], correct: [1],
    explain: "With about the same parameter count as Inception V3, it was slightly more accurate on ImageNet." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["VGG-16 (15 G multiply–adds)", "SqueezeNet", "Xception", "MobileNet", "MobileNetV2"],
    start: [2, 4, 0, 3, 1],
    explain: "2014 → Feb 2016 → Oct 2016 → Apr 2017 → Jan 2018." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "derive", code: "M", label: "Derivation", diff: 1,
    prompt: "Derive the computational saving of a depthwise separable convolution over a standard one, and explain why the measured speed-up is usually smaller.",
    model: `<p><b>Costs:</b> standard \\(k \\times k\\) conv, \\(C_{in} \\to C_{out}\\), output \\(H'W'\\): \\(H'W'k^2C_{in}C_{out}\\) MACs. Separable: depthwise \\(H'W'k^2C_{in}\\) + pointwise \\(H'W'C_{in}C_{out}\\).</p>
<p>\\[ \\frac{\\text{sep}}{\\text{std}} = \\frac{k^2C_{in} + C_{in}C_{out}}{k^2C_{in}C_{out}} = \\frac{1}{C_{out}} + \\frac{1}{k^2}. \\]</p>
<p>For 3×3 and \\(C_{out} = 256\\): 0.115, so about 8.7× fewer MACs (and the same for parameters).</p>
<p><b>Why measured speed-up is smaller:</b></p>
<ul>
<li><b>Memory-bound depthwise layers:</b> arithmetic intensity ≈ \\(k^2/(2b)\\) MACs/byte (~2 in FP16), far below what GPUs need to be compute-bound (hundreds of FLOPs per byte). Their share of runtime is much larger than their share of MACs.</li>
<li><b>Two layers instead of one:</b> an extra intermediate activation is written and read, plus extra BN/ReLU passes and kernel launches (unless fused).</li>
<li><b>Kernel maturity:</b> dense convolutions and GEMMs are highly optimized; depthwise kernels less so on some hardware (and some NPUs lack them).</li>
<li><b>Utilization:</b> thin layers and small batches leave parallel hardware idle.</li>
</ul>
<p>On mobile CPUs with limited compute the speed-up is closer to the MAC ratio; on GPUs/NPUs it can be small. Always measure on the target.</p>`,
    must: ["Correct cost formulas for both", "Ratio 1/C_out + 1/k²", "At least one reason (memory-bound) for smaller speed-up"],
    nice: ["Arithmetic intensity estimate", "Extra intermediate tensor / kernel launches"],
    senior: ["Hardware-dependence (CPU vs GPU vs NPU)", "Fusion as a mitigation"],
    flags: ["Claims latency scales with FLOPs", "Wrong formula (e.g. counts depthwise per output channel)"],
    follow: ["How would you fuse depthwise and pointwise convolutions?", "When is a regular 3×3 conv faster than a separable one?", "What does the roofline model predict for these layers?"] },
  { id: "compare", code: "X", label: "Compare & contrast", diff: 2,
    prompt: "Compare standard convolutions, 1×1 bottlenecks (as in ResNet), grouped convolutions, depthwise separable convolutions and spatially factorized convolutions (1×k then k×1). What does each save, and what does it give up?",
    model: `<ul>
<li><b>Standard k×k:</b> full spatial × channel mixing; most expressive and best-optimized kernels; cost \\(k^2C_{in}C_{out}\\) per pixel.</li>
<li><b>1×1 bottleneck (ResNet, GoogLeNet):</b> reduce channels (e.g. 4×) before the 3×3 and expand after. Saves roughly the square of the reduction on the 3×3; keeps dense mixing; adds depth and nonlinearity. Gives up width inside the block.</li>
<li><b>Grouped (g groups):</b> cost / g; channels only mix within groups, so information flow between groups needs shuffles or later dense layers (ShuffleNet, ResNeXt). Increases memory access per FLOP (ShuffleNet v2's G2).</li>
<li><b>Depthwise separable:</b> extreme grouping plus a 1×1: cost ratio \\(1/C_{out} + 1/k^2\\). Kernel factorizes as \\(P[o,i]D[i,u,v]\\): one spatial pattern per input channel. Memory-bound depthwise part; small accuracy loss (MobileNet: 71.7 → 70.6%).</li>
<li><b>Spatial factorization (1×k + k×1, Inception-v3):</b> \\(2k\\) instead of \\(k^2\\) per channel pair; assumes kernels are approximately rank-1 in space; adds a nonlinearity between; works best in middle layers.</li>
</ul>
<p><b>Common trade-off:</b> each imposes structure (low rank, sparsity) on the full kernel; stacking with nonlinearities recovers most expressiveness. Choose by hardware efficiency, not only FLOPs.</p>`,
    must: ["Cost of each", "What structure/restriction each imposes", "Mentions information flow across groups"],
    nice: ["Bottleneck saving as square of reduction", "Inception-v3 asymmetric factorization"],
    senior: ["Hardware efficiency (memory access, kernel support)", "Low-rank view of the kernel"],
    flags: ["Says depthwise separable is strictly better", "Confuses grouped with depthwise"],
    follow: ["How does ResNeXt use grouped convolutions?", "What is channel shuffle for?", "Why did ConvNeXt use 7×7 depthwise kernels?"] },
  { id: "debug", code: "D", label: "Debug scenario", diff: 2,
    prompt: "A teammate converted a ResNet-50 detector backbone to depthwise separable blocks. FLOPs fell 7×, but on the production GPU latency improved only 20%, and mAP dropped 3 points. What do you investigate and what would you try?",
    model: `<p><b>Latency:</b></p>
<ul>
<li>Profile per layer: expect depthwise layers and elementwise ops (BN, activation) to dominate time despite few FLOPs — memory-bound.</li>
<li>Check batch size and precision: at batch 1 the GPU is underutilized either way; FP16/INT8 with TensorRT changes the picture.</li>
<li>Fusion: fold BN into convs, fuse activations; check whether the runtime has efficient depthwise kernels.</li>
<li>Consider GPU-friendly alternatives: regular convs in high-resolution early stages (fused MBConv, as in EfficientNetV2), fewer but wider layers, RepVGG-style reparameterized 3×3 convs, or simply a smaller ResNet.</li>
</ul>
<p><b>Accuracy:</b></p>
<ul>
<li>Pretraining: was the new backbone ImageNet-pretrained? Training a new architecture from scratch on detection data loses accuracy.</li>
<li>Capacity: compensate with width (expand ratio), larger depthwise kernels (5×5) for receptive field, SE blocks.</li>
<li>Training recipe: longer schedule, distillation from the original ResNet detector.</li>
</ul>
<p><b>Decision:</b> compare against baselines on the accuracy–latency curve measured on the target GPU (e.g. ResNet-18/34 detector), not on FLOPs.</p>`,
    must: ["Profile per layer / memory-bound depthwise", "Hardware-appropriate alternatives", "Accuracy: pretraining or capacity"],
    nice: ["Batch size and precision effects", "Fusion and runtime support"],
    senior: ["Accuracy–latency Pareto comparison on target device", "Distillation from the original model"],
    flags: ["Assumes FLOPs predict latency", "Only suggests more training epochs"],
    follow: ["How would you profile a model on GPU?", "What is RepVGG reparameterization?", "When would you pick a MobileNet backbone anyway?"] },
  { id: "design", code: "S", label: "System design", diff: 2,
    prompt: "Design a person-segmentation model for video calls that must run at 30 fps on mid-range phones alongside the video encoder. Walk through backbone choice, resolution, and how you would verify it meets the budget.",
    model: `<p><b>Budget:</b> 33 ms per frame total; the segmentation model should take a fraction (say ≤ 8–10 ms) on the phone's NPU/GPU/CPU, leaving room for capture, encoding and rendering, and must not drain the battery or overheat.</p>
<p><b>Model:</b> encoder–decoder with an efficient backbone (MobileNetV2/V3-style, width multiplier tuned), small input (e.g. 256×144 or 256×256) since masks are upsampled and refined; lightweight decoder with skip connections; output a low-resolution mask refined by guided filtering or edge refinement at full resolution.</p>
<p><b>Temporal:</b> exploit frame coherence: feed the previous mask as an extra input channel or smooth temporally to reduce flicker; optionally run at lower rate and propagate.</p>
<p><b>Training:</b> diverse people, lighting, backgrounds; distillation from a large segmentation model; quantization-aware training for INT8.</p>
<p><b>Verification:</b> measure on several real target devices with the deployment runtime (TFLite/Core ML/NNAPI), INT8, steady-state and thermally throttled, alongside the encoder; check accuracy (IoU, boundary F-score) of the quantized model, temporal stability, and subgroup performance (skin tone, hair types).</p>
<p><b>Knobs if over budget:</b> resolution, width multiplier, decoder size, run every other frame.</p>`,
    must: ["Latency budget reasoning", "Efficient backbone + small resolution", "Measurement on target devices with deployment runtime"],
    nice: ["Temporal stability / previous-mask input", "Quantization (QAT)"],
    senior: ["Thermal throttling and battery", "Fairness/subgroup evaluation"],
    flags: ["Picks a large backbone and hopes", "Validates only in FP32 on desktop GPU"],
    follow: ["How would you reduce flicker?", "What changes if the NPU does not support depthwise convs well?", "How do you choose input resolution?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m05-l01",
  setup() {
    Cc.init(); Mb.init();
    Course.onTheme(() => { Cc.render(); Mb.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
