# AI-Assisted Web Testing for QA Engineers · Session log

Newest entry first.

## 2026-12-13 · Codex · branch ai-web-testing/qa-026-review-2-1 · PR #85
Done: Piloted the pricing prompt in ChatGPT and Claude. Added checks for conflicting cart descriptions and unsupported uniqueness claims. Exercised the quiz, reveal and map link in four browser configurations.
Next: Owner reviews the four predictions and tutor exercise.

## 2026-12-13 · Codex · branch ai-web-testing/qa-025-review-1-4 · PR #83
Done: Revised the fresh-chat handoff to ask for two discounted subtotals and source-backed fees. The learner checks the draft for leaked answers before sending it.
Next: Owner reviews the two-cart exercise.

## 2026-12-12 · Codex · branch ai-web-testing/qa-025-review-1-4 · PR #83
Done: Added a one-sentence request for the current tutor to draft a handoff. Learners compare it with their source notes before using it in a fresh chat and checking the new answer.
Next: Owner reviews the handoff exercise.

## 2026-12-12 · Codex · branch ai-web-testing/qa-025-review-1-4 · PR #83
Done: Replaced “threshold wording” in the quiz with a check at exactly $50.00. The exercise names both subtotals and the feedback quotes the shipping rule.
Next: Owner reviews the quiz.

## 2026-12-12 · Codex · branch ai-web-testing/qa-025-review-1-4 · PR #83
Done: Corrected the learner’s source-check link to open the rendered checkout lesson on GitHub Pages. Clicked it from the local preview and verified the heading and fee rule in the new tab.
Next: Owner reviews the revised link.

## 2026-12-11 · Codex · branch ai-web-testing/qa-025-review-1-4 · PR #83
Done: Reviewed the tutor exercise and its prerequisites. Verified the fee comparison reveal, quiz feedback, reset and responsive layout in both themes.
Next: Owner previews lesson 1.4 and reviews the tutor handoff.

## 2026-12-11 · Codex · branch ai-web-testing/qa-024-review-4-2 · PR #82
Done: Audited lesson 4.2 against the five lesson-writing rules. Added platform-specific runs, editor and terminal cues, a tutor prompt, and a teammate-facing evidence check.
Next: Owner previews the revised lab.

## 2026-12-11 · Codex · branch ai-web-testing/qa-023-writing-guide · PR #81
Done: Added a lesson-writing guide with five before-and-after examples from the course owner’s review. Linked it from the course instructions.
Next: Use the guide when drafting and reviewing lesson changes.

## 2026-12-11 · Codex · branch ai-web-testing/qa-021-lesson-readability · PR #79
Done: Revised lessons 1.3 and 4.2 in response to F-011. Bumped the catalog version.
Next: Course owner reviews the rewritten lessons in the PR.

## 2026-12-06 · Codex · branch ai-web-testing/qa-014-capstone
Done: Corrected the reload sequence, added a fresh-session review prompt and clarified failed-check evidence.
Pilot: The planted restore failed on the displayed amounts and the corrected build passed. The private learner PR records the rubric assessment.
Next: Complete the independent learner sign-off and hosted pilot check for T-010.

## 2026-12-06 · Codex · branch ai-web-testing/qa-012-tutor-onboarding
Done: Linked checkout to lesson 1.4. Added a source-retrieval prompt, a public fallback URL and a fresh-chat question about a discount crossing the threshold.
Verified: Chromium followed the checkout link into orientation at 390 and 1280 px in light and dark themes without horizontal overflow or console errors. The published checkout body matched main byte for byte.
Verified: ChatGPT cited the GitHub file and Claude cited the Pages fallback. Both identified “Checkout requirement,” checked both threshold amounts and applied the post-discount rule in a fresh chat. T-003 is complete in PR #64.

## 2026-12-06 · Codex · branch ai-web-testing/qa-009-github-onboarding
Done: Piloted lesson 1.3 on macOS through review of the [private learner PR](https://github.com/oddcard2/qa-009-onboarding-pilot/pull/1). Restricted staging to the starter files after the shop run produced bytecode.
Verified: Chromium showed the mug at $49.99. The revised lesson rendered at 390 and 1280 px in both themes without horizontal overflow or console errors.
Verified: The learner clone fast-forwarded to the PR merge commit (3d40d65). Its README matched the reviewed commit. T-001 is complete in PR #65.

## 2026-12-06 · Codex · branch ai-web-testing/qa-017-curriculum-audit · PR #60
Done: Added the learner path from setup to capstone, expanded the checkout and skill labs, and added an optional evaluation lab. Adjusted core time to 66–88 hours.
Verified: Local Playwright exercised the 19 catalog lessons and quiz feedback at 390 and 1280 px in both themes; the SQL example returned the expected order and stock delta.
Next: Pilot the lessons under T-001, T-003, T-005 and T-007 through T-010. The private capstone comparison is tracked in QA-015.

## 2026-12-06 · Codex · branch ai-web-testing/qa-007-course-review · PR #59
Done: Added lesson 4.4 on creating and using a Playwright review skill in a fresh chat (F-010, T-006). Linked it from lesson 5.1.
Verified: Chromium passed the course map link, lesson examples, quiz, and checkout link at 390 px and 1280 px in both themes. A local Codex app-server `skills/list` call discovered the example in a temporary Git repository. Checked the Claude Code paths and invocation against its official guide.
Next: Review lesson 4.4 with the other QA-007 changes. Build the preceding Module 4 labs in T-005.

## 2026-12-06 · Codex · branch ai-web-testing/qa-007-course-review · PR #59
Done: Added the public tutor link, named prerequisites, and clarified how to find the self-check panel (F-001 to F-003). The practice shop now outlines that panel after navigation.
Done: Added the file paths and spec section to the browser-test prompt. Planned earlier practice in lessons 1.3 and 4.3 (F-004).
Done: Specified the shipping mismatch and the purpose of the starter. Updated the review prompt to ask the coding assistant to read the diff and spec in the repository (F-005 and F-006).
Done: Replaced the supplied tests with authoring exercises and recorded the learner-built harness plan (F-007 and F-008). Added fresh-chat review and steps to act on findings (F-009).
Verified: Both lesson pages passed Chromium checks at 390 px and 1280 px in both themes, including the revised review instructions. Fresh test drafts ran against the reference harness, including the expected browser fail and pass.
Next: Human review of the QA-007 pull requests. Write and verify the Module 4 lessons in T-005.

## 2026-12-05 · Codex · branch ai-web-testing/qa-006-checkout-lesson · PR #45
Done: Added lesson 5.1 with a tutor prompt, manual and automated checkout checks, a browser exercise, a quiz, and a separate walkthrough. T-002 moves to Done and T-003 to todo.
Verified: The manual requests returned 201 and 409 with one saved order. The API tests passed, and the revised browser test failed at $0.00 and passed at $5.00. The lesson and walkthrough passed Chromium checks at both widths in both themes.
Next: QA-007 is the course owner's local walkthrough. T-003 covers the dedicated ChatGPT and Claude tutor access checks.

## 2026-12-05 · Codex · branch ai-web-testing/qa-003-shell · PR #44
Done: Added the shared-template shell, hub and README entries, seven-module map, and two orientation lessons with feedback and navigation.
Verified: Chromium passed at 390 px and 1280 px in light and dark mode, including quiz feedback and lesson navigation.
Next: Build the GitHub onboarding lab (T-001) and first complete checkout lesson (T-002).
