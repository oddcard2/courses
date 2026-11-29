/* Lesson 2.3 · ImageNet: data as a milestone */
(function () {
"use strict";
const { $, $$, css, fmt, svgEl, segInit } = Course.util;

function pMaj(k, p) {
  let s = 0; const need = Math.ceil(k / 2);
  const C = (n, r) => { let c = 1; for (let i = 1; i <= r; i++) c = c * (n - r + i) / i; return c; };
  for (let i = need; i <= k; i++) s += C(k, i) * Math.pow(p, i) * Math.pow(1 - p, k - i);
  return s;
}

/* ================= labeling calculator ================= */
const Label = (function () {
  let K = 3;
  const v = (id) => parseFloat($("#" + id).value);
  const big = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + " B" : n >= 1e6 ? (n / 1e6).toFixed(2) + " M" : n >= 1e3 ? (n / 1e3).toFixed(1) + " K" : String(Math.round(n));
  const money = (d) => d >= 1e6 ? "$" + (d / 1e6).toFixed(2) + " M" : d >= 1e3 ? "$" + (d / 1e3).toFixed(1) + " K" : "$" + d.toFixed(0);
  function calc(k) {
    const C = v("lbC"), N = v("lbN"), pi = v("lbPrec") / 100, p = v("lbAcc") / 100, sec = v("lbSec"), cents = v("lbCost");
    const Pm = pMaj(k, p), want = C * N, cand = want / (pi * Pm);
    const accRate = pi * Pm + (1 - pi) * (1 - Pm), prec = pi * Pm / accRate;
    return { Pm, cand, votes: cand * k, cost: cand * k * cents / 100, hours: cand * k * sec / 3600, prec, wrong: cand * (1 - pi) * (1 - Pm), want };
  }
  function render() {
    const ok = ["lbC", "lbN", "lbPrec", "lbAcc", "lbSec", "lbCost"].every(id => isFinite(v(id)) && v(id) >= 0) && v("lbPrec") > 0 && v("lbAcc") > 50 && v("lbAcc") <= 100;
    if (!ok) { $("#lbRes").innerHTML = `<div class="res"><span class="k">Check inputs</span><span class="s">Search precision must be above 0 and worker accuracy between 51 and 100%.</span></div>`; $("#lbInfo").textContent = ""; return; }
    const r = calc(K);
    $("#lbRes").innerHTML = [
      ["Candidates to review", big(r.cand), `for ${big(r.want)} correct images`],
      ["Total votes", big(r.votes), `${K} per candidate`],
      ["Labeling cost", money(r.cost), "votes × cost per vote"],
      ["Worker time", big(r.hours) + " h", `≈ ${(r.hours / 2000).toFixed(1)} person-years`],
      ["Majority vote accuracy", (r.Pm * 100).toFixed(1) + "%", `per candidate, ${K} vote${K > 1 ? "s" : ""}`],
      ["Precision of accepted labels", (r.prec * 100).toFixed(1) + "%", `${big(r.wrong)} wrong images accepted`]
    ].map(c => `<div class="res"><span class="k">${c[0]}</span><span class="v">${c[1]}</span><span class="s">${c[2]}</span></div>`).join("");
    const alt = [1, 3, 5, 7, 9].map(k => `${k} vote${k > 1 ? "s" : ""}: ${(calc(k).prec * 100).toFixed(0)}% precision, ${money(calc(k).cost)}`).join(" · ");
    $("#lbInfo").innerHTML = `Same settings, different number of votes: ${alt}`;
  }
  function init() {
    segInit("lbK", 3, k => { K = k; render(); });
    ["lbC", "lbN", "lbPrec", "lbAcc", "lbSec", "lbCost"].forEach(id => $("#" + id).addEventListener("input", render));
    render();
  }
  return { init };
})();

/* ================= ILSVRC chart ================= */
const Ilsvrc = (function () {
  const DATA = [
    [2010, "NEC-UIUC", 28.2, false, "SIFT and LBP features, sparse coding, linear SVMs"],
    [2011, "XRCE", 25.8, false, "Fisher vectors on SIFT and color features, linear classifiers"],
    [2012, "SuperVision (AlexNet)", 15.3, true, "8-layer CNN trained on two GPUs. Second place: 26.2% with Fisher vectors"],
    [2013, "Clarifai", 11.7, true, "CNN refined with the ZFNet visualization approach (lesson 2.5)"],
    [2014, "GoogLeNet", 6.7, true, "22-layer Inception network. VGG came second at 7.3%"],
    [2015, "MSRA (ResNet)", 3.6, true, "152-layer residual network, below the human estimate"],
    [2016, "Trimps-Soushen", 3.0, true, "Ensemble of Inception, ResNet and wide residual networks"],
    [2017, "WMW (SENet)", 2.3, true, "Squeeze-and-excitation networks. Last year of the challenge"]
  ];
  let sel = 2;
  function render() {
    const svg = $("#svgIlsvrc"); svg.innerHTML = "";
    const x0 = 56, x1 = 664, y0 = 18, y1 = 210, maxY = 30;
    const bw = (x1 - x0) / DATA.length, Y = v => y1 - v / maxY * (y1 - y0);
    [0, 10, 20, 30].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1.2 : 0.7 }, svg); const t = svgEl("text", { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, svg); t.textContent = v + "%"; });
    const yl = svgEl("text", { x: 12, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${(y0 + y1) / 2})` }, svg); yl.textContent = "top-5 error";
    DATA.forEach(([yr, team, err, cnn], i) => {
      const x = x0 + i * bw + bw * 0.18, w = bw * 0.64;
      const g = svgEl("g", { class: "il-bar", tabindex: 0, role: "button", "aria-label": `${yr}: ${team}, ${err}% top-5 error` }, svg);
      svgEl("rect", { x, y: Y(err), width: w, height: y1 - Y(err), rx: 3, fill: cnn ? css("--accent") : css("--muted"), "fill-opacity": i === sel ? 1 : 0.7, stroke: i === sel ? css("--ink") : "none", "stroke-width": 1.5 }, g);
      const vt = svgEl("text", { x: x + w / 2, y: Y(err) - 6, "text-anchor": "middle", class: "il-v" }, g); vt.textContent = err.toFixed(1);
      const yt = svgEl("text", { x: x + w / 2, y: y1 + 16, "text-anchor": "middle" }, g); yt.textContent = yr;
      const pick = () => { sel = i; render(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    svgEl("line", { x1: x0, y1: Y(5.1), x2: x1, y2: Y(5.1), stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    [["hand-designed features", css("--muted")], ["CNN", css("--accent")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: x0 + 150 + k * 170, y: 236, width: 12, height: 12, rx: 2, fill: c }, svg);
      const t = svgEl("text", { x: x0 + 168 + k * 170, y: 246 }, svg); t.textContent = lab;
    });
    svgEl("line", { x1: x0 + 390, y1: 242, x2: x0 + 414, y2: 242, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    const ht = svgEl("text", { x: x0 + 420, y: 246, class: "il-h" }, svg); ht.textContent = "human estimate, 5.1%";
    const [yr, team, err, , note] = DATA[sel];
    const prev = sel > 0 ? DATA[sel - 1][2] : null;
    $("#ilRes").innerHTML = [
      ["Year", String(yr), team],
      ["Top-5 error", err.toFixed(1) + "%", prev !== null ? `${(prev - err).toFixed(1)} points better than the year before` : "first challenge"],
      ["Approach", "", note]
    ].map(c => `<div class="res"><span class="k">${c[0]}</span>${c[1] ? `<span class="v">${c[1]}</span>` : ""}<span class="s">${c[2]}</span></div>`).join("");
  }
  return { init: render, render };
})();

/* ================= top-k explorer ================= */
const TopK = (function () {
  const EX = [
    ["A desk: monitor, keyboard and a coffee mug in front", "coffee mug", ["desktop computer", "monitor", "computer keyboard", "coffee mug", "mouse"]],
    ["A sled dog standing in snow", "Siberian husky", ["Eskimo dog", "Siberian husky", "malamute", "dogsled", "Norwegian elkhound"]],
    ["Close-up of a red sports car", "sports car", ["sports car", "convertible", "racer", "grille", "car wheel"]],
    ["A cat asleep on an open laptop", "tabby cat", ["laptop", "notebook computer", "tabby cat", "computer keyboard", "tiger cat"]],
    ["A bowl of clear soup with a spoon", "consommé", ["soup bowl", "hot pot", "consommé", "wooden spoon", "mixing bowl"]],
    ["A small, blurry bird far away on a wire", "goldfinch", ["house finch", "junco", "brambling", "indigo bunting", "chickadee"]]
  ];
  function render() {
    const k = +$("#tkK").value; $("#tkKOut").textContent = k;
    let right = 0;
    $("#tkList").innerHTML = EX.map(([desc, label, preds]) => {
      const rank = preds.indexOf(label) + 1, ok = rank > 0 && rank <= k; if (ok) right++;
      return `<div class="tk-item ${ok ? "ok" : "no"}"><div class="tk-h"><span class="tk-desc">${desc}</span><span class="pill">${ok ? "counted correct" : "counted wrong"}</span></div>
        <div class="small muted">Label: <b>${label}</b> · ${rank ? "rank " + rank : "not in the top 5"}</div>
        <ol class="tk-preds">${preds.map((p, i) => `<li class="${p === label ? "lab" : ""}${i < k ? " in" : ""}">${p}</li>`).join("")}</ol></div>`;
    }).join("");
    $("#tkInfo").innerHTML = `Top-${k} accuracy on these six: <b>${right}/6</b> (${Math.round(right / 6 * 100)}%) · top-${k} error ${Math.round((6 - right) / 6 * 100)}%`;
  }
  function init() { $("#tkK").addEventListener("input", render); render(); }
  return { init };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["ImageNet in numbers", "≈ 14 M images, ≈ 21 K synsets (full). CVPR 2009: 3.2 M images, 5,247 synsets."],
  ["ILSVRC classification", "1,000 classes, ≈ 1.28 M train (732–1,300 per class), 50 K val, 100 K test with hidden labels. 2010–2017."],
  ["How it was labeled", "WordNet synsets → multilingual web search candidates → several Mechanical Turk votes per image, more for hard synsets."],
  ["Top-5 error", "Wrong only if the true label is not among the 5 highest scores. Used because images are often multi-object or fine-grained."],
  ["Winning top-5 errors", "2010 28.2 · 2011 25.8 · 2012 15.3 (AlexNet) · 2013 11.7 · 2014 6.7 · 2015 3.6 · 2016 3.0 · 2017 2.3"],
  ["Human estimate", "5.1% top-5 for one trained annotator on 1,500 images; a less-trained one got 12%."],
  ["Majority of 3 votes at 80%", "0.8³ + 3·0.8²·0.2 = 0.896."],
  ["Base rates in labeling", "precision = πP / (πP + (1−π)(1−P)). Low search precision π lets many wrong images through."],
  ["Label noise ceiling", "With ε wrong test labels, a perfect model measures ≈ 1 − ε. ImageNet val: ≈ 6% label errors."],
  ["Comparing two models", "SE ≈ √(a(1−a)/n): 0.18 pts at 80% on 50 K images. Use a paired test (McNemar) on disagreements."],
  ["ImageNetV2", "Fresh test set: accuracy drops 11–14 points, model ranking preserved."],
  ["Data scaling", "Performance grows ≈ with log(dataset size) (Sun et al., 2017): each doubling gives a similar gain."]
];

/* ================= quiz ================= */
const QS = [
  { id: "top5", type: "single", diff: 1,
    stem: "<p>What does top-5 error measure?</p>",
    options: [
      ["The error of the 5 best models averaged", "It is a property of one model's predictions."],
      ["The fraction of images whose true label is not among the model's 5 highest-scoring classes", "Correct."],
      ["The error on the 5 hardest classes", "It is computed over all classes."],
      ["The fraction of images where 5 or more labels are wrong", "Each image has one label in ILSVRC classification."]
    ], correct: [1],
    explain: "Top-5 forgives plausible alternatives (other objects, neighboring breeds), and some real errors too." },
  { id: "drop", type: "numeric", diff: 1,
    stem: "<p>In ILSVRC 2012 AlexNet's winning entry had 15.3% top-5 error; the second-best entry had 26.2%. By how many percentage points did AlexNet win?</p>",
    answer: 10.9, tol: 0.05, unit: "percentage points",
    mistakes: { 41.6: "That is the relative reduction (10.9 / 26.2). The question asks for percentage points.", 11.5: "Check the subtraction: 26.2 − 15.3." },
    explain: "26.2 − 15.3 = 10.9 points, a relative error reduction of about 42%." },
  { id: "wordnet", type: "single", diff: 1,
    stem: "<p>What structure organizes ImageNet's categories?</p>",
    options: [
      ["The PASCAL VOC class list", "VOC has only 20 classes."],
      ["The WordNet noun hierarchy (synsets)", "Correct."],
      ["Clusters found automatically in image features", "Categories came from WordNet, not from clustering."],
      ["Wikipedia categories", "Not used."]
    ], correct: [1],
    explain: "The hierarchy gave both a vocabulary and fine-grained categories such as about 120 dog breeds in ILSVRC." },
  { id: "verify", type: "single", diff: 1,
    stem: "<p>How were ImageNet candidate images verified?</p>",
    options: [
      ["By the search engine's own ranking", "Search results were only candidates; most were wrong for specific concepts."],
      ["By crowd workers on Amazon Mechanical Turk, with several votes per image and more votes for harder synsets", "Correct."],
      ["By a pretrained classifier", "No sufficiently good classifier existed; that came later as pre-labeling."],
      ["By the authors alone", "Impossible at that scale."]
    ], correct: [1],
    explain: "Per-synset vote thresholds handled the fact that some concepts are much more confusing than others." },
  { id: "maj", type: "numeric", diff: 2,
    stem: "<p>Three independent workers each label an image correctly with probability 0.8. What is the probability that the majority vote is correct? Three decimals.</p>",
    answer: 0.896, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is a single vote. The majority of three is more reliable.", 0.512: "That is the probability that all three are correct. Two out of three is enough.", 0.384: "That is only the 'exactly two correct' term; add the 'all three' term." },
    explain: "0.8³ + 3 · 0.8² · 0.2 = 0.512 + 0.384 = 0.896." },
  { id: "ci", type: "numeric", diff: 3,
    stem: "<p>A model has 80% accuracy on the 50,000-image ImageNet validation set. What is the half-width of the 95% confidence interval for its accuracy, in percentage points? Two decimals.</p>",
    answer: 0.35, tol: 0.02, unit: "percentage points",
    mistakes: { 0.18: "That is the standard error. The 95% interval is about ±1.96 standard errors.", 3.5: "Check the units: √(0.8·0.2/50,000) ≈ 0.0018, i.e. 0.18 points.", 0.04: "Use n = 50,000 images, not 50,000² or similar." },
    explain: "SE = √(0.8 · 0.2 / 50,000) ≈ 0.00179 → 0.18 points; ×1.96 ≈ 0.35 points." },
  { id: "v2", type: "single", diff: 2,
    stem: "<p>What did ImageNetV2 (Recht et al., 2019) find?</p>",
    options: [
      ["Models perform the same on a new test set, so there is no overfitting.", "Accuracy dropped noticeably."],
      ["Accuracy dropped by about 11–14 points on a newly collected test set, but the ranking of models was largely preserved.", "Correct. This points to distribution shift in data collection more than to adaptive overfitting."],
      ["Older models overtook newer ones on the new test set.", "The ranking stayed almost the same."],
      ["The original test labels were leaked.", "Not the finding."]
    ], correct: [1],
    explain: "Progress was real, but absolute accuracy depends on subtle details of how the test set was built." },
  { id: "issues", type: "multi", diff: 2,
    stem: "<p>Which are documented problems with ImageNet? Select all that apply.</p>",
    options: [
      ["A few percent of validation labels are wrong.", "True: Northcutt et al. estimate about 6%."],
      ["Many images contain several objects but have only one label.", "True; ReaL relabeled the validation set with all valid labels."],
      ["Some person categories inherited offensive or non-visual labels from WordNet.", "True; many were removed in 2019–2020."],
      ["The test labels were public, so the leaderboard is meaningless.", "False. Test labels were kept on an evaluation server."],
      ["All images are exactly 224×224.", "False. Originals vary in size; 224×224 crops are a training choice."]
    ], correct: [0, 1, 2],
    explain: "Knowing these limits is what separates using a benchmark from trusting it blindly." },
  { id: "why5", type: "single", diff: 1,
    stem: "<p>Why was top-5, not top-1, the official ILSVRC metric?</p>",
    options: [
      ["Because models of the time could not compute top-1 scores", "Top-1 is just the argmax."],
      ["Because many images contain several objects or fine-grained classes that are genuinely ambiguous, so one label is often not the only correct answer", "Correct."],
      ["Because there were only 5 classes per image in the dataset", "Each image had one label."],
      ["To make the numbers look better", "The choice was about label ambiguity."]
    ], correct: [1],
    explain: "Once models got good, top-5 saturated and papers switched to top-1 and to relabeled test sets." },
  { id: "order", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Caltech-101", "First PASCAL VOC challenge", "Tiny Images (80 M)", "ImageNet paper at CVPR", "AlexNet wins ILSVRC", "Last ILSVRC classification challenge"],
    start: [3, 0, 5, 1, 4, 2],
    explain: "2004 → 2005 → 2008 → 2009 → 2012 → 2017." },
  { id: "noise", type: "single", diff: 2,
    stem: "<p>About 6% of a test set's labels are wrong. Roughly what accuracy would a perfect classifier score on it?</p>",
    options: [
      ["100%", "It would be marked wrong whenever the label is wrong."],
      ["About 94%", "Correct: a perfect model disagrees with every wrong label."],
      ["About 88%", "That double-counts the noise."],
      ["It cannot be estimated", "To first order it is 1 − ε."]
    ], correct: [1],
    explain: "Near the ceiling, gains in measured accuracy can come from fitting annotators' mistakes." },
  { id: "code", type: "code", diff: 2,
    stem: "<p><code>logits</code> has shape (N, 1000) and <code>y</code> shape (N,). Which line computes top-5 accuracy?</p>",
    options: [
      ["<code>(logits.topk(5, dim=1).indices == y[:, None]).any(dim=1).float().mean()</code>", "Correct: is the label among each row's top 5 indices?"],
      ["<code>(logits.topk(5, dim=0).indices == y).float().mean()</code>", "dim=0 takes the top 5 images per class, not the top 5 classes per image."],
      ["<code>(logits.argmax(dim=1) == y).float().mean() * 5</code>", "Top-5 accuracy is not 5 × top-1 accuracy."],
      ["<code>(logits.topk(5, dim=1).values == y[:, None]).any(dim=1).float().mean()</code>", "Compare indices (classes) with labels, not scores."]
    ], correct: [0],
    explain: "torch.topk returns values and indices; the indices are the predicted classes." },
  { id: "scale", type: "single", diff: 2,
    stem: "<p>What did Sun et al. (2017) find when pretraining on up to 300 million images?</p>",
    options: [
      ["Accuracy saturates after about 10 million images.", "It kept improving at 300 M."],
      ["Performance grows roughly linearly in the logarithm of the dataset size.", "Correct: each doubling of data gives a similar gain."],
      ["Performance grows linearly with the number of images.", "Returns diminish: linear in log N, not in N."],
      ["More data hurts because of label noise.", "Weak labels still helped at scale."]
    ], correct: [1],
    explain: "For planning, estimate the curve on subsets of your data before paying for more labels." }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "\"ImageNet was as important as AlexNet.\" Argue for that claim, then give one way in which it overstates the case.",
    model: `<p><b>For the claim.</b></p>
<ul>
<li><b>Capacity needs data.</b> AlexNet's ideas (conv nets, backprop, even ReLU and dropout) were known or close. A 60 M-parameter network could not be trained without memorizing on the datasets of the time (Caltech-101: about 9 K images). With 1.28 M labeled images plus augmentation, it could.</li>
<li><b>A shared benchmark</b> with a hidden test set made the 2012 result unambiguous. Before ILSVRC, results on small, varied datasets were hard to compare, and a single strong result could be dismissed.</li>
<li><b>Transferable features.</b> ImageNet-trained features became the default initialization for detection, segmentation and medical imaging, which multiplied the impact across the whole field.</li>
<li><b>Culture.</b> It established that collecting and cleaning data at scale is research worth doing, and set the template for later datasets (COCO, Open Images, LAION).</li>
</ul>
<p><b>Where it overstates.</b> Data alone was not sufficient: without GPUs (training took about a week on two of them), CUDA implementations, ReLU, dropout and augmentation, the same data would not have produced the result; ILSVRC had already run for two years with feature-based methods. Also, ImageNet-specific choices (centered objects, one label, WordNet classes) shaped the field in ways that later had to be corrected: robustness and bias issues, label errors, and the move to weak and self-supervised pretraining.</p>`,
    must: ["Capacity vs data argument", "Benchmark / shared evaluation argument", "A credible limitation (compute, algorithms, or dataset flaws)"],
    nice: ["Transfer learning / pretraining", "Concrete numbers (1.28 M images, 60 M params)", "Compares with earlier datasets"],
    senior: ["Mentions how ImageNet's biases shaped later work", "Connects to modern data scaling"],
    flags: ["Claims the architecture was entirely new in 2012", "No counterpoint at all"],
    follow: ["What would a 2025 version of ImageNet look like?", "Why did ILSVRC end in 2017?", "When does ImageNet pretraining not help?"] },
  { id: "sig", code: "M", label: "Derivation", diff: 3,
    prompt: "Model A gets 80.4% and model B 80.1% top-1 accuracy on the 50,000-image ImageNet validation set. How confident can you be that A is better? Show the calculation and say what test you would use and what else you would check.",
    model: `<p><b>Naive interval:</b> each accuracy has SE ≈ √(0.8·0.2/50,000) ≈ 0.18 points, so 95% intervals of about ±0.35 points overlap heavily for a 0.3-point difference. But that treats the two evaluations as independent, which they are not: same images.</p>
<p><b>Paired test (McNemar).</b> Count \\(b\\) = images A gets right and B wrong, \\(c\\) = the reverse. The accuracy gap is \\((b-c)/n\\), so \\(b - c = 0.003 \\cdot 50{,}000 = 150\\). The statistic is \\(\\chi^2 = (b-c)^2/(b+c)\\). If the models disagree on 4,000 images, \\(\\chi^2 = 22{,}500/4{,}000 = 5.6 > 3.84\\): significant at 5%. If they disagree on 10,000, \\(\\chi^2 = 2.25\\): not significant. Similar models disagree less, so the same gap is easier to confirm.</p>
<p><b>What else:</b></p>
<ul>
<li><b>Training variance:</b> retrain each model with 3–5 seeds; the spread across seeds is often 0.1–0.3 points on ImageNet, comparable to the gap.</li>
<li><b>Tuning on the validation set:</b> if hyperparameters were selected on the same set, the comparison is biased; use a held-out test set or ImageNetV2.</li>
<li><b>Label noise:</b> about 6% of labels are wrong; check ReaL accuracy too, since the gain might come from fitting annotators' habits.</li>
<li><b>Practical significance:</b> 0.3 points may not matter compared with latency, memory or robustness differences. Report slices and robustness benchmarks.</li>
</ul>`,
    must: ["Computes SE ≈ 0.18 points / CI ≈ ±0.35", "Explains why a paired test is needed", "Applies McNemar correctly with b − c = 150"],
    nice: ["Shows how the conclusion depends on b + c", "Seed variance"],
    senior: ["Validation-set reuse / need for held-out test", "Label noise and ReaL", "Practical vs statistical significance"],
    flags: ["Declares A better without any uncertainty estimate", "Uses an unpaired test as the final answer"],
    follow: ["How many seeds would you run, and how would you report them?", "How does this change for a 2,000-image medical test set?", "What is a bootstrap confidence interval and when would you use it?"] },
  { id: "pipeline", code: "S", label: "System design", diff: 3,
    prompt: "A retailer wants 2 million labeled product images across 5,000 categories (hierarchical: department → category → product type) within three months. Design the labeling pipeline and estimate its cost.",
    model: `<p><b>Clarify:</b> label granularity (category only, or product ID), how fine the leaf classes are, existing metadata (titles, catalog categories), budget, and acceptable label error (say ≤ 3% on the test set, ≤ 8% in training).</p>
<p><b>Sources and pre-labeling.</b> Start from catalog images with existing categories: they are noisy labels, not unlabeled data. Train a first classifier (or use a CLIP-style zero-shot model with category names) to propose a category for each image. Humans then verify or correct proposals instead of choosing from 5,000 classes, which is 5–10× faster.</p>
<p><b>Hierarchical tasks.</b> Ask simple questions: "Is this a shoe?" then "Which of these 8 shoe types?" Specialists (internal merchandisers) handle fine-grained or disputed classes; crowd workers handle coarse verification.</p>
<p><b>Quality control.</b> Clear guidelines with examples and counter-examples per class; gold questions (≈ 5%) to score annotators; 1 vote by default, 3 votes for low-confidence or disputed items, adjudication by an expert; track inter-annotator agreement per class and fix guidelines where it is low.</p>
<p><b>Cost estimate</b> (assumptions stated): 2 M images × average 1.4 votes ≈ 2.8 M judgments; at 3 s each with pre-labels ≈ 2,300 hours; at $0.02 per verification ≈ $56 K, plus experts for ≈ 5% of items at a higher rate, plus QA. Adjust after a pilot of 10 K images measuring real speed and accuracy.</p>
<p><b>Active learning:</b> after each batch, retrain and route the most uncertain or rare-class images to labeling; stop labeling easy classes once their learning curve flattens.</p>
<p><b>Evaluation set:</b> a separate 20–50 K image test set labeled with 3 votes plus expert adjudication, split by product (not image) to avoid leakage between near-duplicate photos.</p>`,
    must: ["Model-assisted pre-labeling / using existing metadata", "Quality control: guidelines, gold questions, multiple votes where needed", "A cost/time estimate with assumptions"],
    nice: ["Hierarchical questions", "Experts for hard classes", "Pilot before scaling"],
    senior: ["Active learning and learning-curve-based stopping", "Separate, higher-quality test set split by product", "Tracks per-class agreement"],
    flags: ["Labels all 2 M images from scratch with 5,000-way choices", "No QA plan", "No cost reasoning"],
    follow: ["How do you handle new products added every week?", "Two annotators systematically disagree on a class. What do you do?", "How would you detect label errors already in the dataset?"] },
  { id: "audit", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your model scores 95% on the team's internal benchmark, but users report frequent errors. How do you audit the benchmark itself?",
    model: `<p>The gap suggests the benchmark does not represent production. Audit it before touching the model.</p>
<ol>
<li><b>Leakage and duplicates:</b> find near-duplicates between train and test with perceptual hashes or embedding similarity; check the split unit (images of the same product, user, patient or video in both splits).</li>
<li><b>Distribution mismatch:</b> compare benchmark images with a random sample of production traffic: cameras, lighting, resolution, compression, class frequencies, backgrounds. A quick check is a classifier trained to tell benchmark from production images; if it succeeds easily, they differ.</li>
<li><b>Label quality:</b> sample model–label disagreements and inspect them; use confident-learning methods to flag likely label errors; measure inter-annotator agreement on a re-labeled subset.</li>
<li><b>Metric choice:</b> overall accuracy can hide failures on rare but important classes; compute per-class and per-slice metrics (device, region, lighting) and the metric users experience (e.g. top-1 at the operating threshold, not top-5).</li>
<li><b>Staleness and tuning:</b> was the benchmark used for model selection for months? Then it is partly a training set.</li>
</ol>
<p><b>Fix:</b> build a fresh test set sampled from production (with the same labeling protocol, ImageNetV2-style), keep it locked for final evaluation, add slice dashboards, and route user-reported errors into a regression set. Then re-evaluate: the "95%" may be 80% on real traffic, which resets priorities.</p>`,
    must: ["Checks train/test leakage and near-duplicates", "Compares benchmark vs production distribution", "Checks label quality"],
    nice: ["Per-slice metrics", "Classifier test for distribution difference", "Benchmark reuse/overfitting"],
    senior: ["Builds a fresh production-sampled test set with locked access", "Turns user reports into a regression set"],
    flags: ["Immediately retrains a bigger model", "Trusts the benchmark and blames users"],
    follow: ["How big should the fresh test set be?", "Users report errors mostly at night. What does that tell you?", "How would you keep the benchmark from going stale?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l03",
  setup() {
    Label.init(); Ilsvrc.init(); TopK.init();
    Course.onTheme(Ilsvrc.render);
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
