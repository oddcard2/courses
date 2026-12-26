Create the next lesson for the Python Coding Interview Preparation course in the oddcard2/courses GitHub repository.

## 1. Select the lesson

- Start from the latest main branch.
- Read the repository AGENTS.md and all relevant instructions and tracking documents in courses/python-interview/.
- Read LESSON-GUIDE.md, REVIEW.md, PLAN.md and assignments.md carefully.
- Select the first planned lesson in curriculum order that has not already been implemented or assigned to an open PR.
- Announce the selected lesson and proceed without requesting confirmation.

## 2. Create the lesson

Follow LESSON-GUIDE.md and use the three existing pilot lessons as quality references.

Pay particular attention to:
- Deep, intuitive theory and mathematical reasoning.
- Teaching students how to discover solutions independently.
- Exploring alternative approaches and constructing counterexamples.
- Interactive step-by-step visualizations with editable inputs.
- Correctness proofs and complexity analysis.
- Python implementation techniques, hidden performance costs and debugging exercises.
- Progressive LeetCode practice, hints and complete Python solutions.
- Independent problem-solving assessments and adaptation to changed constraints.

Preserve the existing website design, functionality, saved progress and course architecture. Extend the implementation wherever necessary to support the new lesson.

## 3. Execute the mandatory four-agent workflow

Act as the coordinator. Use four distinct agents as specified in LESSON-GUIDE.md.

Agent A — Create the lesson and run tests.

Agent B — Independently review the initial lesson, score every applicable review question and recommend improvements.

Agent A — Implement the first round of improvements and rerun tests.

Agent C — Independently review the revised lesson, score every applicable question and recommend further improvements.

Agent A — Implement the second round of improvements and rerun tests.

Agent D — Independently evaluate the final lesson, calculate the final scores and verify the implementation.

Each reviewer must start with a fresh context and must not see previous reviews, scores or author explanations before completing their own assessment.

Do not substitute self-review for independent agent reviews.

## 4. Meet the quality criteria

- Overall weighted score ≥ 90/100.
- Theory and conceptual depth ≥ 3.5/4.
- Teaching how to think ≥ 3.5/4.
- Every other category ≥ 3.0/4.
- Every applicable individual question ≥ 2/4.
- Zero unresolved critical correctness issues.

Use the approved scoring methodology. Create appropriate topic-specific review questions for the new lesson and keep them consistent across all reviews.

If the final lesson misses a quality target, address the weaknesses and obtain fresh independent verification.

## 5. Save the review history

Create the following documents in the course repository:

```text
reviews/<lesson-id>/
    review-1.md
    review-2.md
    final-review.md
    comparison.md
```

Include individual question scores, category scores, evidence, identified weaknesses, implemented improvements and remaining issues.

## 6. Verify and deliver

- Run all existing and newly added automated tests.
- Verify Python solutions against independent reference implementations.
- Test all interactive elements in desktop and mobile layouts, in light and dark modes.
- Check for regressions in existing lessons.
- Update all required course tracking documents.
- Commit the changes and open a GitHub pull request.

Do not merge the pull request or mark the lesson as human-approved.

## 7. Final report

Provide:
- The selected lesson and its learning objectives.
- A summary of implemented content and interactive features.
- The selected LeetCode problems.
- A comparison table of scores across all three reviews.
- The most significant improvements made during each iteration.
- Test results and remaining limitations.
- Links to the pull request and review documents.

Work autonomously through the entire workflow. Do not stop after planning, initial implementation or the first review. Complete the lesson, both improvement iterations and final independent verification before delivering the result, unless genuinely blocked.
