# AI-Assisted Web Testing for QA Engineers: feedback

Write your comments here: anything about a lesson, a widget, a question or the course as a whole. Add a new entry at the bottom with the next number. Agents never change your text; they only fill in the Status and Resolution lines (see `/AGENTS.md` → "Tracking file formats").

Template:
```
## F-001 · YYYY-MM-DD · your name · lesson id (or "course")
What you noticed or want changed.
Status: new
Resolution:
```

## Entries

## F-001 · 2026-12-06 · course owner · m05-l01

> Why there is no link in the QA tutor prompt: "Be my QA tutor. Open [paste the lesson source link] "?

Status: done (PR #59)

Resolution: Put the public lesson URL inside the prompt and update the instructions to paste the whole prompt.

## F-002 · 2026-12-06 · course owner · m05-l01

> I think this lesson depends on several previous lessons and it's difficult to review it not having previous lessons.

Status: done (PR #59)

Resolution: Name the learner repository and harness lessons where checkout setup begins. Record the limits of reviewing lesson 5.1 before those earlier lessons are available.

## F-003 · 2026-12-06 · course owner · m05-l01

> "Checkout lab" is not working, nothing changes after clicking

Status: done (PR #59)

Resolution: Highlight the self-check panel when the navigation link targets it and name the panel in the lesson.

## F-004 · 2026-12-06 · course owner · m05-l01

> "Give your coding assistant the starter file, the pricing requirement, and this prompt" - I think it may be not enough for some students to understand what to do, for example how to give starter file and the pricing requirement (should they be paths to files or attachments), will we have explanation for such actions in previous lessons?

Status: done (PR #59)

Resolution: Put both paths and the requirement section in the prompt. Explain how to share the text in a chat without repository access. Plan a first example in lesson 1.3 and practice with a test and spec in lesson 4.3.

## F-005 · 2026-12-06 · course owner · m05-l01

> "The API is already returning 500 cents for shipping. The planted browser defect appears in **Checkout review**, before an order is placed. Test that visible review with one mug and no promo." - I think some students won't understand what the defect is here. And it's not clear why we should download some ready test file and don't create it ourself.

Status: done (PR #59)

Resolution: State the expected and observed browser fees. Explain the starter’s visibility check and the assertion the learner adds.

## F-006 · 2026-12-06 · course owner · m05-l01

> "Give the diff and requirement back to AI for review." - why we should copy diff, I think agent can create diff

Status: done (PR #59)

Resolution: Ask the coding assistant to run the file-specific diff and read the pricing requirement. Keep the learner’s own diff inspection and explain the fallback for a chat without repository access.

## F-007 · 2026-12-06 · course owner · m05-l01

> Is it created in previous lessons? If it's then it should be already in the repo. If it isn't created then I don't understand why? It looks strange that we use some ready file and don't create everything from scratch.

Status: done (PR #59)

Resolution: Have learners create the test in lesson 5.1 using their Module 4 harness. Run their first draft with a visibility check, then strengthen it with a shipping assertion.

## F-008 · 2026-12-06 · course owner · course

> We should create everything for tests in this course including harness files and the code itself

Status: accepted (T-005)

Resolution: Specify a learner-authored harness in Module 4. Lesson 5.1 now has learners write both checkout API tests and the browser regression in their own repo.

## F-009 · 2026-12-06 · course owner · m05-l01

> "paste the diff output and the **Pricing and checkout** section into the chat." - I think it's better to mention to use fresh chat for review
> Also there is no information about what to do if review agent has found any issues. The lesson just ends.

Status: done (PR #59)

Resolution: Ask for review in a fresh chat and guide learners through checking each finding, fixing or explaining it, and rerunning both versions of the test.

## F-010 · 2026-12-06 · course owner · course

> Btw is the course going to teach students how to use skills for AI agent? If it isn't, I think we should try to add the lesson about it because it's important, what do you think?

Status: done (PR #59)

Resolution: Add lesson 4.4 on creating and invoking a Playwright review skill in Codex or Claude Code.

## F-011 · 2026-12-11 · course owner · m01-l03, m04-l02

> I started reading the course text and it's too difficult to read it. The style is boring with too short explanation.

Status: done (PR #79)

Resolution: Split setup by working location and use the catalog heading test to explore what a passing assertion proves.

## F-012 · 2026-12-11 · course owner · m01-l03

> "Before sharing it with your tutor" - what tutor? There was no information before about any tutor.
> "Can you find the reviewed setup command?" - I don't understand

Status: done (PR #80)

Resolution: Explain which log fields help the coding assistant, why the learner keeps the edited line and what to find in the local README after pulling main.

## F-013 · 2026-12-11 · course owner · m01-l03

> "Ask it to edit `README.md` so another tester can start the shop. " - it's not clear what to do here.

Status: done (PR #80)

Resolution: Name the conversation, supply a prompt for each platform, and show how to inspect the actual edit.
