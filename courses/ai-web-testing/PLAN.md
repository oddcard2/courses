# AI-Assisted Web Testing for QA Engineers

## Goal

Help manual QA engineers use AI to understand and review test code, verify shop behavior with Python and Playwright, and recommend whether to release. Allow 60–80 hours including labs and the capstone. The [project plan](https://github.com/oddcard2/qa_course/blob/main/PLAN.md) describes the practice shop and course milestones.

## Status

Statuses are `planned`, `draft`, `review`, `done`, and `rework`. A person approves a lesson before it moves to `done`.

### Module 1 · GitHub and AI setup

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m01-l01 | Start here | review | Tour the course and try a scenario self-check. |
| m01-l02 | Use self-checks to decide when to continue | review | Use answer explanations, lab evidence, and worked solutions. |
| m01-l03 | Set up your QA repository and open your first pull request | planned | GitHub lab with Codex or Claude Code. |
| m01-l04 | Ask your AI tutor about a lesson | planned | Source links, a focused question, and a fresh chat. |

### Module 2 · AI-assisted test design

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m02-l01 | Read the checkout requirements | planned | Derive expected results from the spec. |
| m02-l02 | Review and prioritize AI-drafted test cases | planned | Check assumptions and prioritize boundary and negative cases. |

### Module 3 · Exploratory testing and documentation

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m03-l01 | Write a charter and explore the shop | planned | Gather observations in a focused session. |
| m03-l02 | Turn observations into bug reports | planned | Connect steps, behavior, and evidence. |

### Module 4 · QA harness and browser automation

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m04-l01 | Set up pytest, reset, and traces | planned | Configure reproducible runs and diagnose a setup error. |
| m04-l02 | Read and run a Python Playwright test | planned | Introduce Python syntax, fixtures, locators, and assertions in context. |
| m04-l03 | Draft and review a browser regression with AI | planned | Run the same assertion with the defect present and corrected. |

### Module 5 · API testing

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m05-l01 | Verify checkout through the API and browser | review | First complete lesson for local milestone review. |
| m05-l02 | Review API assertions against the contract | planned | Check status, response fields, and resulting shop state. |

### Module 6 · Intermittent failures

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m06-l01 | Use traces and network evidence to investigate | planned | Distinguish a product race from an unreliable test. |
| m06-l02 | Control response order and add a regression check | planned | Reproduce and verify an out-of-order cart update. |

### Module 7 · Capstone

| ID | Lesson | Status | Notes |
| --- | --- | --- | --- |
| m07-l01 | Plan coverage from a feature brief | planned | Choose which checks belong at the browser and API levels. |
| m07-l02 | Submit and review a release recommendation | planned | Submit tests, evidence, an AI review, and a recommendation in a PR. |

## Decisions

- 2026-12-05 · The shell uses two short orientation lessons so learners can try the self-check and move between available lessons. Keep future lessons in the map as planned.
- 2026-12-05 · Place the first complete checkout lesson at the start of API testing. It brings together a manual request, an API check, and a browser regression after the learner has met the harness.
- 2026-12-05 · Use shared quiz explanations and ordinary lesson navigation. Learners decide whether they are ready to continue.
- 2026-12-05 · Use the existing shop panel for saved-order evidence and a small, downloadable browser test for the shipping assertion exercise. Keep the walkthrough behind its own reveal.
