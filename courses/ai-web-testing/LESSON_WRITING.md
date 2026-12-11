# Writing practical QA lessons

Write for a tester who can investigate a checkout bug and may be opening a Python test for the first time. Spend the explanation where that tester has a decision to make. The examples below adapt passages from the course owner's review.

## Split instructions where the learner changes tools

**Before**

> From that folder start the shop, open the URL, confirm the mug price, stop the server and return to the root.

**After**

1. **In Terminal or PowerShell**, starting in `qa-labs`, run `cd practice-shop`. Start the shop with `python3 -m app` on macOS or `py -3 -m app` on Windows. Leave this terminal open while you use the shop.
2. **In your browser**, open [the local shop](http://127.0.0.1:8765). Find **Ceramic Travel Mug**. Its catalog price should be **$49.99**.
3. **Back in the terminal**, press **Ctrl+C**. When the prompt returns, run `cd ..` to get back to `qa-labs`.

A reader returning from the browser should be able to find their place. Name the starting folder when a command depends on it. If two folders have the same name, show their paths.

## Start an explanation with a decision a tester would make

**Before**

> The variable stores a locator. The final assertion checks visibility.

**After**

> Suppose the mug appears in the catalog with the wrong price. Would this test still pass?
>
> Read the last line first. `expect(heading).to_be_visible()` waits for a visible heading. Now look at the line that defines `heading`. It tells Playwright to look for a heading named “Ceramic Travel Mug”. Which line would notice if the price underneath changed?

Give the learner time to predict. Then let them test their reading by changing the expected name to “Missing mug” and finding that name in the failure output. Introduce terms such as *locator* when the learner can point to the code they describe.

## When asking learners to use AI, show the conversation and the edit

**Before**

> Ask it to edit README.md so another tester can start the shop.

**After**

> In the Codex or Claude Code conversation you opened for `qa-labs`, send this message if you tested on Windows:
>
> “Edit README.md in the repository root. Add a ‘Run the shop on Windows’ section. I started in qa-labs, ran cd practice-shop, then ran py -3 -m app in PowerShell. Write those steps for the next tester and include the address I opened, http://127.0.0.1:8765.”
>
> Back in your terminal, run `git diff -- README.md` from `qa-labs`. Find the added lines beginning with `+`. Do they give the same folder and command that worked for you?

For a cross-platform lab, supply a prompt for each platform when the commands differ. Make the first interaction easy to imitate and give the learner a way to judge the result independently.

## Explain who needs the evidence and what they can learn from it

**Before**

> Before sharing it with your tutor, remove the account and token. Save your redacted line for the hand-in.

**After**

> Imagine checkout failed and you want the coding assistant you just used to help investigate. In your notes, copy the fictional log line from the exercise. Remove the account and token fields. A real account could identify a shopper, and a real token could grant access to their account.
>
> Keep the status code and product ID. Someone reading your report can now tell how the server responded and which product was involved. Save that edited line with your PR link so a reviewer can see what you chose to share.

Introduce the helper before referring to it. A coding assistant working in the repository and a tutor introduced in a later lesson are different audiences. Explain a term such as *redaction* through the action the learner just took.

## Turn “check your work” into something observable

**Before**

> Can you find the reviewed setup command?

**After**

> After pulling `main`, open `qa-labs/README.md` on your laptop. Find the section you added earlier. On macOS it should tell the reader to open `practice-shop` and run `python3 -m app`. On Windows, look for `py -3 -m app` in that folder. Seeing those instructions here confirms your merged edit reached your local copy.

Name the artifact, where to inspect it, and what counts as success. Check that the conclusion follows from the evidence. A visible mug heading proves the heading appeared. Verifying its price requires reading the displayed amount.

## Review the draft

Read one exercise as if you had just switched back from another window. Can you find your next action, carry it out with what the lesson has already introduced, and recognize the result? If a paragraph answers several different questions, split it at the point where the learner needs to act.

When sharing a lesson revision, give the reviewer a direct local lesson link so they can try it before merging. For example, [preview lesson 1.3 locally](http://localhost:8000/courses/ai-web-testing/#m01-l03). The local server must serve the checkout containing the revision.
