# AI-Assisted Web Testing for QA Engineers

Read the [repository rules](../../AGENTS.md) first, then this course's [plan](PLAN.md), [tasks](TASKS.md), [feedback](FEEDBACK.md), and [session log](LOG.md).

## The course

- **Goal** Use AI to help design, write, and review tests for a local practice shop. Verify the results and make an evidence-based release recommendation.
- **Audience** Manual QA engineers who can test from requirements, write cases, report bugs, and use a command line. Assume no programming experience.
- **Shape** Seven modules in order, 66–88 hours including labs and the capstone. Support Windows PowerShell and macOS Terminal. Write in plain English and introduce code concepts as learners need them.

## Lesson structure

Use the [lesson-writing guide](LESSON_WRITING.md) when drafting or reviewing learner-facing content.

1. `intro` gives the outcome and explains where it fits in the shop project.
2. Named sections explain the idea and guide the learner through a worked example or lab. Use the [shared components](../../shared/COMPONENTS.md).
3. `quiz` gives a short scenario-based self-check. Explain each answer option. For practical work, include the observable result or a rubric and keep the worked solution behind an explicit reveal.
4. `next` helps learners decide whether to review or continue. Leave the engine's lesson navigation available regardless of quiz score.

The first complete checkout lesson will be the model for later lessons once a person approves it.

## Technical notes

- Use the shared engine and its relative paths. Keep `storeKey` as `ai-web-testing` after publication. Bump the catalog version when lesson files change.
- Use Python, `pytest-playwright`, and the synchronous Playwright API for browser and API labs. Use written requirements for expected behavior, reset shop state, and use fictional data and simulated checkout.
- Supply the practice shop app and spec from [oddcard2/qa_course](https://github.com/oddcard2/qa_course). Learners create their own harness files and tests. Use the project repository’s reference harness to verify the lessons. That repository owns the overall project plan and task dependencies.
- Keep any lesson widget styles in `assets/ai-web-testing.css`.
