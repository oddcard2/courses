/* Lesson 0.3: From Compose to Kubernetes. Converted in T-007 from the first engine's lessons/m0-l3.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The chain under <code>docker run</code>", "docker CLI → dockerd → containerd → shim → runc → your process."],
  ["The chain on a Kubernetes node", "kubelet → CRI → containerd → shim → runc → your process. No dockerd."],
  ["containerd-shim", "One small process per container that stays as its parent and keeps its exit code and output, so containerd can restart without killing containers."],
  ["runc", "Creates the namespaces and cgroups, starts your process inside them, then exits. A command, not a daemon."],
  ["How a pod is stopped", "SIGTERM, then <code>terminationGracePeriodSeconds</code> (30 s by default), then SIGKILL. <code>docker stop</code> waits 10 s."],
  ["Exec form versus shell form", "<code>CMD [\"node\", \"server.js\"]</code>: node is PID 1 and gets SIGTERM. <code>CMD node server.js</code>: <code>/bin/sh -c</code> is PID 1 and usually doesn’t pass it on."],
  ["If you can’t change the code", "Start the container with a tiny init such as <code>tini</code>, which forwards signals."],
  ["<code>depends_on</code> in Kubernetes", "No equivalent. The app retries its connections; a readiness probe keeps it out of traffic until it can serve."],
  ["Compose keys in Kubernetes", "Stateless service → Deployment. <code>ports</code> → Service (+ Gateway and HTTPRoute). <code>environment</code> → ConfigMap. <code>env_file</code> → Secret. Database → StatefulSet. Named volume → PersistentVolumeClaim."]
];

const QS = [
  { id: "stop-signal", type: "single", diff: 1,
    stem: "<p>Kubernetes stops a pod. What does your app receive first?</p>",
    options: [
      ["SIGKILL", "SIGKILL comes last, and only if the app is still running when the grace period ends."],
      ["SIGTERM, then SIGKILL after the grace period", "Correct. SIGTERM, then a grace period (<code>terminationGracePeriodSeconds</code>, 30 s by default), then SIGKILL."],
      ["An HTTP request to /shutdown", "Kubernetes doesn’t call your app to stop it; it sends a signal. (An optional preStop hook can run a command or an HTTP call first.)"],
      ["Nothing, the container is frozen", "Nothing is frozen: the app gets a signal so it can finish its requests and exit."]
    ],
    correct: [1],
    explain: "<p>SIGTERM first, then 30 seconds by default (terminationGracePeriodSeconds), then SIGKILL.</p>" },
  { id: "shell-form", type: "single", diff: 2,
    stem: "<p>Your Dockerfile says CMD node server.js, and docker stop always takes exactly 10 seconds. Why?</p>",
    options: [
      ["Node.js is slow to exit", "Node.js exits within moments when it gets SIGTERM and handles it. Exactly 10 seconds every time is Docker’s timeout, not slowness."],
      ["/bin/sh is PID 1 and doesn’t forward SIGTERM, so Docker waits, then kills", "Correct. With the shell form, <code>/bin/sh</code> is PID 1 and node never hears SIGTERM, so Docker waits 10 s and sends SIGKILL."],
      ["Docker always waits 10 seconds", "Docker waits <em>up to</em> 10 s. An app that exits on SIGTERM stops in about a second."],
      ["The healthcheck delays it", "The healthcheck has nothing to do with stopping. The wait is <code>docker stop</code>’s timeout."]
    ],
    correct: [1],
    explain: "<p>Shell form wraps the command in /bin/sh -c. The shell gets SIGTERM and usually doesn’t pass it on; after 10 seconds Docker sends SIGKILL.</p>" },
  { id: "depends-on", type: "single", diff: 1,
    stem: "<p>What replaces Compose’s depends_on in Kubernetes?</p>",
    options: [
      ["A dependsOn field on the Deployment", "There is no such field. Kubernetes doesn’t order the start of one workload after another."],
      ["Nothing: the app retries, and a readiness probe keeps it out of traffic until ready", "Correct. Pods start in any order and can restart at any time, so the app retries, and a readiness probe keeps it out of traffic meanwhile."],
      ["A Service of type Dependency", "Service types are ClusterIP, NodePort, LoadBalancer and ExternalName. None of them orders startup."],
      ["Namespaces", "Kubernetes namespaces group objects by name. They say nothing about start order."]
    ],
    correct: [1],
    explain: "<p>Kubernetes starts pods in any order and restarts them at any time, so startup ordering wouldn’t help for long. Apps must cope with dependencies being briefly unavailable.</p>" },
  { id: "node-runtime", type: "single", diff: 1,
    stem: "<p>Which program starts containers on a Kubernetes node?</p>",
    options: [
      ["dockerd", "dockerd isn’t installed on your nodes. Kubernetes removed its Docker Engine support in version 1.24."],
      ["containerd (via CRI), which uses runc", "Correct. kubelet → CRI → containerd → shim → runc."],
      ["kube-proxy", "kube-proxy programs Service routing on each node. It never starts containers."],
      ["The scheduler", "The scheduler only picks a node and writes it into the pod. The kubelet on that node starts it."]
    ],
    correct: [1],
    explain: "<p>The kubelet asks containerd through CRI; containerd starts a shim and runc. dockerd isn’t installed on your nodes at all.</p>" }
];

Course.lesson({
  id: "m00-l03",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
