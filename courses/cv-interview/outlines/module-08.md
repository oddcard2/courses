# Module 8 · Metric Learning, Faces and Retrieval: approved outlines

Approved by you in chat on 2026-12-26 (T-023). The old module had five short lessons; it now has six, because you decided to give re-identification its own lesson, 8.6. Each lesson is written in the style of lesson 3.2 (see the course `AGENTS.md`) by a separate agent following `PARALLEL.md`, one branch and pull request per lesson; the module is reviewed as a whole when all six are in `review`.

The outlines of 8.1 to 8.4 are as you approved them. The split of 8.5 into 8.5 and 8.6 was drawn up after your answer: the approved topics are divided between the two lessons, and the items marked *(added for the split)* fill 8.6 to full length and give 8.5 a widget in place of the metrics widget that moved.

## Common to all six lessons

- Two parts (`html: 2`), about 110 to 120 minutes per lesson (both parts together, as the catalog's `min` counts it), in the 3.2 structure: overview, history with timeline and papers, topic sections with Why blocks, 4 or 5 derivations, 3 to 5 domain cards, senior discussion, about 12 flashcards, 14 quiz questions, 5 open-ended questions, what comes next. Module hours (5 h in the catalog) become the sum of the lessons in the wrap-up, about 12 h.
- Every old widget stays, reviewed and extended where useful (the old 8.5's CMC/AP/INP widget moves to 8.6).
- Linked, not re-taught: label smoothing hurting retrieval features (3.2); BatchNorm (3.4); random erasing and augmentation as an invariance prior (4.4); transfer learning and linear probes (4.5); calibration and class imbalance (4.6); sharded and large-batch training (4.7); INT8 quantization of networks (5.4) and latency budgets (5.5); the AP machinery and COCO conventions (6.1); InfoNCE, temperature, SupCon, hard and false negatives in self-supervision (11.2); collapse in self-supervision (11.3); DINOv2 and DINOv3 features, KoLeo and retrieval-based curation (11.5).
- Left to later modules: classical keypoints (1.1); distribution shift and label noise in general (9.4); CLIP and SigLIP objectives and their temperature (12.1, 12.2); multi-object tracking (14.4); feature matching for geometry (15.1, 15.2); full system design and case studies (16.1, 16.6).
- Fixed point: 11.2 cites the N-pair → InfoNCE step as "lesson 8.3, M5" and links to 8.1 and 8.3 for the contrastive and triplet losses. 8.3 keeps that derivation as M5.
- Two threads run through the module: **what each sample is compared with** (one other image in 8.1 → a triplet, a batch, a memory in 8.3 → class centres in 8.4 → a whole gallery in 8.5 and 8.6) and **where the decision threshold comes from** (score distributions in 8.1 → the 1:N error budget and groups in 8.2 → open-set matching across cameras in 8.6). Each lesson says where it sits on both.
- Decisions in chat: (1) two live training labs in the browser, 8.3 (mining strategies, with label noise) and 8.4 (softmax against margin losses, scored on held-out identities); the text reports what they really show over 5 seeds; (2) work after 2019 is covered (Partial FC, AdaFace, foundation-model embeddings, RaBitQ, ILIAS and others) although outside the module's 2006–2019 era; (3) re-identification becomes a separate lesson, 8.6; 8.5 is retitled "Image retrieval at scale" and 8.6 is "Person and vehicle re-identification".

## 8.1 Siamese networks and contrastive loss

- **Part 1:** History: signature verification with Siamese networks (1993), linear metric learning (Xing et al., LMNN, ITML), convolutional Siamese networks (2005), DrLIM (2006). The tasks: verification, closed- and open-set identification, retrieval. Why not a classifier. Shared weights. The contrastive loss as two springs; what the margin does; collapse without negatives; pair sampling. Normalized embeddings; choosing the embedding size.
- **Part 2:** From distances to decisions: FAR/FRR and the biometric terms FMR/FNMR, ROC and DET curves, EER, TAR at a fixed FAR. Confidence intervals at low FAR; choosing a threshold by cost and prior; score normalization; threshold drift. One-shot recognition (Koch et al.) and prototypical networks in brief.
- **Widgets:** Training an embedding with the contrastive loss; Genuine and impostor distances (kept). New: how many impostor pairs you need (the confidence interval of a measured FAR against the number of pairs). New: threshold by cost and prior.
- **Math:** M1 the contrastive loss and its gradients. M2 collapse, and what fixes the scale. M3 Mahalanobis metrics are linear embeddings. M4 Euclidean and cosine on the sphere. M5 d′, EER and TAR at a fixed FAR, and the "rule of three".
- **Boundaries:** triplets are 8.3; the 1:N error budget is 8.2; InfoNCE is 11.2.

## 8.2 Deep face recognition

- **Part 1:** History: Eigenfaces, Fisherfaces, LBP, then DeepFace, DeepID2, FaceNet, ArcFace. Each pipeline stage and how it fails: detection, five-point alignment, embedding, templates, quality checks. Training sets and their provenance (CASIA-WebFace, MS-Celeb-1M and its withdrawal, WebFace260M, synthetic faces).
- **Part 2:** Benchmarks from LFW to IJB-C and NIST's FRTE (called FRVT until 2023; the old lesson uses the old name). 1:N search, FPIR and FNIR. Demographic differentials, and what a single threshold does to groups. Presentation attacks, morphing and injection attacks. Template protection, GDPR and the EU AI Act, stated as of the writing date.
- **Widgets:** Five-point alignment; False alarms in 1:N search (kept). New: one threshold, several groups. New: template builder (mean, quality-weighted or max fusion, with one bad image).
- **Math:** M1 Umeyama's least-squares similarity. M2 how landmark noise propagates (two against five points). M3 templates and variance reduction. M4 the 1:N error budget. M5 what a benchmark's size can resolve.
- **Boundaries:** triplet mining is 8.3; margin losses are 8.4 (named here only); search indexes are 8.5.

## 8.3 Triplet loss and hard mining

- **Part 1:** History: LMNN, deep ranking, FaceNet, "In Defense of the Triplet Loss". Easy, semi-hard and hard triplets. P × K batches, batch-all, batch-hard, the soft margin. Why the hardest negatives cause collapse; what label noise does to hard mining.
- **Part 2:** Distance-weighted sampling, lifted structure, N-pair, multi-similarity, Circle loss, cross-batch memory. Proxy losses (Proxy-NCA, Proxy Anchor); losses that approximate AP (Smooth-AP) in brief. Fair evaluation: Recall@K, MAP@R and "A Metric Learning Reality Check".
- **Widgets:** Mining inside a P × K batch; Counting triplets (kept). New: live lab (decided in chat): a small network trained in the browser with random, semi-hard, batch-hard and batch-all mining and a label-noise slider; retrieval on held-out classes, the share of active triplets and signs of collapse; ranges measured over 5 seeds. New: pairwise distances on a high-dimensional sphere, against what each sampling rule picks.
- **Math:** M1 the triplet loss and its gradients. M2 batch-hard and the soft margin. M3 the collapsed point and its gradient. M4 counting triplets, and the distribution of distances on the sphere. M5 from N-pair to InfoNCE to proxies (11.2 cites this as M5).
- **Boundaries:** InfoNCE, temperature and SupCon in depth are 11.2; margin softmax is 8.4; the re-ID recipe is 8.6.

## 8.4 Margin-based softmax losses

- **Part 1:** Separable against compact features. Center loss; normalizing weights and features; the scale. SphereFace, CosFace, ArcFace: the geometry, the combined margin, the θ + m > π problem and its fix.
- **Part 2:** Choosing s and m, and how training fails. Millions of identities: sharded classifiers, Partial FC. Noisy and low-quality data: sub-center ArcFace, MagFace, AdaFace. Long tails. Margin losses outside faces (landmarks, products, speakers). When to prefer triplets or SupCon instead.
- **Widgets:** Target logits and decision boundaries; How large must s be? (kept). New: live lab (decided in chat): softmax, normalized softmax, CosFace and ArcFace trained in the browser on toy identities and scored on *held-out* identities; ranges measured over 5 seeds. New: AdaFace's margin against image quality.
- **Math:** M1 the normalized softmax and its gradient. M2 one formula for three margins. M3 the binary decision boundaries. M4 the lower bound on s. M5 a stable ArcFace implementation, and Partial FC's memory.
- **Boundaries:** CLIP's and SigLIP's temperatures are 12.1 and 12.2; mining is 8.3.

## 8.5 Image retrieval at scale

- **Part 1:** History: Video Google and bags of visual words, product quantization, CNN descriptors, GeM, FAISS. Global descriptors: R-MAC, NetVLAD, GeM, whitening, multi-scale; foundation-model embeddings as today's baseline (link to 11.5). Exact search and what it costs. IVF. Product quantization, OPQ and asymmetric distances. IVF-PQ on residuals.
- **Part 2:** HNSW. RaBitQ, DiskANN and GPU graphs at map level; choosing an index. Filtered search, inserts and deletes. Re-ranking a shortlist: exact distances, local features with RANSAC, query expansion. Index recall against end-to-end quality. Benchmarks from Revisited Oxford and Paris to ILIAS (2025). Backward-compatible embeddings and index migration. Near-duplicate and copy detection in brief.
- **Widgets:** Product quantization on real vectors (kept). New: IVF and HNSW step by step on 2-D points (recall against distances computed). New: index planner (memory and scan cost for your N, d and code size). New *(added for the split)*: spatial verification (RANSAC on matched keypoints: a true match against a look-alike).
- **Math:** M1 GeM pooling and whitening. M2 product quantization and asymmetric distance. M3 the cost of IVF and the best nlist. M4 how many RANSAC iterations *(added for the split)*. M5 query expansion.
- **Boundaries:** re-ID, CMC/mINP and k-reciprocal re-ranking are 8.6; feature matching for geometry is 15.1 and 15.2; full system design is 16.1.

## 8.6 Person and vehicle re-identification (new lesson)

- **Part 1:** History *(added for the split)*: hand-crafted features with a learned metric (KISSME, LOMO + XQDA), then Market-1501, DukeMTMC (withdrawn), MSMT17. The task and its protocol: disjoint identities, cross-camera matching, junk images. Metrics: CMC, mAP, mINP and when they disagree. The BNNeck strong baseline: ID loss plus batch-hard triplet, last stride 1, and why the two losses conflict without the neck. Part-based features (PCB, MGN) in brief *(added for the split)*.
- **Part 2:** TransReID and CLIP-ReID in brief; pretraining on people (LUPerson, SOLIDER) at map level *(added for the split)*. k-reciprocal re-ranking. What breaks in deployment: domain shift and camera bias, pseudo-label adaptation in brief, clothing change, occlusion, detector errors. Vehicle re-ID (VeRi-776, VehicleID): near-identical cars, viewpoint, plates, time and place constraints. From crops to a system: tracklets, open-set thresholds, camera topology, privacy.
- **Widgets:** CMC, AP and INP on one ranked list (kept, moved from the old 8.5). New: k-reciprocal re-ranking step by step. New *(added for the split)*: the protocol and camera bias (the same gallery scored with and without same-camera matches).
- **Math:** M1 CMC, AP and INP. M2 ID loss, triplet loss and the BNNeck. M3 the k-reciprocal set and the Jaccard distance. M4 camera bias and per-camera normalization *(added for the split)*. M5 combining appearance with time and place *(added for the split)*.
- **Boundaries:** mining is 8.3; margin losses are 8.4; approximate search is 8.5; tracking is 14.4; distribution shift in general is 9.4.

## Corrections after writing (2026-12-26)

- 8.5: IVF and HNSW are two widgets on the same points, one per part, so the lesson has five widgets.
- 8.6: a fourth widget (identical vans told apart by travel time) supports M5.
- Other deviations are listed in `PLAN.md` → Decisions, 2026-12-26 (module 8 wrap-up).
