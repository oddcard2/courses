/* Lesson 2.5: kubeconfig, snapshots and a smoke test. Converted in T-008 from the first engine's lessons/m2-l5.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["The three parts of a kubeconfig", "<code>clusters</code> (where, and which CA to trust), <code>users</code> (credentials), <code>contexts</code> (a cluster + a user). <code>current-context</code> picks one."],
  ["The secret in a kubeconfig", "<code>client-key-data</code>. Whoever has it is cluster admin until the certificate expires; a single certificate can’t be revoked. Mode 600, never in Git."],
  ["Use the name in <code>server</code>", "The API certificate lists <code>api.k8s.&lt;domain&gt;</code>, not VM1’s public IP, so connect by name or TLS fails."],
  ["Merging kubeconfigs", "<code>KUBECONFIG=~/.kube/config:new.conf kubectl config view --flatten</code> into one file, then <code>kubectl config rename-context</code> and <code>use-context</code>."],
  ["The control-plane taint", "<code>node-role.kubernetes.io/control-plane:NoSchedule</code> keeps app pods off k8s-1. The trailing <code>-</code> in <code>kubectl taint nodes k8s-1 …:NoSchedule-</code> removes it."],
  ["Pending with “Insufficient cpu”", "The scheduler adds up requests, not real use. Lower the requests or add capacity; nothing is broken."],
  ["Snapshots of both VMs", "Take and restore both together: a control plane and a worker from different days won’t agree."],
  ["The rebuild kit in Git", "kubeadm.yaml, the Cilium install command and the prep steps. Never admin.conf, <code>/etc/kubernetes/pki</code> or a join token."]
];

const QS = [
  { id: "kubeconfig-secret", type: "single", diff: 1,
    stem: "<p>Which part of a kubeconfig must stay secret?</p>",
    options: [
      ["server", "The API address. Anyone can look up the name in public DNS; the firewall, not secrecy, protects port 6443."],
      ["certificate-authority-data", "The CA’s public certificate, used to check the server. Public by design."],
      ["client-key-data", "Correct. With the private key, anyone can act as the certificate’s owner: cluster admin."],
      ["current-context", "Only the name of the context kubectl uses by default."]
    ],
    correct: [2],
    explain: "<p>The private key proves you are the certificate’s owner. Everything else in the file is safe to share.</p>" },
  { id: "tainted-pods", type: "single", diff: 1,
    stem: "<p>With the control-plane taint still on k8s-1, where do new app pods go?</p>",
    options: [
      ["Both nodes, evenly", "That is what happens after you remove the taint (lab step 1)."],
      ["Only k8s-2", "Correct. App pods don’t tolerate the taint, so the scheduler keeps them off k8s-1."],
      ["Only k8s-1", "The taint is on k8s-1: it is the node app pods stay away from."],
      ["Nowhere until you add a node", "k8s-2 accepts them: in the widget it fits 7 pods of 250m before the 8th waits."]
    ],
    correct: [1],
    explain: "<p>NoSchedule keeps pods without a matching toleration off k8s-1. System pods that tolerate it, such as Cilium, still run there.</p>" },
  { id: "name-mismatch", type: "single", diff: 2,
    stem: "<p>kubectl on your laptop says the certificate is valid for api.k8s.example.com but not for 198.51.100.11. What’s wrong?</p>",
    options: [
      ["The certificate expired", "An expired certificate gives an error about dates, not about which address it covers."],
      ["Your kubeconfig uses the IP instead of the name", "Correct. Switch <code>server</code> back to <code>https://api.k8s.&lt;domain&gt;:6443</code>, as in admin.conf."],
      ["The firewall blocks you", "A blocked connection times out before any TLS happens. This error means you reached the API server."],
      ["The CA is wrong", "That error reads “certificate signed by unknown authority”. Here the certificate is trusted, just not for that address."]
    ],
    correct: [1],
    explain: "<p>The public IP isn’t one of the API server certificate’s names. Use the controlPlaneEndpoint name, as admin.conf does.</p>" },
  { id: "rebuild-kit", type: "single", diff: 1,
    stem: "<p>What belongs in the Git repo for a full rebuild?</p>",
    options: [
      ["admin.conf and the pki folder", "Those are credentials: admin keys and the CA key. kubeadm init creates new ones on a rebuild, and they must never be in Git."],
      ["kubeadm.yaml, the Cilium install command and prep steps", "Correct. Configuration and steps rebuild the cluster; kubeadm creates fresh credentials."],
      ["The etcd data directory", "That is cluster data, not how to build the cluster. Backing it up is Module 12, and it doesn’t belong in Git."],
      ["Everything in /etc/kubernetes", "Mostly generated files and credentials. kubeadm writes them again from kubeadm.yaml."]
    ],
    correct: [1],
    explain: "<p>Configuration and steps rebuild the cluster; credentials are created fresh by kubeadm init. Cluster data is a backup topic for Module 12.</p>" }
];

Course.lesson({
  id: "m02-l05",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
