# Experimentation Interview Course: plan

## Goal
Advanced A/B testing and causal inference for interviews up to Senior and Staff level. Rules, lesson template and standards: `AGENTS.md`. The original brief is the Claude doc "A/B Testing Course Brief": https://claude.ai/artifact/CSU6fAFnvfnA5kMqhV74cp

## Status
Statuses: `planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.

**Totals:** 28 lessons in 14 modules. 14 published (`review`: each passed an independent review before publishing, but none is marked approved in this repo yet), 14 planned.

| Lesson | Title | Status | File |
|---|---|---|---|
| 0.1 | Hypothesis tests, p-values, confidence intervals and power | review | `lessons/0-1.html` |
| 0.2 | CLT, t vs z, the bootstrap and the delta method | review | `lessons/0-2.html` |
| 1.1 | Potential outcomes, ATE/ATT/CATE and SUTVA | review | `lessons/1-1.html` |
| 1.2 | DAGs: confounders, colliders, mediators, backdoor criterion | review | `lessons/1-2.html` |
| 2.1 | Metrics and the randomization unit | review | `lessons/2-1.html` |
| 2.2 | MDE, sample size, duration and allocation | review | `lessons/2-2.html` |
| 3.1 | SRM and A/A tests | review | `lessons/3-1.html` |
| 3.2 | Novelty and primacy effects, Twyman's law and other validity threats | review | `lessons/3-2.html` |
| 4.1 | CUPED and its relatives (reference lesson) | review | `lessons/4-1.html` |
| 5.1 | Peeking and sequential testing | review | `lessons/5-1.html` |
| 5.2 | Multiple testing: FWER and FDR | review | `lessons/5-2.html` |
| 6.1 | Segments, Simpson's paradox and subgroup fishing | review | `lessons/6-1.html` |
| 6.2 | Meta-learners, causal forests and uplift | review | `lessons/6-2.html` |
| 7.1 | Network effects and cluster randomization | review | `lessons/7-1.html` |
| 7.2 | Marketplaces: switchbacks, budget-split and two-sided designs | planned | |
| 8.1 | Long-term effects, surrogates and holdouts | planned | |
| 8.2 | Interleaving and multi-armed bandits | planned | |
| 8.3 | Bayesian A/B testing | planned | |
| 9.1 | Propensity scores, matching and IPW | planned | |
| 9.2 | Doubly robust estimation, overlap and sensitivity analysis | planned | |
| 10.1 | Difference-in-differences and staggered adoption | planned | |
| 10.2 | Synthetic control, interrupted time series and geo experiments | planned | |
| 10.3 | Regression discontinuity | planned | |
| 10.4 | Instrumental variables | planned | |
| 11.1 | Double machine learning and causal discovery | planned | |
| 12.1 | Conflicting metrics, launch decisions and explaining uncertainty | planned | |
| 13.1 | Question bank and answer framework | planned | |
| 13.2 | Timed mock cases and a take-home analysis | planned | |

## Notes for the next lesson

What each published lesson owns (later lessons link back instead of repeating), the symbols it took, and what it expects later lessons to link to. Read these before choosing notation.

- **0.1** Owns p-values, CIs, power, Type M/S and false positive risk; 2.2 links back and focuses on sample-size planning. Only previews 0.2 topics. Notation: μ means and rates, π₀ share of null ideas, m equivalence margin. JS helpers: normal CDF/quantile, t CDF, permutation and Mann–Whitney tests.
- **0.2** Owns CLT speed (Berry–Esseen, Edgeworth, 355κ² rule), skew cancelling in 50/50 vs ramps, t vs z, bootstrap (percentile, bootstrap-t, BCa, Poisson), delta method for ratio metrics and percent lift, Fieller. Notation: κ skewness (not γ, reserved for slopes), w treatment share, Xᵢ ratio denominator (4.1 used X as covariate), R ratio, L relative lift, ρ Fieller ratio. JS helpers: qt975, samplers (gamma, Poisson, beta, binomial), runChunked for non-blocking simulations, svgW for responsive SVG text. Links: 2.1 can link to its §4 ratio explorer; 2.2 can reuse the §1 calculator idea for ramps; 4.1's capping note links here.
- **1.1** Owns potential-outcomes notation (Dᵢ, Yᵢ(d), τᵢ), estimands ATE/ATT/ATC/CATE/SATE/PATE/ITT/GTE, selection-bias decomposition, Neyman unbiasedness and conservative variance (S_τ²), Fisher sharp vs Neyman weak null, SUTVA and the interference catalogue (Lyft 6× is a toy model; eBay ≈2× real). Links forward: 2.1 ratio of averages and triggering; 4.1 Lin; 6.x CATE; 7.x interference designs; 9.x unconfoundedness/overlap; 10.4 ITT ÷ adoption. Gap: no Reddit/Cross Validated source opened.
- **1.2** Owns DAG/SCM basics, d-separation, do vs conditioning, backdoor and adjustment criteria, front door, colliders and post-treatment selection (triggering done right), M-bias, Table 2 fallacy, mediation (CDE/NDE/NIE), instruments vs precision variables, Simpson via arrows. Notation: 𝒜 for conditioning sets (Z is the normal draw); node names avoid P, R, L, B, T, C, W, Z, E, V; path coefficients a with arrow subscripts. Reusable JS: DAG engine with Bayes-ball d-separation (checked against networkx), drawDag, linear-SEM solver. Links forward: 2.1, 3.1, 4.1, 6.1, 8.1, 9.x, 10.4, 11.1.
- **2.1** Owns OEC and metric taxonomy (goal/driver/guardrail/diagnostic), metric sensitivity, ratio of sums vs mean of ratios, randomization vs analysis unit, design effect 1+(k−1)ρ_ICC and n_eff, few-cluster inference (CR2, wild cluster bootstrap, randomization inference), cookie churn, triggering and dilution. Notation: ρ_ICC (plain ρ stays the CUPED correlation), k cluster size. Links forward: 3.1, 5.2, 7.1, 8.1.
- **2.2** Owns sample-size/MDE formulas and the rule of 16 (control-variance plug-in fails at rare rates; Lehr's average-rate version works), proportions three ways, unequal splits 4w(1−w), Neyman allocation with costs, √k control rule, Bonferroni cost, MDE from traffic, returning-user reach N(days) ≈ N₇(days/7)^η, CUPED/triggering/design effect in planning, post-hoc power. Notation: δ MDE, k number of treatment arms, h interval half-width, ES_arc for Cohen's h. Note: 0.2 cites Bing skewness 17.9/5.2 from the authors' copy; the published 2015 correction says 18.2/5.3.
- **3.1** Owns SRM: two-arm Z and J-arm chi², strict thresholds (p < 0.0005), smallest detectable leak λ_min ≈ 2(z₁₋α/₂ + z₁₋β)/√N, selection-bias formula, triggered SRM, segment drill-down, sequential SRM with a Bayes factor, A/A tests (p-value uniformity, exact binomial bands, offline re-randomization), bounds when SRM can't be fixed (Manski, Lee trimming). Notation: λ leak share, J arms (J = k + 1), ψ Bayes-factor prior strength, B re-randomizations.
- **3.2** Owns novelty and primacy via τ(a) = τ∞ + τ_nov·e^(−λ_nov·a) over exposure age a, the test estimate as a weighted average over ages, calendar-day vs days-since-exposure plots, within-user decay contrast ξ, why a "trending down" effect is usually noise, learning effects and post-periods, Twyman's law, validity framings, day-of-week mix. Notation: λ_nov decay rate (plain λ stays 3.1's leak share), ξ within-user contrast, D test length and d calendar day.
- **4.1** Reference lesson. Covers CUPAC, MLRATE, ANCOVA, Lin, post-stratification briefly; later lessons link back instead of repeating.
- **5.1** Owns peeking inflation (Armitage 1969, Miller's 26.1% reproduced, law of the iterated logarithm), Pocock / O'Brien–Fleming / Lan–DeMets spending, inflation factors (5 looks, 80% power: OBF 1.028, Pocock 1.229) and expected sample size, binding vs non-binding futility, mSPRT and confidence sequences via Ville's inequality (about 1.7× users for 80% power), e-values, ratio and windowed metrics in sequential tests, bias after early stopping, short Bayesian-monitoring section. Notation: K looks, ℓ look index, t_ℓ information fraction, c_ℓ bars, α*(t) spending, N_max/N_fix, IF, ν² mixing variance, Λ_n, CS_n, S_ℓ, drift ζ.
- **5.2** Owns FWER vs FDR, weak vs strong control, Bonferroni/Šidák/Holm/Hochberg/Hommel, closed testing, Dunnett with the √k control (2.349 equal, 2.368 √k for 3 arms), Tukey, maxT permutation for correlated metrics, fixed-sequence and Spotify's decision rule, BH with proof sketch, BY, adaptive BH (Storey–Taylor–Siegmund), q-values and local fdr, false coverage rate, FDX/k-FWER, looks × metrics, segments (shrinkage preview). Notation: M tests (m is 0.1's margin), M₀, π₀, V, N_rej (R is the ratio metric), FDP, FDR, q, test index g, ρ_z, Storey's threshold u. Fix applied: 2.2 Exercise 3 exact FWER is 4.68%.
- **6.1** Owns segment estimands and weighted averages, quantitative vs qualitative interactions, interaction tests (Cochran's Q, Gail–Simon), Gelman–Stern, the 4× interaction power rule (with its equal-variance condition), effect modification vs causal interaction, CUPED inside segments, Simpson's paradox in A/B tests, stratified/weighted fixes, post-treatment segments, subgroup fishing and the winner's curse, a pre-registration template, per-segment SRM multiplicity, James–Stein / Efron–Morris and empirical Bayes shrinkage. Notation: s, N_seg, τ_s, ω_s traffic share, w_s, γ_DX, σ_τ², B_s, Q_het, r.
- **6.2** Owns uplift vs risk targeting, what an RCT identifies, S/T/X/DR/R-learners (R-learner ↔ Lin with a linear fit), transformed outcome and its variance, double robustness incl. period confounding in ramps, causal trees with honesty, GRF and CI conditions, uplift/Qini curves, AUUC, Qini vs RATE/TOC, BLP/GATES/CLAN calibration, why in-sample curves lie, a z_het rule for hold-out size (simulation-checked), policy value, budgets, regret, multiple offers, a launch test for the policy. Notation: μ̂(x) for E[Y|X], Ỹ transformed outcome, Γ̂ DR score, ϖ policy, 𝒱 policy value, b share targeted, γ₁/γ₂ BLP, 𝓛 leaf, aᵢ(x) forest weights. Links: 1.1, 4.1, 6.1; Modules 7–11 and 8.x as plain text until built.
- **7.1** Owns interference in social graphs: what a user-level difference in means estimates (τ_dir in the linear-in-means model; the EATE of Sävje, Aronow and Hudgens), direction of bias by mechanism, Hudgens–Halloran direct/indirect/total/overall effects (cholera example), exposure mappings (Aronow–Samii; Ugander's fractional exposure), exposure probabilities (Bernoulli w^(deg+1) vs cluster w^nc), HT vs Hájek, graph cluster randomization with remaining bias −τ_ind·mean cut (Eckles–Karrer–Ugander), cluster-size choice by MSE, building clusters (reLDG, Louvain vs balanced partitions, 3-nets, whale clusters), the mixed Bernoulli-vs-cluster test (Saveski et al.; Chebyshev 1/√α = 4.47), exact tests (Athey–Eckles–Imbens), ego-clusters, randomized saturation (Baird et al.), production defaults (graph refresh, cluster hashing, two-level SRM, triggering, ramping). Uses 2.1's deff and few-cluster inference rather than re-deriving them. Notation: 𝓕_i friends (calligraphic N is the normal), D̄_{𝓕_i} share of friends treated, τ_dir/τ_ind, DE/IE/TE/OE, w_hi/w_lo saturations, Exp_i(d) exposure mapping, Θ exposure threshold (q is 5.2's FDR level, θ is CUPED), ET_Θ/EC_Θ, P_i(ET) exposure probabilities (π avoided), nc_i, cut_i and mean cut, purity, G clusters, cl(i), N_T/N_C users per arm, e_i residuals, Δ̂_mix, 𝒯 and Ω_focal for exact tests. Reusable JS: the NET engine (hierarchical planted-partition graph generator, partitions at several granularities with noise, cut stats, exact exposure probabilities by dynamic program, DM with user-level and CR1-style cluster SEs, HT/Hájek, linear-in-means regression, design-based SD from cluster totals, its expected value under the outcome model (expectedSS, exact trace formula) for the explorer table), which also runs standalone in Node; the builder's verification scripts are not in the repo. Links forward as plain text: 7.2 (marketplaces, switchbacks, budget-split), 10.2 (geo); 7.2 should link back here for exposure mappings, cluster-robust analysis and the mixed design.

## Decisions

- One lesson per chat; a module with several lessons gets several chats.
- Module 3 split into 3.1 (SRM and A/A tests) and 3.2 (novelty, primacy, Twyman's law and other validity threats).
- Lessons built by builder agents, checked by an independent reviewer, fixed by a fixer applying only findings judged real.
- 2026-11-29: course moved from separate Claude pages into this repo; links between lessons and the hub are now relative, nothing else changed. Publishing a lesson now means a pull request, not a new Claude page.
- 2026-11-29: **the course stays on its own engine for good.** Reason: its lessons are large single pages (150–340 KB) with dozens of custom widgets and their own design system; converting them is slow and risky and gives the learner nothing new. Its "Σ Notation" drawer may be offered to `shared/` for other courses instead (T-005).

- 2026-11-29: T-004 uses a fixed, clipped, pointer-transparent viewport around the notation drawer in all 13 published lessons, including reference 4.1. Closed drawer is inert; the slide animation remains. Lesson 2.1 also constrains flashcard grid tracks and wraps long text. Lesson approval statuses remain `review`; full-page verification is pending.
- 2026-12-01: T-004 verified on all 13 lessons in a real browser at 390 and 1280 px, both themes; no lesson changes were needed.
