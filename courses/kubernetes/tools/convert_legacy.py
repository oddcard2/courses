#!/usr/bin/env python3
"""Convert lessons from the course's first engine (lessons/m0-l1.html …, run by legacy.html) into shared-engine
lessons (lessons/m00-l01.html + .js). Written for T-007 (Modules 0-1); meant to be reused for T-008 (Module 2)
by adding its lessons to convert_spec.py. Delete this folder with legacy.html at the end of T-008.

    python3 courses/kubernetes/tools/convert_legacy.py courses/kubernetes        # from the repo root

What it does, per lesson in convert_spec.py:
  - each old <section> becomes <section class="sec"> with slides: heading + intro text, then one slide per
    widget in a shared bench (title, eyebrow and "What to notice" note from the spec), the old "after" text
    under the last widget. The lab section is one slide.
  - widget blocks ([data-widget] with their JSON cfg, SVGs and annotated code) are copied byte for byte; only
    the old wrapper class (bench, lab) is dropped.
  - the old quiz becomes the shared quiz: stems, options and "why" texts unchanged (why -> explain); each
    option gets the explanation written in the spec (the right one must start with "Correct.").
  - adds the hero (title and lede from assets/catalog.js), an optional "done when" section and the cheat sheet.
Needs node (to read the catalog). Check the result with check_converted.py."""
import html, json, re, subprocess, sys
sys.path.insert(0, __import__("os").path.dirname(__file__))
from convert_spec import LESSONS  # noqa: E402

COURSE = sys.argv[1]
cat = json.loads(subprocess.check_output(["node", "-e",
  'global.window={};eval(require("fs").readFileSync(process.argv[1],"utf8"));console.log(JSON.stringify(window.COURSE))',
  f"{COURSE}/assets/catalog.js"]))
mods = {str(m["n"]): m for m in cat["modules"]}

def balanced(s, start):
  """Return end index of the element starting at s[start] (a <div or <form)."""
  tag = re.match(r"<(\w+)", s[start:]).group(1)
  depth, i = 0, start
  pat = re.compile(rf"<{tag}\b|</{tag}>")
  for m in pat.finditer(s, start):
    depth += 1 if m.group(0) != f"</{tag}>" else -1
    if depth == 0: return m.end()
  raise ValueError("unbalanced")

def inner(s, open_tag):
  i = s.find(open_tag)
  if i < 0: return None
  j = balanced(s, i)
  return s[i + len(open_tag):j - len("</div>")]

def strip_tags(x): return html.unescape(re.sub(r"<[^>]+>", "", x))
def attr(x): return html.escape(x, quote=True)

def parse(old_html):
  out = []
  for block in old_html.split("</section>"):
    if "<section>" not in block: continue
    m = re.search(r'<div class="sec-head"><span class="num">(.*?)</span><h2>(.*?)</h2></div>', block)
    sec = dict(num=m.group(1), h2=m.group(2), widgets=[], quiz=None)
    if 'data-widget="quiz"' in block:
      sec["quiz"] = json.loads(re.search(r'<script type="application/json" class="cfg">(.*?)</script>', block, re.S).group(1))["questions"]
    else:
      sec["prose"] = inner(block, '<div class="prose">')
      sec["after"] = inner(block, '<div class="prose after">')
      for wm in re.finditer(r'<div class="(bench lab-env|bench|lab)" data-widget="(\w+)"', block):
        j = balanced(block, wm.start())
        el = block[wm.start():j].replace(f'<div class="{wm.group(1)}" data-widget=', '<div data-widget=', 1)
        sec["widgets"].append((wm.group(2), el))
    out.append(sec)
  return out

def bench(spec, kind, el, note, sid=None):
  # a bench can be named "<section id>:<kind>" when a lesson uses one widget type twice (m02-l03: explain)
  h3, eyebrow, default_note = spec["benches"].get(f"{sid}:{kind}") or spec["benches"][kind]
  note = note or default_note
  return (f'    <div class="bench">\n'
          f'      <header><h3>{h3}</h3><span class="eyebrow">{eyebrow}</span></header>\n'
          f'      <div class="bench-body">\n{el}\n      </div>\n'
          f'      <div class="note"><b>What to notice.</b> {note}</div>\n'
          f'    </div>\n')

QUIZ = '''<section class="sec" id="quiz" data-title="Check yourself">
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
'''
CHEATS = '''<section class="sec" id="cheats" data-title="Cheat sheet">
  <div class="slide">
    <h2>Cheat sheet</h2>
    <p class="muted">Click a card to flip it. Try to answer before flipping.</p>
    <div class="controls"><button class="btn sm" type="button" id="fcShuffle">Shuffle</button><button class="btn sm" type="button" id="fcReset">Turn all face down</button></div>
    <div class="cards" id="cards"></div>
  </div>
</section>
'''

def js_str(x): return json.dumps(x, ensure_ascii=False)

for lid, spec in LESSONS.items():
  old = open(f"{COURSE}/lessons/{spec['old']}.html", encoding="utf-8").read()
  secs = parse(old)
  assert len(secs) == len(spec["sections"]), (lid, len(secs))
  mnum, lnum = re.match(r"m(\d+)-l(\d+)", lid).groups()
  mod = mods[str(int(mnum))]; li = int(lnum) - 1
  title, about = mod["lessons"][li], mod["about"][li]
  h = spec["hero"]
  parts = [f'''<!-- Lesson {int(mnum)}.{int(lnum)}, converted from lessons/{spec['old']}.html (old engine, legacy.html) in {spec.get('task', 'T-007')}.
     Widget blocks are copied unchanged; widgets: assets/k8s-widgets.js. Quiz and flashcards: lessons/{lid}.js. -->
<section class="sec" id="intro" data-title="Overview">
  <div class="slide hero">
    <span class="eyebrow">{h['eyebrow']}</span>
    <h1>{html.escape(title)}</h1>
    <p class="lede">{html.escape(about)}</p>
    <div class="meta"><span class="pill">{h['time']}</span><span class="pill">Needs: {h['needs']}</span><span class="pill">Lab: {h['lab']}</span></div>
  </div>
</section>
''']
  questions = None
  for sid, sec in zip(spec["sections"], secs):
    if sec["quiz"] is not None:
      assert sid == "quiz"; questions = sec["quiz"]; parts.append(QUIZ); continue
    head = f'    <span class="eyebrow">{sec["num"]}</span>\n    <h2>{sec["h2"]}</h2>\n    <div class="prose">{sec["prose"]}</div>\n'
    s = f'<section class="sec" id="{sid}" data-title="{attr(strip_tags(sec["h2"]))}">\n'
    if sid == "lab":
      # Modules 0-1: the lab alone. Module 2: the compact lab-values form (env) first, in the same bench.
      kinds = [k for k, _ in sec["widgets"]]
      assert kinds in (["lab"], ["env", "lab"]), (lid, kinds)
      el = "\n".join(e for _, e in sec["widgets"])
      s += '  <div class="slide">\n' + head + bench(spec, "lab", el, None) + '  </div>\n'
    else:
      s += '  <div class="slide">\n' + head + '  </div>\n'
      after = sec["after"]
      for k, (kind, el) in enumerate(sec["widgets"]):
        last = k == len(sec["widgets"]) - 1
        note = None
        if kind == "reconcile":   # the old "Things to notice" paragraph becomes the bench note
          note = re.sub(r"^\s*<p><b>Things to notice\.</b>\s*|</p>\s*$", "", after); after = None
        s += '  <div class="slide">\n' + bench(spec, kind, el, note, sid)
        if last and after: s += f'    <div class="prose">{after}</div>\n'
        s += '  </div>\n'
    s += '</section>\n'
    parts.append(s)
  if "done_when" in spec:
    d = spec["done_when"]
    items = "".join(f"\n      <li><span>{x}</span></li>" for x in d["items"])
    parts.append(f'''<section class="sec" id="done-when" data-title="Module {d['module']}: done when">
  <div class="slide">
    <span class="eyebrow">Module {d['module']} check</span>
    <h2>Module {d['module']}: done when</h2>
    <div class="prose">
      <p>{d['intro']}</p>
    </div>
    <ul class="objectives">{items}
    </ul>
    <div class="note"><b>How to check.</b> {d['note']}</div>
  </div>
</section>
''')
  parts.append(CHEATS)
  open(f"{COURSE}/lessons/{lid}.html", "w", encoding="utf-8").write("\n".join(parts))

  # ---- script
  assert len(questions) == len(spec["quiz"])
  qs = []
  for q, qs_spec in zip(questions, spec["quiz"]):
    assert len(q["o"]) == len(qs_spec["expl"])
    assert qs_spec["expl"][q["a"]].startswith("Correct."), (lid, qs_spec["id"])
    assert all(not e.startswith("Correct.") for i, e in enumerate(qs_spec["expl"]) if i != q["a"])
    opts = ",\n".join(f"      [{js_str(html.escape(o, quote=False))}, {js_str(e)}]" for o, e in zip(q["o"], qs_spec["expl"]))
    qs.append(f'''  {{ id: {js_str(qs_spec["id"])}, type: "single", diff: {qs_spec["diff"]},
    stem: {js_str("<p>" + html.escape(q["q"], quote=False) + "</p>")},
    options: [
{opts}
    ],
    correct: [{q["a"]}],
    explain: {js_str("<p>" + html.escape(q["why"], quote=False) + "</p>")} }}''')
  cards = ",\n".join(f"  [{js_str(a)}, {js_str(b)}]" for a, b in spec["cards"])
  js = f'''/* Lesson {int(mnum)}.{int(lnum)}: {title}. Converted from lessons/{spec['old']}.html in {spec.get('task', 'T-007')}.
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {{
"use strict";

const CARDS = [
{cards}
];

const QS = [
{",\n".join(qs)}
];

Course.lesson({{
  id: "{lid}",
  setup() {{ K8s.start(); }},
  cards: CARDS,
  questions: QS
}});
}})();
'''
  open(f"{COURSE}/lessons/{lid}.js", "w", encoding="utf-8").write(js)
  print(lid, "sections", len(parts), "questions", len(qs), "cards", len(spec["cards"]))
