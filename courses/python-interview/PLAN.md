# Python Coding Interview Prep

Experienced Python programmers practice selecting an algorithm, justifying it and adapting it when constraints change. The self-paced plan covers 36 core lessons and four electives.

| ID | Lesson | Status |
|---|---|---|
| m01-l01 | Hash tables and counting | review |
| m01-l02 | Two pointers and k-sum | review |
| m01-l03 | Prefix sums and differences | planned |
| m01-l04 | Fixed windows and fingerprints | planned |
| m01-l05 | Variable windows | review |
| m02-l01 | Binary search on positions | planned |
| m02-l02 | Binary search on answers | planned |
| m02-l03 | Sorting and intervals | planned |
| m03-l01 | Stacks and parsing | planned |
| m03-l02 | Monotonic stacks | planned |
| m03-l03 | Linked lists and cycles | planned |
| m03-l04 | Heaps and selection | planned |
| m03-l05 | Matrix simulation | planned |
| m03-l06 | Bit manipulation | planned |
| m04-l01 | Tree DFS and recursion | planned |
| m04-l02 | Tree levels and BST order | planned |
| m04-l03 | Grid search and multi-source BFS | review |
| m04-l04 | Graph modeling and reachability | planned |
| m04-l05 | Dependencies and cycles | planned |
| m04-l06 | Connectivity and spanning trees | planned |
| m04-l07 | Weighted paths | planned |
| m05-l01 | Backtracking and enumeration | planned |
| m05-l02 | Backtracking with constraints | planned |
| m05-l03 | Greedy reasoning | planned |
| m06-l01 | DP 1 · From recursion to a recurrence | planned |
| m06-l02 | DP 2 · Grids and layered paths | planned |
| m06-l03 | DP 3 · Subsequences and alignment | planned |
| m06-l04 | DP 4 · Single-use choices | review |
| m06-l05 | DP 5 · Reuse, order and cost | planned |
| m06-l06 | DP 6 · Splitting strings | planned |
| m06-l07 | DP 7 · State transitions | planned |
| m06-l08 | DP 8 · Intervals and games | planned |
| m07-l01 | Data structure design | planned |
| m07-l02 | Tries and prefix search | planned |
| m07-l03 | Blind interviews I · Choosing a strategy | planned |
| m07-l04 | Blind interviews II · Adapting a solution | planned |
| m08-l01 | Divide and conquer | planned |
| m08-l02 | Range queries and updates | planned |
| m08-l03 | Arithmetic and number theory | planned |
| m08-l04 | Bitmask DP and minimax | planned |

## Decisions

Retain PatternLab’s standalone lab interface and three pilot slots. Use stable catalog IDs for links. Each lesson has one or two Easy warm-ups and enough Medium problems to reach six. Premium alternatives share credit with their free counterparts. Students submit on LeetCode and mark progress locally.

See [the assignment list](assignments.md) for links, reasoning prompts and widget ideas.

## Pilot revision · 2026-12-25

The [review standard](REVIEW.md) applies to future lessons. The [first review](PILOT-REVIEW.md) covers the three lessons on main at db79399. All three remain in review pending learner feedback.

- m01-l05 uses a file budget to derive the moving boundary and then changes the objective to minimum length and counting.
- m04-l03 compares two routes through the same warehouse before introducing a queue, multiple sources and state expansion.
- m06-l04 starts with value maximization and recovers an optimal subset before compressing the table.

New visits open Theory. Keep existing numeric routes for bookmarked labs and saved progress. Each lesson has four checks and a transfer challenge. The two optional Premium problems still share credit with their free alternatives.
## Decisions · Independent attempts · 2026-12-25

Catalog version 3 keeps m01-l05, m04-l03 and m06-l04 in review. Each retains four scored checks and six LeetCode slots. Exit exercises and nine mixed interviews are separate from completion credit. The mixed route hides lesson labels and asks for reasoning before showing help. The optional mock lasts 40 minutes. A learner tests Python externally and rates the evidence. Selected-line exercises simulate behavior in the browser.

The same local storage key preserves existing credit. The first recorded quiz choices and new attempts are separate from current progress. Revisit missing or prompted work after one day. Independent attempts use 3, 7 and 14 days. Treat these intervals as defaults to evaluate with learners. See the [three-round comparison](PILOT-REVIEW-V3.md).

## Decisions · Lesson authoring · 2026-12-26

Use [the lesson guide](LESSON-GUIDE.md) to plan new lessons, implement the PatternLab interactions and record reviews. [REVIEW.md](REVIEW.md) remains the source for question wording and weights. Keep new topic diagnostics separate from the weighted total. No pilot approval or catalog status changed.

## Decisions · Four-agent lesson reviews · 2026-12-26

Follow the [four-agent workflow](LESSON-GUIDE.md#four-agent-workflow) for new lessons. One author owns both revisions. Three fresh reviewers independently assess the draft, first revision and final candidate. Keep per-lesson [review history](LESSON-GUIDE.md#review-history) and evaluate the [quality criteria](LESSON-GUIDE.md#quality-criteria) separately from learner evidence and human approval.

## Decisions · Starting the next lesson · 2026-12-26

Use [NEW-LESSON-PROMPT.md](NEW-LESSON-PROMPT.md) for the full instructions. To start a new agent session, paste the following prompt.

> In `oddcard2/courses`, read and follow `courses/python-interview/NEW-LESSON-PROMPT.md` on the latest `main`. Create the next lesson, complete the four-agent review process, and open a PR for human approval.

## Decisions · Hash tables and counting · 2026-12-27

Catalog version 6 adds [m01-l01](lessons/m01-l01.js) in storage slot 4. Display lessons in curriculum order, opening Theory for m01-l01 on a first visit. Keep saved routes, pilot slots 1–3, the original mixed interview indices and `patternlab.course.v1` stable. The four lessons now offer 24 credited practice slots. The exit exercises, optional variants and 11 mixed interviews carry no completion credit.

Ask which facts about earlier items a later lookup needs. Use the pair trace to test update order, the word comparison to test key design and the parcel exercise to test a new matching rule. See the [review comparison](reviews/m01-l01/comparison.md). Human approval and delayed learner evidence remain open.

## Decisions · Two pointers and k-sum · 2026-12-27

Catalog version 9 adds [m01-l02](lessons/m01-l02.js) in storage slot 5. It follows Hash tables and counting in the sidebar. The previous lesson now links directly to it. Keep numeric slots 1–4, mixed interview indices 1–11 and `patternlab.course.v1` stable. The five lessons offer 30 credited practice slots. The two new interviews, Clock agreement and Clock drift, carry no completion credit.

Start by asking which pairs one comparison settles. Use the pair table to justify the count, the suffix traces to distinguish index combinations from unique value results, and the gap exercise to test the direction of a new boundary. If the final algorithm hint remains visible during coding, the learner records implementation as prompted or missing. Retain the original ratings on completed attempts.

See the [independent reviews and revisions](reviews/m01-l02/comparison.md). The lesson stays in review pending learner checks under T-011 and T-005 and human approval.
