# Module 6 · Object Detection: approved outlines

Approved by you in chat on 2026-12-05 (T-016). Each lesson is rewritten in the style of lesson 3.2 (see the course `AGENTS.md`) by a separate agent following `PARALLEL.md`, one branch and pull request per lesson; the module is reviewed as a whole when all ten are in `review`.

## Common to all ten lessons

- Two parts (`html: 2`), about 110 to 120 minutes each, in the 3.2 structure: overview, history with timeline and papers, topic sections with Why blocks, 4 or 5 derivations, 3 to 5 domain cards, senior discussion, about 12 flashcards, 14 quiz questions, 5 open-ended questions, what comes next.
- Every old widget stays, reviewed and extended where useful; one or two new widgets per lesson.
- Linked, not re-taught: box transforms, Mosaic, Copy-Paste and test-time augmentation for detection (4.4); GroupNorm, SyncBN and frozen BN for small-batch detection (3.4, 4.3); pretraining against training from scratch on COCO (4.5); repeat-factor sampling and the short focal-loss introduction (4.6); large batches (4.7); ResNet's stages (3.5); RepVGG re-parameterization (3.1); TensorRT and deployment (5.5).
- Left to later modules: Mask R-CNN and instance segmentation (7.5); mask classification, Mask2Former (7.6); open-vocabulary detection, Grounding DINO, OWL-ViT (12.3); ViT, Swin and ViTDet backbones in depth (10.3, 10.5); attention in depth (10.1); tracking (14.4); pose (14.5); LiDAR and BEV detection (15.6, 15.7); evaluation beyond mAP (16.4).
- Two threads run through the module: **which prediction counts as positive** (assignment: IoU thresholds → ATSS → dynamic assignment → one-to-one matching) and **who removes duplicates** (NMS → NMS-free one-to-one training). Each lesson says where it sits on both.
- Moves from the old lessons: SimOTA and dynamic assignment move from 6.9 to 6.8; quality focal loss and varifocal loss belong to 6.7; DFL stays in 6.9; deformable convolution is new, in 6.10.
- Decisions in chat: two live training labs (6.7 and 6.10); 6.10 opens with an attention primer of about 15 minutes; detectors from 2024–25 (YOLOv10–v12, YOLO26, D-FINE, DEIM, RF-DETR) are covered at map level in 6.9 and 6.10 although outside the module's 2013–2023 era (as RepVGG in 3.1); module 6's catalog hours become 19 (and module 4's are updated to its real length) in the wrap-up.

## 6.1 Detection fundamentals and metrics

- **Part 1:** What a detector outputs: box formats (xyxy, xywh, cxcywh), normalized against pixel coordinates, pixel conventions, rotated boxes in brief. IoU and GIoU as measures (GIoU as a loss is 6.9); why IoU is harsh on small objects. NMS: greedy, per-class against class-agnostic, threshold choice, failure in crowds, Soft-NMS, top-k pre-filter and batched GPU NMS, weighted box fusion for ensembles; NMS-free detectors as a preview (6.10).
- **Part 2:** Matching detections to ground truth and AP: VOC 11-point and all-point, COCO 101-point AP@[.5:.95], AP50 and AP75, AP S/M/L, AR, maxDets, crowd and ignore regions. Datasets and their metric quirks: VOC, COCO, LVIS federated evaluation (AP r/c/f), Open Images. Error analysis with TIDE's error types (classification, localization, both, duplicate, background, missed). From AP to a product: operating points, per-class thresholds, recall at a fixed precision.
- **Widgets:** IoU and GIoU playground (kept); NMS on a crowded scene (kept, add Soft-NMS and class-agnostic toggles); AP calculator (kept, add COCO 101-point interpolation). New: AP across IoU thresholds (a localization-jitter slider: AP50 holds while AP75 and AP@[.5:.95] fall). New: TIDE-style error breakdown (fix one error type and see what it is worth in AP).
- **Math:** M1 IoU and GIoU. M2 how far a small box may shift before IoU falls below a threshold, (w−d)/(w+d). M3 average precision exactly, with each interpolation scheme. M4 NMS cost and Soft-NMS. M5 AP is not an operating point.
- **Boundaries:** box encoding is 6.2; IoU losses are 6.9; mask AP and PQ are 7.1; tracking metrics are 14.4.

## 6.2 R-CNN: CNNs meet detection

- **Part 1:** Detection before CNNs in brief (sliding windows, HOG, DPM; module 1.2 will cover them). OverFeat. Region proposals: selective search, EdgeBoxes, recall at a fixed budget. The R-CNN pipeline: about 2,000 proposals, warping with context padding, a fine-tuned CNN, per-class SVMs, box regression.
- **Part 2:** The training recipe: fine-tuning positives at IoU ≥ 0.5, SVM negatives below 0.3 with hard negative mining; why the thresholds differ and why SVMs beat softmax then. Box regression: normalized log-space parametrization, the ridge penalty, why only proposals near an object are used. The ablations that taught the field: fine-tuning gain, pool5 against fc6 against fc7, AlexNet against VGG-16. Where the time goes, and what R-CNN left to fix.
- **Widgets:** Step through R-CNN, Box regression explorer, crops against shared features cost (kept). New: proposal budget (sliding windows of several scales and aspect ratios against proposal-like boxes on a synthetic scene; recall at IoU 0.5 and 0.7 as the number of windows grows, measured in the widget). New: warp against crop with context padding (what the CNN actually sees for tall and wide proposals).
- **Math:** M1 regression targets and decoding. M2 the ridge regressor. M3 hard negative mining. M4 the redundancy of crops. M5 why proposals work: recall at a budget.
- **Boundaries:** shared features are 6.3.

## 6.3 Sharing computation

- **Part 1:** Compute once: mapping a box onto the feature map (stride, rounding). SPPnet's spatial pyramid pooling, multi-scale training and testing, and its limit (no fine-tuning below the pooling layer). Fast R-CNN: RoI pooling forward and backward; hierarchical sampling (N images × R RoIs) and why the correlation was acceptable; the multi-task loss with smooth L1; single-stage training; single scale against an image pyramid.
- **Part 2:** RoIAlign: where quantization error comes from, bilinear sampling, sampling points, the half-pixel "aligned" correction; why it matters at high IoU and for masks (link to 7.5). Truncated SVD for the fully connected layers. Measured timings from R-CNN to SPPnet to Fast R-CNN, and the ablations (multi-task against staged training, softmax against SVM, more proposals). Proposals become the bottleneck, which leads to 6.4.
- **Widgets:** RoI pooling against RoIAlign; L1, L2 and smooth L1 (kept). New: SPP bin builder (any region size becomes a fixed-length vector; bin edges with floor and ceil). New: truncated SVD slider (rank against parameters, time and approximation error of a fully connected layer).
- **Math:** M1 spatial pyramid pooling arithmetic. M2 RoI pooling forward and backward. M3 RoIAlign's bilinear sampling. M4 the multi-task loss. M5 truncated SVD.
- **Boundaries:** the mask head is 7.5; learned proposals are 6.4.

## 6.4 Learning the proposals

- **Part 1:** MultiBox (learned class-agnostic priors) against the RPN. The RPN: 3×3 head, objectness and box deltas per anchor, anchors of 3 scales × 3 aspect ratios, translation invariance and parameter count. Anchor labelling: IoU above 0.7, below 0.3, the best-match rule, cross-boundary anchors, 256 anchors sampled 1:1. The loss and its normalization. The test-time path: top-k, NMS at 0.7, about 300 proposals.
- **Part 2:** Training the shared network: 4-step alternating training, approximate joint training, and the gradient with respect to box coordinates that it ignores. R-FCN: position-sensitive score maps, and why ResNet moved the per-RoI computation. Cascade R-CNN: why training at a higher IoU threshold alone hurt, and how the cascade fixes it. Two-stage detectors today: Cascade R-CNN on modern backbones, and when a two-stage detector is still the right call.
- **Widgets:** Anchors and their labels; proposal quality through refinement stages (kept). New: anchor coverage map (the best IoU any anchor reaches over a range of object sizes and aspect ratios; small and elongated objects never pass 0.7, which motivates ATSS in 6.8). New: R-FCN position-sensitive pooling (k×k bins, each reading its own score map).
- **Math:** M1 anchor arithmetic. M2 the RPN loss. M3 translation invariance and parameter count. M4 training the shared network. M5 R-FCN's position-sensitive pooling.
- **Boundaries:** Mask R-CNN is 7.5; the FPN-based RPN is 6.6; assignment in general is 6.8.

## 6.5 One-stage detectors

- **Part 1:** Why one stage: OverFeat to YOLOv1. YOLO: the S×S grid, B boxes per cell, the output tensor, the "responsible" predictor, confidence = Pr(object)·IoU; the loss term by term (λcoord, λnoobj, √w); speed. Its error profile against Fast R-CNN (more localization errors, fewer background errors) and the combination of the two. Its limits: one set of class probabilities per cell, small grouped objects, a coarse grid.
- **Part 2:** SSD: default boxes on six feature maps, the scale formula, aspect ratios, 8,732 boxes, matching, 3:1 hard negative mining, and why zoom-out augmentation mattered for small objects. One stage against two: the speed/accuracy study of Huang et al. (2017). Where early one-stage detectors lost (small objects, imbalance), which leads to 6.6 and 6.7.
- **Widgets:** Grid assignment and collisions; SSD default boxes (kept). New: decode one YOLO cell (raw outputs to boxes to class-specific scores to threshold). New: speed/accuracy frontier, using only points checked against the papers (if the Huang et al. tables do not allow it, build it from the detectors' own reported results and say so).
- **Math:** M1 YOLO's output and scores. M2 YOLO's loss, term by term. M3 why predict √w. M4 SSD's scales and the 8,732 boxes. M5 the imbalance arithmetic.
- **Boundaries:** YOLOv2 onwards is 6.9; focal loss is 6.7; FPN is 6.6.

## 6.6 Multi-scale features

- **Part 1:** The scale problem (object sizes in COCO, the small-object definition). Four designs: image pyramid, single feature map, in-network hierarchy (SSD), FPN. FPN in detail: bottom-up C2–C5, lateral 1×1 connections, top-down 2× upsampling, 3×3 smoothing, P6 and P7. Assigning RoIs and anchors to levels. What FPN bought (proposal recall, detection AP, small objects).
- **Part 2:** Later necks: PANet's bottom-up path, NAS-FPN, BiFPN's weighted fusion and EfficientDet's compound scaling (link to 5.3). Scale-aware training: SNIP and SNIPER. ViTDet's simple feature pyramid from a plain ViT (link to 10.5). Small objects in practice: input resolution, a P2 level, tiling and sliced inference, and their cost.
- **Widgets:** Which level sees the object; pyramid cost calculator (kept). New: small-object planner (object size, input scale, stride, tiling and overlap give the feature cells on the object and the compute cost). New: fusion weights (BiFPN's fast normalized fusion against softmax against a plain sum).
- **Math:** M1 the top-down merge. M2 assigning RoIs to levels. M3 anchor counts per level. M4 the cost of an image pyramid. M5 weighted fusion in BiFPN.
- **Boundaries:** dilated convolution and ASPP are 7.4; U-Net-style decoders are 7.3; Swin's hierarchy is 10.5.

## 6.7 Class imbalance in dense detection

- **Part 1:** Why easy negatives win (anchor counts per image, their share of the loss). Earlier fixes: cascades, two-stage sampling, bootstrapping, OHEM, SSD's 3:1 hard negatives. The focal loss: the modulating factor, γ and α, why the best α is below 0.5 once γ > 0, the gradient on the logit, comparison with hard-example mining.
- **Part 2:** RetinaNet: ResNet-FPN P3–P7, A = 9 anchors, class and box subnets, per-class sigmoids, thresholds 0.5 and 0.4, the prior-probability bias initialization, normalization by the number of positive anchors; results and ablations. After focal loss: GHM, quality focal loss and varifocal loss (IoU-aware classification targets); long-tail detection on LVIS in brief (repeat-factor sampling links to 4.6).
- **Widgets:** Who contributes the loss; focal loss explorer (kept). New: live lab (decided in chat): a toy dense detector (a grid of anchors with a few objects, a logistic classifier trained in the browser) with cross-entropy, α-balanced cross-entropy, focal loss and OHEM; shows the easy negatives' share of the loss and AP over training; ranges measured over 5 seeds. New: prior-initialization explorer (initial loss and first-step gradient with π = 0.5 against 0.01 for N anchors).
- **Math:** M1 from cross-entropy to focal loss. M2 how strong the down-weighting is. M3 the gradient on the logit. M4 prior-probability initialization. M5 normalizing by the number of positives.
- **Boundaries:** generic class imbalance and logit adjustment are 4.6; assignment is 6.8.

## 6.8 Anchor-free detection

- **Part 1:** What anchors cost. Keypoint detectors: CornerNet (corner pooling, embeddings), CenterNet (heatmap with a Gaussian radius, penalty-reduced focal loss, size and offset heads, 3×3 max-pool decoding instead of NMS). Dense per-location detectors: FCOS ((l, t, r, b) targets, positives inside the box and center sampling, size ranges per level, the ambiguity rule, centerness).
- **Part 2:** Assignment is the real difference: ATSS's experiment and its adaptive IoU threshold. Dynamic assignment: OTA (optimal transport), SimOTA's dynamic k, TOOD's task-aligned metric (used by YOLOv6, YOLOv8 and PP-YOLOE). Quality branches: centerness against IoU prediction (quality focal loss is in 6.7). Choosing an assignment for crowds, tiny objects and extreme aspect ratios.
- **Widgets:** Who is responsible for this object; regression targets and centerness (kept). New: dynamic assignment step by step (cost matrix of candidates, dynamic k from the top IoUs, final positives; SimOTA against task-aligned assignment). New: CenterNet heatmap (Gaussian radius from a minimum IoU, decoding by 3×3 max-pool).
- **Math:** M1 FCOS targets. M2 centerness. M3 ATSS's adaptive threshold. M4 CenterNet's heatmap loss and Gaussian radius. M5 SimOTA's dynamic k and the task-alignment metric.
- **Boundaries:** one-to-one assignment is 6.10; DFL is 6.9; quality focal loss is 6.7.

## 6.9 The YOLO family and box losses

- **Part 1:** YOLOv2: batch norm, high-resolution classifier, k-means anchors with a 1 − IoU distance, bounded offsets, passthrough layer, multi-scale training. YOLOv3: Darknet-53, three scales, independent logistic classifiers. YOLOv4: bag of freebies and specials, CSP, PAN, Mosaic (link to 4.4). Then YOLOX, YOLOv5/v8/11, YOLOv6 (re-parameterization, link to 3.1), YOLOv7, YOLOv9, YOLOv10 (NMS-free dual assignment, link to 6.10), YOLOv12 and YOLO26, as a map of what changed (backbone and neck, head, assignment, loss, augmentation, NMS) and what mattered. Reading real-time benchmarks: hardware, precision, batch size, NMS included or not, val against test-dev.
- **Part 2:** Box losses: why L1 and L2 on coordinates disagree with IoU (scale dependence, coupled coordinates); IoU loss (UnitBox), GIoU, DIoU, CIoU and the failure case of each; EIoU and SIoU in brief. DFL: a box edge as a discrete distribution (Generalized Focal Loss). Balancing the classification and box losses.
- **Widgets:** Clustering anchors; IoU, GIoU, DIoU and CIoU; regressing one box by optimization (kept). New: NMS's share of latency (number of candidate boxes and confidence threshold against NMS time, measured in Node and labelled with the setup; the argument behind YOLOv10). New: DFL distribution explorer (sharp against bimodal edge distributions, the expected edge, the loss).
- **Math:** M1 the bounded box parameterization. M2 k-means with an IoU distance. M3 generalized IoU. M4 DIoU and CIoU. M5 distribution focal loss.
- **Boundaries:** SimOTA and task-aligned assignment are 6.8; deployment and TensorRT are 5.5; NMS-free training in depth is 6.10.

## 6.10 Detection as set prediction

- **Part 1:** An attention primer of about 15 minutes (decided in chat): queries, keys and values, softmax attention, cross-attention, the O(N²) cost; enough to follow DETR, with the full treatment in 10.1. DETR: backbone, 1×1 projection, sine positional encodings, encoder, decoder with object queries, prediction heads; the matching cost (class, L1, GIoU) and the Hungarian algorithm; the Hungarian loss with auxiliary decoder losses and the no-object weight; why one-to-one matching plus self-attention between queries removes duplicates; results, slow training, weak small-object accuracy.
- **Part 2:** Making DETR practical: deformable convolution as background, then Deformable DETR (sparse multi-scale sampling); queries as anchor boxes (Conditional DETR, DAB-DETR); DN-DETR and DINO (denoising, query selection); one-to-many auxiliary supervision (H-DETR, Group DETR, Co-DETR) and the one-to-one against one-to-many trade-off that YOLOv10 also uses; real-time DETRs: RT-DETR, D-FINE, DEIM, RF-DETR. Choosing a DETR-style, YOLO-style or two-stage detector.
- **Widgets:** Bipartite matching; global against deformable attention cost (kept). New: live lab (decided in chat): toy set prediction trained in the browser, where N queries regress K target points with a Hungarian one-to-one loss against a nearest-target one-to-many loss; one-to-many produces duplicates that need NMS, one-to-one does not; ranges measured over 5 seeds. New: deformable attention sampler (reference point, learned offsets and weights across levels).
- **Math:** M1 the matching problem as an assignment linear program. M2 the Hungarian loss. M3 why there are no duplicates. M4 global against deformable attention cost. M5 denoising queries.
- **Boundaries:** transformers in depth are 10.1; Mask2Former is 7.6; Grounding DINO and open-vocabulary detection are 12.3; query-based tracking is 14.4.

## Changes during writing (2026-12-06)

The lessons follow the outlines above, with these deviations reported by the writing agents (see also `PLAN.md` → Decisions, 2026-12-06):

- 6.2: sliding windows appear in the proposal-budget chart as 27 setting dots, not one curve.
- 6.3: adds a timing bar chart from the papers; the RoI pooling/RoIAlign widget sits in part 2's RoIAlign section.
- 6.4: "Two-stage detectors today" is its own section; the coverage map counts IoU strictly above the threshold.
- 6.5: adds a "Why one stage" section; the speed/accuracy frontier uses the TensorFlow Object Detection API model zoo (Huang et al. give no per-model timings in tables) plus the paper's table of five trade-off points.
- 6.6: the pyramid cost calculator and a "What FPN bought" section are in part 1; the small-object planner reports multiply-adds, not latency; no paper-discussion question (SNIP is discussed in the debug question).
- 6.7: adds "Earlier fixes" and "The long tail"; the live lab shows the loss shares and the effect of the prior, but no AP gain for focal loss (follow-up T-040).
- 6.8: "Quality branches" and "Choosing an assignment" are separate sections; the output-count arithmetic is in M1.
- 6.9: adds EIoU to the box-loss widget and a short "Balancing the losses" section.
- 6.10: the live lab trains a third, hybrid network (both heads in training, one-to-one at test); the one-to-many rule is "each target takes its 2 nearest queries".
