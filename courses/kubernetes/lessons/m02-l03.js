/* Lesson 2.3: kubeadm init and the control plane. Converted in T-008 from the first engine's lessons/m2-l3.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["kubeadm.yaml’s two documents", "<code>InitConfiguration</code>: this node only (advertiseAddress, node name). <code>ClusterConfiguration</code>: the whole cluster, saved in the <code>kubeadm-config</code> ConfigMap."],
  ["<code>controlPlaneEndpoint</code>", "<code>api.k8s.&lt;domain&gt;:6443</code>, written into every kubeconfig, the join command and the API certificate. Set it at init: it is hard to add later."],
  ["podSubnet and serviceSubnet", "<code>10.244.0.0/16</code> for pods (a /24 per node), <code>10.96.0.0/12</code> for Service IPs; <code>10.96.0.1</code> is the API server inside the cluster. Neither may overlap your private network."],
  ["Static pods", "Pod YAML in <code>/etc/kubernetes/manifests</code>, run by the kubelet without a scheduler or even an API server. Move a file out and that component stops."],
  ["After a reboot of VM1", "systemd starts the kubelet; the kubelet starts etcd, kube-apiserver, kube-controller-manager and kube-scheduler from the manifests folder. kubeadm is not involved."],
  ["NotReady right after init", "No CNI plugin yet, so CoreDNS stays Pending too. Lesson 2.4 installs Cilium."],
  ["<code>ca.key</code>", "The cluster CA’s private key: it can sign a certificate for any user, cluster admin included. Never copy it off VM1 or commit it."],
  ["admin.conf versus super-admin.conf", "<code>admin.conf</code>: group <code>kubeadm:cluster-admins</code>, bound to cluster-admin by RBAC, for daily use. <code>super-admin.conf</code>: <code>system:masters</code>, bypasses RBAC, for emergencies only."],
  ["Certificate lifetimes", "Certificates 1 year, CAs 10 years. Check with <code>sudo kubeadm certs check-expiration</code>; Module 12 covers renewal."]
];

const QS = [
  { id: "who-starts-api", type: "single", diff: 1,
    stem: "<p>Who starts the kube-apiserver container on VM1?</p>",
    options: [
      ["kubeadm, every time the VM boots", "kubeadm runs once, during init, and exits. After a reboot nothing runs kubeadm, yet the control plane comes back."],
      ["systemd", "systemd starts the kubelet, the only Kubernetes component it manages. The API server is a container, started one level below."],
      ["The kubelet, from a static pod manifest", "Correct. kubeadm only writes the manifest; the kubelet runs whatever is in <code>/etc/kubernetes/manifests</code>."],
      ["The scheduler", "Static pods are bound to their node by definition, so the scheduler never places them. It starts nothing anyway."]
    ],
    correct: [2],
    explain: "<p>kubeadm only writes the manifest. The kubelet, managed by systemd, runs whatever is in /etc/kubernetes/manifests.</p>" },
  { id: "move-scheduler", type: "single", diff: 1,
    stem: "<p>You move kube-scheduler.yaml out of the manifests folder. What happens?</p>",
    options: [
      ["The cluster stops", "etcd, the API server and every running pod are untouched. Only new pods notice."],
      ["The scheduler stops; running pods continue, new pods stay Pending", "Correct. Placing new pods is the scheduler’s only job, so only that stops."],
      ["Nothing until a reboot", "The kubelet watches the folder and stops the static pod within seconds; lab step 8 waits only 20 s."],
      ["kubeadm recreates it", "kubeadm isn’t running. Nothing puts the file back until you do."]
    ],
    correct: [1],
    explain: "<p>Only the scheduler’s job stops: placing new pods. Everything already placed keeps running.</p>" },
  { id: "notready", type: "single", diff: 1,
    stem: "<p>Right after kubeadm init, kubectl get nodes shows k8s-1 NotReady. Why?</p>",
    options: [
      ["The init failed", "A failed init stops with an error and prints no join command. Here the control-plane pods are Running."],
      ["There’s no network plugin yet", "Correct. A node reports Ready only once a CNI plugin is installed."],
      ["The node is still downloading images", "The images were pulled in step 3. A pull in progress shows as pods in ContainerCreating, not as a NotReady node."],
      ["Swap is on", "With swap on, the preflight checks would have stopped init with an error."]
    ],
    correct: [1],
    explain: "<p>A node becomes Ready only when a CNI plugin is installed. That’s the first step of Lesson 2.4.</p>" },
  { id: "ca-key", type: "single", diff: 1,
    stem: "<p>Which file would let someone create valid admin credentials for your cluster?</p>",
    options: [
      ["/etc/kubernetes/pki/ca.crt", "Public by design: every kubeconfig carries a copy. It can check certificates, not sign them."],
      ["/etc/kubernetes/pki/ca.key", "Correct. With the CA’s private key you can sign a certificate for any user and group."],
      ["/var/lib/kubelet/config.yaml", "That file holds kubelet settings, such as the cgroup driver. No keys inside."],
      ["kubeadm.yaml", "Your config file: addresses, version and subnets. Safe to commit, which Lesson 2.5 does."]
    ],
    correct: [1],
    explain: "<p>With the CA’s private key you can sign a certificate for any user and group. ca.crt is public by design.</p>" }
];

Course.lesson({
  id: "m02-l03",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
