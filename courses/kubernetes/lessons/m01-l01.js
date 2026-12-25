/* Lesson 1.1: Desired state and control loops. Converted in T-007 from the first engine's lessons/m1-l1.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["Desired state", "What you stored: the object’s <code>spec</code>. “3 copies of my web app.”"],
  ["Actual state", "What is really running, reported in <code>status</code> by controllers and kubelets."],
  ["Control loop", "Compare desired with actual, act on the difference, repeat. Any gap is work to do."],
  ["The four parts of every object", "<code>apiVersion</code> and <code>kind</code> (what it is), <code>metadata</code> (its name), <code>spec</code> (your wish), <code>status</code> (the cluster’s report)."],
  ["Who writes <code>status</code>", "Controllers and kubelets. Never put it in your YAML files: it is overwritten all the time."],
  ["Labels", "Key-value tags. Services, ReplicaSets and <code>kubectl -l</code> find objects by labels, not by name."],
  ["Deleting a pod versus scaling to 0", "A deleted pod is replaced by the ReplicaSet controller. To remove pods for good, change <code>spec.replicas</code>."],
  ["The control plane goes down", "Running pods keep serving; nothing schedules, scales or heals until it is back."],
  ["<code>kubectl explain</code>", "The API docs for any field from the terminal: <code>kubectl explain deployment.spec.replicas</code>, add <code>--recursive</code> for a whole tree."]
];

const QS = [
  { id: "who-recreated", type: "single", diff: 1,
    stem: "<p>You run kubectl delete pod web-7c9f4-x2k8p. Seconds later a new pod appears. Who created it?</p>",
    options: [
      ["The kubelet restarted it", "The kubelet restarts containers inside a pod that still exists. A deleted pod is gone; a new Pod object, with a new name, had to be created."],
      ["The scheduler", "The scheduler only chose a node for the new pod after it existed. It never creates pods."],
      ["The ReplicaSet controller", "Correct. It saw 2 pods where its spec asks for 3, and created one."],
      ["etcd restored it", "etcd only stores objects. It has no logic to bring anything back."]
    ],
    correct: [2],
    explain: "<p>The ReplicaSet controller saw 2 pods where its spec asks for 3, and created one. The scheduler only placed it afterwards.</p>" },
  { id: "scale-zero", type: "single", diff: 1,
    stem: "<p>You want no pods of web for a while, but want to keep its configuration. What do you do?</p>",
    options: [
      ["Delete all of its pods", "The ReplicaSet still wants 3 pods, so it creates new ones within seconds."],
      ["Scale it to 0 replicas", "Correct. Change the wish: <code>replicas: 0</code> removes every pod and keeps the Deployment."],
      ["Stop the kubelet", "That takes a whole node away from every app on it. Kubernetes would eventually mark the node NotReady and recreate its pods elsewhere."],
      ["Delete its ReplicaSet", "The Deployment still asks for 3 replicas, so its controller creates a new ReplicaSet."]
    ],
    correct: [1],
    explain: "<p>Change the wish, not the reality. Deleted pods or a deleted ReplicaSet come straight back because the Deployment still asks for them.</p>" },
  { id: "apply-created", type: "single", diff: 1,
    stem: "<p>kubectl apply printed “deployment.apps/web created”. What is guaranteed at that moment?</p>",
    options: [
      ["All pods are Running", "Pods are created, scheduled and started after <code>apply</code> returns. They may still be Pending, or not exist yet."],
      ["The image has been pulled", "Pulling happens on a node, several steps later (Lesson 1.2)."],
      ["The object is stored; nothing may be running yet", "Correct. “created” means the API server stored the object in etcd. Everything else is still to come."],
      ["The app is reachable", "Being reachable needs running, ready pods and a Service. None of that is guaranteed yet."]
    ],
    correct: [2],
    explain: "<p>apply returns as soon as the API server stores the object. Everything else happens afterwards, asynchronously, through controllers.</p>" },
  { id: "cp-down", type: "single", diff: 2,
    stem: "<p>VM1, your only control-plane node, goes down. What happens to app pods already running on VM2?</p>",
    options: [
      ["They stop immediately", "Containers run under the kubelet and containerd on VM2. They don’t need the control plane to keep running."],
      ["They keep running, but nothing heals or changes until VM1 is back", "Correct. Running pods keep serving, but nothing schedules, scales or heals until VM1 is back."],
      ["They move to VM1 when it returns", "Nothing moves pods back. When the control plane returns, controllers reconcile whatever they find."],
      ["VM2 becomes the control plane", "A worker can’t take over: it runs no API server and no etcd. Surviving this needs a highly available control plane with three nodes (Module 12b)."]
    ],
    correct: [1],
    explain: "<p>Running containers don’t need the control plane. Without it, though, there’s no scheduling, scaling or self-healing. That’s why highly available control planes exist (Module 12b).</p>" }
];

Course.lesson({
  id: "m01-l01",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
