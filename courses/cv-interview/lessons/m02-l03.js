/* Lesson 2.3 · ImageNet: data as a milestone */
(function () {
"use strict";
const { $, css, svgEl, segInit } = Course.util;

const comma = (n) => Math.round(n).toLocaleString("en-US");
const resHTML = (rows) => rows.map(r => `<div class="res"><span class="k">${r[0]}</span>${r[1] !== "" ? `<span class="v">${r[1]}</span>` : ""}<span class="s">${r[2]}</span></div>`).join("");
const txt = (svg, attrs, s, style) => { const t = svgEl("text", attrs, svg); if (style) t.setAttribute("style", style); t.textContent = s; return t; };
const logit = (x) => Math.log(x / (1 - x));

/* probability that a majority of k independent votes, each right with probability p, is right (k odd) */
function pMaj(k, p) {
  let s = 0; const need = Math.ceil(k / 2);
  const C = (n, r) => { let c = 1; for (let i = 1; i <= r; i++) c = c * (n - r + i) / i; return c; };
  for (let i = need; i <= k; i++) s += C(k, i) * Math.pow(p, i) * Math.pow(1 - p, k - i);
  return s;
}

/* erfc, Abramowitz and Stegun 7.1.26 (absolute error below 1.5e-7) */
function erfc(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x >= 0 ? y : 2 - y;
}

/* ================= dynamic consensus ================= */
const Consensus = (function () {
  const PRESETS = [{ p: 95, pi: 30 }, { p: 90, pi: 10 }, { p: 75, pi: 10 }];
  const SHOW = 8;
  let tau = 0.99, K = 9, setPre = null;

  /* exact sequential vote: workers right with probability p, a fraction pi of candidates positive.
     Stop and accept when P(pos) >= tau, reject when P(neg) >= tau; undecided at K votes is rejected. */
  function run(p, pi, tau, K) {
    const post = (y, n) => 1 / (1 + Math.exp(-(logit(pi) + (y - n) * logit(p))));
    const state = {};
    let front = new Map([["0,0", [1, 1]]]);
    let accPos = 0, accNeg = 0, evPos = 0, evNeg = 0, capPos = 0;
    for (let t = 0; t <= K; t++) {
      const next = new Map();
      for (const [key, [a, b]] of front) {
        const [y, n] = key.split(",").map(Number), q = post(y, n);
        let st = "go";
        if (t > 0 && q >= tau) st = "acc"; else if (t > 0 && 1 - q >= tau) st = "rej"; else if (t === K) st = "cap";
        state[key] = { q, st };
        if (st !== "go") {
          evPos += a * t; evNeg += b * t;
          if (st === "acc") { accPos += a; accNeg += b; }
          if (st === "cap") capPos += a;
          continue;
        }
        const add = (k2, da, db) => { const o = next.get(k2) || [0, 0]; o[0] += da; o[1] += db; next.set(k2, o); };
        add((y + 1) + "," + n, a * p, b * (1 - p));
        add(y + "," + (n + 1), a * (1 - p), b * p);
      }
      front = next;
    }
    const acc = pi * accPos + (1 - pi) * accNeg;
    return { post, state, ev: pi * evPos + (1 - pi) * evNeg, evPos, evNeg, recall: accPos, capPos,
      prec: acc > 0 ? pi * accPos / acc : NaN, accRate: acc,
      up: Math.ceil((logit(tau) - logit(pi)) / logit(p) - 1e-9), down: -Math.ceil((logit(tau) + logit(pi)) / logit(p) - 1e-9) };
  }
  function fixed(k, p, pi) { const P = pMaj(k, p); return { prec: pi * P / (pi * P + (1 - pi) * (1 - P)), recall: P }; }
  const pc = (x, d) => isFinite(x) ? (x * 100).toFixed(d) + "%" : "none accepted";
  const cellTxt = (q) => q >= 0.9995 ? "&gt;99.9" : q < 0.0005 ? "&lt;0.1" : (q * 100).toFixed(1);

  function render() {
    const p = +$("#dcP").value / 100, pi = +$("#dcPi").value / 100;
    $("#dcPo").textContent = Math.round(p * 100) + "%";
    $("#dcPio").textContent = Math.round(pi * 100) + "% positives";
    const r = run(p, pi, tau, K), m = Math.min(K, SHOW);
    let h = `<tr><th scope="col" class="dc-corner">y \\ n</th>${Array.from({ length: m + 1 }, (_, n) => `<th scope="col" class="num">${n}</th>`).join("")}</tr>`;
    for (let y = 0; y <= m; y++) {
      h += `<tr><th scope="row" class="num">${y}</th>`;
      for (let n = 0; n <= m; n++) {
        if (y + n > K) { h += `<td class="dc-x"></td>`; continue; }
        const s = r.state[y + "," + n], q = r.post(y, n);
        const cls = !s ? "dc-un" : s.st === "acc" ? "dc-acc" : (s.st === "rej" || s.st === "cap") ? "dc-rej" : "dc-go";
        const lab = !s ? "never reached" : s.st === "acc" ? "accept" : s.st === "rej" ? "reject" : s.st === "cap" ? "vote limit, reject" : "ask another worker";
        h += `<td class="num ${cls}" title="${y} yes, ${n} no: ${lab}"><span class="dc-sr">${lab}: </span>${cellTxt(q)}</td>`;
      }
      h += "</tr>";
    }
    $("#dcBody").innerHTML = h;
    $("#dcRes").innerHTML = resHTML([
      ["Votes per candidate", r.ev.toFixed(2), `on average · ${r.evPos.toFixed(2)} for positives, ${r.evNeg.toFixed(2)} for negatives`],
      ["Precision of accepted images", pc(r.prec, 2), `target ${tau * 100}% per image`],
      ["Positives kept", pc(r.recall, 1), r.capPos > 0.0005 ? `${(r.capPos * 100).toFixed(1)}% of positives undecided at ${K} votes` : "almost none undecided at the limit"],
      ["Stopping walls", `${r.up > 0 ? "+" : ""}${r.up} / ${r.down}`, "accept when yes − no reaches the first, reject at the second"]
    ]);
    const f = fixed(9, p, pi), f3 = fixed(3, p, pi);
    $("#dcCmp").innerHTML = `Fixed majorities, same workers: 3 votes give ${pc(f3.prec, 2)} precision and keep ${pc(f3.recall, 1)}; 9 votes give ${pc(f.prec, 2)} and keep ${pc(f.recall, 1)}, at 9 votes per candidate.`;
  }
  function setPreset(i) { $("#dcP").value = PRESETS[i].p; $("#dcPi").value = PRESETS[i].pi; render(); }
  function init() {
    setPre = segInit("dcPre", 1, setPreset);
    segInit("dcTau", 99, v => { tau = v / 100; render(); });
    segInit("dcK", 9, v => { K = v; render(); });
    ["dcP", "dcPi"].forEach(id => $("#" + id).addEventListener("input", () => { setPre(-1); render(); }));
    setPreset(1);
  }
  return { init, run, fixed };
})();

/* ================= labelling calculator ================= */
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
    const ok = ["lbC", "lbN", "lbPrec", "lbAcc", "lbSec", "lbCost"].every(id => isFinite(v(id)) && v(id) >= 0) && v("lbPrec") > 0 && v("lbPrec") <= 100 && v("lbAcc") > 50 && v("lbAcc") <= 100 && v("lbC") > 0 && v("lbN") > 0;
    if (!ok) { $("#lbRes").innerHTML = `<div class="res"><span class="k">Check inputs</span><span class="s">Classes and images must be above 0, search precision between 1 and 100%, worker accuracy between 51 and 100%.</span></div>`; $("#lbInfo").textContent = ""; return; }
    const r = calc(K);
    $("#lbRes").innerHTML = resHTML([
      ["Candidates to review", big(r.cand), `for ${big(r.want)} correct images`],
      ["Total votes", big(r.votes), `${K} per candidate`],
      ["Labelling cost", money(r.cost), "votes × cost per vote"],
      ["Worker time", big(r.hours) + " h", `≈ ${(r.hours / 2000).toFixed(1)} person-years`],
      ["Majority vote accuracy", (r.Pm * 100).toFixed(1) + "%", `per candidate, ${K} vote${K > 1 ? "s" : ""}`],
      ["Precision of accepted labels", (r.prec * 100).toFixed(1) + "%", `${big(r.wrong)} wrong images accepted`]
    ]);
    const alt = [1, 3, 5, 7, 9].map(k => `${k} vote${k > 1 ? "s" : ""}: ${(calc(k).prec * 100).toFixed(1)}% precision, ${money(calc(k).cost)}`).join(" · ");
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
  /* year, team, top-5 error (%), as published, CNN?, approach */
  const DATA = [
    [2010, "NEC", 28.2, "28.2", false, "Hand-designed SIFT and LBP features, sparse coding, linear SVMs"],
    [2011, "XRCE", 25.8, "25.8", false, "Fisher vectors on SIFT and colour features, linear classifiers"],
    [2012, "SuperVision (AlexNet)", 15.3, "15.3", true, "8-layer CNN trained on two GPUs; 16.4% without extra images from the full ImageNet. Next team (ISI, Fisher vectors): 26.2%"],
    [2013, "Clarifai", 11.7, "11.7", true, "CNN refined with the deconvnet visualizations (lesson 2.5)"],
    [2014, "GoogLeNet", 6.7, "6.7", true, "22-layer Inception network (lesson 3.2); VGG second at 7.3%"],
    [2015, "MSRA (ResNet)", 3.57, "3.57", true, "Ensemble of residual networks up to 152 layers (lesson 3.5)"],
    [2016, "Trimps-Soushen", 2.99, "2.99", true, "Ensemble of existing deep networks"],
    [2017, "WMW (SENet)", 2.25, "2.25", true, "Squeeze-and-excitation networks (lesson 3.7). Last year of the classification challenge"]
  ];
  let sel = 2;
  function render() {
    const svg = $("#svgIlsvrc"); svg.innerHTML = "";
    const x0 = 56, x1 = 664, y0 = 18, y1 = 210, maxY = 30, ink = css("--ink"), muted = css("--muted"), hot = css("--hot");
    const bw = (x1 - x0) / DATA.length, Y = v => y1 - v / maxY * (y1 - y0);
    [0, 10, 20, 30].forEach(v => { svgEl("line", { x1: x0, y1: Y(v), x2: x1, y2: Y(v), stroke: css("--line"), "stroke-width": v === 0 ? 1.2 : 0.7 }, svg); txt(svg, { x: x0 - 8, y: Y(v) + 4, "text-anchor": "end" }, v + "%", `fill:${muted}`); });
    txt(svg, { x: 14, y: (y0 + y1) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(y0 + y1) / 2})` }, "top-5 error", `fill:${muted}`);
    DATA.forEach(([yr, team, err, shown, cnn], i) => {
      const x = x0 + i * bw + bw * 0.18, w = bw * 0.64;
      const g = svgEl("g", { class: "il-bar", tabindex: 0, role: "button", "aria-pressed": String(i === sel), "aria-label": `${yr}: ${team}, ${shown}% top-5 error` }, svg);
      svgEl("rect", { x, y: Y(err), width: w, height: y1 - Y(err), rx: 3, fill: cnn ? css("--accent") : muted, "fill-opacity": i === sel ? 1 : 0.7, stroke: i === sel ? ink : "none", "stroke-width": 1.5 }, g);
      txt(g, { x: x + w / 2, y: Y(err) - 6, "text-anchor": "middle", class: "il-v" }, shown);
      txt(g, { x: x + w / 2, y: y1 + 16, "text-anchor": "middle" }, String(yr), `fill:${ink}`);
      const pick = () => { sel = i; render(); const b = svg.querySelectorAll(".il-bar")[i]; if (b && b.focus) b.focus(); };
      g.addEventListener("click", pick);
      g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    svgEl("line", { x1: x0, y1: Y(5.1), x2: x1, y2: Y(5.1), stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    [["hand-designed features", muted], ["CNN", css("--accent")]].forEach(([lab, c], k) => {
      svgEl("rect", { x: x0 + 110 + k * 190, y: 236, width: 12, height: 12, rx: 2, fill: c }, svg);
      txt(svg, { x: x0 + 128 + k * 190, y: 246 }, lab, `fill:${ink}`);
    });
    svgEl("line", { x1: x0 + 360, y1: 242, x2: x0 + 384, y2: 242, stroke: hot, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, svg);
    txt(svg, { x: x0 + 390, y: 246, class: "il-h" }, "one person, 5.1%");
    const [yr, team, err, shown, , note] = DATA[sel];
    const prev = sel > 0 ? DATA[sel - 1][2] : null;
    $("#ilRes").innerHTML = resHTML([
      ["Year", String(yr), team],
      ["Top-5 error", shown + "%", prev !== null ? `${(prev - err).toFixed(prev < 10 ? 2 : 1)} points below the year before (${Math.round((prev - err) / prev * 100)}% of the remaining error)` : "first challenge"],
      ["Approach", "", note]
    ]);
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

/* ================= is model A really better? ================= */
const Mab = (function () {
  let n = 50000;
  const Z = 1.959964, ZB = 0.841621;
  function compute(n, aA, aB, q, eps) {
    const dl = aA - aB;
    const qmax = Math.min(2 * Math.min(aA, 1 - aB) - dl, 2 * Math.min(aB, 1 - aA) + dl);
    const qq = Math.max(Math.abs(dl), Math.min(q, qmax));
    const b = Math.round(n * (qq + dl) / 2), c = Math.round(n * (qq - dl) / 2);
    const d = (b - c) / n, varD = Math.max((b + c) / n - d * d, 0);
    const seP = Math.sqrt(varD / n), seU = Math.sqrt(aA * (1 - aA) / n + aB * (1 - aB) / n);
    const chi = b + c > 0 ? (b - c) * (b - c) / (b + c) : 0, pv = b + c > 0 ? erfc(Math.sqrt(chi / 2)) : 1;
    const need = Math.abs(d) > 0 ? Math.ceil((Z + ZB) ** 2 * Math.max((b + c) / n - d * d, 0) / (d * d)) : Infinity;
    return { q: qq, qmax, b, c, d, seP, seU, chi, pv, need, seA: Math.sqrt(aA * (1 - aA) / n), seB: Math.sqrt(aB * (1 - aB) / n), cap: 1 - eps, share: Math.min(1, eps / Math.max(1 - aA, 1e-9)) };
  }
  const pt = (x, d) => (x * 100).toFixed(d);
  function draw(r) {
    const svg = $("#mabSvg"); svg.innerHTML = "";
    const ink = css("--ink"), muted = css("--muted"), acc = css("--accent"), line = css("--line");
    const ciP = Z * r.seP, ciU = Z * r.seU;
    const L = Math.max(Math.abs(r.d) + ciU * 1.15, 0.002);
    const x0 = 40, x1 = 600, X = v => x0 + (v + L) / (2 * L) * (x1 - x0);
    svgEl("line", { x1: x0, y1: 120, x2: x1, y2: 120, stroke: line, "stroke-width": 1 }, svg);
    for (let k = -4; k <= 4; k++) {
      const v = k * L / 4; svgEl("line", { x1: X(v), y1: 116, x2: X(v), y2: 124, stroke: line }, svg);
      txt(svg, { x: X(v), y: 140, "text-anchor": "middle", class: "mab-t" }, (v * 100).toFixed(L * 100 >= 4 ? 1 : 2), `fill:${muted}`);
    }
    svgEl("line", { x1: X(0), y1: 14, x2: X(0), y2: 120, stroke: css("--hot"), "stroke-width": 1.5, "stroke-dasharray": "4 3" }, svg);
    txt(svg, { x: X(0) + 4, y: 24 }, "no difference", `fill:${css("--hot")}`);
    const bar = (y, lo, hi, color, lab) => {
      svgEl("line", { x1: X(lo), y1: y, x2: X(hi), y2: y, stroke: color, "stroke-width": 6, "stroke-linecap": "round" }, svg);
      svgEl("circle", { cx: X(r.d), cy: y, r: 6, fill: css("--surface"), stroke: ink, "stroke-width": 2 }, svg);
      txt(svg, { x: x0, y: y - 10 }, lab, `fill:${ink}`);
    };
    bar(52, r.d - ciU, r.d + ciU, muted, `unpaired: ${pt(r.d, 2)} ± ${pt(ciU, 2)} points`);
    bar(94, r.d - ciP, r.d + ciP, acc, `paired: ${pt(r.d, 2)} ± ${pt(ciP, 2)} points`);
    txt(svg, { x: x1, y: 140, "text-anchor": "end", class: "mab-t" }, "A − B, points", `fill:${muted}`);
  }
  function render() {
    const aA = +$("#mabA").value / 100, aB = +$("#mabB").value / 100, eps = +$("#mabE").value / 100;
    let q = +$("#mabQ").value / 100;
    const r = compute(n, aA, aB, q, eps);
    if (Math.abs(r.q - q) > 1e-9) $("#mabQ").value = (r.q * 100).toFixed(1);
    $("#mabAo").textContent = pt(aA, 1) + "%"; $("#mabBo").textContent = pt(aB, 1) + "%";
    $("#mabQo").textContent = pt(r.q, 1) + "%"; $("#mabEo").textContent = pt(eps, 1) + "%";
    draw(r);
    const sig = r.b + r.c > 0 && r.chi > 3.841;
    $("#mabRes").innerHTML = resHTML([
      ["Disagreements", `b ${comma(r.b)} · c ${comma(r.c)}`, `A − B = ${pt(r.d, 2)} points on ${comma(n)} images`],
      ["Separate 95% intervals", `±${pt(Z * r.seA, 2)} / ±${pt(Z * r.seB, 2)}`, "points, for A and for B"],
      ["McNemar", `χ² = ${r.chi.toFixed(2)}`, r.b + r.c > 0 ? `p = ${r.pv < 0.001 ? "&lt; 0.001" : r.pv.toFixed(3)} · ${sig ? "significant at 5%" : "not significant at 5%"}${r.b + r.c < 25 ? " · few disagreements: use the exact binomial test" : ""}` : "no disagreements"],
      ["Images needed", isFinite(r.need) ? comma(r.need) : "—", "to detect this gap (5% level, 80% power) at this disagreement rate"],
      ["Label-error cap", pt(r.cap, 1) + "%", `a perfect model's measured accuracy with ${pt(eps, 1)}% wrong labels`]
    ]);
    $("#mabInfo").innerHTML = `${r.q >= r.qmax - 1e-9 ? "Disagreement is at its largest possible value for these accuracies. " : ""}${Math.abs(r.q - Math.abs(aA - aB)) < 1e-9 ? "Disagreement is at its smallest possible value: one model is right on every image the other gets right. " : ""}Up to ${Math.round(r.share * 100)}% of A's ${pt(1 - aA, 1)}% measured error could be label errors rather than model errors.`;
  }
  function init() {
    $("#mabA").value = 80.4; $("#mabB").value = 80.1; $("#mabQ").value = 8; $("#mabE").value = 5.8;
    segInit("mabN", 50000, v => { n = v; render(); });
    ["mabA", "mabB", "mabQ", "mabE"].forEach(id => $("#" + id).addEventListener("input", render));
    $("#mabInd").addEventListener("click", () => {
      const aA = +$("#mabA").value / 100, aB = +$("#mabB").value / 100;
      $("#mabQ").value = ((aA * (1 - aB) + aB * (1 - aA)) * 100).toFixed(1); render();
    });
    render();
  }
  return { init, render, compute };
})();

/* ================= cheat sheet ================= */
const CARDS = [
  ["ImageNet in numbers", "Full dataset: 14,197,122 images in 21,841 WordNet synsets. CVPR 2009: 3.2 M images, 5,247 synsets, 99.7% precision on sampled synsets."],
  ["ILSVRC classification splits", "1,000 classes; 1,281,167 train (732–1,300 per class), 50,000 val (50 per class), 100,000 test with hidden labels. Challenge 2010–2017."],
  ["How it was labelled", "WordNet synsets → multilingual web search with parent words (≈ 10% of results correct) → Mechanical Turk votes until a per-synset confidence is reached."],
  ["Dynamic consensus", "Posterior odds = prior odds × (p/(1−p))^(yes − no). Stop at two walls on yes − no (a sequential test); easy images stop after 2 votes."],
  ["Base rates in labelling", "precision = πP / (πP + (1−π)(1−P)). With π = 0.1 and a 3-vote majority at p = 0.8, only 49% of accepted images are right."],
  ["Winning top-5 errors", "2010 28.2 · 2011 25.8 · 2012 15.3 (AlexNet; 16.4 without extra data; next team 26.2) · 2013 11.7 · 2014 6.7 · 2015 3.57 · 2016 2.99 · 2017 2.25"],
  ["Human estimate", "5.1% top-5: one trained annotator, 1,500 test images (±1.1 points). A less-trained one: about 12%. Main human errors: fine-grained breeds, unknown classes."],
  ["Label errors", "Northcutt et al. 2021: 2,916 of 50,000 val labels confirmed wrong (≥ 5.8%). A perfect model measures ≤ 1 − ε ≈ 94%."],
  ["Paired comparison", "SE(a) = √(a(1−a)/n): ±0.35 pts at 80% on 50 K. Paired: Var(d) = (b+c)/n − d². McNemar χ² = (b−c)²/(b+c) > 3.84."],
  ["Test images needed", "n ≈ 7.85 · q / δ² (5% level, 80% power, q = disagreement rate). δ = 0.5 pt at q = 6%: ≈ 18,800 images."],
  ["ImageNetV2 and ReaL", "V2: fresh test set by the same procedure, 11–14 points lower, ranking kept. ReaL: several valid labels per image; recent gains shrink."],
  ["Returns to data", "JFT-300M (300 M images, 375 M noisy labels): performance ≈ α + β log N. Each doubling a similar gain; marginal value of an image ∝ 1/N."]
];

/* ================= quiz ================= */
const QS = [
  { id: "top5", type: "single", diff: 1,
    stem: "<p>What does top-5 error measure?</p>",
    options: [
      ["The error of the 5 best models, averaged", "No. It is a property of one model's predictions."],
      ["The fraction of images whose true label is not among the model's 5 highest-scoring classes", "Correct. One hit among the five guesses is enough."],
      ["The error on the 5 hardest classes", "No. It is computed over all images and classes."],
      ["The fraction of images on which 5 or more labels are wrong", "No. Each ILSVRC classification image has one label."]
    ], correct: [1],
    explain: "<p>Top-5 forgives plausible alternatives (other objects in the photo, neighbouring breeds), and some real errors too.</p>" },
  { id: "drop", type: "numeric", diff: 1,
    stem: "<p>In ILSVRC 2012 AlexNet's winning entry had 15.3% top-5 error; the next team's entry had 26.2%. By how many percentage points did AlexNet win?</p>",
    answer: 10.9, tol: 0.05, unit: "percentage points",
    mistakes: { 41.6: "That is the relative reduction (10.9 / 26.2). The question asks for percentage points.", 10.5: "That is the gap to the 2011 winner (25.8%). The question compares with 2012's next team.", 11.5: "Check the subtraction: 26.2 − 15.3." },
    explain: "<p>26.2 − 15.3 = 10.9 points, a relative error reduction of about 42%. Against the 2011 winner (25.8%) it is 10.5 points.</p>" },
  { id: "verify2", type: "single", diff: 1,
    stem: "<p>How did ImageNet decide how many crowd votes an image needed?</p>",
    options: [
      ["Every image got exactly three votes", "No. A fixed count wastes votes on easy synsets and is too few for hard ones."],
      ["Per synset: a sample was voted on by at least 10 workers to build a confidence table, then each image got votes until a preset confidence was reached", "Correct. This is the paper's dynamic consensus."],
      ["A pretrained classifier decided, and workers checked only its rejections", "No. No sufficiently good classifier existed in 2008; model pre-labelling came later."],
      ["The search engine's ranking decided, so no votes were needed for the top results", "No. Only about 10% of raw search results were correct."]
    ], correct: [1],
    explain: "<p>Five workers may be needed for \"Burmese cat\", far fewer for \"cat\". The confidence table measures how hard a synset is.</p>" },
  { id: "order2", type: "order", diff: 1,
    stem: "<p>Put these in chronological order, earliest first.</p>",
    items: ["Caltech-101", "First PASCAL VOC challenge", "Tiny Images (80 M)", "ImageNet paper at CVPR", "AlexNet wins ILSVRC", "Last ILSVRC classification challenge", "ImageNetV2"],
    start: [3, 0, 5, 1, 6, 4, 2],
    explain: "<p>2004 → 2005 → 2008 → 2009 → 2012 → 2017 → 2019.</p>" },
  { id: "maj", type: "numeric", diff: 1,
    stem: "<p>Three independent workers each label an image correctly with probability 0.8. What is the probability that the majority vote is correct? Three decimals.</p>",
    answer: 0.896, tol: 0.002, unit: "",
    mistakes: { 0.8: "That is a single vote. The majority of three is more reliable.", 0.512: "That is the probability that all three are right. Two out of three is enough.", 0.384: "That is only the 'exactly two right' term; add the 'all three' term." },
    explain: "<p>0.8³ + 3 · 0.8² · 0.2 = 0.512 + 0.384 = 0.896.</p>" },
  { id: "v2", type: "single", diff: 2,
    stem: "<p>What did ImageNetV2 (Recht et al., 2019) find?</p>",
    options: [
      ["Models perform the same on a new test set, so there is no problem.", "No. Accuracy dropped noticeably."],
      ["Accuracy dropped by 11 to 14 points on a newly collected test set, but the ranking of models largely held and gains carried over.", "Correct. This points to a shift in data collection, not to overfitting by test-set reuse."],
      ["Older models overtook newer ones on the new test set.", "No. Gains on the old set translated to larger gains on the new one."],
      ["The original test labels had leaked.", "No. That was not the finding."]
    ], correct: [1],
    explain: "<p>Progress was real, but absolute accuracy depends on subtle details of how the test images were collected. Lesson 9.4 covers it.</p>" },
  { id: "issues2", type: "multi", diff: 2,
    stem: "<p>Which are documented problems with ImageNet? Select all that apply.</p>",
    options: [
      ["At least 5.8% of validation labels are wrong.", "True: Northcutt et al. confirmed 2,916 of 50,000."],
      ["Many images contain several objects but have one label.", "True; ReaL relabelled the validation set with all valid labels."],
      ["Some person categories inherited offensive or non-visual labels from WordNet.", "True; the 2019 audit judged 1,593 of 2,832 person synsets unsafe."],
      ["The test labels were public, so the leaderboard is meaningless.", "False. Test labels were kept on an evaluation server, with a submission limit."],
      ["All images are exactly 224 × 224.", "False. Originals vary in size; 224 × 224 crops are a training choice."]
    ], correct: [0, 1, 2],
    explain: "<p>Knowing these limits is what separates using a benchmark from trusting it blindly.</p>" },
  { id: "code", type: "code", diff: 2,
    stem: "<p><code>logits</code> has shape (N, 1000) and <code>y</code> shape (N,). Which line computes top-5 accuracy?</p>",
    options: [
      ["<code>(logits.topk(5, dim=1).indices == y[:, None]).any(dim=1).float().mean()</code>", "Correct: is the label among each row's five highest-scoring class indices?"],
      ["<code>(logits.topk(5, dim=0).indices == y).float().mean()</code>", "No. dim=0 takes the top 5 images per class, not the top 5 classes per image."],
      ["<code>(logits.argmax(dim=1) == y).float().mean() * 5</code>", "No. Top-5 accuracy is not 5 × top-1 accuracy."],
      ["<code>(logits.topk(5, dim=1).values == y[:, None]).any(dim=1).float().mean()</code>", "No. Compare indices (classes) with labels, not scores."]
    ], correct: [0],
    explain: "<p><code>torch.topk</code> returns values and indices; the indices are the predicted classes.</p>" },
  { id: "subm", type: "single", diff: 2,
    stem: "<p>ILSVRC allowed each team two test-server submissions per week. What does the rule protect against?</p>",
    options: [
      ["Overloading the evaluation server", "Not the main reason. The concern is statistical, not computational."],
      ["Selecting, among many variants, the ones that happen to fit the test images, which biases the best score upwards", "Correct. Each score is feedback; enough feedback turns the test set into a validation set."],
      ["Teams copying each other's predictions", "No. Limiting submissions does not stop copying."],
      ["Label errors in the test set", "No. Submission limits do not change the labels."]
    ], correct: [1],
    explain: "<p>The best of 40 noisy scores of equally good models lands about 2.2 standard errors high. In 2015 a team that made at least 200 submissions from 30 accounts was barred for 12 months.</p>" },
  { id: "mcnemar", type: "numeric", diff: 3,
    stem: "<p>On a test set, model A is right and B wrong on 520 images; B is right and A wrong on 430. What is McNemar's \\(\\chi^2\\)? Two decimals.</p>",
    answer: 8.53, tol: 0.02, unit: "",
    mistakes: { 90: "That is b − c. Square it and divide by b + c.", 0.09: "Divide by b + c = 950, not by b − c, and do not divide by the test-set size.", 15.58: "Divide by b + c = 950, not by c alone." },
    explain: "<p>(520 − 430)² / (520 + 430) = 8,100 / 950 = 8.53 &gt; 3.84, so the difference is significant at 5%, whatever the number of images both get right or wrong.</p>" },
  { id: "nimg", type: "numeric", diff: 3,
    stem: "<p>Two models disagree on 6% of test images and you expect a 0.5-point accuracy gap. About how many test images do you need to detect it at 5% significance with 80% power? Use \\(n \\approx 7.85\\,q/\\delta^2\\).</p>",
    answer: 18840, tol: 300, unit: "images",
    mistakes: { 1884: "δ is 0.005, not 0.0158 or similar: 0.005² = 0.000025.", 188400: "δ is 0.5 points = 0.005, not 0.0016. Check the powers of ten.", 9600: "That uses 1.96² = 3.84 only: power needs the extra 0.84 inside the square." },
    explain: "<p>7.85 × 0.06 / 0.005² = 0.471 / 0.000025 ≈ 18,840 (18,830 with the exact \\(q - \\delta^2\\)). ImageNet's 50,000 validation images can resolve this gap; a 0.3-point gap at 8% disagreement needs about 70,000.</p>" },
  { id: "cap2", type: "numeric", diff: 3,
    stem: "<p>6% of a test set's labels are wrong. Models A and B are equally accurate on the correctly labelled images. On mislabelled images, A predicts the given (wrong) label 5% of the time and B 30% of the time. By how many points does B's measured accuracy exceed A's?</p>",
    answer: 1.5, tol: 0.05, unit: "percentage points",
    mistakes: { 25: "That is the difference in repeat rates; multiply by the 6% of images it applies to.", 6: "Only the difference in repeat rates (25%) of the mislabelled 6% counts.", 0: "The models are equal on correct labels, but B gets credit for repeating wrong labels." },
    explain: "<p>Δ measured = ε (r_B − r_A) = 0.06 × 0.25 = 1.5 points (M3). B looks better because it learned the annotators' mistakes; on true labels it may be worse.</p>" },
  { id: "seqv", type: "single", diff: 3,
    stem: "<p>Workers are 90% accurate, 10% of candidates are positives, and you accept an image once the probability that it is a positive reaches 99%. With independent workers, when do you accept?</p>",
    options: [
      ["After any 3 yes votes", "No. Only the difference between yes and no votes matters, and 3 is not enough: odds (1/9) × 9³ = 81 &lt; 99."],
      ["When yes votes exceed no votes by 4", "Correct. Each net yes multiplies the odds by 9: (1/9) × 9⁴ = 729 ≥ 99, while 9³/9 = 81 falls short."],
      ["After a majority of 9 votes says yes", "No. A sequential rule stops as soon as the evidence is enough; 9 fixed votes give only 99.2% precision here."],
      ["When yes votes exceed no votes by 2", "No. (1/9) × 9² = 9 means 90% confidence, not 99%."]
    ], correct: [1],
    explain: "<p>log odds = log(π/(1−π)) + (y − n) log(p/(1−p)). Need (log 99 + log 9)/log 9 = 3.09, so 4 net yes votes. Rejection needs 2 net no votes.</p>" },
  { id: "paired", type: "single", diff: 3,
    stem: "<p>Models A and B have the same accuracies on the same test set in two scenarios. In scenario 1 they disagree on 4% of the images; in scenario 2, on 20%. Which is true?</p>",
    options: [
      ["The difference is equally significant in both, because the accuracies are the same", "No. The paired variance depends on the disagreement rate, not only on the accuracies."],
      ["Scenario 1 gives a narrower paired interval and a larger McNemar χ², because fewer disagreements mean less noise in the difference", "Correct. χ² = (b − c)²/(b + c): the same b − c over a smaller b + c is more significant."],
      ["Scenario 2 is more significant, because more disagreements are more evidence", "No. More disagreements with the same net difference are more noise, not more evidence."],
      ["Neither can be tested, because the images are shared", "No. Shared images are what makes the paired test possible."]
    ], correct: [1],
    explain: "<p>Var(d) = (b + c)/n − d². Models that make the same errors leave little noise in the difference, so a small gap can be significant. Independent errors are the worst case.</p>" }
];

/* ================= open-ended ================= */
const OES = [
  { id: "why2", code: "W", label: "Why / mechanism", diff: 2,
    prompt: "\"ImageNet was as important as AlexNet.\" Argue for that claim, then give one way in which it overstates the case.",
    model: `<p><b>For the claim.</b></p>
<ul>
<li><b>Capacity needs data.</b> AlexNet's ideas (convolutions, backpropagation, even ReLU and dropout) were known or close. A 60 M-parameter network could not be trained without memorizing on the datasets of the time (Caltech-101: about 9,000 images). With 1.2 M labelled images plus augmentation, it could.</li>
<li><b>A shared benchmark</b> with a hidden test set made the 2012 result unambiguous: 15.3% against 26.2% for the next team, on the same 100,000 images.</li>
<li><b>Transferable features.</b> ImageNet-trained features became the default start for detection, segmentation and medical imaging (DeCAF 2013, off-the-shelf features 2014), multiplying the impact across the field.</li>
<li><b>Culture.</b> It established that building and cleaning data at scale is research, and set the template for later datasets.</li>
</ul>
<p><b>Where it overstates.</b> Data alone was not enough. Without GPUs (five to six days on two of them) and an efficient CUDA implementation, training would have taken months; ILSVRC had already run for two years with feature-based methods on the same data. And ImageNet-specific choices (centred web photos, one label per image, WordNet classes, a skew to a few countries) shaped the field in ways that later had to be corrected: label errors and ReaL, ImageNetV2's drop, the person-subtree audit, and the move to weak and self-supervised pretraining.</p>`,
    must: ["Capacity against data argument", "Benchmark / shared evaluation argument", "A credible limitation (compute, algorithms, or the dataset's flaws)"],
    nice: ["Transfer learning / pretraining", "Concrete numbers (1.2 M images, 60 M parameters, 15.3 against 26.2)", "Compares with earlier datasets"],
    senior: ["Says GPUs and data were both necessary and why", "Connects to logarithmic returns and modern data scaling"],
    flags: ["Claims the architecture was entirely new in 2012", "No counterpoint at all"],
    follow: ["What would a 2025 version of ImageNet look like?", "Why did the classification challenge end in 2017?", "When does ImageNet pretraining not help?"] },
  { id: "sig2", code: "M", label: "Derivation", diff: 3,
    prompt: "Model A gets 80.4% and model B 80.1% top-1 accuracy on the 50,000-image ImageNet validation set. How confident can you be that A is better? Show the calculation, say what test you would use and what else you would check.",
    model: `<p><b>Naive intervals:</b> each accuracy has SE ≈ √(0.8·0.2/50,000) ≈ 0.18 points, so the 95% intervals of about ±0.35 points overlap heavily for a 0.3-point gap. But that treats the two evaluations as independent, and they are not: same images.</p>
<p><b>Paired test (McNemar).</b> Count \\(b\\) = images A gets right and B wrong, \\(c\\) = the reverse. The gap is \\((b-c)/n\\), so \\(b - c = 0.003 \\cdot 50{,}000 = 150\\). \\(\\chi^2 = (b-c)^2/(b+c)\\). If the models disagree on 4,000 images, \\(\\chi^2 = 22{,}500/4{,}000 = 5.6 > 3.84\\): significant at 5% (paired interval 0.30 ± 0.25 points). If they disagree on 10,000, \\(\\chi^2 = 2.25\\): not significant. Similar models disagree less, so the same gap is easier to confirm.</p>
<p><b>What else:</b></p>
<ul>
<li><b>Training variance:</b> retrain each with 3 to 5 seeds and compare the means against the seed spread; the paired test only covers test-sample noise for one pair of trained models.</li>
<li><b>Tuning on the validation set:</b> if hyperparameters were selected on the same set, the comparison is biased; use a held-out set or ImageNetV2.</li>
<li><b>Label errors:</b> at least 5.8% of validation labels are wrong; a 0.3-point gain could come from repeating annotators' mistakes. Check ReaL accuracy too.</li>
<li><b>Practical significance:</b> 0.3 points may not matter compared with latency, memory or robustness differences; report slices and robustness benchmarks.</li>
</ul>`,
    must: ["Computes SE ≈ 0.18 points / interval ≈ ±0.35", "Explains why a paired test is needed", "Applies McNemar correctly with b − c = 150"],
    nice: ["Shows how the conclusion depends on b + c", "Seed variance"],
    senior: ["Validation-set reuse / need for a held-out test", "Label errors and ReaL", "Practical against statistical significance"],
    flags: ["Declares A better without any uncertainty estimate", "Uses overlapping unpaired intervals as the final answer"],
    follow: ["How many seeds would you run, and how would you report them?", "How does this change for a 2,000-image medical test set?", "How would you build a bootstrap interval for mAP?"] },
  { id: "pipeline2", code: "S", label: "System design", diff: 3,
    prompt: "A retailer wants 2 million labelled product images across 5,000 categories (hierarchical: department → category → product type) within three months. Design the labelling pipeline and estimate its cost.",
    model: `<p><b>Clarify:</b> label granularity (category only, or product identity), how fine the leaf classes are, existing metadata (titles, catalogue categories), budget, and the acceptable error (say ≤ 2% on the test set, ≤ 8% in training).</p>
<p><b>Sources and pre-labelling.</b> Start from catalogue images with existing categories: they are noisy labels, not unlabelled data. Train a first classifier, or use an image–text model with category names, to propose a category for each image. People then confirm or correct a proposal instead of choosing among 5,000 classes, and the base rate of correct candidates goes up.</p>
<p><b>Hierarchical tasks.</b> Ask simple questions: "Is this a shoe?", then "Which of these 8 shoe types?" Internal merchandisers handle fine-grained or disputed classes; crowd workers do coarse verification.</p>
<p><b>Quality control.</b> Guidelines with examples and near-misses per class; gold questions (about 5% of items) to score annotators; one vote by default, more votes for low-confidence or disputed items (dynamic consensus), expert adjudication; per-class agreement (Cohen's kappa) to find bad guidelines.</p>
<p><b>Cost estimate</b> (assumptions stated): 2 M images × 1.4 votes on average ≈ 2.8 M judgements; at 3 s each ≈ 2,300 hours; at $0.02 per judgement ≈ $56 K, plus experts for about 5% of items at a higher rate, plus QA. Recalibrate after a pilot of 10 K images that measures real speed and accuracy.</p>
<p><b>Active learning:</b> after each batch, retrain and route uncertain or rare-class images to labelling; stop labelling a class when its learning curve flattens (returns are roughly logarithmic).</p>
<p><b>Evaluation set:</b> a separate 20 to 50 K image test set labelled with 3 votes plus expert adjudication, split by product (not by photo) and deduplicated, documented in a datasheet.</p>`,
    must: ["Model-assisted pre-labelling / using existing metadata", "Quality control: guidelines, gold questions, more votes where needed", "A cost and time estimate with stated assumptions"],
    nice: ["Hierarchical questions", "Experts for hard classes", "Pilot before scaling"],
    senior: ["Active learning and learning-curve-based stopping", "Separate, cleaner test set split by product and deduplicated", "Per-class agreement and a datasheet"],
    flags: ["Labels all 2 M images from scratch with 5,000-way choices", "No QA plan", "No cost reasoning"],
    follow: ["How do you handle new products added every week?", "Two annotators systematically disagree on a class. What do you do?", "How would you find label errors already in the dataset?"] },
  { id: "audit2", code: "D", label: "Debug scenario", diff: 3,
    prompt: "Your model scores 95% on the team's internal benchmark, but users report frequent errors. How do you audit the benchmark itself?",
    model: `<p>The gap suggests the benchmark does not represent production. Audit it before touching the model.</p>
<ol>
<li><b>Leakage and duplicates:</b> find near-duplicates between training and test with perceptual hashes or embedding similarity; check the split unit (the same product, user, patient or video in both splits).</li>
<li><b>Distribution mismatch:</b> compare benchmark images with a random sample of production traffic: cameras, lighting, resolution, compression, class frequencies, backgrounds. A quick check is a classifier trained to tell benchmark from production images; if it succeeds easily, they differ.</li>
<li><b>Label quality:</b> sample model–label disagreements and inspect them; use confident learning to flag likely errors; measure agreement on a relabelled subset.</li>
<li><b>Metric choice:</b> overall accuracy can hide failures on rare but important classes; compute per-class and per-slice metrics (device, region, lighting) and the metric users experience (top-1 at the operating threshold, not top-5).</li>
<li><b>Staleness and tuning:</b> was the benchmark used for model selection for months? Then it is partly a training set.</li>
</ol>
<p><b>Fix:</b> build a fresh test set sampled from production with the same labelling protocol (the ImageNetV2 idea), keep it locked for final evaluation, add slice dashboards, and route user-reported errors into a regression set. Then re-evaluate: the "95%" may be 80% on real traffic, which resets priorities.</p>`,
    must: ["Checks train/test leakage and near-duplicates", "Compares benchmark and production distributions", "Checks label quality"],
    nice: ["Per-slice metrics", "Classifier test for distribution difference", "Benchmark reuse / overfitting"],
    senior: ["Builds a fresh production-sampled test set with locked access", "Turns user reports into a regression set"],
    flags: ["Immediately retrains a bigger model", "Trusts the benchmark and blames users"],
    follow: ["How big should the fresh test set be?", "Users report errors mostly at night. What does that tell you?", "How would you keep the benchmark from going stale?"] },
  { id: "paper", code: "P", label: "Paper discussion", diff: 2,
    prompt: "Summarize \"Do ImageNet Classifiers Generalize to ImageNet?\" (Recht et al., 2019): what did they do, what did they find, and what does it mean for how you evaluate your own models?",
    model: `<p><b>What they did.</b> They built a new test set, ImageNetV2, by following ImageNet's original collection procedure as closely as possible: new candidate images from a similar source, verified by crowd workers with the same kind of task, and sampled so that the workers' selection statistics matched those of the original validation set. Then they evaluated a broad range of published models on it.</p>
<p><b>What they found.</b> Accuracy dropped by 11 to 14 points on ImageNet (3 to 15 on CIFAR-10). But the ranking of models largely held, and gains on the original test set translated into larger gains on the new one. If the field had overfitted the test set by reusing it, the most tuned, newest models would have gained least, which is not what happened. Their reading is that models fail to generalize to slightly "harder" images than those in the original test set: a small, unintended distribution shift in how the images were collected.</p>
<p><b>What it means.</b> (1) A test set measures one sample from one collection process; even a careful repeat of the process is a distribution shift. (2) Rankings are more trustworthy than absolute numbers. (3) For your own models: keep a test set collected later, or from production, as well as the original split, and expect the absolute number to drop. (4) Do not over-read it either: it does not show that test-set reuse is harmless in every setting, and a team tuning on a small test set for months can still overfit it. Lesson 9.4 covers shift in depth.</p>`,
    must: ["Describes the replication of the collection procedure", "Quotes the drop (11 to 14 points) and the preserved ranking", "Interprets: shift in collection, not adaptive overfitting"],
    nice: ["Mentions that gains on the old set gave larger gains on the new one", "Draws a lesson for own evaluation (fresh or production test set)"],
    senior: ["Caveats: what it does not prove", "Connects to label errors / ReaL as a second reason absolute numbers mislead"],
    flags: ["Says it proved everyone overfitted ImageNet", "Cannot say what was measured"],
    follow: ["Why would a nominally identical procedure produce harder images?", "How would you build a V2 of your own test set?", "How does ReaL differ from ImageNetV2 in what it fixes?"] }
];

/* ================= boot ================= */
Course.lesson({
  id: "m02-l03",
  setup() {
    Consensus.init(); Label.init(); Ilsvrc.init(); TopK.init(); Mab.init();
    Course.onTheme(() => { Ilsvrc.render(); Mab.render(); });
  },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
