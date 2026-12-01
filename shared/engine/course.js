/* Shared course engine (course.js) · v4
 * Used by every course in this repo. Course-specific text and settings live in the course's catalog.js.
 *
 * Each course is one page (its index.html). It shows either the course map (home) or one lesson.
 * The address hash picks the view: "#m00-l05" opens lesson 0.5, "#home" or no hash shows the map.
 *
 * Files
 * -----
 *   shared/engine/theme.css        colour tokens, fonts, base typography
 *   shared/engine/course.css       shell, course map, lesson layout, shared components
 *   shared/engine/course.js        this engine (window.Course)
 *   courses/<c>/index.html         shell: top bar, #homeView, #lessonView (nav.toc + main#lesson)
 *   courses/<c>/assets/catalog.js  modules, lessons, which are published, home text (window.COURSE)
 *   courses/<c>/assets/<c>.css     the course's own widget styles (optional)
 *   courses/<c>/lessons/<id>.html  lesson body: a series of <section class="sec"> blocks, nothing else
 *   courses/<c>/lessons/<id>.js    lesson widgets and data; ends with Course.lesson({...})
 *   Large lessons can be split into parts (<id>.2.html, <id>.2.js, …); catalog entry { html: n, js: n }.
 *
 * Catalog settings (window.COURSE)
 * --------------------------------
 *   storeKey     REQUIRED, unique per course: prefix for progress saved in the browser.
 *                All courses share one site origin, so two courses with one key would mix progress.
 *   title, version (bump to refresh cached lessons), modules: [{ n, title, era, pri, hours, lessons: [titles] }]
 *   ready        { "<id>": { q: quiz count, min: minutes, html?: parts, js?: parts, store?: key, href?: page } }
 *                href: the lesson is still a separate page of its own (e.g. while a course moves onto this
 *                engine). The course map and lesson navigation link to that page instead of loading the lesson.
 *   home         { eyebrow, lede } text above the course map
 *   priorities   [{ id, label, note }] module priority badges and legend (module.pri = id); optional
 *   markComplete true: a "Mark lesson complete" button at the end of every lesson, a tick on the course map
 *                and a "Lessons completed" count. Optional; saved per lesson as "done" in the lesson's store.
 *
 * Saved per lesson (browser storage "<storeKey>-<store>:<name>")
 * --------------------------------------------------------------
 *   quiz       { questionId: { answer, correct } }        oe   open-ended answers and self-grading
 *   done       true when the reader marked the lesson complete (markComplete courses)
 *   quizBest   optional number: best full-quiz score carried over from a course's earlier engine.
 *              Shown on the course map until the reader answers a question in the current quiz.
 *
 * Lesson body (lessons/<id>.html)
 * -------------------------------
 *   <section class="sec" id="..." data-title="Contents label"> with one or more <div class="slide">.
 *   In slide mode every .slide is one slide.
 *   Derivations:  .deriv[data-steps] > ol.steps > li, plus buttons [data-next] and [data-allsteps]
 *   Cheat sheet:  #cards, #fcShuffle, #fcReset      Quiz: #qlist, #qsScore, #qsDone, #qsReset
 *   Open-ended:   #oelist
 *   Lab steps:    ol.lab-steps > li.lab-step (needs lab.css + lab.js in the course's index.html; see lab.js)
 *   Links to other lessons: href="#m00-l02".
 *   Math: TeX inside \( \) and \[ \]. In HTML write "<" as &lt; and "&" as &amp;.
 *
 * Lesson script (lessons/<id>.js)
 * -------------------------------
 *   (function () {
 *     const { $, css, svgEl, segInit } = Course.util;
 *     ...widgets...
 *     Course.lesson({ id: "m00-l05", setup() { ...start widgets... },
 *                     cards, questions, openEnded });
 *   })();
 *   Course.onTheme(fn) redraws theme-colored SVG when light/dark changes.
 *   Course.onCleanup(fn) runs when the reader leaves the lesson (stop timers here).
 *
 * Data formats
 * ------------
 *   cards:      [[frontHTML, backHTML], ...]
 *   questions:  { id, type: "single"|"multi"|"code"|"numeric"|"order", diff: 1..3, stem, explain }
 *                 single/multi/code: options: [[html, explanation], ...], correct: [indexes]
 *                 numeric: answer, tol, unit, mistakes: { value: explanation }
 *                 order:   items: [html, ...] in the correct order, start: [initial order]
 *   openEnded:  { id, code, label, diff, prompt, model, must[], nice[], senior[], flags[], follow[] }
 */
(function () {
"use strict";

/* ---------- math renderer (MathJax 3, SVG output) ---------- */
if (!window.MathJax) {
  window.MathJax = {
    tex: { inlineMath: [["\\(", "\\)"]], displayMath: [["\\[", "\\]"]] },
    svg: { fontCache: "global" },
    options: { skipHtmlTags: ["script", "noscript", "style", "textarea", "pre", "code"] },
    startup: { ready() { MathJax.startup.defaultReady(); MathJax.startup.promise.then(() => fitMath(document)); } }
  };
  const mj = document.createElement("script");
  mj.src = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js";
  mj.async = true;
  document.head.appendChild(mj);
}
function typeset(nodes) {
  const MJ = window.MathJax;
  if (!MJ || !MJ.startup || !MJ.startup.promise || !MJ.typesetPromise) return; // startup pass will typeset the page
  MJ.startup.promise = MJ.startup.promise.then(() => MJ.typesetPromise(nodes)).then(() => nodes.forEach(fitMath)).catch(() => {});
}
// An inline formula wider than its paragraph gets its own scrollable line instead of widening the page.
function fitMath(root) {
  (root || document).querySelectorAll('mjx-container:not([display="true"])').forEach(m => {
    const p = m.parentElement;
    if (!p || !p.clientWidth) return; // hidden; checked again when revealed
    m.classList.remove("mjx-wide");
    if (m.getBoundingClientRect().width > p.clientWidth - 2) m.classList.add("mjx-wide");
  });
}
let fitTimer = 0;
window.addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => fitMath(document.getElementById("lesson")), 200); });

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const fmt = (n) => Number(n).toLocaleString("en-US");
function compact(n) {
  const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(2) + " T";
  if (a >= 1e9) return (n / 1e9).toFixed(2) + " G";
  if (a >= 1e6) return (n / 1e6).toFixed(2) + " M";
  if (a >= 1e3) return (n / 1e3).toFixed(1) + " K";
  return String(n);
}
function sci(n) {
  if (n < 1e6) return fmt(n);
  const e = Math.floor(Math.log10(n)); const m = n / Math.pow(10, e);
  return m.toFixed(1) + " × 10^" + e;
}
const SVGNS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVGNS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(el);
  return el;
}
function segInit(id, initial, onChange) {
  const seg = document.getElementById(id);
  const btns = $$("button", seg);
  const set = (v) => { btns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.v === String(v)))); };
  btns.forEach(b => b.addEventListener("click", () => { set(b.dataset.v); onChange(Number(b.dataset.v)); }));
  set(initial);
  return set;
}
const escapeHTML = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const stars = (n) => `<span class="qdiff" title="${["", "Junior", "Mid", "Senior"][n]} level">${"★".repeat(n)}<span class="off">${"★".repeat(3 - n)}</span></span>`;
const pad2 = (n) => String(n).padStart(2, "0");

/* ---------- browser storage (best effort) ---------- */
function makeStore(key) {
  const prefix = ((window.COURSE && window.COURSE.storeKey) || "course") + "-" + key + ":";
  return {
    get(k, d) { try { const v = localStorage.getItem(prefix + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(prefix + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
}
const appStore = makeStore("app");

/* ---------- catalog ---------- */
const COURSE = window.COURSE || { modules: [], ready: {}, version: "0" };
const LESSONS = [];
COURSE.modules.forEach(m => m.lessons.forEach((title, i) => {
  const id = `m${pad2(m.n)}-l${pad2(i + 1)}`;
  const meta = COURSE.ready[id];
  LESSONS.push({ id, title, num: `${m.n}.${i + 1}`, module: m, ready: !!meta, q: meta ? meta.q : 0, min: meta ? meta.min : 0, store: meta && meta.store ? meta.store : id, htmlParts: (meta && meta.html) || 1, jsParts: (meta && meta.js) || 1, page: (meta && meta.href) || "" });
}));
const byId = Object.fromEntries(LESSONS.map(l => [l.id, l]));
const readyList = LESSONS.filter(l => l.ready);
const lessonHref = (l) => l.page || "#" + l.id;
function lessonProgress(l) {
  const st = makeStore(l.store);
  const vals = Object.values(st.get("quiz", {}));
  if (!vals.length) { // no answers in the current quiz: fall back to a score carried over from an earlier engine
    const best = Number(st.get("quizBest", 0)) || 0;
    if (best > 0 && l.q) return { answered: l.q, correct: Math.min(best, l.q), total: l.q };
  }
  return { answered: vals.length, correct: vals.filter(v => v && v.correct).length, total: l.q };
}
const isDone = (l) => !!makeStore(l.store).get("done", false);

/* ---------- per-lesson hooks ---------- */
let themeHooks = [], cleanups = [];
function onTheme(fn) { themeHooks.push(fn); }
function onCleanup(fn) { cleanups.push(fn); }
function runThemeHooks() { themeHooks.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }
const darkMQ = window.matchMedia("(prefers-color-scheme: dark)");
if (darkMQ.addEventListener) darkMQ.addEventListener("change", runThemeHooks);
new MutationObserver(runThemeHooks).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

/* ---------- step-by-step derivations ---------- */
function initSteps(root) {
  $$("[data-steps]", root).forEach(box => {
    const items = $$(".steps > li", box);
    const nx = $("[data-next]", box), al = $("[data-allsteps]", box);
    let shown = 1;
    const sync = () => {
      items.forEach((li, i) => { li.hidden = i >= shown; });
      nx.disabled = al.disabled = shown >= items.length;
      nx.textContent = shown >= items.length ? "All steps shown" : `Show step ${shown + 1} of ${items.length}`;
      fitMath(box);
    };
    nx.addEventListener("click", () => { shown = Math.min(items.length, shown + 1); sync(); });
    al.addEventListener("click", () => { shown = items.length; sync(); });
    sync();
  });
}

/* ---------- flashcards ---------- */
function initCards(cards) {
  const box = $("#cards"); if (!box || !cards) return;
  let order = cards.map((_, i) => i);
  const render = () => {
    box.innerHTML = "";
    order.forEach(i => {
      const [q, a] = cards[i];
      const b = document.createElement("button");
      b.type = "button"; b.className = "fc";
      b.setAttribute("aria-label", "Flashcard: " + q.replace(/<[^>]+>/g, ""));
      b.innerHTML = `<div class="fc-in"><div class="fc-face"><span class="q">${q}</span><span class="hint">Click to flip</span></div><div class="fc-face fc-back"><span class="a">${a}</span><span class="hint">${q}</span></div></div>`;
      b.addEventListener("click", () => b.classList.toggle("flipped"));
      box.appendChild(b);
    });
    typeset([box]);
  };
  render();
  const sh = $("#fcShuffle"), rs = $("#fcReset");
  if (sh) sh.addEventListener("click", () => {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    render();
  });
  if (rs) rs.addEventListener("click", () => $$(".fc", box).forEach(c => c.classList.remove("flipped")));
}

/* ---------- multiple-choice quiz ---------- */
const TYPE = { single: "Single answer", multi: "Select all that apply", numeric: "Numeric", code: "Code reading", order: "Ordering" };
function initQuiz(QS, store) {
  const list = $("#qlist"); if (!list || !QS) return;
  let state = store.get("quiz", {});
  // drop answers to questions that no longer exist
  Object.keys(state).forEach(k => { if (!QS.some(q => q.id === k)) delete state[k]; });
  function save() { store.set("quiz", state); summary(); }
  function summary() {
    const total = QS.length, done = QS.filter(q => state[q.id]).length, right = QS.filter(q => state[q.id] && state[q.id].correct).length;
    const pct = done ? Math.round(right / total * 100) : 0;
    const set = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
    set("qsScore", `${pct}%`); set("qsDone", `${done}/${total}`); set("chipText", `Quiz ${right}/${total}`);
    const bar = $("#chipBar"); if (bar) bar.style.width = (right / total * 100) + "%";
  }
  function build(q, idx) {
    const slide = document.createElement("div"); slide.className = "slide";
    const card = document.createElement("article"); card.className = "qcard"; card.id = "q-" + q.id;
    card.innerHTML = `<header class="qhead"><span class="qnum">Q${idx + 1}</span><span class="qtype">${TYPE[q.type]}</span>${stars(q.diff)}</header><div class="qstem">${q.stem}</div><div class="qbody"></div><div class="qactions"><button class="btn sm primary" type="button" data-check>Check</button><button class="btn sm" type="button" data-retry hidden>Try again</button></div><div class="feedback" hidden aria-live="polite"></div>`;
    slide.appendChild(card);
    const body = $(".qbody", card);
    const ui = { card, sel: new Set(), order: null, locked: false };
    if (q.type === "single" || q.type === "code" || q.type === "multi") {
      const multi = q.type === "multi";
      const wrap = document.createElement("div"); wrap.className = "opts" + (multi ? " multi" : "");
      wrap.setAttribute("role", multi ? "group" : "radiogroup");
      q.options.forEach((o, i) => {
        const b = document.createElement("button"); b.type = "button"; b.className = "opt";
        b.setAttribute("role", multi ? "checkbox" : "radio"); b.setAttribute("aria-checked", "false");
        b.innerHTML = `<span class="row"><span class="mark"></span><span>${o[0]}</span></span><span class="why" hidden>${o[1]}</span>`;
        b.addEventListener("click", () => {
          if (ui.locked) return;
          if (multi) { ui.sel.has(i) ? ui.sel.delete(i) : ui.sel.add(i); } else { ui.sel.clear(); ui.sel.add(i); }
          $$(".opt", wrap).forEach((x, j) => x.setAttribute("aria-checked", String(ui.sel.has(j))));
        });
        wrap.appendChild(b);
      });
      body.appendChild(wrap);
    } else if (q.type === "numeric") {
      body.innerHTML = `<div class="numrow"><input type="number" step="any" id="num-${q.id}" aria-label="Your answer"><span class="muted small">${q.unit}</span></div>`;
      $("input", body).addEventListener("keydown", e => { if (e.key === "Enter") check(q, ui); });
    } else if (q.type === "order") {
      ui.order = q.start.slice();
      const ol = document.createElement("ol"); ol.className = "order"; body.appendChild(ol);
      ui.renderOrder = () => {
        ol.innerHTML = "";
        ui.order.forEach((itemIdx, pos) => {
          const li = document.createElement("li");
          li.innerHTML = `<span class="ix">${pos + 1}</span><span>${q.items[itemIdx]}</span><span class="mv"><button class="btn sm" type="button" aria-label="Move up" ${pos === 0 ? "disabled" : ""}>↑</button><button class="btn sm" type="button" aria-label="Move down" ${pos === ui.order.length - 1 ? "disabled" : ""}>↓</button></span>`;
          const [up, dn] = $$("button", li);
          up.addEventListener("click", () => { if (ui.locked) return; [ui.order[pos - 1], ui.order[pos]] = [ui.order[pos], ui.order[pos - 1]]; ui.renderOrder(); });
          dn.addEventListener("click", () => { if (ui.locked) return; [ui.order[pos + 1], ui.order[pos]] = [ui.order[pos], ui.order[pos + 1]]; ui.renderOrder(); });
          if (ui.locked) { li.className = itemIdx === pos ? "ok" : "no"; $$("button", li).forEach(x => { x.disabled = true; }); }
          ol.appendChild(li);
        });
      };
      ui.renderOrder();
    }
    $("[data-check]", card).addEventListener("click", () => check(q, ui));
    $("[data-retry]", card).addEventListener("click", () => retry(q, ui));
    const saved = state[q.id];
    if (saved) {
      if (q.type === "numeric") $("input", card).value = saved.answer;
      else if (q.type === "order") ui.order = saved.answer.slice();
      else saved.answer.forEach(i => ui.sel.add(i));
      if (ui.sel.size) $$(".opt", card).forEach((x, j) => x.setAttribute("aria-checked", String(ui.sel.has(j))));
      check(q, ui, true);
    }
    return slide;
  }
  function check(q, ui, restoring) {
    const card = ui.card, fb = $(".feedback", card);
    let correct = false, answer, extra = "";
    if (q.type === "numeric") {
      const raw = $("input", card).value.trim();
      if (raw === "") { fb.hidden = false; fb.className = "feedback no"; fb.innerHTML = "Enter a number first."; return; }
      answer = parseFloat(raw);
      correct = Math.abs(answer - q.answer) <= q.tol;
      if (!correct) {
        const hit = Object.keys(q.mistakes || {}).find(m => Math.abs(parseFloat(m) - answer) <= Math.max(q.tol, 1e-9));
        extra = hit ? `<p>${q.mistakes[hit]}</p>` : `<p>The answer is ${fmt(q.answer)}.</p>`;
      }
      $("input", card).disabled = true;
    } else if (q.type === "order") {
      answer = ui.order.slice();
      correct = answer.every((v, i) => v === i);
      ui.locked = true; ui.renderOrder();
      $(".order", card).classList.add("locked");
      if (!correct) extra = `<p>Correct order: ${q.items.map((t, i) => (i + 1) + ". " + t).join(" · ")}</p>`;
    } else {
      if (!ui.sel.size) { fb.hidden = false; fb.className = "feedback no"; fb.innerHTML = "Choose an answer first."; return; }
      answer = Array.from(ui.sel).sort();
      const want = q.correct.slice().sort();
      correct = answer.length === want.length && answer.every((v, i) => v === want[i]);
      $$(".opt", card).forEach((b, i) => {
        b.disabled = true;
        const isRight = q.correct.includes(i), picked = ui.sel.has(i);
        b.classList.toggle("right", isRight);
        b.classList.toggle("wrong", picked && !isRight);
        $(".why", b).hidden = false;
      });
    }
    ui.locked = true;
    card.classList.toggle("is-right", correct); card.classList.toggle("is-wrong", !correct);
    fb.hidden = false; fb.className = "feedback " + (correct ? "ok" : "no");
    fb.innerHTML = `<span class="verdict">${correct ? "Correct." : "Not quite."}</span>${extra}<p>${q.explain}</p>`;
    $("[data-check]", card).hidden = true; $("[data-retry]", card).hidden = false;
    typeset([fb]);
    if (!restoring) { state[q.id] = { answer, correct }; save(); }
  }
  function retry(q, ui) {
    const card = ui.card;
    ui.locked = false; ui.sel.clear();
    card.classList.remove("is-right", "is-wrong");
    $(".feedback", card).hidden = true;
    $("[data-check]", card).hidden = false; $("[data-retry]", card).hidden = true;
    if (q.type === "numeric") { const i = $("input", card); i.disabled = false; i.value = ""; }
    else if (q.type === "order") { ui.order = q.start.slice(); $(".order", card).classList.remove("locked"); ui.renderOrder(); }
    else $$(".opt", card).forEach(b => { b.disabled = false; b.classList.remove("right", "wrong"); b.setAttribute("aria-checked", "false"); $(".why", b).hidden = true; });
    delete state[q.id]; save();
  }
  function buildAll() { list.innerHTML = ""; QS.forEach((q, i) => list.appendChild(build(q, i))); typeset([list]); }
  buildAll();
  const rs = $("#qsReset");
  if (rs) rs.addEventListener("click", () => { state = {}; save(); buildAll(); Slides.reindex(); });
  summary();
}

/* ---------- open-ended practice ---------- */
function initOpenEnded(OES, store) {
  const list = $("#oelist"); if (!list || !OES) return;
  const state = store.get("oe", {});
  const save = () => store.set("oe", state);
  function build(q, idx) {
    const slide = document.createElement("div"); slide.className = "slide";
    const s = state[q.id] || {};
    const groups = [["Must have", "must", 2], ["Nice to have", "nice", 1], ["Senior signals", "senior", 1]];
    const maxPts = groups.reduce((a, [, key, w]) => a + (q[key] || []).length * w, 0);
    const rubric = groups.map(([title, key, w]) => `<fieldset><legend>${title} · ${w} pt each</legend>${(q[key] || []).map((t, i) => {
      const cid = `oe-${q.id}-${key}-${i}`; const on = s.checks && s.checks[cid];
      return `<label for="${cid}"><input type="checkbox" id="${cid}" data-w="${w}"${on ? " checked" : ""}><span>${t}</span></label>`;
    }).join("")}</fieldset>`).join("");
    slide.innerHTML = `<article class="oe" id="oe-${q.id}">
      <header class="qhead"><span class="qnum">P${idx + 1}</span><span class="qtype">${q.code} · ${q.label}</span>${stars(q.diff)}</header>
      <div class="qstem"><p>${q.prompt}</p></div>
      <label class="eyebrow" for="oe-ta-${q.id}">Your answer (saved in this browser)</label>
      <textarea id="oe-ta-${q.id}" placeholder="Write the answer you would give in an interview…">${escapeHTML(s.text || "")}</textarea>
      <div class="qactions"><button class="btn sm primary" type="button" data-reveal>${s.revealed ? "Hide model answer" : "Reveal model answer"}</button><span class="selfscore muted" data-score></span></div>
      <div class="model" ${s.revealed ? "" : "hidden"}>
        <div><span class="eyebrow">Model answer</span><div class="model-answer">${q.model}</div></div>
        <div class="rubric"><span class="eyebrow">Grade yourself: tick what your answer covered</span>${rubric}</div>
        <div><span class="eyebrow">Red flags for an interviewer</span><ul class="plain flags">${q.flags.map(f => `<li><span>${f}</span></li>`).join("")}</ul></div>
        <div class="followups"><span class="eyebrow">Likely follow-up questions</span><ul class="plain">${q.follow.map(f => `<li>${f}</li>`).join("")}</ul></div>
      </div></article>`;
    const art = $("article", slide);
    const ta = $("textarea", art), model = $(".model", art), btn = $("[data-reveal]", art), sc = $("[data-score]", art);
    const score = () => {
      const pts = $$('input[type="checkbox"]', art).reduce((a, c) => a + (c.checked ? +c.dataset.w : 0), 0);
      sc.textContent = model.hidden ? "" : `Self-score: ${pts}/${maxPts}`;
    };
    ta.addEventListener("input", () => { state[q.id] = Object.assign(state[q.id] || {}, { text: ta.value }); save(); });
    btn.addEventListener("click", () => {
      model.hidden = !model.hidden;
      btn.textContent = model.hidden ? "Reveal model answer" : "Hide model answer";
      state[q.id] = Object.assign(state[q.id] || {}, { revealed: !model.hidden }); save(); score();
      if (!model.hidden) typeset([model]);
    });
    $$('input[type="checkbox"]', art).forEach(c => c.addEventListener("change", () => {
      const st = state[q.id] = state[q.id] || {}; st.checks = st.checks || {}; st.checks[c.id] = c.checked; save(); score();
    }));
    score();
    return slide;
  }
  OES.forEach((q, i) => list.appendChild(build(q, i)));
  typeset([list]);
}

/* ---------- contents rail ---------- */
let tocObserver = null;
function initTOC() {
  const ol = $("#tocList"); if (!ol) return;
  const secs = $$("#lesson > .sec");
  ol.innerHTML = secs.map(s => `<li><a href="#${s.id}" data-id="${s.id}">${s.dataset.title}</a></li>`).join("");
  $$("a", ol).forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    const t = document.getElementById(a.dataset.id); if (t) t.scrollIntoView({ block: "start" });
    const det = $("#tocDetails"); if (det && !window.matchMedia("(min-width: 1120px)").matches) det.open = false;
  }));
  const det = $("#tocDetails");
  if (det && window.matchMedia("(min-width: 1120px)").matches) det.open = true;
  if ("IntersectionObserver" in window) {
    const links = $$("a", ol);
    tocObserver = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) links.forEach(a => a.classList.toggle("active", a.dataset.id === en.target.id)); });
    }, { rootMargin: "-30% 0px -60% 0px" });
    secs.forEach(s => tocObserver.observe(s));
  }
}

/* ---------- slide mode ---------- */
const Slides = (function () {
  let slides = [], cur = 0, on = false, bar = null;
  function ensureBar() {
    if (bar) return;
    bar = document.createElement("div");
    bar.className = "slidebar"; bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", "Slide navigation");
    bar.innerHTML = `<button class="btn sm" type="button" id="sbPrev">← Prev</button><span class="count" id="sbCount">1 / 1</span><span class="prog"><i id="sbProg"></i></span><button class="btn sm primary" type="button" id="sbNext">Next →</button><button class="btn sm" type="button" id="sbExit">Exit slides</button>`;
    document.body.appendChild(bar);
    $("#sbExit").addEventListener("click", () => exit(true));
    $("#sbPrev").addEventListener("click", () => show(cur - 1));
    $("#sbNext").addEventListener("click", () => show(cur + 1));
  }
  function reindex() {
    slides = $$("#lesson .slide");
    slides.forEach(s => { const sec = s.closest(".sec"); s.dataset.sec = sec ? sec.dataset.title : ""; });
    if (on) show(Math.min(cur, slides.length - 1));
  }
  function show(i) {
    if (!slides.length) return;
    cur = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, j) => s.classList.toggle("current", j === cur));
    $("#sbCount").textContent = `${cur + 1} / ${slides.length}`;
    $("#sbProg").style.width = ((cur + 1) / slides.length * 100) + "%";
    $("#sbPrev").disabled = cur === 0; $("#sbNext").disabled = cur === slides.length - 1;
    window.scrollTo(0, 0);
    slides[cur].dispatchEvent(new CustomEvent("course:slideshown", { bubbles: true }));
  }
  function enter() {
    ensureBar(); reindex();
    const mid = window.innerHeight * 0.35;
    let best = 0;
    slides.forEach((s, j) => { if (s.getBoundingClientRect().top <= mid) best = j; });
    on = true; document.documentElement.classList.add("slide-mode");
    const t = $("#slideToggle"); t.setAttribute("aria-pressed", "true"); t.textContent = "Reading view";
    show(best);
  }
  function exit(scrollBack) {
    if (!on) return;
    on = false; document.documentElement.classList.remove("slide-mode");
    slides.forEach(s => s.classList.remove("current"));
    const t = $("#slideToggle"); t.setAttribute("aria-pressed", "false"); t.textContent = "Slides";
    const target = slides[cur]; if (scrollBack && target) target.scrollIntoView({ block: "start" });
  }
  function init() {
    const t = $("#slideToggle"); if (!t) return;
    t.addEventListener("click", () => on ? exit(true) : enter());
    document.addEventListener("keydown", e => {
      if (!on) return;
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); show(cur + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); show(cur - 1); }
      else if (e.key === "Escape") exit(true);
    });
  }
  return { init, reindex, exit };
})();

/* ---------- home: course map ---------- */
const PRI = {}; (COURSE.priorities || []).forEach(p => { PRI[p.id] = [p.label, p.id]; });
const MARK = !!COURSE.markComplete;
function renderHome() {
  const HOME = COURSE.home || {};
  const legend = (COURSE.priorities || []).length
    ? `<div class="legend">${COURSE.priorities.map(p => `<span class="pill pri-${p.id}">${p.label}</span><span class="muted small">${p.note || ""}</span>`).join("")}</div>`
    : "";
  const home = $("#homeView"); if (!home) return;
  const totalLessons = LESSONS.length;
  const totalHours = COURSE.modules.reduce((a, m) => a + m.hours, 0);
  let qTotal = 0, qAnswered = 0, qCorrect = 0;
  const prog = {};
  readyList.forEach(l => { const p = lessonProgress(l); prog[l.id] = p; qTotal += p.total; qAnswered += p.answered; qCorrect += p.correct; });
  const last = byId[appStore.get("last", "")];
  const done = {}; readyList.forEach(l => { done[l.id] = MARK && isDone(l); });
  const firstOpen = readyList.find(l => !done[l.id] && prog[l.id].answered < l.q) || readyList.find(l => !done[l.id]) || readyList[0];
  const target = last && last.ready ? last : firstOpen;
  const cta = target
    ? `<a class="btn primary" href="${lessonHref(target)}">${last && last.ready ? "Continue" : "Start"}: ${target.num} ${target.title}</a>`
    : "";
  const doneStat = MARK ? `<div><span class="v">${readyList.filter(l => done[l.id]).length}<small>/${readyList.length}</small></span><span class="k">Lessons completed</span></div>` : "";
  const mods = COURSE.modules.map(m => {
    const ls = LESSONS.filter(l => l.module === m);
    const readyN = ls.filter(l => l.ready).length;
    const rows = ls.map(l => {
      if (!l.ready) return `<li class="lrow planned"><span class="lnum">${l.num}</span><span class="lt">${l.title}</span><span class="lmeta">Planned</span></li>`;
      const p = prog[l.id];
      const pct = p.total ? Math.round(p.correct / p.total * 100) : 0;
      const tick = done[l.id] ? ` <span class="ldone" title="Completed" aria-label="completed">✓</span>` : "";
      return `<li class="lrow ready${done[l.id] ? " is-done" : ""}"><a href="${lessonHref(l)}"><span class="lnum">${l.num}</span><span class="lt">${l.title}${tick}</span><span class="lmeta">${l.min} min</span><span class="lprog" title="${p.correct} of ${p.total} quiz questions correct"><i style="width:${pct}%"></i></span><span class="lscore">${p.correct}/${p.total}</span></a></li>`;
    }).join("");
    const [pl, pc] = PRI[m.pri] || ["", ""];
    return `<details class="mod"${readyN ? " open" : ""}>
      <summary><span class="modnum">${pad2(m.n)}</span><span class="modt"><b>${m.title}</b><span class="muted small">${m.era ? m.era + " · " : ""}${m.hours} h · ${ls.length} lessons</span></span><span class="pill pri-${pc}">${pl}</span><span class="modready">${readyN ? `${readyN}/${ls.length} ready` : "Planned"}</span></summary>
      <ol class="lessons">${rows}</ol></details>`;
  }).join("");
  home.innerHTML = `
    <section class="home-hero">
      ${HOME.eyebrow ? `<div class="eyebrow">${HOME.eyebrow}</div>` : ""}
      <h1>${COURSE.title}</h1>
      ${HOME.lede ? `<p class="lede">${HOME.lede}</p>` : ""}
      <div class="home-stats">
        <div><span class="v">${readyList.length}<small>/${totalLessons}</small></span><span class="k">Lessons published</span></div>
        <div><span class="v">${totalHours} h</span><span class="k">Full course</span></div>
        <div><span class="v">${qAnswered}<small>/${qTotal}</small></span><span class="k">Quiz questions answered</span></div>
        <div><span class="v">${qAnswered ? Math.round(qCorrect / qAnswered * 100) + "%" : "–"}</span><span class="k">Answered correctly</span></div>
        ${doneStat}
      </div>
      <div class="home-cta">${cta}</div>
    </section>
    <section class="modmap" aria-labelledby="mapTitle">
      <div class="map-head"><h2 id="mapTitle">Course map</h2>
        ${legend}
      </div>
      <div class="mods">${mods}</div>
      <p class="muted small">Progress and answers are saved in this browser only.</p>
    </section>`;
}

/* ---------- lesson loading ---------- */
let currentId = null, loadToken = 0, lessonScript = null;
function unmountLesson() {
  Slides.exit(false);
  cleanups.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
  cleanups = []; themeHooks = [];
  if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
  if (lessonScript) { lessonScript.remove(); lessonScript = null; }
  const main = $("#lesson"); if (main) main.innerHTML = "";
  currentId = null;
}
function setCrumbs(l) {
  const c = $("#crumbs");
  c.innerHTML = l ? `<span>Module ${l.module.n} · Lesson ${l.num} · ${l.title}</span>` : `<span>Course map</span>`;
  $("#scoreChip").hidden = !l; $("#slideToggle").hidden = !l;
}
function lessonNavHTML(l) {
  const i = readyList.indexOf(l);
  const prev = readyList[i - 1], next = readyList[i + 1];
  const nextPlanned = !next ? LESSONS[LESSONS.indexOf(l) + 1] : null;
  const card = (x, label) => `<a class="ln" href="${lessonHref(x)}"><span class="eyebrow">${label}</span><b>${x.num} ${x.title}</b></a>`;
  const complete = MARK ? `<div class="lesson-done"><p class="muted small">Finished the lesson? Marking it complete puts a tick on the course map. Saved in this browser only.</p><button class="btn primary" type="button" id="lessonDone" aria-pressed="false">Mark lesson complete</button></div>` : "";
  const nav = `<nav class="lesson-nav" aria-label="Lesson navigation">
    ${prev ? card(prev, "← Previous lesson") : `<a class="ln" href="#home"><span class="eyebrow">← Course map</span><b>All modules</b></a>`}
    ${next ? card(next, "Next lesson →") : nextPlanned ? `<div class="ln off"><span class="eyebrow">Next lesson · planned</span><b>${nextPlanned.num} ${nextPlanned.title}</b></div>` : ""}
  </nav>`;
  return MARK ? `<div class="lesson-end">${complete}${nav}</div>` : nav;
}
async function openLesson(id) {
  const l = byId[id];
  if (!l || !l.ready) { go("home"); return; }
  if (l.page) { location.replace(l.page); return; } // the lesson is still a page of its own
  if (currentId === id) return;
  unmountLesson();
  const token = ++loadToken;
  $("#homeView").hidden = true; $("#lessonView").hidden = false;
  setCrumbs(l);
  const main = $("#lesson");
  main.innerHTML = `<p class="muted">Loading lesson ${l.num}…</p>`;
  window.scrollTo(0, 0);
  let html;
  try {
    html = (await Promise.all(partNames(id, "html", l.htmlParts).map(fetchText))).join("\n");
  } catch (e) {
    if (token !== loadToken) return;
    main.innerHTML = `<div class="loaderr"><h2>Lesson ${l.num} did not load</h2><p>Check your connection, then reload the page. Your saved answers are not affected.</p><p><a href="#home">Back to the course map</a></p></div>`;
    return;
  }
  if (token !== loadToken) return;
  currentId = id;
  appStore.set("last", id);
  main.innerHTML = html + lessonNavHTML(l);
  window.scrollTo(0, 0);
  const addScript = (src, retry) => {
    lessonScript = document.createElement("script");
    lessonScript.src = src;
    lessonScript.onerror = () => {
      if (token !== loadToken) return;
      if (retry) { lessonScript.remove(); addScript(`lessons/${id}.js`, false); return; }
      main.insertAdjacentHTML("afterbegin", `<p class="warn">The interactive parts of this lesson did not load. Reload the page to try again.</p>`);
    };
    document.body.appendChild(lessonScript);
  };
  if (l.jsParts > 1) { // a large lesson script split into several files: join the text and run it as one script
    Promise.all(partNames(id, "js", l.jsParts).map(fetchText)).then(parts => {
      if (token !== loadToken) return;
      lessonScript = document.createElement("script");
      lessonScript.textContent = parts.join("\n") + `\n//# sourceURL=lessons/${id}.js`;
      document.body.appendChild(lessonScript);
    }).catch(() => {
      if (token !== loadToken) return;
      main.insertAdjacentHTML("afterbegin", `<p class="warn">The interactive parts of this lesson did not load. Reload the page to try again.</p>`);
    });
  } else addScript(`lessons/${id}.js?v=${COURSE.version}`, true);
}
/* Large lessons may be split into parts (catalog: html: n, js: n): lessons/<id>.html, <id>.2.html, <id>.3.html, …
   The parts are plain text pieces of one file, cut at line boundaries (tool: split_lesson.py), joined in order. */
function partNames(id, ext, n) { return Array.from({ length: n }, (_, i) => `lessons/${id}${i ? "." + (i + 1) : ""}.${ext}`); }
async function fetchText(path) {
  let r = await fetch(`${path}?v=${COURSE.version}`).catch(() => null);
  if (!r || !r.ok) r = await fetch(path); // hosts that reject query strings
  if (!r.ok) throw new Error(r.status);
  return r.text();
}
// Links to lessons that are not published yet stay visible but are not clickable.
function markPlannedLinks(root) {
  $$('a[href^="#m"]', root).forEach(a => {
    const t = byId[a.getAttribute("href").slice(1)];
    if (t && !t.ready) {
      a.classList.add("planned"); a.setAttribute("aria-disabled", "true"); a.title = "Planned lesson";
      a.addEventListener("click", e => e.preventDefault());
    }
  });
}
/* Deep explanations: <details class="why"> blocks. Re-fit math when one opens; add open/close-all buttons to the hero. */
function initWhy(main) {
  const all = $$("details.why", main);
  if (!all.length) return;
  main.addEventListener("toggle", e => { if (e.target.matches && e.target.matches("details.why") && e.target.open) fitMath(e.target); }, true);
  const hero = $(".hero", main);
  if (!hero || $(".why-all", hero)) return;
  const bar = document.createElement("div"); bar.className = "why-all";
  bar.innerHTML = `<span>${all.length} optional deep explanations in this lesson.</span><button class="btn sm" type="button" data-why="1">Open all</button><button class="btn sm" type="button" data-why="0">Close all</button>`;
  bar.addEventListener("click", e => { const b = e.target.closest("[data-why]"); if (b) all.forEach(d => { d.open = b.dataset.why === "1"; }); });
  hero.appendChild(bar);
}
function lesson(cfg) {
  if (cfg.id !== currentId) return; // a different lesson was opened while this script loaded
  const l = byId[cfg.id];
  const store = makeStore(l ? l.store : cfg.id);
  const main = $("#lesson");
  markPlannedLinks(main);
  try { if (cfg.setup) cfg.setup(); } catch (e) { console.error(e); }
  initSteps(main);
  initCards(cfg.cards);
  initQuiz(cfg.questions, store);
  initOpenEnded(cfg.openEnded, store);
  initTOC();
  initWhy(main);
  initDone(store);
  if (window.Lab) window.Lab.init(main, { store }); // shared lab steps (lab.js, loaded by the course's index.html)
  Slides.reindex();
  typeset([main]);
}
/* "Mark lesson complete" button at the end of the lesson (courses with markComplete: true). */
function initDone(store) {
  const b = $("#lessonDone"); if (!b) return;
  const sync = () => {
    const on = !!store.get("done", false);
    b.setAttribute("aria-pressed", String(on));
    b.textContent = on ? "Completed ✓ (click to undo)" : "Mark lesson complete";
    b.classList.toggle("primary", !on);
  };
  b.addEventListener("click", () => { store.set("done", !store.get("done", false)); sync(); });
  sync();
}
function showHome() {
  unmountLesson();
  setCrumbs(null);
  $("#lessonView").hidden = true; $("#homeView").hidden = false;
  renderHome();
  window.scrollTo(0, 0);
}

/* ---------- router ---------- */
function go(target) { if (location.hash !== "#" + target) location.hash = target; else route(); }
function route() {
  const h = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (!h || h === "home") { showHome(); return; }
  if (byId[h]) { openLesson(h); return; }
  const el = document.getElementById(h); // an in-lesson anchor
  if (el && currentId) el.scrollIntoView({ block: "start" });
  else if (!currentId) showHome();
}
function start() {
  Slides.init();
  window.addEventListener("hashchange", route);
  route();
}

window.Course = {
  version: "2",
  start, lesson, onTheme, onCleanup, typeset,
  catalog: { lessons: LESSONS, byId },
  util: { $, $$, css, fmt, compact, sci, svgEl, segInit, escapeHTML, makeStore }
};
})();
