# CV Interview Prep: course rules

Read the repo rules in `/AGENTS.md` first. These rules add to them and win where they differ.

## The course

- **Goal:** prepare engineers for computer vision engineer interviews at senior level. After the course a reader should be ready for any kind of CV interview: applied, research-leaning or specialist.
- **Audience:** senior engineers. Mixed applied and research, leaning applied. Examples come from many domains (medical, mobile/edge, autonomous driving, retail, documents…).
- **Shape:** a theory course built around historical milestones and landmark papers, from 1960s receptive fields to 2025 3D foundation models. About 220 study hours in 18 modules (0 to 17; target raised from 140 on 2026-12-05); `PLAN.md` has the list.
- **Depth by module:** classical CV (module 1) stays brief, at awareness level. Generative models (13) and 3D vision (15) are covered in full.
- **Language:** English.

## The model lesson

**Lesson 3.2 (GoogLeNet and Inception) is the approved model** for style and depth: `lessons/m03-l02.html`, `m03-l02.2.html`, `m03-l02.js`. Read it before writing or rewriting any lesson, and match it.

- **Explain everything.** Every claim gets its reason (why, not only what) and a concrete example with real numbers. A reader must be able to defend each claim to an interviewer who keeps asking "why?".
- **Optional deep explanations** go in collapsible `details.why` blocks: the step-by-step argument, a worked example, and what to say in an interview. Lesson 3.2 has 15.
- **Length:** up to about 120 minutes of study per lesson. Long lessons split into parts (`html: 2`).
- **Math** deep enough for senior interviews: derivations with steps, not just results.
- **Visual style:** clean and technical. Scroll page with a slide-mode toggle (the engine provides both).

## Lesson structure

Sections in this order, with these `id`s and `data-title`s (topic sections in the middle vary):

| id | data-title | Content |
|---|---|---|
| `intro` | Overview | Hero: module eyebrow, title, lede; the "How the Why blocks work" note |
| `history` | Where this comes from | The problem at the time, a `timeline`, and `papers` to read |
| *topic ids* | *topic titles* | The ideas, each with widgets (`bench`), examples and `why` blocks |
| `math` | Math deep-dive | 2 to 5 `deriv` blocks, numbered M1, M2… |
| `domains` | Domain lens | 3 to 5 `domain` cards: how the idea shows up in real domains |
| `senior` | Senior discussion | Trade-offs and judgment a senior candidate is expected to show |
| `cheats` | Cheat sheet | About 12 flashcards |
| `quiz` | Check yourself | About 14 questions |
| `practice` | Interview practice | 3 to 5 open-ended questions |
| `next` | What comes next | How this leads on, and a `bridge` to 2 or 3 lessons |

## Questions

- **Quiz:** mostly multiple choice, for easy checking. Mix the types (`single`, `multi`, `numeric`, `code`, `order`) and the levels: about a third each of `diff` 1, 2 and 3. Every option, right or wrong, explains itself. Lesson 3.2 has 14.
- **Open-ended:** interview questions with a model answer and the must / nice / senior checklists, red flags and follow-ups. Codes in use: `W` Why / mechanism, `M` Derivation, `X` Compare & contrast, `D` Debug scenario, `S` System design, `P` Paper discussion, `L` Leadership and judgment (added 2026-12-28 for 16.8). Mix several codes per lesson. Add new codes here when you introduce them.

## Course-specific technical notes

- `storeKey` is `cvprep`. Never change it.
- Lesson widget styles live in `assets/cv.css`, grouped under a comment naming the lesson.
- **Every lesson loads all of `assets/cv.css`,** so a rule written for one lesson applies to any other lesson with a matching element. To keep styles from leaking:
  - An id that `cv.css` targets must exist in one lesson only. Before adding or renaming a `#id` rule or a widget id, run `python3 tools/css_ids.py cv-interview` from the repo root; it must report 0 shared ids. If an id is shared, rename it in the lesson that does not own the rule.
  - A new class for one lesson's widget gets a prefix that no other lesson uses (as `se-` and `sl-` in 3.7); check with `grep -r` over `lessons/` before choosing it.
  - Reusing another lesson's class is fine when you want exactly its style (`.imgstage`, `.ks-t`, `rs-*`, `table.wrap`, `tr.tot` are used this way). Changing such a rule changes every lesson that uses it, so check them with `tools/screens.py`.
- Approved lesson outlines for a module are kept in `outlines/module-NN.md`; read the one for your lesson before writing it.
- Whole modules are written by parallel agents following `PARALLEL.md` (coordinator steps and the lesson-agent brief).
- Lesson ids follow the catalog: module 3 lesson 2 is `m03-l02`. Module 1 and modules 11 to 17 are not written yet.
