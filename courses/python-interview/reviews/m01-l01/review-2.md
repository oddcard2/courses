# m01-l01 · Hash tables and counting · Review 2

Agent C, independent reviewer · 2026-12-26 · First revision of `oddcard2/courses` at `47cb3aec7d18ccc6f8ee9de3e8e0287b4ae6c6dd`. Reviewed an isolated export without earlier evaluations or change notes. [Approved rubric](../../REVIEW.md) at `779cd8a`, [lesson guide](../../LESSON-GUIDE.md) and [topic questions](topic-questions.md). All 50 general questions and ten diagnostics apply. Assume Python fluency and no earlier lesson. Q44 considers combinations with techniques introduced earlier in this lesson and familiar Python operations.

**96.1880/100 editorial score. Topic mean 3.9/4.** No unresolved critical correctness issue found. The most useful revisions concern valid alternatives in the method chooser, inspecting an actual failed update and preserving discovery before a reveal. Human approval and delayed learner evidence remain outstanding.

## Score calculation

| Category | Weight | Items | Sum / maximum | Mean /4 | Points |
|---|---:|---:|---:|---:|---:|
| Theory and conceptual depth | 25 | 8 | 31/32 | 3.8750 | 24.21875 |
| Teaching how to think | 25 | 9 | 35/36 | 3.8889 | 24.30556 |
| Worked examples | 15 | 6 | 22/24 | 3.6667 | 13.75000 |
| Interactive visualizations | 10 | 7 | 27/28 | 3.8571 | 9.64286 |
| Python implementation and tricks | 10 | 6 | 23/24 | 3.8333 | 9.58333 |
| Practice problems and solutions | 10 | 8 | 31/32 | 3.8750 | 9.68750 |
| Knowledge assessment and interview readiness | 5 | 6 | 24/24 | 4.0000 | 5.00000 |

Checks below use exact fractions. Points equal weight times sum divided by maximum. The separate diagnostic sum is 39/40.

| Criterion | Observed | Status |
|---|---|---|
| Overall ≥ 90/100 | 193915/2016 points | Met |
| Theory ≥ 3.5 | 31/8 | Met |
| Teaching how to think ≥ 3.5 | 35/9 | Met |
| Worked examples ≥ 3 | 22/6 | Met |
| Visualizations ≥ 3 | 27/7 | Met |
| Python ≥ 3 | 23/6 | Met |
| Practice ≥ 3 | 31/8 | Met |
| Assessment ≥ 3 | 24/6 | Met |
| Each applicable question ≥ 2 | Minimum Q score 3, minimum H score 3 | Met |
| Zero unresolved critical correctness issues | 0 found in scope | Met |

## General questions

Part numbers refer to [Theory](../../lessons/m01-l01.js). Lab, checks and Python tricks use [lesson data](../../lessons/lessons.js) and [trace states](../../assets/traces.js). The [exit](../../assets/exits.js), [practice](../../assets/problems.js) and [mixed interviews](../../assets/interviews.js) are additional evidence. I credited material inside solutions only when assessing explanation quality.

| ID | Rating /4 | Learner evidence | Likely error and remedy |
|---|---:|---|---|
| Q1 | 4 | Part 1 specifies distinct indices and overlapping pairs. Part 2 prices repeated searches at the actual 100,000-scan limit. The exit repeats the need for several partners per arrival. | — |
| Q2 | 4 | The gate, covering the last A and the tally beside each ID all precede the formal prefix invariant and folded Counter code. The lab replays that picture. | — |
| Q3 | 3 | The badge and probe tables and word comparison show concrete states. Part 7 introduces compound keys and a second dimension of generated choices entirely in prose. | A learner may combine the red and blue readings before looking up the sensor. Add two columns for value-only and sensor-plus-value counts using the existing red/blue example. |
| Q4 | 4 | Part 3 states both prefix claims, initializes them, partitions new pairs by second endpoint and restores both claims. The disjoint shifts in part 7 show when indexing everything first is safe. | — |
| Q5 | 4 | Parts 2, 4, 5 and 8 derive the triangular sum, amortized growth, collision bound, emitted-pair cost and total list visits. Problem 128 accounts separately for failed tests. | — |
| Q6 | 4 | Unsorted ABA defeats run scanning. Part 4 forces colliding keys. Part 7 contrasts nearest values with equality, and Field calibration tests the ordering decision. | — |
| Q7 | 4 | The same badge task branches into membership, nearest or earliest witness, frequency and every witness. Part 6 changes the relation, then the letter-set check changes it again. | — |
| Q8 | 4 | Parts 4 and 6 explain probes, hashability and signatures locally. The exit gives direct indexing and a two-pointer elimination argument. The planned neighbor lesson is optional for the six tasks. | — |
| Q9 | 4 | Parts 1–3 ask for alternatives, extract the repeated question from the inner loop and break a smaller state. The learner repeats this process for shift readings and parcels. | — |
| Q10 | 4 | The indexed reference uses range(j). Summing earlier positions by reversing the series yields 4,999,950,000 comparisons and part 2 distinguishes streaming storage. The reference returns in debugging. | — |
| Q11 | 4 | A list of tallies, set, sorting, array and dictionary all receive reasons to consider or reject them. The exit also runs three plausible implementations. | — |
| Q12 | 4 | AAB and ABB merge under set plus total. Appending A separates them. The learner then tests latest positions and builds equal-length strings that defeat letter sets. | — |
| Q13 | 4 | Parts 1 and 4 compare live output with batch processing and 100 slots with a billion. The exit changes the modulus and 454 revisits memory versus work. | — |
| Q14 | 4 | The recurrent question shifts from equal IDs to solving y − x = 3 and tagging sensors. Beacon calibration requires detecting equality after rearranging a different equation. | — |
| Q15 | 3 | The five method choices contrast order, sparsity and direct indexing. For the sparse-stream repeat prompt I selected Frequency lookup and received “Try again” despite counts being sufficient. | A learner may reject a valid richer state. Ask which option retains the least information needed for a one-pass yes/no answer, or acknowledge counts work and ask what can be discarded. |
| Q16 | 4 | Changing the output from number of pairs to all positions forces output-sensitive work. Delaying eligibility in the login challenge changes the insertion schedule. The mixed adaptation changes counts to first indices. | — |
| Q17 | 4 | Part 2 gives a reusable way to construct merged histories. Part 8 asks which object pays for each iteration. The first two hints of 128 apply that diagnostic to a long run. | — |
| Q18 | 4 | The badge count, index gaps, rearranged labels, cross-shift readings and locker requests each have concrete numbers, a new decision and worked costs. | — |
| Q19 | 4 | A single tally precedes position dominance, key equivalence, transformed queries and the disjoint-work proof. These prepare successively harder slots through 454. | — |
| Q20 | 3 | The badge and locker examples start with failed ideas. Part 7’s optional ticket example gives all four sums and the aggregation method together. | A learner may memorize pair generation without discovering the split. First ask which search each repeated voucher repeats, then reveal the four choices, lookup and cost. |
| Q21 | 4 | Parts 3–4 compare streaming increments, combinations by frequency, sorted runs and direct indexing on the same gate log. Part 6 compares sorted and fixed-width keys. | — |
| Q22 | 4 | AAA defeats a set. The printer splits equivalent spellings and merges incompatible ones under different keys. The parcel example can hide an invalid rule behind the right final answer. | — |
| Q23 | 3 | Lockers and shifts leave substantial discovery for 128 and 454. The printer and the ready-to-run signature function give most of 49’s key before practice. | A student may copy the key without checking its limits. Add a pre-hint variation that distinguishes or ignores a field such as a batch ID and ask for the smallest pair the unchanged key merges incorrectly. |
| Q24 | 4 | The lab isolates self-matches, the word table distinguishes a split from a merge, and the parcel trace shows compensating errors. Each addresses a separate reasoning failure. | — |
| Q25 | 4 | At ABAA step 12, the old A count is 2 and the early table holds 3. Step 13 reconciles the tables while totals differ. Scrubbing and the parcel slider recover previous states. | — |
| Q26 | 4 | The lab accepts empty through twelve letters and rejects lowercase. Two editable words include empty and repeated cases. The seven parcel presets include signed, empty and all-zero inputs. | — |
| Q27 | 4 | Two lab lanes show read versus write and separate totals. The three exit rows for [1,6,4,1] end at 3, 2, 3 despite different intermediate errors. | — |
| Q28 | 4 | I checked Python lines 6 and 7 against counts, totals and narration at steps 3, 4, 12 and 13. Changing the parcel replacement updates both the displayed line and marked row. | — |
| Q29 | 3 | The lab asks for the next contributions and the key workbench waits for a click. The singleton “What to notice” text explains both divergences immediately beside the load action. | A learner can read the answer while trying to load the prediction. Keep the prompt visible and put the two-operation answer behind a comparison control or the corresponding steps. |
| Q30 | 4 | The notes specify covering the last A, trying a singleton then AAA, replacing baa with abb, and pausing before 4 to isolate multiplicity and cancellation. | — |
| Q31 | 4 | Part 3 maps the invariant onto Counter and plain dict reads and writes. Part 5 translates the dominance argument into closest_repeat. Tricks then change the value to lists. | — |
| Q32 | 4 | Python tricks compares set, setdefault, assignment and Counter on ABAA. The generator and Two Sum extension show when to change a scalar row to a list. | — |
| Q33 | 4 | Executable assertions distinguish reading a missing Counter entry from retaining a zero key. The witness generator exercises defaultdict creation on a missing subscript. | — |
| Q34 | 4 | Part 6 budgets sorting, freezing, hashing and equality. Tricks prices repeated concatenation versus append. Part 4 includes sort workspace and 454 avoids an intermediate list. | — |
| Q35 | 4 | Part 3 shows the reversed Python lines. The exit lets the learner run equal-residue and presence-only lookups and replace the selected expression. | — |
| Q36 | 3 | “Find the first bad prefix” checks a separate correct loop. Swapping the updates only in the requested lab function failed the final comparison on ('A',). The local total was still 0 while pairs returned 1. | The displayed invariant assertions can stay green for a broken implementation. Put them inside a copy of the function under test and ask the learner to swap those lines there, reporting j, old count, actual addition and expected total. |
| Q37 | 3 | The six tasks cover presence, one witness, canonical and tagged keys, distinct scans and pair frequencies. The optional Two Sum variant covers all witnesses. Direct indexing remains a choice or explanation. | A student can select an array without implementing the changed representation. Add an uncredited parcel rewrite with five counters and require tests on negative weights and repeated zeros. |
| Q38 | 4 | The order 217, 1, 49, 36, 128, 454 adds early exit, original indices, grouping, independent constraints, unique starts and multiplicities across two products. | — |
| Q39 | 4 | Before help, parts 5–8 support the witness, signature, sensor tags, disjoint work and generated sums. The 128 starter asks which values deserve a full walk without giving the predecessor test. | — |
| Q40 | 4 | Each slot has three reveals. For 128 they move from repeated walks to an absent neighbor to the full test. For 454 they move from repeated searches to grouped choices to the exact lookup. | — |
| Q41 | 4 | Folded solutions connect the decision to code and proof across all six. Examples include band division and tagged claims in 36, a unique start in 128 and a unique decomposition in 454. | — |
| Q42 | 4 | 217 contrasts early termination with converting the full list. 49 compares sorted spelling and sparse counts. 454 offers a triple loop when pair storage is too expensive. | — |
| Q43 | 4 | The six discussions extend singleton negatives, duplicate threes, empty words, box-only conflicts, repeated minima and all-zero products to distance, all witnesses, Unicode, masks, ties and tighter memory. | — |
| Q44 | 4 | Within this first lesson, 128 combines membership and a disjoint traversal, 454 combines generated pairs with frequency lookup and 49 combines sorting or direct indexing with dictionary grouping. | — |
| Q45 | 4 | The four checks ask for a marginal count, a changed equivalence relation, collision behavior and a generator’s actual savings. Feedback addresses the competing answers. | — |
| Q46 | 4 | The singleton isolates early mutation. The parcel exercise exposes two independent defects and makes a coincidentally correct final total testable at an earlier prefix. | — |
| Q47 | 4 | The spoken login challenge requests a baseline, rejection, invariant, bound and test. Mixed stages require written evidence before the worked defense. Actual learner performance remains unobserved. | — |
| Q48 | 4 | The delayed eligibility rule requires a waiting queue for a stream. Beacon calibration changes output, and Field calibration removes the justification for sorting when acquisition order matters. | — |
| Q49 | 4 | “Recall before looking” asks for the signal, state, order and failure. The folded recap gives all four, names output and key costs and redirects ordered searches. | — |
| Q50 | 4 | Quiz retries preserve initial answers. Helped and fresh practice attempts appear separately. Mixed ratings identify the first missed stage and schedule a revisit. These are self-assessments. | — |

## Separate topic diagnostics

| ID | Rating /4 | Learner evidence | Likely error and remedy |
|---|---:|---|---|
| H1 | 4 | Part 4 contrasts dense and sparse domains. The exit contrasts sorted output and bounded keys. Field calibration requires rejecting exact membership when values must be ordered. | — |
| H2 | 4 | AAB versus ABB defeats set plus total. AABBA versus ABBBA defeats latest position plus total. ABBA versus BAAB defeats counts for gap recovery. Two Sum asks for every pair. | — |
| H3 | 4 | Part 3 proves initialization, one contribution per later endpoint and termination. The lab includes empty input and repeated labels. The batch formula independently checks multiplicity. | — |
| H4 | 4 | The first singleton write changes the table at step 3 and creates a false pair at step 4. The disjoint-shift example explains when prebuilding an entire side is legitimate. | — |
| H5 | 4 | The workbench compares aba/baa and aba/abb. Part 6 proves preservation and one-to-one reconstruction, then the check changes the rule to ignore repetition. | — |
| H6 | 4 | Part 4 separates hash agreement from equality and covers nested lists, equal numeric types, probing and quadratic work. The frozen Label experiment verifies unequal and equal instances with one hash. | — |
| H7 | 3 | Part 6 gives construction, hash, equality and retained size. Problem 49 uses the vector and discusses sparse keys, but no exercise requires comparing total retained space on contrasting workloads. | Learners may budget one tuple per occurrence or assume a fixed vector always wins. Ask them to price both methods for many duplicate two-letter labels versus distinct long labels, separating total words from retained groups. |
| H8 | 4 | Part 7 solves for y − 3 and adds sensor identity. Sudoku separates rule kinds. Parcels requires complementary residues and Beacon calibration derives an index-dependent key. | — |
| H9 | 4 | Part 8 distinguishes duplicated requests from disjoint entries. Problem 128 handles duplicate minima. Problem 454 separates generated choices, distinct stored sums and quadruple count. | — |
| H10 | 4 | The witness generator emits earlier indices before appending j. The Two Sum extension requires all three pairs for three threes and separates working storage from collected output. | — |

## Verification and learner evidence

**Implementation correctness.** I ran `python3 test_course.py` in the course directory. All 11,324 solution checks across 26 problems plus lab comparisons passed. This included executing all three displayed parcel replacements in Python and comparing their seven outputs with the simulator. The independent local oracle checked 2,047 traces and ordered witness lists, 75,791 practice cases and 39,056 mixed cases. I also translated the prose login queue rule into Python and compared it with index enumeration for 27,884 combinations of short streams and gaps, including empty input and k beyond the stream. All agreed.

**Rendered checks.** A loopback HTTP server on an ephemeral port served the export to Chrome. The browser matrix passed at 390 and 1280 px in both themes, including keyboard controls, editable inputs, all preset steps, hints, solutions, retries, prior saved pilot data, mixed drafts, page width and console checks. I inspected phone and desktop captures and tried the lesson separately. At 390 px the longer repair line scrolls within its code block and Tab reached that block. The export has no Git metadata for a branch diff. External requests were suppressed. Live LeetCode access, submissions, external documentation, other browsers and assistive technology were not verified.

**Conceptual walkthrough.** Starting at `#m01-l01/1` with help folded, I predicted 3. The check enumerated all three pairs. Before the first A there is no legal index to pair with. Counting it after insertion admits (0,0), although the end-of-step tables agree. I inspected both divergence points and the last addition in the lab. For parcels I supplied (0,2), (1,2), (3,4) and the earlier complementary residue frequency. The wrong lines both returned 2 on the first preset. The frequency repair passed all seven. I read the six folded practice starters in sequence and tried the 128 hints. This is reviewer reasoning and UI evidence only.

**Independent problem solving.** I entered the five stages at `#mix/10`, rejecting quadratic enumeration, using x − j as the key and testing the sample, empty and signed cases locally. For the new objective, [1,2,3] has three matches but longest elapsed time two, requiring the earliest matching position. The route withheld the model until comparison on that run. This same-session exercise does not measure delayed transfer.

**Unverified learner outcomes.** No learner or observer took part. Conceptual defense, counterexample construction, delayed first attempt, prompts, ratings agreement and the first missing step are unknown. A human should ask for a proof and a breaking input, then after a delay present a fresh unlabeled variant. Have the observer rate task framing, rejected alternative, proof, tested Python with costs and adaptation as independent, prompted or missing. Compare with the learner's ratings and preserve retries separately. A owns the editorial changes above. D should independently score and verify the resulting commit. Human approval remains pending.
