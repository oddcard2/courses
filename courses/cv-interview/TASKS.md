# CV Interview Prep: tasks

Format and statuses: see `/AGENTS.md` → "Tracking file formats". Newest tasks at the bottom of "Open"; finished tasks move to "Done".

## Open

## T-006 · Keep each section inside one part in lesson 3.2
Status: todo · Lesson: m03-l02 · Owner: agent · From: —
What: `m03-l02.html` ends in the middle of the `v3` section (inside the factorization-cost widget) and `m03-l02.2.html` continues it. It works because the parts are joined as text, but `shared/COMPONENTS.md` says a section must not start in one part and end in another. Move the split to a section boundary.
Done when: both parts start and end at section boundaries, and the page looks the same before and after (`tools/screens.py`).

## T-007 · Make wide widget diagrams readable on phones
Status: todo · Owner: agent · From: —
What: many older widgets draw a wide SVG (viewBox about 680 px) inside `.scroll-x` with no minimum width, so at 390 px the whole diagram shrinks to about half size and its text becomes hard to read (for example 3.2's Inception builder). Lesson 3.1 fixes its own widgets (stacked figures, or a `min-width` so the diagram scrolls sideways). Decide on one approach for the course or for `shared/` and apply it.
Done when: every widget's text is readable at 390 px, and `tools/screens.py` shows no unintended change at 1280 px.

## T-027 · Write module 14 (Video, motion, tracking and pose), 5 lessons
Status: todo · Lesson: m14-l01 to m14-l05 · Owner: agent · From: T-004
What: step 13 of the rewrite order (phase 6), see `PLAN.md` → Decisions. Start after T-026. First propose outlines for all 5 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.

## T-030 · Write module 1 (Classical computer vision), 4 lessons
Status: todo · Lesson: m01-l01 to m01-l04 · Owner: agent · From: T-004
What: step 16 of the rewrite order (phase 7), see `PLAN.md` → Decisions. Start after T-027. First propose outlines for all 4 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`. Awareness level: keep lessons short (the course rules keep module 1 brief).
Done when: all 4 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.

## T-031 · Write module 17 (Final review and mock interviews), 6 lessons
Status: todo · Lesson: m17-l01 to m17-l06 · Owner: agent · From: T-004
What: step 17 of the rewrite order (phase 7), see `PLAN.md` → Decisions. Start after T-030. First propose outlines for all 6 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`.
Done when: all 6 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.

## T-032 · Review module 4
Status: todo · Lesson: m04-l01 to m04-l07 · Owner: you · From: T-015
What: read the seven rewritten lessons of module 4 (PRs #31–#36, #38, merged with the wrap-up PR #39) and approve the module or write feedback in `FEEDBACK.md`. Open questions from the writing agents: 4.1 has 22 Why blocks (trim?); 4.4's drawn scenes follow the theme, so they look like night scenes in dark mode (acceptable?); 4.7's JPEG decode costs were measured with Pillow on one cloud CPU core, no published per-core benchmark found (acceptable as a labelled estimate?); MathJax could not be loaded in the agents' checks, so long equations were split for phones by hand but never seen rendered (please glance at the math on a phone).
Answers (2026-12-05, in chat): Why-block count is fine; night-looking scenes in dark mode are fine; the labelled measured estimate is fine; the math looks good on a phone. Approval of the module itself is still to come.
Done when: the module 4 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-033 · Move shared utility styles out of lesson groups in cv.css
Status: todo · Lesson: — · Owner: agent · From: T-015
What: `.pl-grid` is defined in the 4.5 group but used by 8 lessons, and the global `min-width: 0` rules for `.prose > *`, `.deriv > *` and `li` sit in the 4.2 group. Move such shared rules into a clearly named shared section of `cv.css`, without changing their effect.
Done when: no rule used by several lessons lives in one lesson's group; `tools/screens.py` shows no change.

## T-034 · Segmented controls with many buttons overflow on phones
Status: todo · Lesson: — · Owner: agent · From: T-015
What: the shared `.seg` style has `overflow: hidden`, so a row of five or more buttons is cut off at 390 px. 4.2 and 4.6 worked around it locally (`flex-wrap`, ids `#ldM`, `#imM`). Fix it once in `shared/engine/course.css` (wrap or scroll), check every course with `tools/screens.py`, then remove the local workarounds.
Done when: no `.seg` row is cut off at 390 px in any course.

## T-035 · Coloured SVG labels show grey
Status: todo · Lesson: — · Owner: agent · From: T-015
What: the engine's `svg.diag text` rule overrides a `fill` attribute on SVG text, so labels meant to be coloured show grey (found and fixed in 4.7 with inline styles). Find the other lessons where this happens and fix them the same way, or change the engine rule if that is safe for every course.
Done when: coloured SVG labels show their colours in all lessons, in light and dark mode.

## T-036 · Update links into the rewritten module 4
Status: todo · Lesson: — · Owner: agent · From: T-015
What: bridge cards in earlier lessons (for example 2.4, 3.6 and 3.7 linking to 4.1 as "Weight decay, dropout, label smoothing, mixup") describe the old module 4 lessons; update their subtitles to the new content. In 4.7, link to 4.2's warmup section instead of repeating it.
Done when: every bridge card pointing into module 4 matches the lesson it links to.

## T-037 · Theme colours in lesson 2.4's augmentation widget
Status: todo · Lesson: m02-l04 · Owner: agent · From: T-015
What: 2.4's augmentation widget hard-codes its scene colours (4.4's version now uses theme variables). Apply the same fix: theme variables, like 4.4 (you accepted scenes that look like night scenes in dark mode, 2026-12-05).
Done when: no hard-coded colours remain in 2.4's widget.

## T-038 · Review module 6
Status: todo · Lesson: m06-l01 to m06-l10 · Owner: you · From: T-016
What: read the ten rewritten lessons of module 6 (PRs #42, #43, #46–#53, merged with the wrap-up PR #54) and approve the module or write feedback in `FEEDBACK.md`. Answered in chat on 2026-12-06: 6.5's frontier from the TensorFlow model zoo is fine; 6.4's coverage map counts strictly (Detectron2's `>=` now named); 6.4's two figures scroll sideways inside the widget on phones and look good. Still open from the writing agents: 6.7's live lab shows the loss shares and the effect of the prior, but no AP gain for focal loss (all four losses end within about 0.01 AP; accepted for now, follow-up T-040); 6.8's dynamic-assignment widget runs on simulated predictions, and SimOTA is described as in YOLOX's first release (2.5-stride candidates; the current code uses 1.5 strides, also mentioned); 6.9 is longer than the others (about 15,800 words; catalogued at 140 min, the agent estimated 170); 6.10's lab takes about 5 s in desktop Chrome, never timed on a real phone (target under 15 s); MathJax could not be loaded in the agents' checks, so long equations were split for phones by hand but never seen rendered; 6.3 calls its explanation of Fast R-CNN's lower accuracy with small networks a hypothesis; 6.6 notes that SAHI's abstract and table disagree for FCOS (+6.8 against +5.2 AP) and quotes only a row that matches both.
Done when: the module 6 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-039 · Update links into the rewritten module 6
Status: todo · Lesson: — · Owner: agent · From: T-016
What: lessons 3.3, 3.5, 4.4, 4.6 and 5.5 link into module 6 (7.1, 7.2, 7.5 and 7.6 were fixed by the module 7 rewrite, PRs #56, #58, #61 and #63; 10.1 and 10.5 by the module 10 rewrite, PRs #71 and #72). Check that each link's text and bridge-card subtitle match the new lessons (for example SimOTA is now in 6.8, not 6.9; RoIAlign is taught fully in 6.3; attention is introduced briefly in 6.10).
Done when: every link into module 6 matches the lesson it points to.

## T-040 · A harder toy problem for 6.7's focal-loss lab
Status: todo · Lesson: m06-l07 · Owner: agent · From: T-016
What: 6.7's live lab trains a logistic classifier on two features; all four losses (cross-entropy, α-balanced, focal, OHEM) end at nearly the same AP, because every loss settles on the same weight direction. Try a toy where ranking depends on more than one direction (more features, a small hidden layer, harder negatives) so the focal loss can show the gain the paper measures, still under about 15 s on a phone, measured over 5 seeds. Keep the current lab's lessons about the loss shares and the prior.
Done when: the lab shows a reproducible AP difference between focal loss and cross-entropy, or the lesson explains why a toy cannot, with the measured attempts; numbers in the text match 5 seeds.

## T-041 · Review module 7
Status: todo · Lesson: m07-l01 to m07-l07 · Owner: you · From: T-017
What: read the seven rewritten lessons of module 7 (PRs #56 7.1, #58 7.2, #57 7.3, #62 7.4, #61 7.5, #63 7.6, #67 7.7, merged with the wrap-up PR #68) and approve the module or write feedback in `FEEDBACK.md`. Answered in chat on 2026-12-06: 7.3 at 130 min and 7.5 at 125 min are acceptable; 7.1's datasets table (900 px minimum width) may scroll sideways inside the table on phones; 7.2's reading of FCN-GoogLeNet's learning rate (printed "5⁻⁵") as 5×10⁻⁵ is correct; 7.6's reading of Mask2Former's Table 5 row labels is correct. You will check later, and add tasks if needed: the live labs of 7.3 (about 4–6 s) and 7.4 (about 4–5 s) on a real phone (target under 15 s), and the rendered MathJax equations (split for phones by hand, never seen rendered by the agents). For information, stated in the lessons: 7.2 says only "a thin band" for VOC's void border (its 5 px width could not be confirmed); 7.4 cites BiSeNet's Table 6 (68.4 / 74.7 on the Cityscapes test set) because the paper's tables disagree; 7.6 says MaskFormer does not state which backbone its ADE20K-Full row uses; 7.7 gives SAM 3's LVIS mask AP as 48.5 (the introduction says 48.8) and SA-Co's unique phrases as 207K (the README says 270K), and cites RITM by its arXiv version only.
Done when: the module 7 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-042 · Review module 10
Status: todo · Lesson: m10-l01 to m10-l06 · Owner: you · From: T-018
What: read the six rewritten lessons of module 10 (PRs #71 10.1, #70 10.2, #73 10.3, #74 10.4, #72 10.5, #75 10.6, merged with the wrap-up PR #76) and approve the module or write feedback in `FEEDBACK.md`. Answered in chat on 2026-12-07: 10.1 keeps RoPE's partial extrapolation as measured. Open questions from the agents (recommendations in brackets): 10.3's lab length of 900 steps, about 9–15 s per training-set size on the agents' slow test machine (keep; time it on a real phone); whether 10.3's conv-stem ViT should be cut to exactly equal parameters (keep: the lesson states the 17% difference); whether a toy teacher is acceptable in 10.4's label-against-teacher widget (yes, it is labelled as a toy). You will also check, and add tasks if needed: the live labs of 10.1 (about 3 s on a desktop) and 10.3 on a real phone (target under 15 s), and the rendered MathJax equations (split for phones by hand, never seen rendered by the agents). For information, stated in the lessons: 10.2 labels CCNet's FLOPs as our reconstruction (the paper does not state the module's channel settings) and quotes EfficientViT's 3.3–4.5× ReLU-against-softmax latency only, because its Cityscapes speedups differ between versions; 10.2 tells readers to compare stand-alone self-attention's ablation rows only with each other; 10.3 gives ViT-L/16 as 307 M (paper) and 304 M (our count); 10.5's and 10.6's stage and block FLOPs are our arithmetic, labelled as such; 10.6 calls ConvNeXt's +0.31 GFLOPs at the BatchNorm → LayerNorm step bookkeeping (the paper does not comment), and its effective-receptive-field explorer is a linear model with uniform weights, as its caption says.
Done when: the module 10 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-043 · Review module 5
Status: todo · Lesson: m05-l01 to m05-l05 · Owner: you · From: T-022
What: read the five rewritten lessons of module 5 (PRs #98 5.1, #97 5.2, #96 5.3, #108 5.4, #107 5.5, merged with the wrap-up PR #109) and approve the module or write feedback in `FEEDBACK.md`. Answered in chat on 2026-12-20: 5.3 keeps its illustrative ResNet-RS path; 5.1's live lab at 13–20 s per run is acceptable; 5.4 keeps its length (about 14,900 words, 120 min); 5.4's live lab at about 25 s in total on a CPU slowed 4× (training about 10 s, results shown as they finish) is acceptable; 5.5's host-to-device copy speeds in the latency budget (12 GB/s pinned, 6 GB/s pageable) stay as labelled assumptions. No open questions from the agents remain. You will also check, and add tasks if needed: the live labs of 5.1 and 5.4 on a real phone (target under 15 s per run), and the rendered MathJax equations. For information, stated in the lessons: 5.1 notes that MobileNet's table 2 lists the first convolution at 1.19% of MACs while recomputing gives 1.91%; 5.2 says the linear-bottleneck gain is shown only as curves in the paper, and that layer by layer MobileNetV2 needs more activation memory than V1 (3.01 MB against 2.41 MB at 224 px in FP16) unless the block is fused and sliced; 5.3 says NASNet's "2,000 GPU-hours" footnote is 500 GPUs × 4 days = 2,000 GPU-days, and that MnasNet's target latency only rescales every reward under the soft constraint; 5.5 uses NVIDIA's product-page T4 bandwidth (320 GB/s) and mentions the datasheet's 300 GB/s.
Done when: the module 5 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-044 · Check LR-ASPP's numbers in lesson 7.4
Status: todo · Lesson: m07-l04 · Owner: agent · From: T-022
What: 7.4 quotes LR-ASPP as 72.37 mIoU at 10.33 B MACs; the 5.2 agent read 72.36 mIoU at 9.74 B MACs in the MobileNetV3 paper's table 7 for the configuration it checked. Find which row 7.4 quotes and correct the number or name the row.
Done when: 7.4's figures match a named row of the paper's table 7.

## T-045 · Fix 4.7's bridge description of lesson 5.5
Status: todo · Lesson: m04-l07 · Owner: agent · From: T-022
What: the bridge at the end of 4.7 describes 5.5 as "Quantization, batching and serving"; after the module 5 rewrite, quantization is taught in 5.4 and 5.5 is about latency, runtimes and serving. Change the line (for example to "Latency, runtimes and serving") and check other bridges into module 5 against the new lessons.
Done when: every bridge into 5.1–5.5 describes the rewritten lesson.

## T-046 · Fix lesson 10.3's links to DINO
Status: todo · Lesson: m10-l03 · Owner: agent · From: T-019
What: 10.3 sends readers to the wrong lessons for DINO. Part 1 says [CLS] survives in DINO-style models "(lesson 11.4 and module 11)", and part 2 says "DINO and DINOv2 (lesson 11.5)". In the approved module 11 outlines DINO is 11.3, DINOv2 is 11.5, and masked image modeling (iBOT, MAE) is 11.4. Correct both, and check 10.3's other links into module 11 against `outlines/module-11.md`.
Done when: every link from 10.3 into module 11 names the lesson that teaches the topic.

## T-047 · Review module 11
Status: todo · Lesson: m11-l01 to m11-l05 · Owner: you · From: T-019
What: read the five new lessons of module 11 (PRs #131 11.1, #132 11.2, #133 11.3, #134 11.4, #135 11.5, merged with the wrap-up PR #136) and approve the module or write feedback in `FEEDBACK.md`. Open questions from the agents: 11.1's fine-tune numbers come from two tables whose recipes differ (DINO ViT-B 82.8 in MAE's table 3, 83.6 in iBOT's table 2; the caption says so), and its rank explorer shows "n/r" where MoCo v3 and BEiT report no k-NN; two of 11.1's values were checked through one reading of the source only (Lee et al. 2023: MAE ViT-B/16 k-NN 27.3, linear 32.3 under DINO's setting and 67.4 with BatchNorm; Kolesnikov et al.'s best 55.4%, whose architecture the paper does not name). 11.2: is it acceptable that the toy lab does not reproduce SimCLR's temperature and batch-size trends (best τ 0.05; no large-batch gain at a fixed number of pairs), taught as measured with the reason? 11.3: should the Sinkhorn-Knopp and DINO widgets get a phone layout (on phones they scroll sideways inside their own box, 520–560 px wide)? Some SimSiam ablations are described without numbers, because those tables were missing from the arXiv text. 11.4: MAE ViT-L's linear probe is 75.8% in MAE's appendix and 76.0% in I-JEPA's table 1 (each use names its source); its HOG link points to lesson 1.2, not written yet. 11.5: AM-RADIOv2.5 and Web-DINO sizes are approximate (≈1 B, ≈7 B; no exact counts published); the cost planner's effective TFLOP/s is a reader-set assumption; licences are stated as of 21 Dec 2026. Already handled: your review of 11.3's Barlow Twins preset (F-002, fixed in PR #133). You will also check the live labs of 11.2 (about 12 s per run) and 11.3 (about 17 s for all five objectives) on a real phone, and the rendered MathJax equations (checks ran with MathJax blocked).
Done when: the module 11 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-048 · Qualify 4.5's claim that linear probes rank backbones like fine-tuning
Status: todo · Lesson: m04-l05 · Owner: agent · From: T-019
What: 4.5 ("Choosing a backbone") says a linear probe "usually ranks the candidates as fine-tuning would". Across objective families this fails: MAE ranks below MoCo v3 under a linear probe and above it after fine-tuning (lesson 11.1 shows the published numbers). Add a short caveat and a link to 11.1.
Done when: 4.5 states when probe and fine-tune rankings agree (same objective family) and when they do not, with a link to 11.1.

## T-049 · Update the list of unwritten modules in the course rules
Status: todo · Lesson: — · Owner: agent · From: T-023
What: the last line of this course's `AGENTS.md` says "Module 1 and modules 11 to 17 are not written yet", but module 11 was written on 2026-12-21. Correct it, or point to `PLAN.md` instead so it cannot go stale.
Done when: the line matches `PLAN.md`.

## T-050 · Review module 8
Status: todo · Lesson: m08-l01 to m08-l06 · Owner: you · From: T-023
What: read the six lessons of module 8 (PRs #168 8.1, #167 8.2, #169 8.3, #172 8.4, #170 8.5, #171 8.6, merged with the wrap-up PR #173) and approve the module or write feedback in `FEEDBACK.md`. Open questions (recommendations in brackets): 8.2 cites a November 2026 preprint on train–test overlap in face benchmarks, labelled as not peer reviewed (keep); 8.3's lab has six mining settings instead of the four in the outline (keep: the two extra ones are the usual remedies, and they fail too when labels are wrong); 8.4 says in its main text that the margin's lead disappears with longer training (keep it there); 8.6 quotes published results on DukeMTMC, a dataset withdrawn in 2019, and explains the withdrawal (keep); 8.2 (law) and 8.5 (software versions, a leaderboard, preprints) will age: add a yearly task to refresh them (yes). You will also check the live labs of 8.3 (2 to 13 s per run on the agents' machine) and 8.4 (4 to 7 s) on a real phone. For information: 8.2 quotes no NIST leaderboard values, because the page's text did not contain them, and its status of the planned GDPR changes rests on two secondary sites; 8.6 says AGW starts from ImageNet weights, which could not be confirmed in the part of the paper that was readable; paper values were read through a web tool's summaries, and the coordinator checked a sample of them against a second reading.
Done when: the module 8 lessons are `done` in `PLAN.md`, or have feedback entries.

## T-051 · Lesson 11.2 is 2 px wider than a phone
Status: todo · Lesson: m11-l02 · Owner: agent · From: T-023
What: at 390 px the page of 11.2 scrolls sideways by 2 px. The cause is the inline formula in the heading of derivation M2 ("I(X; Y) ≥ log N − L, and why it caps at log N"). Shorten the heading or move the formula into the text. For information: at 390 px, 45 of the 61 published lessons outside module 8 have display equations wider than their column; the engine gives each its own sideways-scrolling line, so nothing is lost.
Done when: 11.2's `scrollWidth` is 390 at a 390 px viewport with MathJax loaded.

## T-052 · Keep the lesson checker that renders equations in the repo
Status: todo · Lesson: — · Owner: agent · From: T-023
What: module 8 was checked with a script that serves MathJax 3.2.2 from a local copy (`npm pack mathjax@3.2.2`), patches the catalog in flight so an unpublished lesson can be opened, and reports page errors, sideways scroll, equation errors, small SVG text and element counts at 390 and 1280 px. It lived outside the repo. Add it as `tools/check_lesson.py` and point the "Checks before the pull request" part of `PARALLEL.md` to it (the brief still blocks MathJax).
Done when: the script is in `tools/`, documented in its header, and `PARALLEL.md` uses it.

## T-053 · Document that segInit passes numbers
Status: todo · Lesson: — · Owner: agent · From: T-023
What: the engine's `segInit` calls its callback with `Number(button value)`, so a segmented control with text values (`data-v="roc"`) gets `NaN`. `shared/COMPONENTS.md` does not say so. Add a sentence there.
Done when: `shared/COMPONENTS.md` states it.

## T-054 · Three-line timeline entries touch the next row on phones
Status: todo · Lesson: — · Owner: agent · From: T-023
What: at 390 px, a `timeline` entry that wraps to three lines touches the marker of the next row (seen in 8.4). The style is in the shared engine, so check every course with `tools/screens.py`.
Done when: three-line entries keep a clear gap at 390 px and no other page changes.

## T-055 · Review module 9
Status: todo · Lesson: m09-l01 to m09-l05 · Owner: you · From: T-024
What: read the five lessons of module 9 (PRs #179 9.1, #180 9.2, #181 9.3, #183 9.4, #182 9.5, merged with the wrap-up PR #184) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-056): please open a few on a phone and a laptop, including the three live labs (9.2, 9.3, 9.5; their phone times of up to about 15 s are estimates) and the rendered equations. Open questions from the agents: 9.1's deletion curves take about 0.5 s per image in Node, perhaps 2 s on a phone (acceptable?); 9.2 compares DiffPure with adversarial training under different attacks and labels the comparison rough (keep?); 9.3's lab uses a fixed JTT upweight λ_up = 20, which collapses at weak correlation (tune it per setting, or keep it as a lesson about tuning?); 9.3 takes the Waterbirds group counts (3,498 / 184 / 56 / 1,057) from Kirichenko et al., because Sagawa et al. give only the total and the smallest group; 9.5's confident-learning widget is less precise on one-way noise (67–90%), kept as a teaching point.
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-056 · Browser checks for module 9
Status: todo · Lesson: m09-l01 to m09-l05 · Owner: agent · From: T-024
What: the module 9 agents could not run a browser (downloads were blocked on their machine). On a machine with Playwright and Chromium, load every module 9 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, every control exercised and every live lab run to the end; fix what is wrong; run `tools/screens.py` on the course against the commit before module 9.
Done when: all five lessons pass those checks, with fixes in one pull request.

## T-057 · Review module 0
Status: todo · Lesson: m00-l01 to m00-l05 · Owner: you · From: T-028
What: read the five rewritten lessons of module 0 (PRs #187 0.1, #188 0.2, #190 0.3, #189 0.4, #186 0.5, merged with the wrap-up PR #191) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-058): please open a few on a phone and a laptop, including 0.2's live lab (its phone time of up to about 10–15 s is an estimate from Node) and the rendered equations. Open questions from the agents: 0.1's preprocessing bug hunt: the toy classifier stays at 100% with the "no antialias" bug while the input statistics move (the note says so; keep?); 0.2 and 0.5: LeCun et al. 1989's results (0.2's Net-1 to Net-5 comparison, 0.5's 5.0% test error) come from secondary sources, because yann.lecun.com refused the fetch; a glance at the PDF would confirm them; 0.3: the quiz grew from 13 to 14 questions and six old questions were replaced, so readers' saved answers to them are dropped; its claim about Jones and Palmer 1987 rests on Ringach's 2004 review; 0.4: the 2r/(1+r) form of the 1980 S-cell equation was read from a garbled PDF text, and the 1969 paper was out of reach (its rectifying response comes from a related patent and secondary sources); 0.5: Chellapilla et al. 2006's page was refused, so the lesson gives no speed-up numbers for it.
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-058 · Browser checks for module 0
Status: todo · Lesson: m00-l01 to m00-l05 · Owner: agent · From: T-028
What: the module 0 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead. On a machine with Playwright and Chromium, load every module 0 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, every control exercised and 0.2's live lab run to the end; fix what is wrong; run `tools/screens.py` on the course against the commit before module 0. Can be done together with T-056.
Done when: all five lessons pass those checks, with fixes in one pull request.

## T-059 · Move 0.2's old widget rules into its cv.css group
Status: todo · Lesson: m00-l02 · Owner: agent · From: T-028
What: the rules `.imgstage.sh-stage` and `.perm-grid` (old "lesson 0.2" block near the top of `assets/cv.css`) are still used by the rewritten 0.2 but sit outside its new `/* 0.2 ... */` group. Move them into the group, unchanged.
Done when: the rules are in the 0.2 group, `css_ids.py` reports 0 shared ids and 0.2 looks the same.

## T-060 · Review module 2
Status: todo · Lesson: m02-l01 to m02-l05 · Owner: you · From: T-029
What: read the five rewritten lessons of module 2 (PRs #193 2.1, #195 2.2, #196 2.3, #194 2.4, #197 2.5, merged with the wrap-up PR #198) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-061): please open a few on a phone and a laptop, including the two live labs (2.2 and 2.4; their phone times of up to about 15 s are estimates from Node) and the rendered equations. Open questions from the agents: 2.1 reports both C3 connection counts (156,000 as printed in LeCun et al. 1998; 151,600 from the paper's own formula; acceptable?), and the 1998 paper's appendices A and C could not be read, so S = 2/3 and the per-weight step formula rest on secondary sources and a re-derivation (a glance at the PDF would confirm them); 2.2 runs about 120 minutes (cut the history or the papers list?), and its lab task is deliberately hard (65–94% accuracy) so the four downsampling choices differ (keep, or an easier task with smaller gaps?); 2.3 does not give an exact count for the second human annotator (sources say 258 or about 280 images); 2.4's lab shows tanh ending with much worse test error than ReLU (50–56% against 17–21%), which the lesson reports without an explanation (keep?), and its wide diagrams (layer explorer, dropout) scroll sideways on phones; 2.5 infers ZFNet's paddings from the paper's map sizes (only the unit centres depend on them), and three of its widgets run on labelled toy models (acceptable?).
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-061 · Browser checks for module 2
Status: todo · Lesson: m02-l01 to m02-l05 · Owner: agent · From: T-029
What: the module 2 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead. On a machine with Playwright and Chromium, load every module 2 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, canvas widgets drawn, every control exercised and both live labs (2.2, 2.4) run to the end; fix what is wrong; run `tools/screens.py` on the course against the commit before module 2. Can be done together with T-056 and T-058.
Done when: all five lessons pass those checks, with fixes in one pull request.

## T-062 · Give 2.4's augmentation stage a prefix of its own
Status: todo · Lesson: m02-l04 · Owner: agent · From: T-029
What: 2.4's `.ag-stage` (old 2.4 block in `assets/cv.css`) and 4.4's `.ag-tiles` share the `ag-` prefix. They are different classes, so nothing breaks today; rename 2.4's to its own `a24-` prefix so a later rule on `ag-` cannot leak between them.
Done when: the class is renamed in 2.4's files and `cv.css`, and 2.4 looks the same.

## T-063 · Review module 12
Status: todo · Lesson: m12-l01 to m12-l07 · Owner: you · From: T-020
What: read the seven new lessons of module 12 (PRs #202 12.1, #201 12.2, #200 12.3, #205 12.4, #203 12.5, #204 12.6, #206 12.7, merged with the wrap-up PR #207) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-064): please open a few on a phone and a laptop, including the two live labs (12.1 and 12.2; phone times of about 3 to 15 s are estimates from Node) and the rendered equations. Open questions from the agents: 12.1's lab shows zero-shot on unseen colour–shape combinations working only partly (42–51% against 71–79% on seen ones): is that the right emphasis? CLIP's final learned temperature is not stated (the paper does not report it). 12.2 has 13 flashcards; its lab's batch crossover is near 64, far below SigLIP's (explained in the lesson). 12.3: RegionCLIP does not say whether its LVIS AP is box or mask AP (labelled "not stated"); YOLO-World's speed setup is not described in its table. 12.4: LLaVA-NeXT's set of tile grids comes from the blog and model card (released configs may list fewer); Flamingo's paper says 6 of 16 tasks in one place and 7 in another (the lesson says 6 and notes it); Llama 3.2 Vision's details could not be read in the Llama 3 paper and are kept out. 12.5: keep the planner's rough legibility labels (below 10 px x-height "strokes merge", from 16 px "comfortable"), or show only the ratio to a 10 pt scan at 300 dpi? 12.6: SAM 3 Agent's four tool names come from a third-party copy of the repository's docs, and PaliGemma's y-before-x box order and 16 mask tokens from a community copy of its parsing code (neither stated in the papers); Kosmos-2's grid is drawn on the photo rather than in its 224-pixel input frame (acceptable?); is the toy model in the reasoning-segmentation widget labelled clearly enough? 12.7: QLoRA's trainable parameters are counted at 12 bytes each (65 B model at 44.9 GB against the paper's 48 GB), and full fine-tuning of 65 B at 16 bytes per parameter comes to about 1,045 GB against the paper's ">780 GB" (the note says so). Several venues (CRNN, Donut, DocVQA, ST-VQA, CoOp, Tip-Adapter, ToMe and some in 12.6) are from the agents' memory, not the fetched pages.
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-064 · Browser checks for module 12
Status: todo · Lesson: m12-l01 to m12-l07 · Owner: agent · From: T-020
What: the module 12 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead. On a machine with Playwright and Chromium, load every module 12 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, canvas widgets drawn, every control exercised and both live labs (12.1, 12.2) run to the end; fix what is wrong; run `tools/screens.py` on the course against the commit before module 12. Can be done together with T-056, T-058 and T-061.
Done when: all seven lessons pass those checks, with fixes in one pull request.

## T-065 · Point 9.2's attacks on vision–language models to 12.7
Status: todo · Lesson: m09-l02 · Owner: agent · From: T-020
What: after PR #180 (9.2) is merged, its pointers for attacks on vision–language models beyond typographic attacks still name lesson 12.4 (in the text, the "Leads to" line and the bridge card titled "Attacks on vision–language models"). Since decision 2026-12-28 those attacks are taught in 12.7 "Adapting, compressing and securing multimodal models": change the links to `#m12-l07` and the eyebrow to 12.7. Not done in the module 12 wrap-up because #180 changes the same files.
Done when: 9.2 has no pointer to 12.4 for attacks, and its links to 12.7 work.

## T-066 · Review module 16
Status: todo · Lesson: m16-l01 to m16-l08 · Owner: you · From: T-021
What: read the eight new lessons of module 16 (PRs #209 16.1, #211 16.2, #210 16.3, #213 16.4, #214 16.5, #212 16.6, #216 16.7, #215 16.8, merged with the wrap-up PR #217) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-067): please open a few on a phone and a laptop, including 16.2's live lab (about 7 to 11 s on a phone, estimated from Node) and the rendered equations. Open questions from the agents: 16.1 labels several inputs as assumptions (an L4 running at 30% of its peak, the hourly labelling rate, seconds per label, the latency of each stage): acceptable, or should they reuse sourced values from 16.2 and 16.3? Its interview-guide sources have weak dates (the interviewing.io article is undated; Hello Interview was read from a stored copy of October 2026; Xu's book is dated by a 2020 review), and Google Cloud's g2-standard-4 price ($0.7068 an hour) is assumed to be us-central1. 16.2: should the course name labelling vendors at all (it cites Label Your Data's and Roboflow's own "starting at" prices)? Its Tesla data-engine statement comes from a 2019 talk as reported by InsideEVs (labelled). 16.3: the self-hosting crossover widget sets the fixed monthly cost of running your own model (engineering, on-call) to 0 by default and asks for the reader's figure: right default? Several vendor and licence pages were read from cached copies of October–November 2026 (dated in the text); DeiT's training GPU is assumed to be a V100; Gemini 3's 1,120 tokens per image is applied to Gemini 3.1 Flash-Lite. 16.5: the feedback-loop and retraining-cadence defaults are illustrative (only the GPU price is published): would you like a domain preset instead? Its AI Act dates come from the Commission's AI Act Service Desk and the Council's timeline, after the 2026 amendment (Regulation (EU) 2026/1744). 16.6: the wording of GDPR Articles 35(3)(c) and 9 was not read on EUR-Lex (the EDPB's summary supports the example); PatchCore's 0.17 s per image is applied to a T4 as a labelled assumption. 16.7: driving, AR, satellite and generation inputs (reaction time, braking, the pixels a detector needs, tile compute, filter pass rate) are labelled assumptions; commercial satellite imagery has no public price, so that input defaults to 0; whether background replacement is "standard editing" under the AI Act's Article 50(2) is left to legal advice in the text. 16.8: keep or soften the statement that the AIAG–VDA handbook's action priority replaced RPN in June 2019 (from vendor summaries, PTC and QAD; AIAG's own page did not show it)?
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-067 · Browser checks for module 16
Status: todo · Lesson: m16-l01 to m16-l08 · Owner: agent · From: T-021
What: the module 16 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead. On a machine with Playwright and Chromium, load every module 16 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, canvas widgets drawn, every control exercised and 16.2's live lab run to the end; fix what is wrong; run `tools/screens.py` on the course against the commit before module 16. Can be done together with T-056, T-058, T-061 and T-064.
Done when: all eight lessons pass those checks, with fixes in one pull request.

## T-068 · Correct 9.4's audit-size sentence
Status: todo · Lesson: m09-l04 · Owner: agent · From: T-021
What: after PR #183 (9.4) is merged: its Why block "How large should a labelled audit be?" says a few hundred images per period detect a drop from 90% to 87% accuracy. A two-sided test at the 5% level with 80% power needs about 1,774 images per period (1,397 one-sided); a few hundred per period only reach the ±1.5-point standard error the block also gives. Lesson 16.4's M3 derives the sample size and explains the gap: fix the sentence and link to 16.4. Not done in the module 16 wrap-up because #183 changes the same file.
Done when: 9.4's audit-size numbers agree with 16.4's M3.

## T-069 · Note that Mechanical Turk has closed, in 2.3
Status: todo · Lesson: m02-l03 · Owner: agent · From: T-021
What: after PR #196 (2.3) is merged: ImageNet was labelled on Amazon Mechanical Turk, which closed on 30 September 2026 (stated on mturk.com and reported widely, checked 2026-12-28; 16.2 says so). Where 2.3 presents Mechanical Turk as a tool a reader could use today, add a short note in the past tense and link to 16.2's labelling section. Not done in the wrap-up because #196 changes the same file.
Done when: 2.3 no longer presents Mechanical Turk as available, and links to 16.2.

## T-070 · Review module 13
Status: todo · Lesson: m13-l01 to m13-l12 · Owner: you · From: T-025
What: read the twelve new lessons of module 13 (PRs #219 13.1, #220 13.2, #221 13.3, #222 13.4, #223 13.5, #224 13.6, #226 13.7, #225 13.8, #227 13.9, #229 13.10, #230 13.11, #228 13.12, merged with the wrap-up PR #231) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-071): please open a few on a phone and a laptop, including the three live labs (13.3, 13.6, 13.9) and the rendered equations. Open questions from the agents: 13.1 is about as long as 11.1 (115 minutes) but kept at 100 minutes as the outline planned: raise it? 13.3: WGAN-GP's run takes about 4 s in Node, perhaps 12–20 s on a slow phone, over the 15 s target: acceptable, or fewer steps? And should the 5 × 5 grid get a longer run (at 2,000 steps no loss covers more than 15 of 25 modes)? 13.6: the toy ranks x₀-prediction above ε on good samples, the opposite of DDPM's image result; the lesson teaches it as measured and explains why: acceptable? 13.9: training both models and the reflow takes about 3.5 s in Node, perhaps 11–18 s on a phone; the agent can cut the reflow pairs from 8,000 to 2,000, which gave similar results in a sweep: do it? 13.11: the copyright-case status (Getty v. Stability from the European Audiovisual Observatory's summary of the judgment of 4 November 2025; Andersen v. Stability from the court docket as read, entries up to January 2026): refresh before merge? 13.12: is the drift simulation's assumed growth per chunk (1.1 to 1.5) an acceptable illustration? HunyuanVideo's report gives no frame rate, so its preset shows no clip duration. Claims the agents could not fully check (left out, hedged or labelled): 13.5 leaves out StyleGAN2's path-length weight formula (the paper's text came back garbled); 13.8 gives venues for LDM, Imagen, SDXL and SD3 from memory (checked again in this wrap-up: CVPR 2022, NeurIPS 2022, ICLR 2024, ICML 2024) and does not confirm which convention the Diffusers library's guidance scale uses; 13.6 cites GenCast's skill figure from DeepMind's blog (97.2%), while arXiv v2 says 97.4%; 13.9 gives both of PixArt-α's training costs (675 and 753 GPU days, abstract against table).
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-071 · Browser checks for module 13
Status: todo · Lesson: m13-l01 to m13-l12 · Owner: agent · From: T-025
What: the module 13 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead. On a machine with Playwright and Chromium, load every module 13 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, canvas widgets drawn, every control exercised and the three live labs (13.3, 13.6, 13.9) run to the end on ring and grid, with their run times measured on a phone-class CPU (13.3's WGAN-GP and 13.9 may exceed 15 s); check that 13.3's quiz answers register when clicked (its agent's jsdom click-through did not); fix what is wrong; run `tools/screens.py` on the course against the commit before module 13. Can be done together with T-056, T-058, T-061, T-064 and T-067.
Done when: all twelve lessons pass those checks, with fixes in one pull request.

## T-072 · Point 12.7's ControlNet mention to 13.10
Status: todo · Lesson: m12-l07 · Owner: agent · From: T-025
What: after PR #206 (12.7) is merged: in its LoRA section, the sentence on zero initialization reads "the same trick as zero-initialized gates in Flamingo and ControlNet (12.4)". Flamingo's gates are in 12.4, but ControlNet's zero convolutions are taught in 13.10 "Control and personalization": add a pointer to 13.10 (`#m13-l10`) for ControlNet and keep 12.4 for Flamingo. Not done in the module 13 wrap-up because #206 changes the same file.
Done when: 12.7 points to 13.10 for ControlNet.

## T-073 · Check 16.7's wording of SDXL Turbo's licence
Status: todo · Lesson: m16-l07 · Owner: agent · From: T-025
What: after PR #216 (16.7) is merged: 16.7 calls SDXL Turbo's licence "non-commercial". The 13.7 agent read the model card (December 2026): it names the sai-nc-community licence but says commercial use is possible through Stability AI's own licence. Read the current model card and licence page and reword 16.7 to match, with the date read.
Done when: 16.7's licence sentence matches the model card, dated.

## T-074 · Review module 15
Status: todo · Lesson: m15-l01 to m15-l11 · Owner: you · From: T-026
What: read the eleven new lessons of module 15 (PRs #234 15.1, #233 15.2, #235 15.3, #237 15.4, #238 15.5, #236 15.6, #239 15.7, #241 15.8, #240 15.9, #242 15.10, #243 15.11, merged with the wrap-up PR #__WRAP__) and approve the module or write feedback in `FEEDBACK.md`. No browser could be installed on the writing agents' machine, so nobody has looked at these pages yet (T-075): please open a few on a phone and a laptop, including the three live labs (15.5, 15.8, 15.9) and the rendered equations. Open questions from the agents: 15.1: the shared room is right-handed with y up, so world x points to the 0° camera's left: keep it, or mirror the room so x points right? 15.8: the first lab run trains both models, about 3–5 s in Node, perhaps 10–15 s on a phone and up to about 20 s at 8 frequencies, over the 15 s target; fewer steps would cost about 0.5–1 dB: acceptable? 15.6: nuScenes gives the LiDAR's height (1.84 m) from the ego origin at the rear axle; the lesson treats it as the height above the road: acceptable? 15.4 and 15.6: should 16.7 say that its 1,143 px focal length is the nominal 70° value (one car's calibrated front camera is 1,266 px) and use the datasheet's 1.333° LiDAR row spacing (T-077)? Smaller points: 15.2's camera arc runs the other way round from 15.1's (the five cameras are symmetric, so no number changes). Claims the agents could not fully check (left out, hedged or labelled): 15.2 uses ORB-SLAM3's table value for stereo-inertial EuRoC (0.035 m; its abstract says 3.6 cm); 15.3 notes that RAFT-Stereo's KITTI 2015 D1 is 1.96% in its own paper and 1.82% in IGEV-Stereo's table (the Tanks and Temples F-score definition was checked in this wrap-up against the benchmark paper); 15.5 and 15.11 give some venues from general knowledge (checked in this wrap-up: PointNet CVPR 2017, PointNet++ NeurIPS 2017, submanifold sparse convolution CVPR 2018, MinkowskiNet CVPR 2019, Magic3D CVPR 2023, Zero-1-to-3 ICCV 2023, MVDream and LRM ICLR 2024, SV3D ECCV 2024, ProlificDreamer NeurIPS 2023); 15.7 names Tesla's occupancy network only by its CVPR 2022 workshop talk (no transcript could be read); 15.8 leaves out the venues of Nerfies, NICE-SLAM, Neuralangelo and K-Planes; 15.9 uses only the isotropic average of 3DGS's table 3 (the rest came back garbled); 15.10 notes that MapAnything's paper gives no parameter count; 15.11 takes TRELLIS.2's H100 timings from its introduction (its experiments mention A100) and marks the GPU as assumed where TRELLIS, LGM and Instant3D state none.
Done when: you approve the module (its lessons become `done`) or your feedback is in `FEEDBACK.md`.

## T-075 · Browser checks for module 15
Status: todo · Lesson: m15-l01 to m15-l11 · Owner: agent · From: T-026
What: the module 15 agents could not run a browser (downloads were blocked on their machine); they exercised every control with jsdom instead, and the wrap-up loaded all eleven lessons together in jsdom without script errors. On a machine with Playwright and Chromium, load every module 15 lesson (both parts) at 1280 px light and 390 px dark: no page errors, `scrollWidth` equal to the viewport, equations rendered and no wider than their column, canvas and SVG widgets drawn and readable, every control exercised and the three live labs (15.5, 15.8, 15.9) run to the end, with their run times measured on a phone-class CPU (15.8 at 8 frequencies may exceed 15 s); fix what is wrong; run `tools/screens.py` on the course against the commit before module 15. Can be done together with T-056, T-058, T-061, T-064, T-067 and T-071.
Done when: all eleven lessons pass those checks, with fixes in one pull request.

## T-076 · Point 13.12's bridge to 15.11
Status: todo · Lesson: m13-l12 · Owner: agent · From: T-026
What: after PR #228 (13.12) is merged: its "What comes next" says "Lesson 15.10 takes generation into 3D". With the module 15 decision of 2026-12-29, 3D generation is lesson 15.11 "3D generation" (`#m15-l11`); 15.10 is "Feed-forward 3D reconstruction". Point the sentence (and its bridge card, if any) to 15.11. Not done in the module 15 wrap-up because #228 changes the same file.
Done when: 13.12 points to 15.11 for 3D generation.

## T-077 · Note nominal and calibrated camera values in 16.7
Status: todo · Lesson: m16-l07 · Owner: agent · From: T-026
What: after PR #216 (16.7) is merged: 16.7's driving case uses a front-camera focal length of 1,143 px (the nominal 70° field of view) and a LiDAR row spacing of 1.29° (from the rounded −30° to +10° field). 15.4 and 15.6 use the same nominal focal length, with a toggle for one car's calibrated nuScenes front camera (1,266.4 px, a 64.6° field of view), and the HDL-32E datasheet's spacing of 1.333° (−30.67° to +10.67°), which gives 0.57 instead of 0.59 rows on a pedestrian at 128 m. Add a short note to 16.7 that its values are nominal, and switch to 1.333° if you agree (T-074). Not done in the module 15 wrap-up because #216 changes the same file.
Done when: 16.7 states that its camera and LiDAR values are nominal and its spacing matches 15.6.

## Done

## T-026 · Write module 15 (3D vision, depth and scene reconstruction), 11 lessons
Status: done (2027-01-02, PR #__WRAP__) · Lesson: m15-l01 to m15-l11 · Owner: agent · From: T-004
What: step 12 of the rewrite order (phase 6), see `PLAN.md` → Decisions. Start after T-025. Outlines approved 2026-12-29, recorded in `outlines/module-15.md`, with the plan's 15.10 split into 15.10 "Feed-forward 3D reconstruction" and a new 15.11 "3D generation" (add 15.10's new title, 15.11's title and `ready` line, the module's new era and hours to the catalog in the wrap-up). Write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`. Full depth (course rules).
Done when: all 11 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-29 (PR #232), with the plan's 15.10 split into 15.10 and a new 15.11; lessons in PRs #234 15.1, #233 15.2, #235 15.3, #237 15.4, #238 15.5, #236 15.6, #239 15.7, #241 15.8, #240 15.9, #242 15.10, #243 15.11; wrap-up PR #__WRAP__. Review task T-074.

## T-025 · Write module 13 (Generative models for vision), 12 lessons
Status: done (2026-12-28, PR #231) · Lesson: m13-l01 to m13-l12 · Owner: agent · From: T-004
What: step 11 of the rewrite order (phase 6), see `PLAN.md` → Decisions. Start after T-021. Outlines approved 2026-12-28, recorded in `outlines/module-13.md`, with a new lesson 13.12 "Video generation and world models" and 13.9 retitled "Flow matching and generative transformers" (add 13.12's title and `ready` line and 13.9's new title to the catalog in the wrap-up). Write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`. Full depth (course rules).
Done when: all 12 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-28 (PR #218), with a new lesson 13.12 and 13.9 retitled; lessons in PRs #219 13.1, #220 13.2, #221 13.3, #222 13.4, #223 13.5, #224 13.6, #226 13.7, #225 13.8, #227 13.9, #229 13.10, #230 13.11, #228 13.12; wrap-up PR #231. Review task T-070.

## T-021 · Write module 16 (CV system design and production), 8 lessons
Status: done (2026-12-28, PR #217) · Lesson: m16-l01 to m16-l08 · Owner: agent · From: T-004
What: step 7 of the rewrite order (phase 4), see `PLAN.md` → Decisions. Start after T-020. First propose outlines for all lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`.
Done when: all 8 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-28 (PR #208), with a new lesson 16.7 and "Senior judgment" as 16.8; lessons in PRs #209 16.1, #211 16.2, #210 16.3, #213 16.4, #214 16.5, #212 16.6, #216 16.7, #215 16.8; wrap-up PR #217. Review task T-066.

## T-020 · Write module 12 (Vision–language and open-vocabulary models), 7 lessons
Status: done (2026-12-28, PR #207) · Lesson: m12-l01 to m12-l07 · Owner: agent · From: T-004
What: step 6 of the rewrite order (phase 3), see `PLAN.md` → Decisions. Start after T-029 (order changed 2026-12-27: modules 9, 0 and 2 first). First propose outlines for all 6 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. New lessons: add them to `ready` in the catalog when they reach `review`. SAM 3 is taught in full in 7.7 (decision 2026-12-06): 12.6 links back to it, and open-vocabulary segmentation in 12.3 builds on 7.6's mask classification. 10.3 teaches NaViT's packing and any-resolution ViTs and names SoViT-400m as SigLIP's encoder (decision 2026-12-07): 12.2 and 12.4 link back to it. Outlines approved 2026-12-28, recorded in `outlines/module-12.md`; a new lesson 12.7 was added (decision 2026-12-28).
Done when: all 7 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-28 (PR #199), with a new lesson 12.7; lessons in PRs #202 12.1, #201 12.2, #200 12.3, #205 12.4, #203 12.5, #204 12.6, #206 12.7; wrap-up PR #207. Review task T-063.

## T-029 · Rewrite module 2 (The birth and breakthrough of CNNs), 5 lessons
Status: done (2026-12-27, PR #198) · Lesson: m02-l01 to m02-l05 · Owner: agent · From: T-004
What: step 15 of the rewrite order (phase 7), see `PLAN.md` → Decisions. Start after T-028. First propose outlines for all 5 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. Since module 9 (decision 2026-12-27), 9.1 teaches attribution methods in full (Grad-CAM, integrated gradients, sanity checks): 2.5 keeps feature visualization and receptive fields and links to 9.1. Outlines approved 2026-12-27, recorded in `outlines/module-02.md`.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-27 (PR #192); lessons in PRs #193 2.1, #195 2.2, #196 2.3, #194 2.4, #197 2.5; wrap-up PR #198. Review task T-060.

## T-028 · Rewrite module 0 (From dense networks to images), 5 lessons
Status: done (2026-12-27, PR #191) · Lesson: m00-l01 to m00-l05 · Owner: agent · From: T-004
What: step 14 of the rewrite order (phase 7), see `PLAN.md` → Decisions. Start after T-024 (order changed 2026-12-27). First propose outlines for all 5 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. Outlines approved 2026-12-27, recorded in `outlines/module-00.md`.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-27 (PR #185); lessons in PRs #187 0.1, #188 0.2, #190 0.3, #189 0.4, #186 0.5; wrap-up PR #191. Review task T-057.

## T-024 · Rewrite module 9 (Interpretability, robustness and failure modes), 5 lessons
Status: done (2026-12-27, PR #184) · Lesson: m09-l01 to m09-l05 · Owner: agent · From: T-004
What: step 10 of the rewrite order (phase 5), see `PLAN.md` → Decisions. Start after T-023. First propose outlines for all the lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: outlines approved 2026-12-27 (9.4 split, new lesson 9.5); lessons in PRs #179–#183; wrap-up PR #184. Review task T-055.

## T-023 · Rewrite module 8 (Metric learning, faces and retrieval), 6 lessons
Status: done (2026-12-26, PR #173) · Lesson: m08-l01 to m08-l06 · Owner: agent · From: T-004
What: step 9 of the rewrite order (phase 5), see `PLAN.md` → Decisions. Brought forward before T-020 and T-021 on 2026-12-26 at your request. Outlines approved 2026-12-26, recorded in `outlines/module-08.md`; re-identification becomes a new lesson, 8.6 (add its title and `ready` line to the catalog in the wrap-up, and retitle 8.5). Write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 6 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: 8.1–8.5 rewritten and 8.6 written, all in two parts (PRs #168 8.1, #167 8.2, #169 8.3, #172 8.4, #170 8.5, #171 8.6; outlines PR #166) and set to `review`; catalog version 28; module hours 5 → 12 h. Review task: T-050.

## T-019 · Write module 11 (Self-supervised representation learning), 5 lessons
Status: done (2026-12-21, PR #136) · Lesson: m11-l01 to m11-l05 · Owner: agent · From: T-004
What: step 5 of the rewrite order (phase 3), see `PLAN.md` → Decisions. Start after T-022 (module 5, brought forward on 2026-12-19). First propose outlines for all 5 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson. Outlines approved 2026-12-21, recorded in `outlines/module-11.md`. New lessons: add them to `ready` in the catalog when they reach `review`. Module 10 (decision 2026-12-07) already teaches ViT architecture practice (registers, QK-norm, FlexiViT, NaViT) in 10.3, DeiT's distillation token in 10.4 and Hiera in 10.5: 11.3, 11.4 and 11.5 link back to them and teach only the self-supervised objectives.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: all five lessons written in two parts (PRs #131 11.1, #132 11.2, #133 11.3, #134 11.4, #135 11.5; outlines PR #130) and set to `review`; catalog version 27; module hours 7 → 10 h. Review task: T-047.

## T-022 · Rewrite module 5 (Efficient networks and deployment), 5 lessons
Status: done (2026-12-20, PR #109) · Lesson: m05-l01 to m05-l05 · Owner: agent · From: T-004
What: step 8 of the rewrite order (phase 5), brought forward on 2026-12-19 at your request to run before T-019 (see `PLAN.md` → Decisions). Outlines approved 2026-12-19, recorded in `outlines/module-05.md`. First propose outlines for all 5 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 5 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: all five lessons rewritten in two parts (PRs #98 5.1, #97 5.2, #96 5.3, #108 5.4, #107 5.5) and set to `review`; catalog version 26; module hours 7 → 10; module review task T-043.

## T-018 · Rewrite module 10 (Attention and transformers in vision), 6 lessons
Status: done (2026-12-07, PR #76) · Lesson: m10-l01 to m10-l06 · Owner: agent · From: T-004
What: step 4 of the rewrite order (phase 2), see `PLAN.md` → Decisions. Start after T-017. First propose outlines for all 6 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 6 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Outlines: approved 2026-12-07, in `outlines/module-10.md` (PR #69); lessons written by parallel agents following `PARALLEL.md`, one pull request each, then the wrap-up pull request.
Result: all six lessons rewritten in two parts (PRs #71 10.1, #70 10.2, #73 10.3, #74 10.4, #72 10.5, #75 10.6) and set to `review`; catalog version 25; module hours 8 → 12; module review task T-042.

## T-017 · Rewrite module 7 (Segmentation), 7 lessons
Status: done (2026-12-06, PR #68) · Lesson: m07-l01 to m07-l07 · Owner: agent · From: T-004
What: step 3 of the rewrite order (phase 2), see `PLAN.md` → Decisions. Start after T-016. First propose outlines for all 7 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Outlines: approved 2026-12-06, in `outlines/module-07.md` (PR #55); lessons written by parallel agents following `PARALLEL.md`, one pull request each, then the wrap-up pull request.
Done when: all 7 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: all seven lessons rewritten in two parts (PRs #56 7.1, #58 7.2, #57 7.3, #62 7.4, #61 7.5, #63 7.6, #67 7.7) and set to `review`; catalog version 24; module hours 9 → 14; module review task T-041.

## T-016 · Rewrite module 6 (Object detection), 10 lessons
Status: done (2026-12-06, PR #54) · Lesson: m06-l01 to m06-l10 · Owner: agent · From: T-004
Outlines: approved 2026-12-05, in `outlines/module-06.md` (PR #41); lessons written by parallel agents, one pull request each, then the wrap-up pull request.
What: step 2 of the rewrite order (phase 1), see `PLAN.md` → Decisions. Start after T-015. Follow `PARALLEL.md` (lesson agents three at a time). First propose outlines for all 10 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 10 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: all ten lessons rewritten in two parts (PRs #43 6.1, #46 6.2, #42 6.3, #48 6.4, #47 6.5, #49 6.6, #51 6.7, #50 6.8, #52 6.9, #53 6.10) and set to `review`; catalog version 23; module review task T-038.

## T-015 · Rewrite module 4 (Training CNNs well), 7 lessons
Status: done (2026-12-04, PR #39) · Lesson: m04-l01 to m04-l07 · Owner: agent · From: T-004
Outlines: approved 2026-12-03, in `outlines/module-04.md`; lessons written in parallel, one pull request each, then a wrap-up pull request.
What: step 1 of the rewrite order (phase 1), see `PLAN.md` → Decisions. This is the first one. Propose outlines for all 7 lessons in one message and get your approval; then write each lesson in the 3.2 style, one branch and pull request per lesson.
Done when: all 7 lessons are `review` in `PLAN.md` with catalog `min`, `q` and `version` updated, and a review task for the whole module is added for you.
Result: all seven lessons rewritten in two parts (PRs #31 4.6, #32 4.1, #33 4.7, #34 4.3, #35 4.2, #36 4.4, #38 4.5) and set to `review`; catalog version 22; module review task T-032.

## T-013 · Stop lesson widget styles leaking between lessons
Status: done (2026-12-03, PR #28) · Owner: agent · From: —
What: `assets/cv.css` is loaded for every lesson, and widget rules are written against element ids (for example `#svgShat`). Ids are reused across lessons (3.6's drop-path chart was first called `svgSd`, which 6.5 already uses for its SSD diagram, so 3.6's `min-width` rule widened 6.5's diagram on phones; 2.4 already has `svgDrop`). Find existing collisions between the ids used in `cv.css` and all lessons, and pick a rule to prevent new ones (for example: prefix widget ids with the lesson id, or scope rules under the bench id).
Done when: no id in `cv.css` is used by more than one lesson, the rule is written in the course `AGENTS.md`, and `tools/screens.py` shows no unintended change.
Result: only one id in `cv.css` was shared: `#rfTable` (rule from 2.5, clickable rows) also matched 0.5's table, giving its non-clickable rows a pointer cursor; renamed to `rfLayerTable` in 0.5. New checker `tools/css_ids.py` (0 shared ids now; also 0 for Databases and Kubernetes). Classes checked too: every class shared between lessons is deliberate reuse or a qualified selector, no leaks. Rule written in the course `AGENTS.md`.

## T-005 · Choose how to publish the course
Status: done (2026-12-03, PR #28) · Owner: you · From: —
What: the repo is private. GitHub Pages from a private repo needs a paid GitHub plan; the free alternative is publishing from here as a Claude page with a private link. Decide which, then set it up.
Done when: the course has a working link, written in the root `README.md`.
Result: settled outside this task: you made the repo public and configured GitHub Pages; the site is live at https://oddcard2.github.io/courses/ (checked 2026-12-03), now linked at the top of the root `README.md`.

## T-004 · Decide the rewrite order for the other modules
Status: done (2026-12-03, PR #27) · Owner: you · From: —
What: 58 published lessons are in the old style. Choose the order to rewrite them (for example by priority: Core modules 0, 2, 4, 6, 7, 10 first) and whether to write new modules (1, 11 to 17) before, after or alongside.
Done when: the order is written under "Decisions" in `PLAN.md` and turned into tasks here.
Result: order agreed in chat (proposed by the agent, approved by you): written under Decisions in `PLAN.md`; tasks T-015 to T-031, one per module.

## T-014 · Review lesson 3.7
Status: done (2026-12-02, PR #26) · Lesson: m03-l07 · Owner: you · From: T-010
What: read the rewritten lesson 3.7 (PR #25) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.7 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-010 · Rewrite lesson 3.7 (Channel and spatial attention) in the 3.2 style
Status: done (2026-12-01, PR #25) · Lesson: m03-l07 · Owner: agent · From: split from T-003
What: as T-003. Finishes module 3.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 21 Why blocks, 4 widgets (2 kept and extended: SE toy map with a small-blob image, overhead calculator for SE/CBAM/ECA/Coordinate Attention with memory passes; 2 new: context-switch lab with live training, sigmoid-versus-softmax gates), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 20; review task T-014.

## T-012 · Review lesson 3.6
Status: done (2026-12-01, PR #22) · Lesson: m03-l06 · Owner: you · From: T-009
What: read the rewritten lesson 3.6 (PR #21) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.6 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-011 · Review lesson 3.5
Status: done (2026-12-01, PR #22) · Lesson: m03-l05 · Owner: you · From: T-003
What: read the rewritten lesson 3.5 (PR #18) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.5 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-008 · Review lesson 3.1
Status: done (2026-12-01, PR #22) · Lesson: m03-l01 · Owner: you · From: —
What: read the rewritten lesson 3.1 (PR #4) and approve it or write feedback in `FEEDBACK.md`.
Done when: lesson 3.1 is `done` in `PLAN.md`, or has feedback entries.
Result: approved by you in chat.

## T-009 · Rewrite lesson 3.6 (ResNet descendants) in the 3.2 style
Status: done (2026-11-30, PR #21) · Lesson: m03-l06 · Owner: agent · From: split from T-003
What: as T-003. The outline must also settle scope: which descendants (Wide ResNet, stochastic depth, ResNeXt, DenseNet, the ResNet-B/C/D tweaks, ResNet-RS) get full coverage and which only a mention. Pre-activation is already covered in 3.5 (decision of 2026-11-30); 3.5 links to 3.6 for ResNet-D and Wide ResNets.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 19 Why blocks, 5 widgets (2 kept, 3 new: drop-path sampler, downsampling-block coverage grid, compute-budget allocator), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 19; review task T-012.

## T-003 · Rewrite lesson 3.5 (ResNet) in the 3.2 style
Status: done (2026-11-30, PR #18) · Lesson: m03-l05 · Owner: agent · From: —
What: as T-002. First propose an outline (sections, which old widgets stay, new widgets) and get your approval, then write the lesson. One branch and pull request.
Done when: as T-002; plus a review task for you.
Result: two parts, about 115 min, 17 Why blocks, 5 widgets (3 kept, 2 new: degradation lab, residual stream at initialization), 5 derivations, 14 quiz and 5 open-ended questions; catalog version 18; review task T-011.

## T-002 · Rewrite lesson 3.1 (VGG) in the 3.2 style
Status: done (2026-11-29, PR #4) · Lesson: m03-l01 · Owner: agent · From: —
What: rewrite to match `AGENTS.md` and lesson 3.2: full section structure, `why` blocks, about 14 quiz questions, 3 to 5 open-ended questions. Keep the existing widgets if they still fit.
Done when: lesson is `review` in `PLAN.md`, catalog `min` and `q` updated, `version` bumped, checked at 390 px and 1280 px in light and dark mode.
Result: two parts, about 110 min, 17 Why blocks, 4 widgets (2 kept, 2 new), 14 quiz and 5 open-ended questions; catalog version 17; review task T-008.

## T-001 · Review lessons 3.3 and 3.4
Status: done (2026-11-29, PR #3) · Lessons: m03-l03, m03-l04 · Owner: you · From: —
What: read both rewritten lessons and approve them or write feedback in `FEEDBACK.md`.
Done when: each lesson is marked `done` in `PLAN.md`, or has feedback entries.
Result: both approved by you; marked `done` in `PLAN.md`.
