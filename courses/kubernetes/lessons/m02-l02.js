/* Lesson 2.2: containerd and the Kubernetes packages. Converted in T-008 from the first engine's lessons/m2-l2.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The runtime on your nodes", "containerd 2.x from Ubuntu 24.04’s updates channel, with no Docker on top. <code>crictl</code> talks to it over CRI, as the kubelet does."],
  ["<code>SystemdCgroup = true</code>", "containerd asks systemd to create container cgroups: one manager, not two. Since Kubernetes 1.34 the kubelet follows containerd’s driver, so this one line sets both."],
  ["containerd 2.x versus 1.x config", "2.x: <code>version = 3</code> and sections named <code>io.containerd.cri.v1…</code>. Guides with <code>io.containerd.grpc.v1.cri</code> are for 1.x."],
  ["The pause container", "Holds a pod’s network namespace, so app containers can restart without the pod losing its IP. Pin the tag from <code>kubeadm config images list</code>."],
  ["The Kubernetes package repository", "One channel per minor version: <code>pkgs.k8s.io/core:/stable:/v1.36/deb/</code> only ever offers 1.36 patches."],
  ["<code>apt-mark hold</code>", "Stops apt from upgrading kubelet, kubeadm and kubectl. Upgrades go through kubeadm, in order: control plane first, then each node."],
  ["Version skew rules", "kubelet: same as the API server or up to 3 minor versions older, never newer. kubectl: within one minor version either way. kubeadm: its own version or one older."],
  ["<code>--node-ip</code>", "<code>KUBELET_EXTRA_ARGS=--node-ip=&lt;private IP&gt;</code> in <code>/etc/default/kubelet</code>, so the node registers its private IP and node traffic stays private."],
  ["kubelet restarting after install", "Expected: it has no <code>/var/lib/kubelet/config.yaml</code> until <code>kubeadm init</code> or <code>join</code> writes one."]
];

const QS = [
  { id: "systemd-cgroup", type: "single", diff: 1,
    stem: "<p>Why set SystemdCgroup = true on Ubuntu?</p>",
    options: [
      ["It makes containers start faster", "The driver decides who creates the cgroups, not how fast containers start."],
      ["systemd already manages cgroups; one manager avoids conflicts under pressure", "Correct. With one manager, containerd and the kubelet both go through systemd, so nothing fights over the cgroup tree."],
      ["It enables cgroup v1", "Your nodes run cgroup v2, which Kubernetes 1.36 needs. The driver setting is separate from the cgroup version."],
      ["Docker requires it", "Docker isn’t installed on your nodes. containerd and systemd are the two that must agree."]
    ],
    correct: [1],
    explain: "<p>Two managers of the same cgroup tree can disagree when memory runs short. With the systemd driver, containerd and the kubelet both go through systemd.</p>" },
  { id: "kubelet-skew", type: "single", diff: 1,
    stem: "<p>The API server runs 1.36. Which kubelet versions are supported on a node?</p>",
    options: [
      ["Only 1.36", "The same version is the simplest case, but older kubelets are allowed too. That is what makes upgrading node by node possible."],
      ["1.33 to 1.36", "Correct. Up to three minor versions older, never newer."],
      ["1.35 to 1.37", "A kubelet newer than the API server (1.37) is never supported. “One either way” is kubectl’s rule."],
      ["Any version", "1.32 and older are more than three versions behind, and anything newer than 1.36 is too new."]
    ],
    correct: [1],
    explain: "<p>A kubelet may be up to three minor versions older than the API server, and never newer.</p>" },
  { id: "apt-hold", type: "single", diff: 1,
    stem: "<p>Why apt-mark hold kubelet, kubeadm and kubectl?</p>",
    options: [
      ["To save disk space", "A held package takes the same space. Holding only stops apt from changing its version."],
      ["Upgrades must follow the kubeadm procedure in a set order, not happen whenever apt runs", "Correct. kubeadm upgrades go control plane first, then each node, at a time you choose."],
      ["Held packages run faster", "Holding changes nothing about how a program runs, only whether apt may upgrade it."],
      ["The packages break when updated", "Updates work fine when they go through <code>kubeadm upgrade</code> (Module 12). The danger is an update at the wrong time or in the wrong order."]
    ],
    correct: [1],
    explain: "<p>An unattended upgrade could restart the kubelet with a new patch mid-day, or, after a repo change, a minor version ahead of the control plane.</p>" },
  { id: "kubelet-loop", type: "single", diff: 1,
    stem: "<p>Right after installing, systemctl status kubelet shows it restarting every few seconds. What’s wrong?</p>",
    options: [
      ["containerd is broken", "containerd runs on its own; <code>crictl info</code> in step 6 shows it answering. The kubelet restarts because its config file doesn’t exist yet."],
      ["Nothing: it has no configuration until kubeadm init or join writes one", "Correct. kubeadm writes <code>/var/lib/kubelet/config.yaml</code> in the next lesson, and the loop ends."],
      ["Swap is on", "Swap on would also stop the kubelet, but you turned it off in Lesson 2.1. Here it is waiting for a config file only kubeadm writes."],
      ["The packages are held", "Holding only affects apt upgrades. It doesn’t stop a service from running."]
    ],
    correct: [1],
    explain: "<p>The kubelet waits in a crash loop for /var/lib/kubelet/config.yaml, which kubeadm creates. Expected, and harmless.</p>" }
];

Course.lesson({
  id: "m02-l02",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
