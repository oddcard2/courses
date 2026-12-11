# AI-Assisted Web Testing for QA Engineers

## Goal

Help manual QA engineers use AI to understand and review test code, verify shop behavior with Python and Playwright, and recommend whether to release. Allow 66–88 hours including labs and the capstone. The [project plan](https://github.com/oddcard2/qa_course/blob/main/PLAN.md) describes the practice shop and course milestones.

## Status

Statuses are `planned`, `draft`, `review`, `done`, and `rework`. A person approves a lesson before it moves to `done`.

### Module 1 · GitHub and AI setup

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m01-l01 | Start here | review | Tour the course and try a scenario self-check. |
| m01-l02 | Use self-checks to decide when to continue | review | Use answer explanations, lab evidence, and worked solutions. |
| m01-l03 | Set up your QA repository and open your first pull request | review | Setup now has location cues, a starter tree and a catalog checkpoint. Platform-specific prompts guide the README edit and diff review. Learners prepare a fictional log for their coding assistant and verify the shop launch instructions in their local README after merging. Codex pilot verified the starter files, README edit and staged diff. Verified the reviewed README on local main after the learner PR merged. |
| m01-l04 | Ask your AI tutor about a lesson | review | Check two shipping fees against the cited rule and carry a verified answer into a fresh chat. |

### Module 2 · AI-assisted test design

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m02-l01 | Read the checkout requirements | review | Derive expected results from the spec. |
| m02-l02 | Review and prioritize AI-drafted test cases | review | Check assumptions and prioritize boundary and negative cases. |

### Module 3 · Exploratory testing and documentation

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m03-l01 | Write a charter and explore the shop | review | Gather observations in a focused session. |
| m03-l02 | Turn observations into bug reports | review | Connect steps, behavior, and evidence. |

### Module 4 · QA harness and browser automation

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m04-l01 | Set up pytest, reset, and traces | review | Create test dependencies, pytest configuration, and fixtures for shop startup, reset, and Playwright. Diagnose a setup error. |
| m04-l02 | Read and run a Python Playwright test | review | Trace the heading assertion and predict, run, break and restore the catalog test. |
| m04-l03 | Draft and review a browser regression with AI | review | Give the coding assistant a test file path and the relevant section of the spec. Run the same assertion with the defect present and corrected. |
| m04-l04 | Use an agent skill to review a Playwright test | review | Turn the review prompt into a repository skill, invoke it in a fresh chat, and score a weak test, a sound test and a case with missing requirements. |

### Module 5 · API testing

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m05-l01 | Verify checkout through the API and browser | review | Links to tutor orientation. Compare order and stock effects and keep the planted failure trace. |
| m05-l02 | Review API assertions against the contract | review | Check status, response fields, and resulting shop state. |

### Module 6 · Intermittent failures

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m06-l01 | Use traces and network evidence to investigate | review | Distinguish a product race from an unreliable test. |
| m06-l02 | Control response order and add a regression check | review | Reproduce and verify an out-of-order cart update. |

### Module 7 · Capstone

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m07-l01 | Plan coverage from a feature brief | review | Prioritize unit, API and browser checks for a same-tab cart reload. |
| m07-l02 | Submit and review a release recommendation | review | Submit tests, diagnose a failed check, verify review findings and justify a release decision. |
| m07-l03 | Optional: evaluate a shop support assistant | review | Add 2–3 elective hours. Grade repeated answers against reference facts and review grader disagreements. |

## Decisions

- 2026-12-11 · Use the coding assistant already introduced in lesson 1.3 for its log-sharing scenario. Lesson 1.4 introduces the personal tutor.

- 2026-12-11 · In lessons 1.3 and 4.2, group setup steps by working location and introduce the assertion through a concrete bug the learner can reason about.

- 2026-12-06 · Allow 66–88 core hours for product-change review, accessibility, three-case skill evaluation, SQL and CI diagnosis. The elective is additional. Verify the learner setup and live tool paths separately from content rendering.

- 2026-12-06 · Teach agent skills after the first Playwright review. Include two short review examples so the owner can preview the lesson before the earlier Module 4 labs are available.

- 2026-12-06 · Learners start with the shop and its requirements. They create their harness files in Module 4 and write their API and browser tests in lesson 5.1. The project harness is a maintainer reference.

- 2026-12-06 · Put the public GitHub source URL inside the checkout tutor prompt so learners can paste the full prompt in one step. Name lessons 1.3 and 4.1 where checkout assumes the learner already has a local QA repository and a configured harness.

- 2026-12-05 · The shell uses two short orientation lessons so learners can try the self-check and move between available lessons. Keep future lessons in the map as planned.
- 2026-12-05 · Place the first complete checkout lesson at the start of API testing. It brings together a manual request, an API check, and a browser regression after the learner has met the harness.
- 2026-12-05 · Use shared quiz explanations and ordinary lesson navigation. Learners decide whether they are ready to continue.
- 2026-12-05 · Use the existing shop panel for saved-order evidence. Keep the walkthrough behind its own reveal.
