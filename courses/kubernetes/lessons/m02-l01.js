/* Lesson 2.1: Prepare the VMs. Converted in T-008 from the first engine's lessons/m2-l1.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["One name, two answers", "<code>api.k8s.&lt;domain&gt;</code>: public DNS gives VM1’s <b>public</b> IP (your laptop); <code>/etc/hosts</code> on both VMs gives its <b>private</b> IP (node traffic)."],
  ["Why the API endpoint is a name", "Certificates, kubeconfigs and the join command all point at it. Moving it later (Module 12b) means changing DNS and <code>/etc/hosts</code>, not reissuing files."],
  ["Ports open to the internet", "22 and 6443 from your own IP only; 80 and 443 from anyone (from Module 5); everything else blocked. The private network stays fully open between the VMs."],
  ["Cloud firewall, not ufw", "ufw’s default forward policy drops routed traffic, and every pod packet is routed through the node."],
  ["Swap off", "By default the kubelet refuses to start with swap on: swapping makes memory limits and eviction unpredictable."],
  ["overlay and br_netfilter", "<code>overlay</code>: the filesystem that stacks image layers. <code>br_netfilter</code>: lets firewall rules see traffic crossing Linux bridges."],
  ["The three sysctl settings", "<code>net.ipv4.ip_forward = 1</code> routes pod packets. <code>net.bridge.bridge-nf-call-iptables</code> and <code>…ip6tables = 1</code> send bridged traffic through iptables, where kube-proxy writes Service rules."],
  ["Two checks before kubeadm", "<code>stat -fc %T /sys/fs/cgroup</code> prints <code>cgroup2fs</code>; <code>timedatectl</code> says the clock is synchronized, because certificates have start and end times."]
];

const QS = [
  { id: "two-answers", type: "single", diff: 1,
    stem: "<p>Why does api.k8s resolve to VM1’s private IP on the VMs but its public IP on your laptop?</p>",
    options: [
      ["To make DNS faster", "<code>/etc/hosts</code> is answered locally, but saving a DNS lookup isn’t the point. The point is which path the traffic takes."],
      ["Port 6443 is open publicly only to your IP, and node traffic should stay on the private network", "Correct. Your laptop has to come in through the firewall on the public IP; node traffic should never leave the private network."],
      ["Kubernetes requires two IPs", "A cluster works with one address per node. Two answers for one name are this lab’s choice, to keep node traffic private and port 6443 closed."],
      ["The certificate only works on private IPs", "The certificate is issued for the name <code>api.k8s.&lt;domain&gt;</code>, so it is valid on both paths. Lesson 2.3’s lab shows the name in its list."]
    ],
    correct: [1],
    explain: "<p>The laptop has to use the public path through the firewall; the nodes shouldn’t. /etc/hosts gives the same name a different answer on the VMs.</p>" },
  { id: "name-not-ip", type: "single", diff: 1,
    stem: "<p>Why is the API endpoint a DNS name instead of VM1’s IP address?</p>",
    options: [
      ["IP addresses don’t work in kubeconfig", "An IP works in a kubeconfig if it is in the certificate. The trouble is changing it later: every file that contains it would have to change."],
      ["Certificates and configs point at the name, so you can move or add control planes later by changing DNS", "Correct. Point the name somewhere else and every certificate, kubeconfig and join command keeps working."],
      ["DNS names are faster", "If anything, a name adds a lookup. Its value is that it can point somewhere else later."],
      ["kubeadm requires a domain", "kubeadm works without a name and uses the node’s IP instead. You would just lose the easy way to add control planes in Module 12b."]
    ],
    correct: [1],
    explain: "<p>In Module 12b you’ll point the same name at three control planes without regenerating anything.</p>" },
  { id: "ip-forward", type: "single", diff: 1,
    stem: "<p>What does net.ipv4.ip_forward = 1 do?</p>",
    options: [
      ["Opens port 4 on the firewall", "The 4 stands for IPv4. A sysctl setting changes how the kernel routes packets; it opens no firewall ports."],
      ["Lets the node route packets between pods and the network", "Correct. Packets to and from pods aren’t addressed to the node itself, so the node has to route them."],
      ["Enables IPv4 on the VM", "IPv4 already works: you reached the VM over it with SSH. This setting only lets the node pass on packets meant for someone else."],
      ["Forwards SSH connections", "An SSH connection ends on the node itself, so it isn’t forwarded. Forwarding is for packets passing through, such as pod traffic."]
    ],
    correct: [1],
    explain: "<p>Pod traffic is routed through the node. Without forwarding, the kernel drops it.</p>" },
  { id: "no-ufw", type: "single", diff: 1,
    stem: "<p>Why use the provider’s firewall instead of ufw on the nodes?</p>",
    options: [
      ["ufw is too slow", "ufw only writes firewall rules for the kernel; speed isn’t the problem."],
      ["ufw’s default forward policy drops the routed traffic pods depend on", "Correct. Pod traffic is routed through the node, and ufw drops routed traffic unless you write rules for it."],
      ["ufw can’t block ports", "Blocking ports is exactly what ufw does. The trouble is the routed traffic it also blocks by default."],
      ["The provider charges for ufw", "ufw is free and comes with Ubuntu. The reason is how it treats forwarded packets."]
    ],
    correct: [1],
    explain: "<p>Kubernetes networking relies on forwarding. A host firewall can work, but needs careful rules; a cloud firewall in front of the VMs avoids that fight.</p>" }
];

Course.lesson({
  id: "m02-l01",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
