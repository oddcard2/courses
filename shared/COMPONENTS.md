# Building lessons with the shared engine

The engine is `shared/engine/course.js` (its header comment is the technical reference) with the styles in `theme.css` and `course.css`. This file shows how to use it. **Copy markup from here or from a finished lesson rather than inventing new class names.** The best example of everything below is the CV course's lesson 3.2: `courses/cv-interview/lessons/m03-l02.html`, `m03-l02.2.html` and `m03-l02.js`.

## How a course works

- `courses/<c>/index.html` is the only page. The hash picks what it shows: `#home` (or none) is the course map, `#m03-l02` is lesson 3.2.
- `assets/catalog.js` sets `window.COURSE`: the modules and lesson titles, which lessons are published (`ready`), and the course's settings (see the engine header).
- A lesson is two files: `lessons/<id>.html` (the body) and `lessons/<id>.js` (widgets and data). The engine fetches both when the lesson opens and removes them when the reader leaves.
- Long lessons split into parts: `<id>.html` + `<id>.2.html` (+ `.3`…), and the same for `.js`. Declare them in the catalog: `"m03-l04": { q: 14, min: 115, html: 2, js: 2 }`. Parts are joined in order, so a section must not start in one part and end in another.
- Lesson ids: `m<module, 2 digits>-l<lesson, 2 digits>`. Lesson 3.2 is `m03-l02`.

## Lesson body (`lessons/<id>.html`)

The body is only a series of sections, nothing else (no `<html>`, `<head>` or scripts):

```html
<section class="sec" id="module" data-title="The Inception module">
  <div class="slide">
    <h2>The Inception module</h2>
    <div class="prose"><p>…</p></div>
  </div>
  <div class="slide">…a second slide in the same section…</div>
</section>
```

- `data-title` is the entry in the lesson's contents menu. `id` must be unique in the lesson.
- Every `.slide` is one slide in slide mode. In normal mode the slides just follow one another. Keep a slide to what fits on one screen: one idea, one widget or one derivation.
- The first section's first slide is the hero: `<div class="slide hero">` with an `.eyebrow` (module name), `<h1>` and `<p class="lede">`.
- Links to other lessons: `<a href="#m03-l03">`. A link to a lesson that is not published yet is greyed out automatically.
- Math: TeX inside `\( … \)` (inline) and `\[ … \]` (display). In HTML write `<` as `&lt;` (or `\lt`) and `&` as `&amp;`.

## Components

### Text blocks

| Markup | Use |
|---|---|
| `<div class="prose">` | Running text. Paragraphs, lists. |
| `<div class="note"><b>What to notice.</b> …</div>` | Highlighted remark. Required under every widget: what to try and what the reader should see. |
| `<div class="eg"><p><b>Example.</b> …</p></div>` | A worked example with real numbers. |
| `<p class="figcap">` | Caption under a figure or widget. |
| `<div class="optional"><span class="eyebrow">Optional practice</span><p>…</p></div>` | A hands-on exercise outside the page. |
| `.eyebrow`, `.muted`, `.small` | Small caps label, grey text, smaller text. |

### "Why" blocks: optional deep explanations

Main text gives every claim with a short reason. The full argument goes in a collapsible block:

```html
<details class="why"><summary data-k="Why">Why does a 1×1 reduction not lose too much?</summary><div class="why-body">
  <p>…step-by-step reasoning…</p>
  <div class="eg"><p><b>Example.</b> …</p></div>
  <p class="tip"><b>In an interview:</b> …</p>
</div></details>
```

`data-k` is the label shown before the question (`Why`, `How`, `Example`, `Proof`…). If a lesson has any `why` blocks, the engine adds "Open all / Close all" buttons to the hero.

### Widget panel ("bench")

```html
<div class="bench" id="inc">
  <header><h3>Inception module builder</h3><span class="eyebrow">Exact arithmetic</span></header>
  <div class="bench-body">
    <div class="controls">
      <div class="ctl"><span>Preset</span><div class="seg" id="icPre"><button type="button" data-v="0">3a</button><button type="button" data-v="1">3b</button></div></div>
      <label class="ctl"><span>Width</span><input type="range" id="icW" min="8" max="128"><output id="icWo"></output></label>
      <label class="check"><input type="checkbox" id="icNaive"> Naive module</label>
    </div>
    <div class="scroll-x"><svg class="diag" id="svgInc" viewBox="0 0 680 300" role="img" aria-label="…"></svg></div>
    <div class="readout" id="icOut"></div>
    <p class="figcap">…</p>
  </div>
  <div class="note"><b>What to notice.</b> …</div>
</div>
```

- `.controls` > `.ctl` lays out inputs; `.seg` is a segmented button group (start it with `Course.util.segInit(id, initial, onChange)`); `.check` is a checkbox with label.
- `.readout` is a one-line monospace result; `.results` > `.res` (with `.k` label, `.v` value, `.s` sub-line) is a grid of results.
- `svg.diag` is a responsive diagram; wrap wide content in `.scroll-x` so the page never scrolls sideways.
- Widget styles that only one course needs go in that course's `assets/<course>.css`, under a comment naming the lesson.

### Step-by-step derivation

```html
<div class="deriv" data-steps>
  <h3><span class="eyebrow">M2</span> Cost of inception(3a)</h3>
  <ol class="steps">
    <li><div><p>Step one…</p></div></li>
    <li><div><p>Step two…</p>\[ … \]</div></li>
  </ol>
  <div class="step-ctl"><button class="btn sm primary" type="button" data-next>Show next step</button><button class="btn sm" type="button" data-allsteps>Show all</button></div>
</div>
```

Without `data-steps` (and without the buttons) all steps show at once.

### History: timeline and papers

```html
<ol class="timeline" aria-label="Milestones">
  <li><span class="yr">2013</span><span class="ev">Network in Network</span></li>
  <li class="now"><span class="yr">2014</span><span class="ev">GoogLeNet wins ILSVRC</span></li>
</ol>
<div class="papers">
  <article class="paper">
    <span class="tag">Milestone</span>
    <h4><a href="https://arxiv.org/abs/1409.4842" target="_blank" rel="noopener">Going Deeper with Convolutions</a></h4>
    <span class="cite">Szegedy et al. · CVPR · 2015</span>
    <p class="read"><b>Read:</b> sections 3–5.</p>
  </article>
</div>
```

`li.now` marks the lesson's own milestone.

### Domain lens and senior discussion

```html
<div class="domains">
  <article class="domain"><span class="code">MED · Medical imaging</span><h4>…</h4><p class="small">…</p></article>
</div>
<div class="senior">
  <div><h4>Design to a budget</h4><p>…</p></div>
</div>
```

### Tables

Plain `<table>` is styled. Add `class="num"` to numeric `th`/`td` (right-aligned, monospace). Wrap wide tables in `.scroll-x`.

### Next lessons ("bridge")

```html
<div class="bridge">
  <a href="#m03-l03"><span class="eyebrow">3.3 · 2010–2015</span><b>Initialization and gradient flow</b><span class="muted small">Xavier, He and PReLU</span></a>
</div>
```

## Practice sections

The engine builds these from the lesson script's data. The body only holds the containers, exactly as below.

**Flashcards:**
```html
<section class="sec" id="cheats" data-title="Cheat sheet">
  <div class="slide">
    <h2>Cheat sheet</h2>
    <p class="muted">Click a card to flip it. Try to answer before flipping.</p>
    <div class="controls"><button class="btn sm" type="button" id="fcShuffle">Shuffle</button><button class="btn sm" type="button" id="fcReset">Turn all face down</button></div>
    <div class="cards" id="cards"></div>
  </div>
</section>
```

**Quiz:**
```html
<section class="sec" id="quiz" data-title="Check yourself">
  <div class="slide">
    <h2>Check yourself</h2>
    <div class="quiz-summary">
      <div><div class="big" id="qsScore">0%</div><div class="eyebrow">Correct</div></div>
      <div><div class="big" id="qsDone">0/0</div><div class="eyebrow">Answered</div></div>
      <p class="muted small" style="flex:1 1 240px">Every option has an explanation, shown after you check. Results are saved in this browser.</p>
      <button class="btn sm" type="button" id="qsReset">Reset answers</button>
    </div>
  </div>
  <div class="qlist" id="qlist"></div>
</section>
```

**Open-ended interview practice:**
```html
<section class="sec" id="practice" data-title="Interview practice">
  <div class="slide"><h2>Interview practice</h2><div class="prose"><p>…how to use this section…</p></div></div>
  <div class="qlist" id="oelist"></div>
</section>
```

## Lesson script (`lessons/<id>.js`)

```js
(function () {
const { $, css, svgEl, segInit } = Course.util;

const Inc = { init() { /* read controls, attach listeners, render */ }, render() { /* draw */ } };

const CARDS = [["Front (question)", "Back (answer)"]];
const QS = [
  { id: "one", type: "single", diff: 1, stem: "<p>…</p>",
    options: [["Option A", "Why A is wrong"], ["Option B", "Correct. Why B is right"]], correct: [1], explain: "<p>…</p>" }
];
const OES = [
  { id: "onex", code: "W", label: "Why / mechanism", diff: 1, prompt: "…", model: "<p>model answer</p>",
    must: ["…"], nice: ["…"], senior: ["…"], flags: ["…"], follow: ["…"] }
];

Course.lesson({
  id: "m03-l02",
  setup() { Inc.init(); Course.onTheme(() => Inc.render()); },
  cards: CARDS, questions: QS, openEnded: OES
});
})();
```

- Wrap everything in the function so names do not leak between lessons.
- `setup()` runs after the body is in the page. Find elements with `$("#id")`, never `document.getElementById` before setup.
- **Colours:** read theme colours at draw time with `css("--accent")` and redraw in `Course.onTheme(fn)`, so diagrams follow light/dark mode. Never hard-code colours.
- **Timers and animations:** stop them in `Course.onCleanup(fn)`, which runs when the reader leaves the lesson.
- **Saved state** beyond the quiz: `Course.util.makeStore(key)` gives `get(k, default)` and `set(k, v)`, scoped to the course's `storeKey`.
- Helpers in `Course.util`: `$`, `$$` (query one / all), `css` (read a CSS variable), `fmt`, `compact`, `sci` (number formatting), `svgEl` (create SVG elements), `segInit`, `escapeHTML`, `makeStore`.

### Quiz question types

All types take `id`, `type`, `diff` (1 junior, 2 mid, 3 senior), `stem` (HTML) and `explain` (HTML shown after checking).

| `type` | Extra fields |
|---|---|
| `single`, `multi`, `code` | `options: [[html, explanation], …]`, `correct: [indexes]`. `code` works like `single` and marks a code-reading question: put the code in the stem as `<pre><code>…</code></pre>`. |
| `numeric` | `answer`, `tol` (allowed error), `unit`, `mistakes: { value: "why this common wrong value is wrong" }` |
| `order` | `items: [html, …]` in the correct order, `start: [initial order of indexes]` |

Every option needs its own explanation, for the right answer and for each wrong one.

### Open-ended questions

`code` and `label` group questions by kind (each course lists its codes in its AGENTS.md). `model` is the model answer. `must`, `nice` and `senior` are checklist items the reader ticks against their own answer (2, 1 and 1 points each). `flags` are red flags for an interviewer; `follow` are follow-up questions.

## Lab (hands-on steps with copyable commands)

For experiments the reader runs on their own machine: numbered steps, where to run each one, a command block with a Copy button, and what they should see. Files: `shared/engine/lab.css` and `shared/engine/lab.js` (header comment = reference). A course that uses labs loads both in its `index.html` (the course template already does); the engine sets up every lab when a lesson opens. A standalone page can use it too: load the two files and it sets itself up (Databases lesson I.1 does this until it is converted).

```html
<ol class="lab-steps" id="wal-lab">
  <li class="lab-step">
    <h3 class="lab-t">Start PostgreSQL and open psql</h3>
    <p class="lab-where">Your laptop</p>
    <pre class="lab-cmd"><code>docker run --name wal-lab -e POSTGRES_PASSWORD=pg -d postgres:16
docker exec -it wal-lab psql -U postgres</code></pre>
    <p class="lab-look">a <code>postgres=#</code> prompt.</p>
  </li>
</ol>
```

- One step = one thing to do in one place. `lab-where` names the place (terminal A, psql, VM1, your DNS provider). If two terminals take turns, give each turn its own step.
- `lab-look` is shown as "You should see: …": write the output or the sign of success, with real values. For a note that isn't expected output, use `class="lab-look lab-note"`.
- Commands are copied exactly as written (the text of `<code>`, trailing newline dropped). Escape `<` as `&lt;` and `&` as `&amp;` in the HTML. Keep comments out of commands when they are really expected output: put that in `lab-look`.
- Copy uses the clipboard; where that isn't allowed, it selects the command and tells the reader to press Ctrl+C.
- **Done ticks:** add `data-ticks` (and an `id`) to `ol.lab-steps`. Each step gets a checkbox, saved in the lesson's store as `lab` → `{ "<lab id>": [done step indexes] }`. Only inside engine lessons (standalone pages have no store).
- **Placeholders:** write `{{NAME}}` (UPPERCASE letters, digits, `_`) in a command or in `lab-look`. The course supplies values with `Lab.setValues(name => value)`: a string fills it in, `""`/`null` marks it as not set yet (highlighted `<NAME>`, copied as `<NAME>`), `undefined` leaves `{{NAME}}` as written. Call `Lab.refresh()` after the values change. Templates like Docker's `{{.Id}}` are never touched. Without `setValues`, nothing is replaced.
- Keep a "Things to try next" callout after the steps for open-ended experiments.

## Catalog entry for a published lesson

```js
ready: {
  "m03-l02": { q: 14, min: 95, html: 2 }   // q: quiz questions, min: minutes to study, html/js: number of parts
}
```

Bump `version` at the top of the catalog whenever lesson files change.

### A lesson that is still a page of its own

While a course moves onto the engine, a published lesson can stay an old self-contained page. Give it `href` and the course map, the "Start/Continue" button and lesson navigation link to that page; opening `#<id>` redirects there:

```js
"m01-l01": { q: 10, min: 70, href: "lessons/01-01-storage-and-wal.html" }
```

Remove `href` when the lesson is converted to `lessons/<id>.html` + `.js`.

## Course settings worth knowing

- `markComplete: true` in the catalog adds a "Mark lesson complete" button at the end of every lesson (saved per lesson as `done`), a ✓ on the course map, and a "Lessons completed" count. Off by default; the Databases course uses it.
- `quizBest` in a lesson's store (set only by a course's own migration script, e.g. `courses/databases/assets/migrate.js`) is a best score from an earlier engine. The map shows it until the reader answers a question in the current quiz.
