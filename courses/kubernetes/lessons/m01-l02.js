/* Lesson 1.2: From kubectl apply to a running container. Converted in T-007 from the first engine's lessons/m1-l2.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The only component that touches etcd", "The API server. Every other component goes through it."],
  ["What the API server checks", "Authentication, authorization (RBAC), admission (defaults, policies such as Pod Security), validation. Then it stores the object."],
  ["Controller manager", "One process running dozens of control loops (Deployment, ReplicaSet, Node, Job…), each watching one kind of object."],
  ["Scheduler", "Picks a node for every pod without one: filters out nodes that can’t fit it (requests, taints, affinity), scores the rest, writes <code>nodeName</code>. Starts nothing."],
  ["kubelet", "The agent on every node: starts the pods bound to its node through containerd, runs probes, reports status to the API server."],
  ["Pending with an empty <code>nodeName</code>", "Stuck at the scheduler. Read Events in <code>kubectl describe pod</code>, e.g. “Insufficient cpu”."],
  ["ErrImagePull, ImagePullBackOff", "Stuck on the node: a wrong tag or missing credentials. Reported by the kubelet."],
  ["CNI plugin", "Gives every pod an IP address and connects pods across nodes. On your VMs it is Cilium, which also enforces NetworkPolicies."],
  ["Why images from <code>docker build</code> still run", "They are OCI images, and containerd, which Docker also uses underneath, runs them unchanged."]
];

const QS = [
  { id: "etcd-door", type: "single", diff: 1,
    stem: "<p>Which component is the only one that reads and writes etcd?</p>",
    options: [
      ["The API server", "Correct. Every other component reads and writes through it."],
      ["The controller manager", "The controller manager reads and writes objects through the API server, like everyone else."],
      ["Every kubelet", "Kubelets talk to the API server, never to etcd."],
      ["The scheduler", "The scheduler writes its decision (<code>nodeName</code>) through the API server too."]
    ],
    correct: [0],
    explain: "<p>Everything goes through the API server. That single door is where authentication, RBAC and validation happen.</p>" },
  { id: "pending", type: "single", diff: 1,
    stem: "<p>A pod has been Pending for 10 minutes and its nodeName is empty. Where do you look first?</p>",
    options: [
      ["The container’s logs", "No node, no container, no logs: nothing has started yet."],
      ["Scheduler events: no node fits its requests, taints or affinity", "Correct. <code>kubectl describe pod</code> shows the scheduler’s reason under Events."],
      ["The image registry", "A node pulls the image after scheduling. Without a node, no pull was tried."],
      ["The readiness probe", "Probes run against a started container on a node. This pod never got that far."]
    ],
    correct: [1],
    explain: "<p>No nodeName means it was never scheduled, so there are no container logs yet. kubectl describe pod shows the scheduler’s reason under Events.</p>" },
  { id: "errimagepull", type: "single", diff: 1,
    stem: "<p>A pod is bound to k8s-2 but stuck in ErrImagePull. Which component reports that?</p>",
    options: [
      ["The scheduler", "Scheduling already succeeded: the pod is bound to k8s-2."],
      ["The kubelet on k8s-2, via containerd", "Correct. The kubelet asked containerd to pull, the pull failed, and the kubelet reported it."],
      ["etcd", "etcd stores the status the kubelet reports. It doesn’t produce events itself."],
      ["The Deployment controller", "The Deployment controller created the ReplicaSet long before. It never pulls images."]
    ],
    correct: [1],
    explain: "<p>Scheduling succeeded; the failure is on the node. The kubelet tried to start the pod, containerd couldn’t pull the image, and the kubelet reported it.</p>" },
  { id: "oci", type: "single", diff: 1,
    stem: "<p>Kubernetes removed Docker Engine support. Can it run an image you built with docker build?</p>",
    options: [
      ["No, images must be rebuilt for containerd", "Docker and containerd use the same OCI image format, so nothing needs rebuilding."],
      ["Yes, it’s a standard OCI image that containerd runs", "Correct. What Kubernetes removed was Docker Engine as a runtime, not Docker-built images."],
      ["Only after converting it with kubectl", "kubectl has no conversion command, and there is nothing to convert."],
      ["Only on Docker Desktop", "Any node with containerd runs them, including your VMs."]
    ],
    correct: [1],
    explain: "<p>Docker builds OCI images, and containerd, which Docker itself uses underneath, runs them unchanged.</p>" }
];

Course.lesson({
  id: "m01-l02",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
