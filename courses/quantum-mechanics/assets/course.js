/* =====================================================================
   course.js — shared widgets for "Quantum Mechanics for Linear Algebra
   Graduates". Plain ES2017, no dependencies. Load with <script defer>.
   Everything is driven by markup; initialisation runs on DOMContentLoaded.
   Hidden-by-default content is hidden by this script, so pages without JS
   still show everything.

   MARKUP API
   ----------
   Refresher box (CSS only, native <details>):
     <details class="refresher"><summary><span class="refresher-tag">Linear algebra refresher</span> Title</summary>
       <div class="refresher-body"> definition, example, <p class="why">…</p> </div></details>

   Step reveal:
     <div class="steps" data-steps data-steps-visible="1" data-steps-all>
       <div data-step data-label="Show step 2"> … </div> …
     </div>
     data-steps-visible = steps shown at start (default 0). data-steps-all adds
     a "Show all steps" button. data-label = text of the button that reveals
     that step (default "Show step N"). data-steps-reset = text of the reset
     button (default "Hide steps again"). Add class "steps-plain" for
     unnumbered hint/solution blocks.

   Quiz (instant feedback, score saved to localStorage):
     <div data-quiz="lesson-1">
       <ol class="quiz"><li class="quiz-q" data-answer="b">
         <p class="quiz-stem">…</p>
         <div class="quiz-options"><button type="button" data-option="a">…</button>…</div>
         <div class="quiz-feedback"><p data-why="a">…</p>…<p data-why="all">…</p></div>
       </li>…</ol>
       <p class="quiz-score" data-quiz-score></p>
       <button type="button" class="btn" data-quiz-reset>Clear answers and retry</button>
     </div>

   Flip cards:
     <button type="button" class="flipcard"><span class="flip-inner">
       <span class="flip-front">…</span><span class="flip-back">…</span></span></button>
     Optional <button data-flip-all="#container-id">Flip all cards</button>.

   Notation decoder (toggle hidden by default):
     <div class="formula" data-decoder [data-decoder-label="Show symbols"]>
       <div class="formula-math">\[ … \]</div>
       <dl class="decoder"><dt>\(\psi\)</dt><dd>…</dd>…</dl>
     </div>

   Progress:
     <button data-complete-lesson="lesson-1">Mark lesson complete</button>
     <span data-complete-status="lesson-1"></span>
     <span data-progress-for="lesson-1" data-done-text="Completed" data-todo-text="Not completed"></span>
     <span data-progress-count="lesson-1,lesson-2,…"></span> <span data-progress-bar="lesson-1,…"></span>

   Theme toggle:  <button type="button" data-theme-toggle></button>

   Contents list: <nav class="toc"><details><summary>Contents</summary><ol>…</ol></details></nav>
     Opened by script on screens >= 1100px (sticky rail), collapsed on phones.

   JS API (window.Course)
     Course.store.get(key, fallback) / .set(key, value) / .remove(key)
     Course.C  complex numbers {re, im}: of, polar, add, sub, mul, div, scale,
               conj, neg, abs, abs2, arg, fmt, fmtPolar
     Course.num(x, digits)       number -> string with a real minus sign
     Course.color(name)          value of CSS custom property --name
     Course.reducedMotion()      true if the user prefers reduced motion
     Course.fitCanvas(canvas, {height(w) | aspect, draw(state)})
               sizes a canvas to its CSS width and devicePixelRatio, redraws
               on resize and theme change; returns state {ctx, width, height, redraw()}.
               The first draw is deferred to a microtask, so code after the call
               can finish setting up before draw() runs.
     Course.rng(seed)            seeded PRNG returning floats in [0, 1)
     Course.onThemeChange(fn)    run fn after the theme changes
   ===================================================================== */
(function () {
  'use strict';
  var Course = window.Course = window.Course || {};
  var PREFIX = 'qmla:';

  /* ---------- Storage (convenience only; never required) ---------- */
  var memory = {};
  var storageOK = (function () {
    try {
      var k = PREFIX + '__test';
      window.localStorage.setItem(k, '1');
      window.localStorage.removeItem(k);
      return true;
    } catch (e) { return false; }
  })();
  Course.store = {
    available: storageOK,
    get: function (key, fallback) {
      try {
        var raw = storageOK ? window.localStorage.getItem(PREFIX + key) : memory[key];
        if (raw == null) return fallback;
        return JSON.parse(raw);
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      var raw = JSON.stringify(value);
      memory[key] = raw;
      try { if (storageOK) window.localStorage.setItem(PREFIX + key, raw); } catch (e) { /* ignore */ }
    },
    remove: function (key) {
      delete memory[key];
      try { if (storageOK) window.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };

  /* ---------- Small helpers ---------- */
  var MINUS = '−';
  Course.num = function (x, digits) {
    if (digits == null) digits = 3;
    if (!isFinite(x)) return String(x);
    var s = Math.abs(x).toFixed(digits);
    var isZero = Number(s) === 0;
    return (x < 0 && !isZero ? MINUS : '') + s;
  };
  Course.color = function (name) {
    return getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim() || '#888';
  };
  var rmQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  Course.reducedMotion = function () { return !!(rmQuery && rmQuery.matches); };
  Course.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- Complex numbers ---------- */
  var C = Course.C = {
    of: function (re, im) { return { re: re, im: im || 0 }; },
    polar: function (r, phi) { return { re: r * Math.cos(phi), im: r * Math.sin(phi) }; },
    add: function (a, b) { return { re: a.re + b.re, im: a.im + b.im }; },
    sub: function (a, b) { return { re: a.re - b.re, im: a.im - b.im }; },
    mul: function (a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; },
    div: function (a, b) {
      var d = b.re * b.re + b.im * b.im;
      return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
    },
    scale: function (a, k) { return { re: a.re * k, im: a.im * k }; },
    conj: function (a) { return { re: a.re, im: -a.im }; },
    neg: function (a) { return { re: -a.re, im: -a.im }; },
    abs: function (a) { return Math.hypot(a.re, a.im); },
    abs2: function (a) { return a.re * a.re + a.im * a.im; },
    arg: function (a) { return Math.atan2(a.im, a.re); },
    /* "0.300 + 0.520i" */
    fmt: function (a, digits) {
      if (digits == null) digits = 3;
      var im = Course.num(Math.abs(a.im), digits);
      var neg = a.im < 0 && Number(Math.abs(a.im).toFixed(digits)) !== 0;
      return Course.num(a.re, digits) + (neg ? ' ' + MINUS + ' ' : ' + ') + im + 'i';
    },
    /* "1.039 e^(i 30.0°)"; phase in degrees in (-180, 180] */
    fmtPolar: function (a, digits) {
      if (digits == null) digits = 3;
      var r = C.abs(a);
      var deg = r < 1e-12 ? 0 : C.arg(a) * 180 / Math.PI;
      if (deg <= -179.95) deg = 180;
      return Course.num(r, digits) + ' e^(i ' + Course.num(deg, 1) + '°)';
    }
  };

  /* ---------- Theme ---------- */
  var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var themeListeners = [];
  Course.onThemeChange = function (fn) { themeListeners.push(fn); };
  function effectiveTheme() {
    var t = document.documentElement.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t;
    return darkQuery && darkQuery.matches ? 'dark' : 'light';
  }
  function fireTheme() {
    themeListeners.forEach(function (fn) { try { fn(effectiveTheme()); } catch (e) { console.error(e); } });
    updateThemeButtons();
  }
  function updateThemeButtons() {
    var dark = effectiveTheme() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.textContent = dark ? 'Use light theme' : 'Use dark theme';
    });
  }
  function initTheme() {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        Course.store.set('theme', next);
        fireTheme();
      });
    });
    if (darkQuery) {
      var onChange = function () { if (!document.documentElement.getAttribute('data-theme')) fireTheme(); };
      if (darkQuery.addEventListener) darkQuery.addEventListener('change', onChange);
      else if (darkQuery.addListener) darkQuery.addListener(onChange);
    }
    updateThemeButtons();
  }

  /* ---------- Canvas sizing ---------- */
  Course.fitCanvas = function (canvas, opts) {
    opts = opts || {};
    var state = { canvas: canvas, ctx: canvas.getContext('2d'), width: 0, height: 0, dpr: 1 };
    function heightFor(w) {
      if (typeof opts.height === 'function') return opts.height(w);
      return Math.round(w * (opts.aspect || 0.5));
    }
    function resize(force, deferDraw) {
      var w = Math.round(canvas.getBoundingClientRect().width || (canvas.parentElement && canvas.parentElement.clientWidth) || 300);
      if (w < 10) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      if (!force && w === state.width && dpr === state.dpr) return;
      var h = Math.round(heightFor(w));
      state.width = w; state.height = h; state.dpr = dpr;
      canvas.style.height = h + 'px';
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (opts.onResize) opts.onResize(state);
      if (deferDraw) Promise.resolve().then(state.redraw);
      else state.redraw();
    }
    state.redraw = function () { if (opts.draw && state.width) opts.draw(state); };
    state.resize = function () { resize(true); };
    if (window.ResizeObserver) {
      new ResizeObserver(function () { resize(false); }).observe(canvas.parentElement || canvas);
    } else {
      window.addEventListener('resize', function () { resize(false); });
    }
    // watch devicePixelRatio changes (zoom, moving between screens)
    (function watchDpr() {
      if (!window.matchMedia) return;
      var mq = window.matchMedia('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)');
      var h = function () { resize(false); watchDpr(); };
      if (mq.addEventListener) mq.addEventListener('change', h, { once: true });
    })();
    Course.onThemeChange(function () { state.redraw(); });
    resize(true, true);   /* first draw runs after the caller's setup code */
    return state;
  };

  /* ---------- Step reveal ---------- */
  function initSteps(root) {
    var steps = Array.prototype.filter.call(root.querySelectorAll('[data-step]'), function (s) {
      return s.closest('[data-steps]') === root;
    });
    if (!steps.length) return;
    var initial = parseInt(root.getAttribute('data-steps-visible') || '0', 10) || 0;
    var shown = initial;
    var plain = root.classList.contains('steps-plain');
    steps.forEach(function (s, i) {
      if (!plain) s.setAttribute('data-step-num', String(i + 1));
      s.classList.add('step');
      s.setAttribute('tabindex', '-1');
    });
    var bar = document.createElement('div');
    bar.className = 'steps-controls';
    var next = mkBtn('btn btn-primary btn-small');
    var all = root.hasAttribute('data-steps-all') ? mkBtn('btn btn-small', 'Show all steps') : null;
    var reset = mkBtn('btn btn-small', root.getAttribute('data-steps-reset') || 'Hide steps again');
    bar.appendChild(next); if (all) bar.appendChild(all); bar.appendChild(reset);
    root.appendChild(bar);

    function render(newIndex) {
      steps.forEach(function (s, i) {
        s.hidden = i >= shown;
        s.classList.toggle('is-new', i === newIndex);
      });
      if (shown < steps.length) {
        next.hidden = false;
        next.textContent = steps[shown].getAttribute('data-label') || ('Show step ' + (shown + 1));
      } else next.hidden = true;
      if (all) all.hidden = shown >= steps.length || steps.length - shown < 2;
      reset.hidden = shown <= initial;
    }
    next.addEventListener('click', function () {
      if (shown >= steps.length) return;
      shown++;
      render(shown - 1);
      if (next.hidden) reset.focus();
    });
    if (all) all.addEventListener('click', function () { shown = steps.length; render(-1); reset.focus(); });
    reset.addEventListener('click', function () { shown = initial; render(-1); next.focus(); });
    render(-1);
  }
  function mkBtn(cls, text) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls;
    if (text) b.textContent = text;
    return b;
  }

  /* ---------- Quiz ---------- */
  function initQuiz(root) {
    var id = root.getAttribute('data-quiz') || 'quiz';
    var qs = Array.prototype.slice.call(root.querySelectorAll('.quiz-q'));
    var scoreEl = root.querySelector('[data-quiz-score]');
    var resetBtn = root.querySelector('[data-quiz-reset]');
    var results = {};

    qs.forEach(function (q, qi) {
      var answer = (q.getAttribute('data-answer') || '').toLowerCase();
      var buttons = Array.prototype.slice.call(q.querySelectorAll('[data-option]'));
      var fb = q.querySelector('.quiz-feedback');
      if (fb) { fb.hidden = true; fb.setAttribute('aria-live', 'polite'); }
      var verdict = document.createElement('p');
      verdict.className = 'quiz-verdict';
      if (fb) fb.insertBefore(verdict, fb.firstChild);

      buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          if (results[qi] != null) return;
          var pick = b.getAttribute('data-option').toLowerCase();
          var ok = pick === answer;
          results[qi] = ok;
          buttons.forEach(function (o) {
            var opt = o.getAttribute('data-option').toLowerCase();
            o.disabled = true;
            o.setAttribute('aria-disabled', 'true');
            if (opt === answer) o.classList.add('is-correct');
            if (opt === pick && !ok) o.classList.add('is-wrong');
          });
          if (fb) {
            verdict.textContent = ok ? 'Correct.' : 'Not quite. The answer is ' + answer.toUpperCase() + '.';
            fb.querySelectorAll('[data-why]').forEach(function (w) {
              var k = w.getAttribute('data-why').toLowerCase();
              w.hidden = !(k === 'all' || k === pick || k === answer);
            });
            fb.hidden = false;
          }
          updateScore();
        });
      });
    });

    function updateScore() {
      var answered = Object.keys(results).length;
      var right = Object.keys(results).filter(function (k) { return results[k]; }).length;
      var saved = Course.store.get('quiz:' + id, null);
      if (answered === qs.length) {
        var best = saved && saved.best != null ? Math.max(saved.best, right) : right;
        Course.store.set('quiz:' + id, { last: right, best: best, total: qs.length, at: new Date().toISOString() });
        saved = Course.store.get('quiz:' + id, null);
      }
      if (!scoreEl) return;
      var txt = 'Answered ' + answered + ' of ' + qs.length + ' · correct ' + right + '.';
      if (answered === qs.length) txt = 'Score: ' + right + ' / ' + qs.length + '.';
      if (saved && saved.best != null) txt += ' Best so far: ' + saved.best + ' / ' + saved.total + '.';
      scoreEl.textContent = txt;
      if (resetBtn) resetBtn.hidden = answered === 0;
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        results = {};
        qs.forEach(function (q) {
          q.querySelectorAll('[data-option]').forEach(function (o) {
            o.disabled = false; o.removeAttribute('aria-disabled');
            o.classList.remove('is-correct', 'is-wrong');
          });
          var fb = q.querySelector('.quiz-feedback');
          if (fb) fb.hidden = true;
        });
        updateScore();
        var first = root.querySelector('[data-option]');
        if (first) first.focus();
      });
    }
    updateScore();
  }

  /* ---------- Flip cards ---------- */
  function setFlip(card, flipped) {
    card.classList.toggle('is-flipped', flipped);
    card.setAttribute('aria-pressed', flipped ? 'true' : 'false');
    var f = card.querySelector('.flip-front'), b = card.querySelector('.flip-back');
    if (f) f.setAttribute('aria-hidden', flipped ? 'true' : 'false');
    if (b) b.setAttribute('aria-hidden', flipped ? 'false' : 'true');
  }
  function initFlipCards() {
    document.querySelectorAll('.flipcard').forEach(function (card) {
      setFlip(card, false);
      card.addEventListener('click', function () { setFlip(card, !card.classList.contains('is-flipped')); });
    });
    document.querySelectorAll('[data-flip-all]').forEach(function (btn) {
      var scope = document.querySelector(btn.getAttribute('data-flip-all')) || document;
      var label = function () {
        var cards = scope.querySelectorAll('.flipcard');
        var allFlipped = cards.length && Array.prototype.every.call(cards, function (c) { return c.classList.contains('is-flipped'); });
        btn.textContent = allFlipped ? 'Turn all cards back' : 'Flip all cards';
        return allFlipped;
      };
      btn.addEventListener('click', function () {
        var allFlipped = label();
        scope.querySelectorAll('.flipcard').forEach(function (c) { setFlip(c, !allFlipped); });
        label();
      });
      scope.addEventListener('click', function (e) { if (e.target.closest('.flipcard')) label(); });
      label();
    });
  }

  /* ---------- Notation decoder ---------- */
  var decoderCount = 0;
  function initDecoder(root) {
    var dl = root.querySelector('.decoder');
    if (!dl) return;
    if (!dl.id) dl.id = 'decoder-' + (++decoderCount);
    var showText = root.getAttribute('data-decoder-label') || 'Show what each symbol means';
    var btn = mkBtn('btn btn-small decoder-toggle', showText);
    btn.setAttribute('aria-controls', dl.id);
    btn.setAttribute('aria-expanded', 'false');
    dl.parentNode.insertBefore(btn, dl);
    dl.hidden = true;
    btn.addEventListener('click', function () {
      var open = dl.hidden;
      dl.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? 'Hide symbol list' : showText;
    });
  }

  /* ---------- Progress ---------- */
  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return iso; }
  }
  function isDone(id) { return !!Course.store.get('done:' + id, null); }
  function renderProgress() {
    document.querySelectorAll('[data-complete-lesson]').forEach(function (b) {
      var id = b.getAttribute('data-complete-lesson');
      var done = isDone(id);
      b.textContent = done ? 'Mark lesson as not complete' : 'Mark lesson complete';
      b.classList.toggle('btn-primary', !done);
    });
    document.querySelectorAll('[data-complete-status]').forEach(function (el) {
      var id = el.getAttribute('data-complete-status');
      var when = Course.store.get('done:' + id, null);
      el.textContent = when ? 'Completed on ' + fmtDate(when) + '.' : 'Not marked complete yet.';
      if (when && !Course.store.available) el.textContent += ' Saved for this visit only: this browser blocks storage.';
      el.classList.toggle('is-done', !!when);
    });
    document.querySelectorAll('[data-progress-for]').forEach(function (el) {
      var done = isDone(el.getAttribute('data-progress-for'));
      el.textContent = done ? (el.getAttribute('data-done-text') || 'Completed') : (el.getAttribute('data-todo-text') || 'Not completed');
      el.classList.toggle('is-done', done);
      el.classList.toggle('badge-done', done);
    });
    document.querySelectorAll('[data-progress-count]').forEach(function (el) {
      var ids = el.getAttribute('data-progress-count').split(',');
      var n = ids.filter(isDone).length;
      el.textContent = n + ' of ' + ids.length + ' lessons complete';
    });
    document.querySelectorAll('[data-progress-bar]').forEach(function (el) {
      var ids = el.getAttribute('data-progress-bar').split(',');
      var n = ids.filter(isDone).length;
      var fill = el.querySelector('span') || el.appendChild(document.createElement('span'));
      fill.style.width = (100 * n / ids.length) + '%';
    });
  }
  function initProgress() {
    document.querySelectorAll('[data-complete-lesson]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-complete-lesson');
        if (isDone(id)) Course.store.remove('done:' + id);
        else Course.store.set('done:' + id, new Date().toISOString());
        renderProgress();
      });
    });
    window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf(PREFIX) === 0) renderProgress(); });
    renderProgress();
  }

  /* ---------- Contents list: open on wide screens, collapsed on phones ---------- */
  function initToc() {
    var mq = window.matchMedia ? window.matchMedia('(min-width: 1100px)') : null;
    var boxes = document.querySelectorAll('.toc > details');
    if (!boxes.length) return;
    var apply = function () { boxes.forEach(function (d) { d.open = !mq || mq.matches; }); };
    apply();
    if (mq && mq.addEventListener) mq.addEventListener('change', apply);
  }

  /* ---------- MathJax fallback ---------- */
  function checkMathJax() {
    var ok = window.MathJax && typeof window.MathJax.typesetPromise === 'function';
    if (!ok) document.documentElement.classList.add('no-mathjax');
  }
  Course.typeset = function (els) {
    if (window.MathJax && window.MathJax.typesetPromise) {
      return window.MathJax.typesetPromise(els).catch(function () {});
    }
    return Promise.resolve();
  };

  /* ---------- Init ---------- */
  function init() {
    document.documentElement.classList.add('js');
    initTheme();
    document.querySelectorAll('[data-steps]').forEach(initSteps);
    document.querySelectorAll('[data-quiz]').forEach(initQuiz);
    initFlipCards();
    document.querySelectorAll('[data-decoder]').forEach(initDecoder);
    initProgress();
    initToc();
    if (document.readyState === 'complete') setTimeout(checkMathJax, 1500);
    else window.addEventListener('load', function () { setTimeout(checkMathJax, 1500); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
