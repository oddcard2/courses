# Writing and reviewing a Python interview lesson

**Can the learner discover, implement and defend a solution to an unseen problem without its algorithm tag?** Design the lesson around one decision an experienced Python programmer must make under interview conditions. Use the same decision to plan the examples, lab, assignments and review.

[Plan a lesson](#plan-a-lesson) · [Teach discovery](#teach-discovery) · [Build in PatternLab](#build-in-patternlab) · [Four-agent workflow](#four-agent-workflow) · [Review procedure](#review-procedure) · [Quality criteria](#quality-criteria) · [Review history](#review-history) · [Scoring](#scoring) · [Question bank](#question-bank)

## Plan a lesson

Start with the stable ID and scope in [PLAN.md](PLAN.md) and the proposed problems in [assignments.md](assignments.md). Read the closest pilot in Theory, Interactive lab, Python tricks and Practice. Then try an exit exercise and a mixed interview. The three pilots illustrate different teaching moves.

| Pilot | Decision to teach | Experiment to borrow | Evidence to ask for |
|---|---|---|---|
| [Variable windows](lessons/m01-l05.js) | When can a start be discarded forever? | On [1, 1, 4] with budget 3, compare one removal with full repair. Both report a best length of 2. | Explain why one method leaves [1, 4] invalid and counts 5 intervals instead of 3. |
| [Grid BFS](lessons/m04-l03.js) | Which arrivals have identical legal futures? | Run the key corridor with two visited rules. Inspect the queue when the robot returns from the key. | Name the rejected move, reconstruct a legal path and estimate the cost of the larger state. |
| [0/1 Knapsack](lessons/m06-l04.js) | Which earlier choices may a transition read? | Merge repeated recursive calls, inspect the table, then reverse the compressed scan. | Produce distinct job indices, distinguish exact from at-most capacity and explain why a single 3 cannot pay 6. |

### Copy this brief into your draft

```text
Catalog ID, title, prerequisites and scope
By the end the learner can decide ___ because ___.
Cold problem, input limits, output contract and two boundary cases
Baseline, cost at the stated limit and repeated work
Two plausible methods and the smallest input that separates them
State in words, invariant, proof, complexity and failure condition
Three to five worked examples and the new decision in each
Lab prediction, editable input, first divergence and what to notice
Python idiom, hidden cost, broken line, reference solver and tests
Six LeetCode slots, difficulty, new challenge and free alternatives
Four checks, exit task, changed constraint and unseen mixed task
Topic questions, expected evidence and review revision
```

Decide what to leave for a neighboring lesson. Give enough intuition for the current assignment and link to the next topic. If that lesson is still planned, include the prerequisite explanation here.

## Teach discovery

### 1. Start with a problem the student can try

Give a small input and a realistic limit. Ask for an output, a boundary case and two candidate approaches before revealing the method. Ask what changes if the input is empty, repeated, signed or too large. Make the learner say what a valid answer looks like. A length, a count and a witness may need different state.

### 2. Derive the method in public

Walk through the straightforward solution. Count its work at the stated limit. Point to the exact operation or subproblem repeated. Show a tempting shortcut, predict its result and build the smallest counterexample. Keep the failed idea visible long enough to explain **why it seemed plausible**.

Define the surviving state in one sentence. Explain initialization, why an update preserves the invariant, and how termination yields the answer. Derive time from work per operation and the number of operations. Derive memory from the largest live state, including Python objects or copied paths where relevant. Change one assumption and identify the first line of the proof that breaks.

Give a reusable recovery move. For example, list all feasible starts, draw two histories merged by a visited key, or remove one DP coordinate and look for conflicting answers. Ask the learner to try it on another input.

### 3. Work through a progression

Aim for three to five examples. Begin with a small hand trace, then vary the representation, the objective or the constraint. For each example, ask a question before the reveal, compare candidates, derive the chosen update, test an edge and state the cost. Include at least one case where the familiar method fails. Reserve a different problem for independent assessment.

**Example brief for [m01-l01, Hash tables and counting](assignments.md)**

> Given a stream of up to 100,000 labels, count pairs of equal labels at distinct indices i < j. How many pairs does A, B, A, A contain? Can you answer without storing every index?

- The baseline checks up to 4,999,950,000 pairs. A set answers whether a label appeared. Try A, A, A. The third A creates two pairs, so yes/no loses information.
- Before processing index j, store the number of earlier copies of each label. Each earlier match contributes exactly one pair ending at j. Count matches before incrementing to avoid pairing an element with itself.
- On A, B, A, A the contributions are 0, 0, 1, 2. The total is 3. For small hashable keys this costs expected O(n) time and O(u) space for u distinct labels. Include key construction and hashing when keys are large.
- In the lab show the old count, contribution, new count and running total. Ask for a prediction before the third A. **What to notice** — switch the update order and try a single A. A premature increment invents a pair.
- Change the task to returning every pair of indices. Counts lose identity. Store earlier positions and account for the output size. Ask whether a linear bound can still hold when every label is identical.

This is an authoring example. The planned lesson retains its own six assignments.

### 4. Make the lab explain a decision

Let the student edit the input, replay, step backward and inspect the first divergence. Keep the Python line, visible state and narration in sync. Snapshot values before mutation when the explanation depends on which operation caused a change. An already-true DP cell can remain true without the current item having made it reachable.

Include a normal preset, a boundary and a counterexample. Give each widget a **What to notice** note naming a specific input, a prediction and the observation that confirms or refutes it. Use a second view when the main animation cannot show the distinction. Provide keyboard controls, labels and text cues alongside color.

### 5. Connect Python to reasoning

Translate the invariant into a short implementation one update at a time. Explain the standard-library operation, when the template changes and a hidden cost such as slicing, tuple hashing or front deletion. Include deliberately wrong Python and a repair exercise. Let the learner run the bad choice, repair it and retest. Compare against an independent small-input solver and assert intermediate invariants as well as final results.

### 6. Build practice and transfer separately

- **Practice.** Use six credited LeetCode slots. Begin with one or two Easy problems and fill the rest with Medium problems. Name the new decision each slot adds. Pair a Premium option with a free equivalent sharing one credit. Verify the IDs, slugs, difficulty and access before publishing.
- **Help.** Start with an open question. Hint 1 directs attention to repeated work. Hint 2 identifies a useful state or property. Hint 3 gives the update or algorithm. Keep the full Python solution folded. Explain discovery, correctness, implementation, cost, an edge test and a follow-up with its answer. Discuss a useful alternative where appropriate.
- **Checks.** Combine one lab prediction with three theory checks. Use plausible wrong answers and explain why each choice succeeds or fails. Ask for an unaided recap of the signal, invariant, update order and common mistake before displaying the summary.
- **Exit exercise.** Ask for a prediction or a concrete witness, compare methods and repair wrong code. Include a choice among neighboring algorithms. A lab that already demonstrates the assignment cannot also establish independent discovery.
- **Mixed interview.** Write a fresh, neutral problem and a near neighbor that needs another method. Hide the lesson, tags and templates. Ask the learner to clarify the task, compare two ideas and reject one, defend an invariant, write and test Python with bounds, then adapt to one changed constraint. Preserve the initial proposal before hints. Provide a model, tests and an adaptation discussion. Mixed attempts and exit tasks are separate from the six slots.

## Build in PatternLab

Read [the course instructions](AGENTS.md) and [repository instructions](../../AGENTS.md). This course uses its own static renderer. Use relative paths and keep the shared engine unchanged.

| File | What to add or verify |
|---|---|
| [assets/catalog.js](assets/catalog.js) | Map the stable ID to a one-based `pilot` slot and `q: 4` in `ready` when publishing. Bump `version` for lesson changes. Preserve `patternlab.course.v1`. |
| [lessons/lessons.js](lessons/lessons.js) | Append the lesson entry with title, intro, icon, problem `ids`, optional `swap`, lab, aim, input, code, tricks and quiz. The quiz is `[prompt, options, zeroBasedCorrectIndex, explanation]`. |
| [lessons/m01-l05.js](lessons/m01-l05.js) | Copy the structure into `lessons/<catalog-id>.js`. Attach `guide` to `lessons[pilot - 1]`. Supply `intro`, `sections`, three `checks`, `challenge`, `solution`, `recap` and `debug`. Each section has `title`, `text`, `ask`, `answer` and `after`. Pair optional code with `compare`. The current test expects one section marked `widget`. |
| [assets/discovery.js](assets/discovery.js) | Register the theory widget and the cold attempt. Check the first prompt, reveals, section navigation, quiz history and retry. |
| [assets/traces.js](assets/traces.js) and [assets/app.js](assets/app.js) | Generate independent snapshots with a title, message, one-based Python line and display state. Connect the scene, editable inputs, presets, validation, lab controls and state labels. |
| [assets/exits.js](assets/exits.js) | Supply the exit task, comparison view, selectable repair and test logic, method choices and extension. Make the simulation agree with the displayed Python. |
| [assets/problems.js](assets/problems.js) | Add each `problem(...)` and its `interviews[id]` starter and follow-up discussion, including the Premium alternative. |
| [assets/interviews.js](assets/interviews.js) and [assets/attempts.js](assets/attempts.js) | Append mixed `cases` with three cues, method, reasoning, Python, tests, changed constraint and adaptation. Preserve existing case order because history uses indices. Verify fresh, prompted and later independent attempts. |
| [index.html](index.html), [course CSS](assets/python-interview.css) and [test_course.py](test_course.py) | Load the guide after `lessons/lessons.js` and before rendering. Register it in the test source list. Scope styles to the course. Add assertions for every solution, trace and repair. |

**Before adding a fourth lesson**, audit the assumptions in the three-pilot renderer. Appending a catalog entry alone will leave parts of the site unusable. Keep the original array slots stable even if the next lesson comes earlier in syllabus order. Use a separate display order if necessary.

- Check the fixed position and speed arrays, trace and scene dispatch, input validators, example presets, Easy IDs, 18-slot denominator and last-lesson navigation in `app.js`.
- Check the pilot-specific cold starts, exit renderers and repair arrays in `discovery.js` and `exits.js`. Confirm that the new lesson never falls through to another lesson’s UI.
- Update the trace dispatch, problem and mixed-case counts and per-case references in `test_course.py`. Retain the old assertions and extend coverage. Exercise existing numeric bookmarks, catalog links and saved attempts.

### Verify the implementation

Run the following from the repository root with Node and Python available.

```sh
(cd courses/python-interview && python3 test_course.py)
git diff --check origin/main
python3 -m http.server 8000
```

Open `http://localhost:8000/courses/python-interview/`. Use the catalog ID with `/1` for Theory, `/0` for the lab, `/2` for tricks, `/3` for practice and `/4` for review, for example `#m01-l05/1`. Use `#mix` for unlabeled practice.

- Compare the displayed Python against exhaustive or randomized small cases. Test empty or minimal inputs, duplicates, impossible targets and boundaries allowed by the problem. Verify a witness by feasibility, identity and objective value.
- Assert the trace’s explanation is true at the exact step it appears. Include a regression for the first divergence. Exercise a failing repair option and a working one in both the simulator and Python.
- Check every changed page at 390 and 1280 px in light and dark mode. Test keyboard use, input edits, reset, stepping, navigation, all hints, solutions, alternatives, retries, saved progress after reload and absence of console errors or page overflow. Record anything untested.

## Four-agent workflow

Use four distinct agents for every new lesson. Start a fresh author and commission one fresh reviewer at a time, after each lesson revision is committed. The author owns the lesson throughout both rounds of fixes. Reviewers evaluate the assigned revision without editing it.

| Stage | Agent | Work and handoff |
|---|---|---|
| 1. Create | A · author | Write the lesson, tests and neutral topic questions. Run the [implementation checks](#verify-the-implementation) and record the draft commit. |
| 2. Review 1 | B · fresh reviewer | Evaluate the draft using the [review procedure](#review-procedure). Save the baseline in `review-1.md`. |
| 3. Revise 1 | A · author | Address B’s findings, starting with incorrect behavior. Record the disposition of each finding, rerun tests and commit the first revision. |
| 4. Review 2 | C · fresh reviewer | Independently score the entire first revision. Save `review-2.md` before consulting B’s findings. |
| 5. Revise 2 | A · author | Address C’s findings, retest, record changes and unresolved issues, then commit the candidate for approval. |
| 6. Verify | D · fresh verifier | Independently score the entire candidate and save `final-review.md`. Then inspect both prior reviews, reproduce the reported failures against the candidate and document which fixes hold. Complete `comparison.md`. |

The first two reviews guide revision even if the first score is high. D’s score describes the actual candidate. For a substantial rewrite, preserve the earlier lesson’s baseline before starting. Label it separately from the three new assessments.

### Keep reviewers independent

Start B, C and D in separate, empty contexts without inherited conversations. Pass the lesson ID, exact commit, neutral scope and prerequisites, rubric version, applicable topic questions, preview and test commands, and the assigned report path. Read this guide and [REVIEW.md](REVIEW.md). Keep the same questions and weights across rounds.

Withhold prior reviews, scores, comparisons, author explanations, change summaries and hints about known weaknesses until the reviewer has saved their own item scores and evidence. For a reviewed pilot, keep its previous results and the worked scoring example out of the review packet. Keep interim tracking notes neutral. A reviewer who has already seen the lesson’s earlier ratings should be replaced with a fresh reviewer. If an independent review cannot run, mark it pending and record what remains.

**Copy this reviewer brief** and fill in the placeholders.

```text
Review <lesson ID> at <commit> as <B, C or D>. Use <rubric revision> and
<topic question set>. Preview with <command and route>. Run <tests>.
Inspect the rendered lesson, code and exercises. Score each applicable
question with evidence and a concrete remedy for every weakness.
Save your independent assessment to <report path> before reading any
earlier assessment or explanation of the changes. Leave lesson files alone.
```

## Review procedure

1. **Identify the evidence.** Record the reviewer, date, lesson commit, rubric revision and scope. For a new topic, A supplies stable, clearly labeled diagnostics before B starts. Cover recognition, a rejected alternative, state, correctness, boundaries, cost and a changed constraint. Keep pilot question IDs intact.
2. **Try the lesson as a learner.** Start with help folded. Inspect the rendered site, operate the lab, try the exit exercise and repair, follow the practice sequence, and attempt a fresh mixed problem. Record what a student can discover before each reveal. A proof behind a solution counts toward solution quality but cannot prepare a student for their first attempt.
3. **Check correctness.** Inspect the Python solutions and run the [implementation checks](#verify-the-implementation). Compare intermediate states with the narration. Record failing inputs, expected and observed behavior, and any untested areas.
4. **Score independently.** Apply [Q1–Q50](#question-bank) and the relevant topic checks. For each rating cite a section, problem, trace step or test. For each weakness explain the likely learner error and give a specific improvement. Calculate the [weighted score](#scoring), report topic means separately and assess every [quality criterion](#quality-criteria). Save this round’s report before looking at other rounds.
5. **Check learning separately.** Ask for a correctness argument and a counterexample. After a delay, ask a learner to solve and defend an unfamiliar variant without tags. Have an observer record each interview stage as **independent**, **prompted** or **missing**. Compare with self-ratings and note the earliest gap. Keep first attempts distinct from retries. If no learner was observed, mark transfer unverified.
6. **Hand off the reviewed commit.** Link the [review history](#review-history), tests and open issues in the PR. Update [PLAN.md](PLAN.md), [TASKS.md](TASKS.md), [FEEDBACK.md](FEEDBACK.md) for handled feedback and [LOG.md](LOG.md). Keep the lesson in `review` until a person approves it.

## Quality criteria

Check each target on the **unrounded** results for each lesson. Use the arithmetic mean of applicable item ratings for category targets. Apply the same criteria in every round.

| Measure | Editorial target |
|---|---|
| Weighted overall score | ≥ 90/100 |
| Theory and conceptual depth, Q1–Q8 | ≥ 3.5/4 |
| Teaching how to think, Q9–Q17 | ≥ 3.5/4 |
| Each of the other five categories | ≥ 3.0/4 |
| Every applicable individual question, including topic diagnostics | ≥ 2/4 |
| Unresolved critical correctness issues | 0 |

Report **met**, **missed** or **unverified** for each criterion. A topic rating of 1 misses the individual target even if the weighted score is 95. A wrong solution or a trace that teaches an invalid transition is a critical correctness issue regardless of score. Flag incomplete checks explicitly.

If D finds a missed target or a critical error, record the gap and return it to A for correction. Preserve D’s report. After any further lesson change, have a fresh verifier assess the new commit and append a dated or numbered follow-up. Never carry a score forward to changed content. A person makes the approval decision after reviewing the evidence, including delayed learner performance.

## Review history

Store the following files under `reviews/<catalog-id>/` in this course. Create them when the respective work is performed.

```text
reviews/m01-l01/
  review-1.md       B’s assessment of the draft
  review-2.md       C’s assessment after the first revision
  final-review.md   D’s assessment after the second revision
  comparison.md     Changes, score differences and remaining issues
```

Keep each independent report tied to its lesson commit. Append post-scoring verification notes separately. Retain the original ratings even when a reviewer disagrees with an earlier judgment. Use a new revision subdirectory for a later rewrite to preserve the earlier history.

A records the response to each finding in `comparison.md` after each fix round. After independent scoring, D completes the comparison. Include each question, category mean, weighted contribution, total, separate topic mean and change across rounds. Show regressions as well as improvements. Identify scope or rubric changes that limit comparison. See the [pilot comparison](PILOT-REVIEW-V3.md) for the table format.

```markdown
| Question or measure | Draft B | Revision C | Candidate D | C − B | D − C | D − B |
|---|---|---|---|---|---|---|
| Q1 | | | | | | |

| Finding and source | Change or reason deferred | Commit | Retest evidence | Remaining issue and owner |
|---|---|---|---|---|
| | | | | |
```

### Example topic questions for a new lesson

For the hash tables brief above, A could propose these draft diagnostics before the first review. Keep them separate from the approved pilot sets.

- **H1.** Can a student distinguish when a set, last index or frequency table is sufficient, using two histories that produce different answers?
- **H2.** Does the lesson make learners predict the result of updating before looking up, then construct a failing input?
- **H3.** Can the learner show why grouping words by a set of letters merges distinct groups, and design a key that preserves multiplicity?
- **H4.** Does the student include key construction and equality checks when comparing a sorted key with a count tuple?
- **H5.** Can the learner change a count-only solution to return matching indices and justify the cost of producing the output?

### Copy this review record

```markdown
# <lesson ID> · <title> · <date>
Reviewer identity, role, lesson commit and review round
Rubric revision, topic questions, scope and any exclusions with reasons

| ID | Rating /4 | Evidence available to learner | Likely error and next change |
|---|---|---|---|
| Q1 | | | |

| Category | Weight | Applicable count | Sum / maximum | Mean /4 | Points |
|---|---|---|---|---|---|

Overall /100 and separate topic mean /4
Each quality criterion, observed result and status
Critical issues, correctness evidence and untested cases
Conceptual explanation and counterexample
Delayed attempt, prompts used, observer judgment and first missing step
Remaining work, owner and human approval status
```

Repeat the item row for all applicable questions. A useful evidence note for Q27 would read “At budget 3, step 3 shows both maxima at 2 but counts of 5 and 3. Ask why the invalid suffix changes only one objective.” A bare “good visualization” cannot explain a score.

## Scoring

Use the [approved rubric](REVIEW.md). These are **lesson quality ratings**. The student’s four quiz answers, LeetCode completion and self-ratings are separate measures.

| Rating | Evidence |
|---|---|
| 0 | Missing |
| 1 | Mentioned briefly |
| 2 | Explained but insufficient for independent application |
| 3 | Well explained with examples |
| 4 | Thoroughly explained, demonstrated and reinforced through practice |

For each category, divide the sum of its ratings by **4 × the number of applicable questions**, then multiply by its weight in points. Sum the seven contributions. Score missing teaching as 0. If a question genuinely does not apply, record the reason and exclude it from that category’s denominator. If a category has no applicable items, report the score as incomplete and resolve the scope before comparing totals.

### Worked example from Sliding Window

These are the current-column ratings in the [three-round scorecard](PILOT-REVIEW-V3.md). All 50 questions apply.

| Category | IDs | Count | Weight | Sum / maximum | Points |
|---|---|---:|---:|---:|---:|
| Theory and conceptual depth | Q1–Q8 | 8 | 25% | 29 / 32 | 22.65625 |
| Teaching how to think | Q9–Q17 | 9 | 25% | 35 / 36 | 24.30556 |
| Worked examples | Q18–Q23 | 6 | 15% | 20 / 24 | 12.50000 |
| Interactive visualizations | Q24–Q30 | 7 | 10% | 25 / 28 | 8.92857 |
| Python implementation and tricks | Q31–Q36 | 6 | 10% | 21 / 24 | 8.75000 |
| Practice problems and solutions | Q37–Q44 | 8 | 10% | 25 / 32 | 7.81250 |
| Knowledge assessment and interview readiness | Q45–Q50 | 6 | 5% | 21 / 24 | 4.37500 |
| **Total** | **Q1–Q50** | **50** | **100%** | | **89.3 / 100** |

For Q9–Q17 the calculation is `35 ÷ (4 × 9) × 25 = 24.30555…` points. Theory and discovery together carry half the score. A simple average over 50 questions would change those weights.

Calculate with full precision. Round overall scores and changes to one decimal and category and topic means to two decimals for display. Compute changes **before rounding**. Sliding Window improved from 83.15228… to 89.32788…, a gain of 6.2 points. For several lessons, average the unrounded lesson totals.

Topic questions have their own arithmetic mean on the 0–4 scale. Sliding Window scored 39 ÷ 10 = **3.90 / 4**. Never add those points to the weighted score. Across the three pilots, 50 × 3 + 10 + 12 + 15 = 187 ratings per round.

### Reproduce the calculation in Python

Use one integer per ID, in order. Use `None` only for a documented non-applicable item. This example accepts all 50 positions, rejects incomplete categories and returns unrounded points.

```python
def lesson_score(ratings):
    if len(ratings) != 50:
        raise ValueError("Supply Q1 through Q50 in order")
    if any(v is not None and (type(v) is not int or not 0 <= v <= 4)
           for v in ratings):
        raise ValueError("Use integers 0 through 4 or documented None")
    total = 0
    start = 0
    for end, weight in [(8, 25), (17, 25), (23, 15), (30, 10),
                        (36, 10), (44, 10), (50, 5)]:
        values = [v for v in ratings[start:end] if v is not None]
        if not values:
            raise ValueError("Empty category")
        total += weight * sum(values) / (4 * len(values))
        start = end
    return total

window = [
    4, 4, 3, 4, 4, 4, 3, 3,
    4, 4, 4, 4, 4, 4, 4, 4, 3,
    3, 3, 3, 4, 4, 3,
    4, 3, 4, 4, 3, 3, 4,
    3, 3, 3, 4, 4, 4,
    3, 3, 3, 3, 3, 3, 4, 3,
    4, 4, 3, 4, 3, 3,
]
assert round(lesson_score(window), 1) == 89.3
```

## Question bank

[REVIEW.md](REVIEW.md) is the authoritative wording. The expandable sections below reproduce its questions for use while drafting. Keep IDs, wording and weights aligned when the rubric changes. Use the first seven groups for every lesson and only the relevant diagnostics afterward.

<details>
<summary>Q1–Q8 · Theory and conceptual depth · 25%</summary>

- **Q1.** Does the lesson explain what problem the algorithm solves and why we need it?
- **Q2.** Does it explain the fundamental idea intuitively before introducing formal definitions and code?
- **Q3.** Are all important concepts introduced with sufficient background, concrete examples and visual explanations?
- **Q4.** Does it explain why the algorithm works, including its invariants, assumptions and correctness?
- **Q5.** Does it derive time and space complexity step by step?
- **Q6.** Does it explain the limitations of the algorithm and demonstrate situations where it fails?
- **Q7.** Does it explain the important variations of the algorithm and the relationships between them?
- **Q8.** Can a student understand the lesson without searching for additional explanations elsewhere?

</details>

<details>
<summary>Q9–Q17 · Teaching how to think · 25%</summary>

- **Q9.** Does the lesson demonstrate how someone could discover the algorithm independently?
- **Q10.** Does it start with a straightforward brute-force solution and identify its bottlenecks?
- **Q11.** Does it demonstrate several plausible approaches, including unsuccessful ones?
- **Q12.** Does it explain how to construct counterexamples to incorrect ideas?
- **Q13.** Does it teach students to use input constraints to narrow down possible algorithms?
- **Q14.** Does it explain how to recognize the underlying pattern from a problem statement?
- **Q15.** Does it teach how to distinguish similar patterns and choose between competing algorithms?
- **Q16.** Does it demonstrate how changing one constraint can completely change the solution?
- **Q17.** Does it explain what a student should try when they are stuck?

</details>

<details>
<summary>Q18–Q23 · Worked examples · 15%</summary>

- **Q18.** Does the lesson contain enough fully worked examples to demonstrate its major variations?
- **Q19.** Do examples progress from straightforward applications to less obvious ones?
- **Q20.** Does each example demonstrate the complete reasoning process, including how the key insight was discovered?
- **Q21.** Does the lesson compare different solutions to the same problem and explain their trade-offs?
- **Q22.** Does it include examples where the most obvious application of the algorithm is incorrect?
- **Q23.** Are worked examples sufficiently different from the practice assignments to preserve independent problem-solving?

</details>

<details>
<summary>Q24–Q30 · Interactive visualizations · 10%</summary>

- **Q24.** Does each visualization help explain a genuinely difficult concept?
- **Q25.** Can students inspect every important algorithmic state and understand why it changes?
- **Q26.** Can students modify inputs and experiment with edge cases?
- **Q27.** Can students compare correct and incorrect approaches visually?
- **Q28.** Are visualizations synchronized with Python code and textual explanations?
- **Q29.** Does the lesson ask students to predict what will happen before revealing the next step?
- **Q30.** Does every visualization explain what students should experiment with and what they should notice?

</details>

<details>
<summary>Q31–Q36 · Python implementation and tricks · 10%</summary>

- **Q31.** Does the lesson explain how to translate the conceptual algorithm into Python code incrementally?
- **Q32.** Does it provide reusable implementation templates and explain when to modify them?
- **Q33.** Does it introduce relevant Python standard-library tools and explain their internal behavior where useful?
- **Q34.** Does it explain hidden performance costs, such as slicing, copying, hashing and list operations?
- **Q35.** Does it demonstrate common implementation mistakes using actual incorrect code?
- **Q36.** Does it teach debugging strategies, boundary testing and how to verify an optimized implementation against brute force?

</details>

<details>
<summary>Q37–Q44 · Practice problems and solutions · 10%</summary>

- **Q37.** Does the practice set cover all important techniques introduced in the lesson?
- **Q38.** Does each successive problem introduce a meaningful new challenge?
- **Q39.** Can students solve the assigned problems using the theory taught in this and preceding lessons?
- **Q40.** Do progressive hints help students discover the solution without revealing it prematurely?
- **Q41.** Does every solution explain how to arrive at the algorithm, why it works and how to implement it?
- **Q42.** Are alternative solutions discussed when they provide additional educational value?
- **Q43.** Does every problem include interesting edge cases and interview follow-up questions?
- **Q44.** Are there opportunities to combine the current technique with previously learned algorithms?

</details>

<details>
<summary>Q45–Q50 · Knowledge assessment and interview readiness · 5%</summary>

- **Q45.** Does the lesson contain questions that test understanding beyond memorizing algorithm templates?
- **Q46.** Can students identify errors in deliberately incorrect implementations?
- **Q47.** Can students explain the algorithm and its correctness aloud to an interviewer?
- **Q48.** Can students adapt the algorithm to an unfamiliar problem with different constraints?
- **Q49.** Does the lesson finish with a concise summary of recognition signals, key ideas, templates and common mistakes?
- **Q50.** Can students assess whether they have mastered the topic and identify what they need to revisit?

</details>

<details>
<summary>W1–W10 · Sliding Window</summary>

- **W1.** Does the lesson explain fixed-size and variable-size windows and how they differ?
- **W2.** Does it explain the general mathematical condition that makes shrinking a window safe?
- **W3.** Does it distinguish maximum valid window problems from minimum satisfying window problems?
- **W4.** Does it explain why some implementations use while and others use if?
- **W5.** Does it teach different ways to maintain window state, including sets, frequency dictionaries, sums and last-seen indices?
- **W6.** Does it explain how to count subarrays satisfying a condition?
- **W7.** Does it introduce the technique of calculating exactly K using at most K and at most K−1?
- **W8.** Does it compare sliding windows with prefix sums, two pointers and monotonic queues?
- **W9.** Does it explain the subtle optimization involving a historical maximum frequency in LeetCode 424?
- **W10.** Does it prove why two nested loops can still have linear complexity?

</details>

<details>
<summary>B1–B12 · Graph BFS</summary>

- **B1.** Does the lesson explain how to recognize and construct a graph from a real problem?
- **B2.** Does it explain explicit and implicit graphs?
- **B3.** Does it derive BFS from the idea of exploring increasing distances?
- **B4.** Does it prove why BFS finds shortest paths in unweighted graphs?
- **B5.** Does it explain when to mark a vertex as visited and what happens if we do it too late?
- **B6.** Does it compare BFS with DFS using the same example?
- **B7.** Does it explain single-source and multi-source BFS and derive the latter from the former?
- **B8.** Does it teach path reconstruction using parent pointers?
- **B9.** Does it explain situations where a state requires additional information beyond coordinates?
- **B10.** Does it explain when to switch to 0-1 BFS or Dijkstra’s algorithm?
- **B11.** Does it address four-directional and eight-directional movement, obstacles and disconnected components?
- **B12.** Does it explain both O(V + E) and O(rows × columns) complexity?

</details>

<details>
<summary>K1–K15 · 0/1 Knapsack</summary>

- **K1.** Does the lesson explain the original knapsack problem before introducing its variations?
- **K2.** Does it derive dynamic programming from exhaustive recursion?
- **K3.** Does it demonstrate overlapping subproblems visually?
- **K4.** Does it explain how to choose state variables and define their exact meaning?
- **K5.** Does it derive the recurrence from the available decisions?
- **K6.** Does it explain base cases and initialization in detail?
- **K7.** Does it demonstrate the progression from recursion to memoization, two-dimensional tabulation and one-dimensional optimization?
- **K8.** Does it explain why iteration order becomes important after memory optimization?
- **K9.** Does it compare 0/1 knapsack with unbounded knapsack?
- **K10.** Does it distinguish reachability, counting, minimization and maximization problems?
- **K11.** Does it explain exact-capacity versus at-most-capacity formulations?
- **K12.** Does it demonstrate how to transform apparently unrelated problems into knapsack problems?
- **K13.** Does it explain multidimensional knapsack?
- **K14.** Does it teach solution reconstruction?
- **K15.** Does it explain pseudo-polynomial complexity and when alternative approaches are preferable?

</details>
