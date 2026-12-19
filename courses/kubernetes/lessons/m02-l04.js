/* Lesson 2.4: Cilium and joining the worker. Converted in T-008 from the first engine's lessons/m2-l4.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The Kubernetes networking rule", "Every pod reaches every other pod by its IP, on any node, without address translation. A CNI plugin makes it true."],
  ["Cilium", "The CNI plugin on your nodes: eBPF programs route pod traffic and enforce NetworkPolicies. Between nodes it uses a VXLAN tunnel by default."],
  ["VXLAN", "Wraps each pod packet in UDP on port 8472 between the nodes’ private IPs. The extra 50 bytes are why the pod MTU is smaller than the VM’s."],
  ["<code>ipam.mode=kubernetes</code>", "Cilium uses each node’s slice of <code>10.244.0.0/16</code> (its podCIDR) instead of its default <code>10.0.0.0/8</code>, which can overlap provider networks."],
  ["Bootstrap token", "Proves a node may join; expires after 24 hours. A fresh join command: <code>kubeadm token create --print-join-command</code>."],
  ["<code>--discovery-token-ca-cert-hash</code>", "The hash of the cluster CA’s public key. The joining node refuses a control plane whose CA doesn’t match it."],
  ["How a new node gets its certificate", "The kubelet makes its own key and sends a certificate request with the bootstrap token; the cluster approves it automatically. The key never leaves the node."],
  ["A public IP under INTERNAL-IP", "<code>/etc/default/kubelet</code> with <code>--node-ip</code> is missing on that node (Lesson 2.2)."],
  ["Seeing the tunnel", "<code>sudo tcpdump -ni any udp port 8472</code> on one node while a pod on the other pings across."]
];

const QS = [
  { id: "ipam-mode", type: "single", diff: 1,
    stem: "<p>Why install Cilium with ipam.mode=kubernetes?</p>",
    options: [
      ["It’s faster", "Both modes hand out an address when a pod starts. The difference is which range the addresses come from."],
      ["It uses the per-node slices of your podSubnet instead of Cilium’s default 10.0.0.0/8, which can overlap your private network", "Correct. The pod ranges in the diagram are the ones you planned in Lesson 2.3."],
      ["Kubernetes requires it", "Kubernetes leaves address allocation to the CNI plugin; Cilium’s default mode is valid too. This lab picks the mode that uses your planned ranges."],
      ["It enables encryption", "Encryption is a separate Cilium setting (WireGuard, Module 10). IPAM only decides which addresses pods get."]
    ],
    correct: [1],
    explain: "<p>Overlapping ranges make some addresses ambiguous: traffic meant for a VM ends up treated as pod traffic, or the other way round.</p>" },
  { id: "ca-hash", type: "single", diff: 1,
    stem: "<p>What does --discovery-token-ca-cert-hash protect against?</p>",
    options: [
      ["Expired tokens", "The API server checks whether a token has expired. The hash has nothing to do with time."],
      ["VM2 joining a fake control plane", "Correct. VM2 compares the CA it receives with the hash before it trusts anything from that server."],
      ["Running out of pod IPs", "Pod ranges come from podSubnet and the controller manager, not from the join command."],
      ["Weak passwords", "There is no password in a join. The token authenticates VM2; the hash authenticates the control plane."]
    ],
    correct: [1],
    explain: "<p>It pins the cluster CA. VM2 checks the CA it receives against this hash before trusting anything else.</p>" },
  { id: "old-join", type: "single", diff: 1,
    stem: "<p>The join command from yesterday fails with an authentication error. What do you do?</p>",
    options: [
      ["Reinstall the cluster", "Nothing is wrong with the cluster; only the token expired."],
      ["Run kubeadm token create --print-join-command on VM1 and use the new command", "Correct. A new token takes one command and doesn’t affect nodes that already joined."],
      ["Disable the firewall", "The join runs over the private network, which the cloud firewall doesn’t filter. An authentication error also means the connection itself worked."],
      ["Restart containerd on VM2", "containerd plays no part in authenticating to the API server. The error is about the token."]
    ],
    correct: [1],
    explain: "<p>Bootstrap tokens expire after 24 hours by default. Creating a new one is safe and quick.</p>" },
  { id: "provider-sees", type: "single", diff: 2,
    stem: "<p>What does the provider’s network see when pods on different nodes talk?</p>",
    options: [
      ["Packets between pod IPs", "Pod IPs exist only inside the cluster. Between the VMs they travel inside the outer packet’s payload, not as its addresses."],
      ["UDP packets between the VMs’ private IPs on port 8472, with pod packets inside", "Correct. The outer header runs from one VM’s private IP to the other’s; the pod packet is the payload."],
      ["Nothing at all", "The packets still cross the provider’s private network. VXLAN hides nothing; WireGuard (Module 10) would encrypt them."],
      ["HTTPS traffic", "VXLAN is plain UDP, not TLS. Unless the app itself uses HTTPS, the inner packets are readable on the wire."]
    ],
    correct: [1],
    explain: "<p>VXLAN wraps pod packets in UDP between nodes. To hide the content too, you’ll turn on WireGuard in Module 10.</p>" }
];

Course.lesson({
  id: "m02-l04",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
