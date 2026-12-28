/* CV Interview Prep — course catalog (catalog.js)
 * The single list of modules and lessons. The home page and the lesson router both read it.
 * To publish a new lesson: add lessons/<id>.html and lessons/<id>.js, then add its id to READY.
 * Lesson ids are m<module, 2 digits>-l<lesson, 2 digits>, e.g. m03-l05 is lesson 3.5.
 */
window.COURSE = {
  version: "34",
  title: "CV Interview Prep",
  storeKey: "cvprep",
  home: {
    eyebrow: "Interview preparation · Senior computer vision engineer",
    lede: "A theory course that follows computer vision through its landmark papers, from receptive fields in 1962 to 3D foundation models in 2025. Every lesson has interactive widgets, step-by-step derivations and interview questions with model answers."
  },
  priorities: [
    { id: "core", label: "Core", note: "asked in almost every senior interview" },
    { id: "important", label: "Important", note: "often asked, or specialist roles" },
    { id: "aware", label: "Awareness", note: "know what it is and why" }
  ],
  modules: [
    { n: 0, title: "From Dense Networks to Images", era: "1960s–1980s", pri: "core", hours: 9, lessons: [
      "Images as tensors", "Why dense layers fail on images", "Biological inspiration",
      "The first hierarchical vision network", "Convolution from first principles"] },
    { n: 1, title: "Classical Computer Vision", era: "1980s–2010", pri: "aware", hours: 4, lessons: [
      "Filters, edges and keypoints", "Detection before deep learning", "Image formation and camera basics",
      "Classical tools in modern pipelines"] },
    { n: 2, title: "The Birth and Breakthrough of CNNs", era: "1998–2013", pri: "core", hours: 10, lessons: [
      "LeNet: the first practical CNN", "Pooling and invariance", "ImageNet: data as a milestone",
      "AlexNet: the 2012 moment", "What CNNs learn"] },
    { n: 3, title: "Going Deeper: The Architecture Race", era: "2014–2018", pri: "core", hours: 9, lessons: [
      "VGG: depth with small kernels", "GoogLeNet / Inception", "Initialization and gradient flow",
      "Batch Normalization", "ResNet", "ResNet descendants", "Channel and spatial attention"] },
    { n: 4, title: "Training CNNs Well (and at Scale)", era: "2014–2019", pri: "core", hours: 14, lessons: [
      "Regularization", "Optimizers and schedules", "Normalization family", "Data augmentation",
      "Transfer learning and fine-tuning", "Tricks, imbalance and calibration", "Training at scale"] },
    { n: 5, title: "Efficient Networks and Deployment", era: "2015–2019", pri: "important", hours: 10, lessons: [
      "Depthwise separable convolutions", "Inverted residuals and channel shuffle", "NAS and compound scaling",
      "Model compression", "Inference engineering"] },
    { n: 6, title: "Object Detection", era: "2013–2023", pri: "core", hours: 20, lessons: [
      "Detection fundamentals and metrics", "R-CNN: CNNs meet detection", "Sharing computation",
      "Learning the proposals", "One-stage detectors", "Multi-scale features", "Class imbalance in dense detection",
      "Anchor-free detection", "The YOLO family and box losses", "Detection as set prediction"] },
    { n: 7, title: "Segmentation", era: "2014–2025", pri: "core", hours: 14, lessons: [
      "Task zoo and metrics", "Fully convolutional networks", "Encoder–decoder architectures",
      "Context and receptive field", "Instance segmentation", "Unified mask classification",
      "Promptable segmentation foundation models"] },
    { n: 8, title: "Metric Learning, Faces and Retrieval", era: "2006–2019", pri: "important", hours: 12, lessons: [
      "Siamese networks and contrastive loss", "Deep face recognition", "Triplet loss and hard mining",
      "Margin-based softmax losses", "Image retrieval at scale", "Person and vehicle re-identification"] },
    { n: 9, title: "Interpretability, Robustness and Failure Modes", era: "2013–2021", pri: "important", hours: 10, lessons: [
      "Visual explanations", "Adversarial examples", "Shortcut learning and texture bias",
      "Distribution shift and out-of-distribution detection", "Label noise and dataset errors"] },
    { n: 10, title: "Attention and Transformers in Vision", era: "2015–2022", pri: "core", hours: 12, lessons: [
      "Attention from scratch", "Attention inside CNNs", "Vision Transformer", "Data-efficient ViTs",
      "Hierarchical transformers", "CNNs strike back, and beyond attention"] },
    { n: 11, title: "Self-Supervised Representation Learning", era: "2019–2025", pri: "important", hours: 10, lessons: [
      "Why self-supervision", "Contrastive learning", "Learning without negatives", "Masked image modeling",
      "General-purpose features at scale"] },
    { n: 12, title: "Vision–Language and Open-Vocabulary Models", era: "2021–2025", pri: "important", hours: 14, lessons: [
      "Contrastive image–text pretraining", "Better contrastive objectives", "Open-vocabulary detection",
      "Vision encoders for LLMs", "Document understanding", "Concept-level foundation models",
      "Adapting, compressing and securing multimodal models"] },
    { n: 13, title: "Generative Models for Vision", era: "2013–2024", pri: "important", hours: 23, lessons: [
      "The generative modeling landscape", "Variational autoencoders and discrete latents", "GANs: theory and training",
      "Conditional and image-to-image GANs", "Style-based generation", "Denoising diffusion",
      "Score-based view and fast sampling", "Latent diffusion and guidance", "Flow matching and generative transformers",
      "Control and personalization", "Evaluation, memorization and safety",
      "Video generation and world models"] },
    { n: 14, title: "Video, Motion, Tracking and Pose", era: "1981–2022", pri: "important", hours: 7, lessons: [
      "Optical flow", "Action recognition", "Efficient and transformer video models", "Multi-object tracking",
      "Human pose estimation"] },
    { n: 15, title: "3D Vision, Depth and Scene Reconstruction", era: "1997–2025", pri: "important", hours: 13, lessons: [
      "Multi-view geometry essentials", "Structure-from-Motion and SLAM", "Learned stereo and multi-view stereo",
      "Monocular depth", "Learning on point clouds", "LiDAR 3D object detection", "Multi-camera BEV perception",
      "Neural radiance fields", "3D Gaussian Splatting", "Feed-forward 3D foundation models and 3D generation"] },
    { n: 16, title: "CV System Design and Production", era: "Applied", pri: "core", hours: 16, lessons: [
      "The system design interview", "Data strategy", "Model selection", "Evaluation beyond mAP",
      "Deployment and monitoring", "Domain case studies", "More domain case studies", "Senior judgment"] },
    { n: 17, title: "Final Review and Mock Interviews", era: "Review", pri: "core", hours: 7, lessons: [
      "The big picture", "Rapid-fire fundamentals", "Mock interview A — Senior applied CV engineer",
      "Mock interview B — Research-leaning senior", "Mock interview C — Specialist round", "Presenting your own work"] }
  ],
  /* Published lessons. q = number of multiple-choice questions, min = study time.
     store = browser-storage key, when it differs from the id (keeps answers saved before the site existed).
     html / js = number of parts when a large lesson file is split (handover/tools/split_lesson.py); omitted = 1. */
  ready: {
    "m00-l01": { q: 14, min: 120, html: 2 },
    "m00-l02": { q: 14, min: 120, html: 2 },
    "m00-l03": { q: 14, min: 90, html: 2 },
    "m00-l04": { q: 14, min: 85, html: 2 },
    "m00-l05": { q: 14, min: 115, html: 2, store: "m0-l05" },
    "m02-l01": { q: 14, min: 115, html: 2 },
    "m02-l02": { q: 14, min: 120, html: 2 },
    "m02-l03": { q: 14, min: 115, html: 2 },
    "m02-l04": { q: 14, min: 120, html: 2 },
    "m02-l05": { q: 14, min: 115, html: 2 },
    "m03-l01": { q: 14, min: 110, html: 2 },
    "m03-l02": { q: 14, min: 95, html: 2 },
    "m03-l03": { q: 14, min: 110, html: 2 },
    "m03-l04": { q: 14, min: 115, html: 2, js: 2 },
    "m03-l05": { q: 14, min: 115, html: 2 },
    "m03-l06": { q: 14, min: 115, html: 2 },
    "m03-l07": { q: 14, min: 115, html: 2 },
    "m04-l01": { q: 14, min: 115, html: 2 },
    "m04-l02": { q: 14, min: 120, html: 2 },
    "m04-l03": { q: 14, min: 115, html: 2 },
    "m04-l04": { q: 14, min: 115, html: 2 },
    "m04-l05": { q: 14, min: 120, html: 2 },
    "m04-l06": { q: 14, min: 115, html: 2 },
    "m04-l07": { q: 14, min: 120, html: 2 },
    "m05-l01": { q: 14, min: 115, html: 2 },
    "m05-l02": { q: 14, min: 120, html: 2 },
    "m05-l03": { q: 14, min: 115, html: 2 },
    "m05-l04": { q: 14, min: 120, html: 2 },
    "m05-l05": { q: 14, min: 120, html: 2 },
    "m06-l01": { q: 14, min: 115, html: 2 },
    "m06-l02": { q: 14, min: 120, html: 2 },
    "m06-l03": { q: 14, min: 115, html: 2 },
    "m06-l04": { q: 14, min: 115, html: 2 },
    "m06-l05": { q: 14, min: 120, html: 2 },
    "m06-l06": { q: 14, min: 120, html: 2 },
    "m06-l07": { q: 14, min: 115, html: 2 },
    "m06-l08": { q: 14, min: 120, html: 2 },
    "m06-l09": { q: 14, min: 140, html: 2 },
    "m06-l10": { q: 14, min: 115, html: 2 },
    "m07-l01": { q: 14, min: 120, html: 2 },
    "m07-l02": { q: 14, min: 115, html: 2 },
    "m07-l03": { q: 14, min: 130, html: 2 },
    "m07-l04": { q: 14, min: 120, html: 2 },
    "m07-l05": { q: 14, min: 125, html: 2 },
    "m07-l06": { q: 14, min: 120, html: 2 },
    "m07-l07": { q: 14, min: 120, html: 2 },
    "m08-l01": { q: 14, min: 115, html: 2 },
    "m08-l02": { q: 14, min: 120, html: 2 },
    "m08-l03": { q: 14, min: 115, html: 2 },
    "m08-l04": { q: 14, min: 120, html: 2 },
    "m08-l05": { q: 14, min: 120, html: 2 },
    "m08-l06": { q: 14, min: 115, html: 2 },
    "m09-l01": { q: 14, min: 120, html: 2 },
    "m09-l02": { q: 14, min: 115, html: 2 },
    "m09-l03": { q: 14, min: 115, html: 2 },
    "m09-l04": { q: 14, min: 115, html: 2 },
    "m09-l05": { q: 14, min: 120, html: 2 },
    "m10-l01": { q: 14, min: 115, html: 2 },
    "m10-l02": { q: 14, min: 115, html: 2 },
    "m10-l03": { q: 14, min: 120, html: 2 },
    "m10-l04": { q: 14, min: 115, html: 2 },
    "m10-l05": { q: 14, min: 115, html: 2 },
    "m10-l06": { q: 14, min: 115, html: 2 },
    "m11-l01": { q: 14, min: 115, html: 2 },
    "m11-l02": { q: 14, min: 115, html: 2 },
    "m11-l03": { q: 14, min: 120, html: 2 },
    "m11-l04": { q: 14, min: 115, html: 2 },
    "m11-l05": { q: 14, min: 120, html: 2 },
    "m12-l01": { q: 14, min: 120, html: 2 },
    "m12-l02": { q: 14, min: 115, html: 2 },
    "m12-l03": { q: 14, min: 120, html: 2 },
    "m12-l04": { q: 14, min: 120, html: 2 },
    "m12-l05": { q: 14, min: 115, html: 2 },
    "m12-l06": { q: 14, min: 115, html: 2 },
    "m12-l07": { q: 14, min: 120, html: 2 },
    "m13-l01": { q: 14, min: 100, html: 2 },
    "m13-l02": { q: 14, min: 115, html: 2 },
    "m13-l03": { q: 14, min: 115, html: 2 },
    "m13-l04": { q: 14, min: 115, html: 2 },
    "m13-l05": { q: 14, min: 115, html: 2 },
    "m13-l06": { q: 14, min: 115, html: 2 },
    "m13-l07": { q: 14, min: 115, html: 2 },
    "m13-l08": { q: 14, min: 115, html: 2 },
    "m13-l09": { q: 14, min: 115, html: 2 },
    "m13-l10": { q: 14, min: 115, html: 2 },
    "m13-l11": { q: 14, min: 115, html: 2 },
    "m13-l12": { q: 14, min: 118, html: 2 },
    "m16-l01": { q: 14, min: 115, html: 2 },
    "m16-l02": { q: 14, min: 115, html: 2 },
    "m16-l03": { q: 14, min: 120, html: 2 },
    "m16-l04": { q: 14, min: 120, html: 2 },
    "m16-l05": { q: 14, min: 118, html: 2 },
    "m16-l06": { q: 14, min: 120, html: 2 },
    "m16-l07": { q: 14, min: 120, html: 2 },
    "m16-l08": { q: 14, min: 115, html: 2 }
  }
};
