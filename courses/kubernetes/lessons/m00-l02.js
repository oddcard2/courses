/* Lesson 0.2: Images, layers and the build cache. Converted in T-007 from the first engine's lessons/m0-l2.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The build cache rule", "Docker reuses layers until the first instruction whose input changed. From there, every layer rebuilds."],
  ["A good Dockerfile order", "What changes least at the top, most at the bottom: copy the package files, install dependencies, then copy the source."],
  ["Multi-stage build", "Compile in one stage, then <code>COPY --from=build</code> only the output into a fresh, small base. Compilers, dev dependencies and source stay behind."],
  ["Size of the example API", "Single stage on <code>node:22</code>: about 1,348 MB. Multi-stage on <code>node:22-alpine</code>: about 225 MB (uncompressed)."],
  ["The writable layer", "One thin layer per container on top of the read-only image layers. Everything the container writes lands there; removing the container deletes it."],
  ["Where data that must survive goes", "A volume in Docker, a PersistentVolumeClaim in Kubernetes (Module 6)."],
  ["Tag versus digest", "A tag (<code>api:1.4</code>) is a movable pointer. A digest (<code>sha256:…</code>) is the hash of the content and always means one exact image."],
  ["Tagging rules for this course", "Never deploy <code>latest</code>, never push a rebuild under an existing tag, give every build a new tag (a version or the Git commit)."]
];

const QS = [
  { id: "cache", type: "single", diff: 1,
    stem: "<p>Your Dockerfile copies the whole project before RUN npm ci. You change one line in server.js. What rebuilds?</p>",
    options: [
      ["Only the last layer", "The cache works top-down: the first changed instruction is <code>COPY . .</code>, and every layer after it rebuilds too, even if its own input is the same."],
      ["COPY . . and every layer after it, including npm ci", "Correct. <code>COPY . .</code> sees a changed file, so it and everything below rebuild, including the slow <code>npm ci</code>."],
      ["The whole image, base included", "Layers above the first change, <code>FROM</code> included, still come from the cache. Only a new base image rebuilds from the top."],
      ["Nothing, Docker detects it’s only code", "Docker checksums the files <code>COPY</code> brings in, and any change invalidates that layer. It can’t tell code from dependencies."]
    ],
    correct: [1],
    explain: "<p>The first changed instruction invalidates the cache for itself and everything below. Copying dependency files first keeps npm ci cached.</p>" },
  { id: "multistage", type: "single", diff: 1,
    stem: "<p>What is the main point of a multi-stage build?</p>",
    options: [
      ["Builds run in parallel", "BuildKit can build independent stages at the same time, but that is a side benefit. The point is what ends up in the final image."],
      ["The final image leaves out compilers and dev dependencies", "Correct. Only what you copy out with <code>COPY --from</code> reaches the image you ship."],
      ["It creates more layers for better caching", "It doesn’t add layers to the shipped image; the final stage usually has fewer and smaller ones."],
      ["Kubernetes requires it", "Kubernetes runs any OCI image, single-stage or not. Multi-stage is about size and attack surface."]
    ],
    correct: [1],
    explain: "<p>Only what you copy out of the build stage reaches the final image: smaller pulls, faster starts, fewer vulnerabilities.</p>" },
  { id: "writable", type: "single", diff: 1,
    stem: "<p>You removed a container and lost files it wrote to /app/uploads. Why?</p>",
    options: [
      ["They were in the container’s writable layer, deleted with it", "Correct. Files a container writes land in its own writable layer, which is removed with the container."],
      ["Image layers were rolled back", "Image layers are read-only and never change, so there is nothing to roll back. The files were never in them."],
      ["Docker cleans /app on stop", "Stopping keeps the writable layer: <code>docker start</code> brings the files back. Only removing the container deletes it."],
      ["Log rotation removed them", "Log rotation touches the container’s log files, not files inside its filesystem."]
    ],
    correct: [0],
    explain: "<p>Each container has one writable layer, removed together with the container. Data that must survive belongs in a volume.</p>" },
  { id: "tag-moved", type: "single", diff: 2,
    stem: "<p>Two nodes run image api:1.4 but behave differently. The most likely cause?</p>",
    options: [
      ["Different kernel versions", "The kernel is shared by the container, but the image content would still be the same. The “same” tag behaving differently usually means different content."],
      ["The tag was moved to a new build after one node pulled it", "Correct. The node that pulled earlier still runs the old build under the same tag."],
      ["Kubernetes randomizes images", "Kubernetes runs exactly the image each node pulled. The question is what the tag pointed at when each node pulled it."],
      ["Different CPU limits", "Both pods come from the same Deployment, so they get the same limits. Different behaviour points at different code."]
    ],
    correct: [1],
    explain: "<p>A node that already has api:1.4 keeps its old copy; a node pulling later gets whatever the tag points to now. Digests prevent this.</p>" }
];

Course.lesson({
  id: "m00-l02",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
