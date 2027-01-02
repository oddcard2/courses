# CV Interview Prep: session log

Newest entry first. Each session adds one entry before its pull request (see `/AGENTS.md`).

## 2027-01-02 · Claude · branch cv-interview/module-15-wrapup · PR #__WRAP__
Done: T-026 done. Eleven agents wrote module 15, one PR each (#234 15.1, #233 15.2, #235 15.3, #237 15.4, #238 15.5, #236 15.6, #239 15.7, #241 15.8, #240 15.9, #242 15.10, #243 15.11 new); this wrap-up adds their catalog lines, 15.10's new title and 15.11, the module's era (1981–2026) and hours (13 → 21 h, 1,283 minutes; version 35), `review` rows and totals (121 lessons) in `PLAN.md`, a decision with the lab results and deviations, outline corrections, T-074 (your module review, with the open questions), T-075 (browser checks, not possible on this machine), T-076 (13.12's bridge to 15.11, after #228) and T-077 (16.7's nominal camera and LiDAR values, after #216). Work paused from 2026-12-29 to 2027-01-01 on the weekly usage limit.
Checks: #232, all eleven lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 15 script; each agent computed its widgets' numbers in Node and clicked every control in jsdom; the merged result loads all eleven lessons (both parts) in jsdom without script errors, with the course's section order. Claims spot-checked: Depth Anything 3's gains over VGGT (corrected in 15.4 to the ICLR 2026 version, pushed to #237), the Tanks and Temples F-score definition in 15.3, the venues in 15.5 and 15.11 listed in T-074. No browser checks (T-075).
Merge order: modules 9, 0, 2, 12, 16 and 13 first (#177, #179–#184, #185–#191, #192–#198, #199–#207, #208–#217, #218–#231), then #232, then #233–#243 (any order), this PR last.
Next: T-074 (your review) and T-075; then T-027 (module 14 outlines).
Open questions: see T-074.

## 2026-12-29 · Claude · branch cv-interview/module-15-outlines · PR #232
Done: you approved the module 15 outlines as proposed (T-026, now `doing`) and the three decisions: the plan's 15.10 split into 15.10 "Feed-forward 3D reconstruction" and a new 15.11 "3D generation" (the course becomes 121 lessons, module 15 about 21.5 h); three live labs (15.5 PointNet, 15.8 a flatland NeRF, 15.9 2D Gaussian splatting), with fast optimization widgets in 15.1, 15.2 and 15.10; 15.1 teaches the camera model, and 1.3 (written later) keeps the links from 0.1 and 16.7. Recorded in `outlines/module-15.md` with a decision in `PLAN.md`; empty `cv.css` groups 15.1–15.11 added so parallel lesson branches do not conflict. Branched from #231's branch, because both change the tracking files.
Next: you merge this PR after #231; eleven lesson agents, three at a time (branches `cv-interview/rewrite-15-1` … `-15-11`, one pull request each); then the module 15 wrap-up pull request (catalog lines with 15.10's new title and 15.11, era and hours, PLAN rows and totals, review and browser-check tasks, and a follow-up to point 13.12's bridge to 15.11).
Open questions: none.

## 2026-12-28 · Claude · branch cv-interview/module-13-wrapup · PR #231
Done: T-025 done. Twelve agents wrote module 13, one PR each (#219 13.1, #220 13.2, #221 13.3, #222 13.4, #223 13.5, #224 13.6, #226 13.7, #225 13.8, #227 13.9, #229 13.10, #230 13.11, #228 13.12 new); this wrap-up adds their catalog lines, 13.9's new title and 13.12 (version 34; module hours 13 → 23 h, 1,368 minutes), `review` rows, 13.12's row and totals (120 lessons) in `PLAN.md`, a decision with the lab results and deviations, outline corrections, T-070 (your module review, with the open questions), T-071 (browser checks, not possible on this machine), T-072 (12.7's ControlNet pointer, after #206) and T-073 (16.7's SDXL Turbo licence wording, after #216). The per-mode histogram you asked for is in the three labs (13.3, 13.6, 13.9) and the other toy widgets, with one definition.
Checks: #218, all twelve lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 13 script; each agent computed its widgets' numbers in Node and clicked every control in jsdom; the merged result loads all twelve lessons (both parts) in jsdom without script errors and every `#m13-…` link resolves. Claims spot-checked: DiT-XL/2 (118.6 Gflops, FID 2.27), DDPM (FID 3.17, IS 9.46), ADD's table 2 timings (same as 16.7), Getty v. Stability's judgment date, Sora 2's system card date; one fix in 13.11 (the Stanford Internet Observatory's LAION-5B report is dated 20 December 2023, pushed to #230). No browser checks (T-071).
Merge order: modules 9, 0, 2, 12 and 16 first (#177, #179–#184, #185–#191, #192–#198, #199–#207, #208–#217), then #218, then #219–#230 (any order), this PR last.
Next: T-070 (your review) and T-071; then T-026 (module 15 outlines).
Open questions: see T-070.

## 2026-12-28 · Claude · branch cv-interview/module-13-outlines · PR #218
Done: you approved the module 13 outlines as proposed (T-025, now `doing`) and the three decisions: a new lesson 13.12 "Video generation and world models" at the end, with 13.9 retitled "Flow matching and generative transformers" (the course becomes 120 lessons, module 13 about 23 h); three live labs on one shared 2D toy (13.3 GAN losses, 13.6 a tiny DDPM, 13.9 flow matching against diffusion), with exact-score widgets in 13.7, 13.8 and 13.12; closed models only from their own dated reports and cards, no leaderboards. Recorded in `outlines/module-13.md` with a decision in `PLAN.md`; empty `cv.css` groups 13.1–13.12 added so parallel lesson branches do not conflict. Branched from #217's branch, because both change the tracking files.
Next: you merge this PR after #217; twelve lesson agents, three at a time (branches `cv-interview/rewrite-13-1` … `-13-12`, one pull request each); then the module 13 wrap-up pull request (catalog lines with 13.9's new title and 13.12, PLAN rows and totals, review and browser-check tasks).
Later the same day, after your forwarded review: the shared toy's measures gain a per-mode frequency histogram with target reference bars and an outside-modes bin (and its total variation distance as one number), because modes covered and share of good samples cannot tell balanced coverage from 72% of samples on one mode. 13.3 builds it; 13.6 and 13.9 reuse the same definition.
Open questions: none.

## 2026-12-28 · Claude · branch cv-interview/module-16-wrapup · PR #217
Done: T-021 done. Eight agents wrote module 16, one PR each (#209 16.1, #211 16.2, #210 16.3, #213 16.4, #214 16.5, #212 16.6, #216 16.7 new, #215 16.8); this wrap-up adds their catalog lines and the eight titles (version 33; module hours 9 → 16 h, 943 minutes), `review` rows, the new 16.7 row, 16.8 and totals (119 lessons) in `PLAN.md`, a decision with the lab results and deviations, outline corrections, the open-ended code `L` in the course `AGENTS.md`, T-066 (your module review, with the open questions), T-067 (browser checks, not possible on this machine), T-068 (9.4's audit-size sentence, after #183) and T-069 (2.3's note on Mechanical Turk, after #196).
Checks: #208, all eight lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 16 script; each agent computed its widgets' numbers in Node and clicked every control in jsdom; the merged result loads all eight lessons (both parts) in jsdom without script errors; the links to the Experimentation course resolve to existing files. Claims spot-checked: the AI Act amendment (Regulation (EU) 2026/1744), Mechanical Turk's closure, RAND's 275 million miles, 9.4's sample-size gap (1,774 per period recomputed). No browser checks (T-067).
Merge order: modules 9, 0, 2 and 12 first (#177, #179–#184, #185–#191, #192–#198, #199–#207), then #208, then #209–#216 (any order), this PR last.
Next: T-066 (your review) and T-067; then T-025 (module 13 outlines).
Open questions: see T-066.

## 2026-12-28 · Claude · branch cv-interview/module-16-outlines · PR #208
Done: you approved the module 16 outlines as proposed (T-021, now `doing`) and the three decisions: two case-study lessons, 16.6 and a new 16.7 "More domain case studies", with "Senior judgment" moved to 16.8 (the course becomes 119 lessons, module 16 about 15.5 h); one live lab, in 16.2 (active learning against random on a toy pool, 5 seeds); prices and labelling rates from published sources read in December 2026, dated in the lessons. Recorded in `outlines/module-16.md` with a decision in `PLAN.md`; empty `cv.css` groups 16.1–16.8 added so parallel lesson branches do not conflict. Branched from #207's branch, because both change the tracking files.
Next: you merge this PR after #207; eight lesson agents, three at a time (branches `cv-interview/rewrite-16-1` … `-16-8`, one pull request each); then the module 16 wrap-up pull request (catalog lines with 16.7's new title and 16.8, PLAN rows and totals, review and browser-check tasks).
Open questions: none.

## 2026-12-28 · Claude · branch cv-interview/module-12-wrapup · PR #207
Done: T-020 done. Seven agents wrote module 12, one PR each (#202 12.1, #201 12.2, #200 12.3, #205 12.4, #203 12.5, #204 12.6, #206 12.7 new); this wrap-up adds their catalog lines and 12.7's title (version 32; module hours 7 → 14 h, 825 minutes), `review` rows, 12.7's row and totals (118 lessons) in `PLAN.md`, a decision with the lab results and deviations, outline corrections, T-063 (your module review, with the open questions), T-064 (browser checks, not possible on this machine) and T-065 (9.2's pointer to 12.7, after #180); 4.5 and 5.4 now point to 12.7 for parameter-efficient tuning and quantizing large models.
Checks: #199, all seven lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 12 script; each agent computed its widgets' numbers in Node and clicked every control in jsdom; the merged result loads all seven lessons (both parts) in jsdom without script errors. No browser checks (T-064).
Merge order: modules 9, 0 and 2 first (#177, #179–#184, #185–#191, #192–#198), then #199, then #200–#206 (any order), this PR last.
Next: T-063 (your review) and T-064; then T-021 (module 16 outlines).
Open questions: see T-063.

## 2026-12-28 · Claude · branch cv-interview/module-12-outlines · PR #199
Done: you approved the module 12 outlines as proposed (T-020, now `doing`) and the three decisions: live labs in 12.1 (tiny CLIP, zero-shot on unseen combinations) and 12.2 (softmax against sigmoid loss across batch sizes); a new lesson 12.7 "Adapting, compressing and securing multimodal models" for the topics 4.5, 5.4 and 9.2 promised module 12 (the course becomes 118 lessons); 12.6 on grounded multimodal models, with SAM 3 only recapped. Recorded in `outlines/module-12.md` with a decision in `PLAN.md`; empty `cv.css` groups 12.1–12.7 added so parallel lesson branches do not conflict. Branched from #198's branch, because both change the tracking files.
Next: you merge this PR after #198; seven lesson agents, three at a time (branches `cv-interview/rewrite-12-1` … `-12-7`, one pull request each); then the module 12 wrap-up pull request (catalog lines and 12.7's title, PLAN rows and totals, the 5.4 and 9.2 pointers to 12.7).
Open questions: none.

## 2026-12-27 · Claude · branch cv-interview/module-02-wrapup · PR #198
Done: T-029 done. Five agents rewrote module 2, one PR each (#193 2.1, #195 2.2, #196 2.3, #194 2.4, #197 2.5); this wrap-up adds their catalog lines (version 31; module hours 5 → 10 h, 585 minutes), `review` rows and totals in `PLAN.md` (no `rework` lessons left), a decision with the lab results, deviations and corrections, outline corrections, T-060 (your module review, with the open questions), T-061 (browser checks, not possible on this machine) and T-062 (a small CSS prefix rename in 2.4).
Checks: #192, all five lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 2 script; each agent computed its widgets' numbers in Node and clicked every control in jsdom; the merged result loads all five lessons (both parts) in jsdom without script errors. No browser checks (T-061).
Merge order: modules 9 and 0 first (#177, #179–#184, #185–#191), then #192, then #193–#197 (any order), this PR last.
Next: T-060 (your review) and T-061; then T-020 (module 12 outlines).
Open questions: see T-060.

## 2026-12-27 · Claude · branch cv-interview/module-02-outlines · PR #192
Done: you approved the module 2 outlines as proposed (T-029, now `doing`) and the three decisions: live labs in 2.2 and 2.4; work after 2013 covered where it answers interview questions; 2.5's occlusion widget kept for occlusion only (9.1 has the gradient comparison). All five lessons at about 110 to 120 minutes (module 2 from 5 h to about 10 h). Recorded in `outlines/module-02.md` with a decision in `PLAN.md`; empty `cv.css` groups 2.1–2.5 added so parallel lesson branches do not conflict. Branched from #191's branch, because both change the tracking files.
Next: you merge this PR after #191; five lesson agents, three at a time (branches `cv-interview/rewrite-2-1` … `-2-5`, one pull request each); then the module 2 wrap-up pull request.
Open questions: none.

## 2026-12-27 · Claude · branch cv-interview/module-00-wrapup · PR #191
Done: T-028 done. Five agents rewrote module 0, one PR each (#187 0.1, #188 0.2, #190 0.3, #189 0.4, #186 0.5); this wrap-up adds their catalog lines (version 30; module hours 5 → 9 h, 530 minutes), `review` rows and totals in `PLAN.md`, a decision with the deviations, outline corrections, T-057 (your module review, with the open questions), T-058 (browser checks, not possible on this machine) and T-059 (a small CSS move in 0.2).
Checks: #185, all five lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 0 script; each agent ran its widgets' computations in Node and exercised every control in jsdom. No browser checks (T-058).
Merge order: module 9 first (#177, #179–#183, #184), then #185, then #186–#190 (any order), this PR last.
Next: T-057 (your review) and T-058; then T-029 (module 2 outlines).
Open questions: see T-057.

## 2026-12-27 · Claude · branch cv-interview/module-00-outlines · PR #185
Done: you approved the module 0 outlines as proposed (T-028, now `doing`) and the three decisions: one live lab, in 0.2; work after the 1980s covered where it answers interview questions; 0.3 and 0.4 at about 85 minutes, the others 110 to 120. Recorded in `outlines/module-00.md` with a decision in `PLAN.md`; empty `cv.css` groups 0.1–0.5 added so parallel lesson branches do not conflict. Branched from #184's branch, because both change the tracking files.
Next: you merge this PR after #184; five lesson agents, three at a time (branches `cv-interview/rewrite-0-1` … `-0-5`, one pull request each); then the module 0 wrap-up pull request.
Open questions: none.

## 2026-12-27 · Claude · branch cv-interview/module-09-wrapup · PR #184
Done: T-024 done. Five agents wrote module 9, one PR each (#179 9.1, #180 9.2, #181 9.3, #183 9.4, #182 9.5 new); this wrap-up adds their catalog lines, 9.4's new title and 9.5 (version 29; module hours 5 → 10 h), `review` rows, totals (117 lessons) and decisions in `PLAN.md`, T-055 (your module review, with the open questions) and T-056 (browser checks, not possible on this machine); 8.3's sentence on label noise now points to 9.5, and the bridges in 4.5, 4.6 and 8.6 use 9.4's new title. `TASKS.md` start lines follow the new order (9, 0, 2, then 12, 16, 13, 15, 14, 1, 17).
Checks: #177, all five lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; `node --check` on every module 9 script; the agents ran every widget's computation and the quiz data in Node. No browser checks: browser downloads are blocked on this machine (T-056). A separate check of 68 claims in 9.1–9.3 against the papers fixed one sentence in 9.3.
Merge order: #177 first, then #179–#183 (any order), this PR last.
Next: T-055 (your review) and T-056; then T-028 (module 0 outlines).
Open questions: see T-055.

## 2026-12-27 · Claude · branch cv-interview/module-09-outlines · PR #177
Done: you asked to finish the course: rewrite the old modules and write the missing ones. Left: 14 old lessons to rewrite (modules 0, 2 and 9) and 49 new ones (modules 1 and 12–17), plus the new 9.5. Order, rewrites first: 9 (T-024), 0 (T-028), 2 (T-029), then 12 (T-020), 16 (T-021), 13 (T-025), 15 (T-026), 14 (T-027), 1 (T-030), 17 (T-031). You approved the module 9 outlines as proposed and the three decisions (live labs in 9.2, 9.3 and 9.5; work after 2021 covered; 9.4 split, new lesson 9.5 on label noise); recorded in `outlines/module-09.md` with a decision in `PLAN.md`; T-024 is `doing`; empty `cv.css` groups 9.1–9.5 added so parallel lesson branches do not conflict.
Next: you merge this PR; five lesson agents, three at a time (branches `cv-interview/rewrite-9-1` … `-9-5`, one pull request each); then the module 9 wrap-up pull request (catalog lines including the new 9.5, PLAN rows and totals, 8.3's pointer to 9.5).
Open questions: none.

## 2026-12-26 · Claude · branch cv-interview/module-08-wrapup · PR #173
Done: T-023 done. Six agents wrote module 8, one PR each (#168 8.1, #167 8.2, #169 8.3, #172 8.4, #170 8.5, #171 8.6 new); this wrap-up adds their catalog lines, 8.5's new title and 8.6 (version 28; module hours 5 → 12 h), `review` rows and decisions in `PLAN.md`, outline corrections, T-050 (your module review, with the open questions) and T-051 to T-054 (small follow-ups).
Checks: #166, all lesson branches and this wrap-up merge onto `main` without conflicts; `css_ids.py` 0 shared ids; every module 8 lesson loads at 1280 light and 390 dark with equations rendered, no errors, no sideways scroll and no equation wider than its column; slide mode opens; `screens.py` against `main` differs only on the course map, module 8, 9.1's link to the previous lesson, and live-timing or animation noise (3.4, 5.4, 6.9, 10.4). The coordinator re-ran both live labs in a browser (same numbers as the text) and checked a sample of claims at their sources; that led to small fixes in 8.3, 8.5 and 8.6.
Merge order: #166 first, then #167–#172 (any order), this PR last.
Next: T-050 (your review); then T-020 (module 12) or the small fixes.
Open questions: see T-050.

## 2026-12-26 · Claude · branch cv-interview/module-08-outlines · PR #166
Done: at your request module 8 (T-023, now `doing`) runs before modules 12 and 16; you approved its outlines and answered the three decisions: live labs in 8.3 and 8.4, work after 2019 covered, re-identification as a new lesson 8.6. Recorded in `outlines/module-08.md` (the topics added for the 8.5/8.6 split are marked) with a decision in `PLAN.md`; empty `cv.css` groups 8.1–8.6 added so parallel lesson branches do not conflict; added T-049 (stale line in the course rules).
Next: you merge this PR; six lesson agents, three at a time (branches `cv-interview/rewrite-8-1` … `-8-6`, one pull request each); then the module 8 wrap-up pull request.
Open questions: none.

## 2026-12-21 · Claude · branch cv-interview/module-11-wrapup · PR #136
Done: T-019 done. Five agents wrote the new module 11 lessons, one PR each (#131 11.1, #132 11.2, #133 11.3, #134 11.4, #135 11.5); this wrap-up adds their catalog lines (version 27; module hours 7 → 10 h), `review` rows and decisions in `PLAN.md`, outline corrections, T-047 (your module review, with the agents' open questions), T-048 (4.5's probe-ranking claim) and F-002. Your chat review of 11.3's Barlow Twins preset was confirmed and fixed in #133.
Checks: all lesson branches and this wrap-up merge without conflicts; `css_ids.py` 0 shared ids; every module 11 lesson loads at 1280 light and 390 dark with no errors and no sideways scroll; `screens.py` against `main` differs only on the course map, the new lessons, pages whose bridges now link to published 11.x lessons, and live-animation noise; spot-checked DINOv3, DINO and BYOL numbers against the papers.
Merge order: #130 first, then #131–#135 (any order), this PR last.
Next: T-020 (module 12) or T-047; T-046 and T-048 are small fixes.
Open questions: see T-047.

## 2026-12-21 · Claude · branch cv-interview/module-11-outlines · PR #130
Done: you approved the module 11 outlines and three decisions (T-019, now `doing`); recorded in `outlines/module-11.md` with a decision in `PLAN.md` (live labs in 11.2 and 11.3, computed widgets in 11.4; I-JEPA in 11.4, LeJEPA in 11.3; RADIO and Web-SSL in 11.5, image–text objectives left to module 12); added empty `cv.css` groups 11.1–11.5 so parallel lesson branches do not conflict; added T-046 (10.3 points to the wrong module 11 lessons for DINO).
Next: you merge this PR; five lesson agents, three at a time (branches `cv-interview/rewrite-11-1` … `-11-5`, one pull request each); then the module 11 wrap-up pull request.
Open questions: none.

## 2026-12-20 · Claude · branch cv-interview/module-05-wrapup · PR #109
Done: module 5 rewritten by five parallel agents (PRs #98 5.1, #97 5.2, #96 5.3, #108 5.4, #107 5.5), all `review`; catalog lines and version 26, module hours 7 → 10, decisions and outline deviations recorded; T-022 done; review task T-043; follow-ups T-044 (7.4's LR-ASPP numbers) and T-045 (4.7's bridge to 5.5). Tested together: no merge conflicts, 0 shared css ids, every lesson part loads without errors.
Next: you merge the five lesson PRs (any order), then this wrap-up last; review module 5 (T-043); then T-019 (module 11).
Open questions: none; your answers in chat on 5.4's length and lab time and 5.5's assumed copy speeds are recorded in T-043 (all kept).

## 2026-12-19 · Claude · branch cv-interview/module-05-outlines · PR #93
Done: you asked why module 5's lessons are 55–65 min against 115–140 in modules 4 and 6; they are still the old style (`rework`), scheduled after modules 11, 12 and 16. At your request module 5 is brought forward (T-022 before T-019); you approved its outlines and the three decisions, recorded in `outlines/module-05.md` with a decision in `PLAN.md`; T-022 is `doing`; empty `cv.css` groups 5.1–5.5 added so parallel lesson branches do not conflict.
Next: you merge this PR; lesson agents write 5.1–5.5 (three at a time) on branches `cv-interview/rewrite-5-N`, then the module 5 wrap-up.
Open questions: none.

## 2026-12-07 · Claude · branch cv-interview/module-10-wrapup · PR #76
Done: module 10 rewritten in two parts per lesson by six parallel agents (PRs #70–#75; outlines PR #69); this wrap-up sets catalog lines (version 25), module 10 hours (8 → 12 h), PLAN rows to `review`, the decision with all deviations and your RoPE answer, T-018 done; takes 10.1 and 10.5 off T-039; notes in T-019 and T-020 what module 10 already teaches (registers, NaViT, SoViT, Hiera). The coordinator checked every claim the agents marked unchecked and fixed one sentence in 10.3 (stand-alone self-attention was +0.5 over ResNet-50, not "matched", on PR #73's branch).
Next: you merge #69, the lesson PRs #70–#75, then this one; then T-042 (review module 10) and T-019 (module 11 outlines).
Open questions: in T-042 (10.3's lab length and conv-stem size, 10.4's toy teacher); you will check the 10.1 and 10.3 labs on a real phone and the rendered equations.
Added: T-042 review.

## 2026-12-07 · Claude · branch cv-interview/module-10-outlines · PR #69
Done: you approved the module 10 outlines (T-018, now `doing`); recorded in `outlines/module-10.md` with a decision in `PLAN.md` (live labs in 10.1 and 10.3, 10.4's Mixup/CutMix widget retired, Mamba with mechanism in 10.6, registers and NaViT in 10.3, hours as the sum of the lessons in the wrap-up); added empty `cv.css` groups 10.1–10.6 so parallel lesson branches do not conflict.
Next: six lesson agents, three at a time (branches `cv-interview/rewrite-10-1` … `-10-6`, one pull request each); then the module 10 wrap-up pull request (which also takes 10.1 and 10.5 off T-039).

## 2026-12-06 · Claude · branch cv-interview/module-07-wrapup · PR #68
Done: module 7 rewritten in two parts per lesson by seven parallel agents (PRs #56–#58, #61–#63, #67; outlines PR #55); this wrap-up sets catalog lines (version 24), module 7 hours (9 → 14 h), PLAN rows to `review`, the decision with all deviations, T-017 done; takes 7.1, 7.2, 7.5 and 7.6 off T-039; notes in T-020 that 12.6 links back to 7.7's SAM 3. The coordinator also softened one unverified sentence in 7.7 (the IoU head's training, on PR #67's branch).
Next: you merge #55, the lesson PRs, then this one; then T-041 (review module 7) and T-018 (module 10 outlines).
Open questions: answered in chat (recorded in T-041); you will check the 7.3 and 7.4 labs on a real phone and the rendered equations, and add tasks if needed.
Added: T-041 review.

## 2026-12-06 · Claude · branch cv-interview/module-07-outlines · PR #55
Done: you approved the module 7 outlines (T-017, now `doing`); recorded in `outlines/module-07.md` with a decision in `PLAN.md` (two live labs in 7.3 and 7.4, SAM 3 in full in 7.7, post-2018 semantic segmentation at map level in 7.4, hours as the sum of the lessons in the wrap-up); added empty `cv.css` groups 7.1–7.7 so parallel lesson branches do not conflict.
Next: seven lesson agents, three at a time (branches `cv-interview/rewrite-7-1` … `-7-7`, one pull request each); then the module 7 wrap-up pull request (which also takes 7.1, 7.2, 7.5 and 7.6 off T-039).

## 2026-12-06 · Claude · branch cv-interview/module-06-wrapup · PR #54
Done: module 6 rewritten in two parts per lesson by ten parallel agents (PRs #42, #43, #46–#53; 6.4 merged as #48); this wrap-up sets catalog lines (version 23), module hours (6 → 20 h, 4 → 14 h), PLAN rows to `review`, the decision with all deviations, T-016 done; adds 6.4's sentence on Detectron2's `>=` (6.3's links to 6.4 were fixed on its own branch).
Next: you merge the lesson PRs, then this one; then T-038 (review module 6) and T-017 (module 7 outlines).
Open questions: listed in T-038 (6.7 lab shows no AP gain for focal loss → T-040; 6.8 simulated predictions and SimOTA version; 6.9 at 140 min; 6.10 lab time on a real phone).
Added: T-038 review, T-039 links into module 6, T-040 harder 6.7 lab; PARALLEL.md notes on the session folder and usage-limit resumes.

## 2026-12-05 · Claude · branch cv-interview/module-06-outlines · PR #41
Done: you approved the module 6 outlines (T-016, now `doing`); recorded in `outlines/module-06.md` with a decision in `PLAN.md` (two live labs in 6.7 and 6.10, an attention primer in 6.10, 2024–25 detectors at map level, hours 19 for module 6 and the real length for module 4 in the wrap-up); added empty `cv.css` groups 6.1–6.10 so parallel lesson branches do not conflict.
Next: ten lesson agents, three at a time (branches `cv-interview/rewrite-6-1` … `-6-10`, one pull request each); then the module 6 wrap-up pull request.

## 2026-12-05 · Claude · branch cv-interview/parallel-playbook · PR #40
Done: recorded your answers to the module 4 review questions and the raised study-hour target (about 220 hours) in `PLAN.md` and the course `AGENTS.md`; wrote `PARALLEL.md`, the process for writing a module with parallel agents (coordinator steps, lesson-agent brief, merge order, lessons learned from module 4); T-016 now points to it; T-032 notes your answers (module approval still to come); T-037 follows the dark-mode decision.
Next: T-016 in a fresh session (module 6 outlines, then lesson agents three at a time).

## 2026-12-04 · Claude · branch cv-interview/module-4-wrapup · PR #39
Done: module 4 rewritten by seven parallel agents (PRs #31–#36, #38, lesson files and own `cv.css` group only); this PR adds their PLAN rows (`review`) and catalog lines, bumps the catalog to version 22, closes T-015, adds review task T-032 and follow-ups T-033–T-037; outline corrected for 4.2's lab. Checked: all seven branches plus this one merge cleanly together; `tools/css_ids.py` 0 shared ids; every module 4 page loads without errors; `tools/screens.py` on the merged result against `main`.
Notes: the agents hit the 5-hour usage limit twice and were resumed; several arXiv/GitHub pages were blocked by unanswered permission prompts, so papers were checked through other copies; NFNets' dropout and stochastic-depth rates could not be checked (4.3 describes them in words).
Open question: new-style lessons run about 2 hours each; at that rate the full course would be about 220 hours against the planned ~140.
Next: you review module 4 (T-032); then T-016 (module 6 outlines).

## 2026-12-03 · Claude · branch cv-interview/module-4-outlines · PR #29
Done: you approved the module 4 outlines (T-015, now `doing`); recorded in `outlines/module-04.md` with a decision in `PLAN.md`; added empty `cv.css` groups for 4.1, 4.6 and 4.7 so parallel lesson branches do not conflict.
Next: seven agents write 4.1–4.7 in parallel (branches `cv-interview/rewrite-4-1` … `-4-7`, one pull request each, branched from this one); then a wrap-up pull request (catalog version, T-015 done, module review task, log, whole-course screenshot check).

## 2026-12-03 · Claude · branch cv-interview/scope-widget-styles · PR #28
Done: T-013: the only id in `cv.css` shared by two lessons was `#rfTable` (2.5's rule gave 0.5's non-clickable rows a pointer cursor); renamed to `rfLayerTable` in 0.5; added `tools/css_ids.py` and the rule in the course `AGENTS.md`; catalog version 21. T-005 closed: the site is live on GitHub Pages, link at the top of the root `README.md`.
Checked: `tools/css_ids.py` reports 0 shared ids for CV, Databases and Kubernetes; class reuse across lessons reviewed (all deliberate); `tools/screens.py` before and after on the whole CV course.
Next: T-015, outlines for all 7 lessons of module 4 for your approval. T-007 and T-006 remain as agent tasks.

## 2026-12-03 · Claude · branch cv-interview/rewrite-order · PR #27
Done: you agreed the rewrite order for the remaining 108 lessons and per-module review; written under Decisions in `PLAN.md`; T-004 done; one task per module added in order (T-015 module 4 … T-031 module 17).
Next: T-015, outlines for all 7 lessons of module 4 for your approval. Agent tasks T-013 (id collisions in `cv.css`), T-007, T-006 remain open; T-013 is worth doing before many new widgets are added. T-005 is out of date (the site is live on GitHub Pages) and only needs closing.

## 2026-12-02 · Claude · branch cv-interview/approve-3-7 · PR #26
Done: you approved lesson 3.7 in chat; marked it `done` in `PLAN.md`; T-014 done. Module 3 is complete: all 7 lessons approved in the new style.
Next: T-004 (your decision on which module to rewrite next). Agent tasks open meanwhile: T-013 (id collisions in `cv.css`), T-007 (wide diagrams on phones), T-006 (3.2's part split). T-005 is out of date: the repo is public and the site is live on GitHub Pages, so it only needs closing with the link in the README.

## 2026-12-01 · Claude · branch cv-interview/rewrite-3-7 · PR #25
Done: rewrote 3.7 (Channel and spatial attention) from the approved outline: two parts, 21 Why blocks, 2 new widgets (context-switch lab with live training: a plain GAP head stays at 70–76%, SE reaches 93–97%; sigmoid-versus-softmax gates), kept widgets extended; T-010 done, lesson now `review` (T-014). Module 3 is fully rewritten.
Checked: facts against the papers (SENet incl. ablation tables 10–16, CBAM, ECA-Net, SKNet, Gather-Excite, Coordinate Attention, scSE, MnasNet, MobileNetV3, ResNet-RS, X3D, ConvNeXt V2) and torchvision source for SE sizing in MobileNetV3/EfficientNet/RegNetY; counts in code (SE overhead per r matches the paper's 45.7/35.7/30.7/28.1/26.9 M); lab results for seeds 1–5 in Node and the browser; 390/1280 px light and dark; `tools/screens.py` on the whole course (only 3.7 and the course map's 3.7 duration changed; 3.4, 4.1 and 5.4 also differ main-vs-main).
Fixed from the old lesson: MobileNetV3 does not say SE was placed selectively for latency (it reports "no discernible latency cost"); SENet's ablation numbers use a different baseline (23.30%) from its headline table (24.80%); the old toy widget hard-coded a dark background in light mode.
Next: you review 3.7 (T-014); then T-004 (which module next).

## 2026-12-01 · Claude · branch cv-interview/approve-3-1-3-5-3-6 · PR #22
Done: you approved lessons 3.1, 3.5 and 3.6 in chat; marked them `done` in `PLAN.md`; T-008, T-011 and T-012 done. Module 3 now has 6 of 7 lessons done.
Next: T-010 (rewrite 3.7, starting with an outline for your approval); then T-004 (which module next).

## 2026-11-30 · Claude · branch cv-interview/rewrite-3-6 · PR #21
Done: rewrote 3.6 (ResNet descendants) from the approved outline: two parts, 19 Why blocks, 3 new widgets (drop-path sampler, downsampling-block coverage grid for ResNet-B/C/D, compute-budget allocator), new sections on ResNet-B/C/D, ResNet-RS and spending a compute budget; T-009 done, lesson now `review` (T-012).
Checked: facts against the papers (WRN, stochastic depth, DenseNet, ResNeXt, Bag of tricks, ResNet-RS, Identity Mappings, memory-efficient DenseNet, CheXNet, Mahajan et al.), timm and ConvNeXt source for drop path; parameter and MAC counts in code (matches torchvision exactly: ResNet-50 25,557,032, ResNeXt-50 25,028,904, WRN-50-2 68,883,240, DenseNet-121 7,978,856); 390/1280 px light and dark; `tools/screens.py` on the whole course (only 3.6 and the course map's 3.6 duration changed; 4.1 and 5.4 differ between any two runs).
Fixed from the old lesson: the 85.4% Instagram ResNeXt was pretrained on 940 M images, not 3.5 B.
Found: T-013 (widget ids in `cv.css` collide across lessons; 3.6's first chart id `svgSd` widened 6.5's SSD diagram, renamed before the PR).
Next: you review 3.6 (T-012), 3.5 (T-011) and 3.1 (T-008); then T-010 (3.7).
Notes: the budget widget shows no speed estimate on purpose: a roofline estimate on a V100 put almost every layer above the ridge point and so just followed FLOPs, contradicting ResNeXt's measured 36% slowdown.

## 2026-11-30 · Claude · branch cv-interview/rewrite-3-5 · PR #18
Done: rewrote 3.5 (ResNet) from the approved outline: two parts, 17 Why blocks, 2 new widgets (degradation lab with live training, residual stream at initialization), a new "Training a ResNet" section; T-003 done, lesson now `review` (T-011).
Checked: facts against the papers (ResNet, Identity Mappings, Veit et al., Balduzzi et al., Goyal et al., ResNet strikes back, torchvision docs); counts in code (ResNet-50 = 25,557,032 parameters); widget claims measured in the browser; 390/1280 px light and dark; `tools/screens.py` on the whole course (only 3.5 and the home page's 3.5 duration changed; 3.2, 4.1 and 5.4 show rendering noise that also appears main-vs-main).
Next: you review 3.5 (T-011) and 3.1 (T-008); then T-009 (3.6).
Notes: the kept wide widgets (shattered gradients, paths) now scroll sideways on phones instead of shrinking (part of T-007, for this lesson only). Veit et al.'s text says deleting 10 of 54 blocks leaves "a factor of roughly 10⁻⁶" of the paths, but 2⁴⁴/2⁵⁴ ≈ 10⁻³; the lesson gives 2⁴⁴ and avoids the ratio.

## 2026-11-29 · Claude · branch cv-interview/split-t-003
Done: split T-003 (rewrite 3.5 to 3.7) into one task per lesson: T-003 (3.5 ResNet), T-009 (3.6 ResNet descendants), T-010 (3.7 attention). Each starts with an outline for your approval.
Next: T-003, starting with the 3.5 outline.
Open questions: T-005 looks out of date (GitHub Pages is already live), but the root README still has no site link.

## 2026-11-29 · Claude · branch cv-interview/rewrite-3-1 · PR #4
Done: rewrote 3.1 (VGG) in the 3.2 style from the outline you approved: two parts, 17 Why blocks, 2 new widgets (receptive-field tracker, dense evaluation), RepVGG included; T-002 done, lesson now `review`.
Checked: numbers in code, facts against the papers, 390/1280 px light and dark, `tools/screens.py` on the whole course.
Next: you review 3.1 (T-008); then T-003 (3.5 to 3.7).
Found: T-006 (3.2 part split mid-section), T-007 (widget text too small on phones in older lessons).

## 2026-11-29 · Claude · branch cv-interview/approve-3-3-3-4 · PR #3
Done: you approved lessons 3.3 and 3.4; both marked `done` in `PLAN.md`, decision recorded, T-001 closed.
Next: T-002 (rewrite 3.1 VGG), then T-003.
Open questions: rewrite order (T-004).

## 2026-11-29 · Claude · branch step3-rules-and-tracking
Done: repo rules (`/AGENTS.md`), `shared/COMPONENTS.md`, templates for new courses, and this course's `AGENTS.md`, `PLAN.md`, `TASKS.md`, `FEEDBACK.md` and `LOG.md`.
Status set from the course's history: 3.2 approved (`done`), 3.3 and 3.4 rewritten but not yet approved (`review`), the other 58 published lessons in the old style (`rework`), 54 not written (`planned`).
Next: T-001 (review 3.3 and 3.4), then T-002.
Open questions: rewrite order (T-004) and how to publish (T-005).

## 2026-11-29 · Claude · PR #1 (merged) and the initial commit
Done: imported the course unchanged from its Claude page (61 published lessons), then moved its engine to `shared/engine/`. Screenshots of every page before and after were identical.
