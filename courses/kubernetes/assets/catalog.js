/* Kubernetes on Two VMs — course catalog (catalog.js)
 * The single list of modules and lessons for the shared engine (shared/engine/course.js).
 * Lesson ids are m<module, 2 digits>-l<lesson, 2 digits>: lesson 2.3 is m02-l03.
 *   Module 12b (the temporary three-node lab) keeps its name: n "12b", ids m12b-l01 … m12b-l06, lessons 12b.1 …
 *   The capstone is module 14 ("Capstone"): ids m14-l01 and m14-l02. (The old engine called them cap-l1, cap-l2.)
 * To publish a lesson: add lessons/<id>.html and lessons/<id>.js, add its id to `ready`, bump `version`.
 * A lesson with `href` is still on the old engine: it opens in legacy.html (the old shell) until it is converted
 *   (T-007, T-008). Remove `href` and set `q` when its converted files are in lessons/.
 * hours: published lessons use their session time; a planned lesson counts as one 1.75 h session (the plan's
 *   1.5–2 h); Module 12b and the capstone are planned as two weeks of 5 sessions each (10 × 1.75 h).
 *   Rounded to half hours. Estimates for planning, not measurements.
 * era: the week of the 14-week schedule in PLAN.md.
 * about: one-line summary per lesson, from the old course outline. The engine does not show it; use it when
 *   writing the lesson (its hero lede).
 */
window.COURSE = {
  version: "1",
  title: "Kubernetes on Two VMs",
  storeKey: "k8s",
  markComplete: true,
  home: {
    eyebrow: "Hands-on course · two VMs · about 14 weeks",
    lede: "From Docker basics to a production-style cluster you build, break and rebuild yourself: two small servers, real domains, real certificates. Kubernetes 1.36. The full plan, schedule and lab topology: <a href=\"https://github.com/oddcard2/courses/blob/main/courses/kubernetes/PLAN.md\" target=\"_blank\" rel=\"noopener\">PLAN.md</a>."
  },
  modules: [
    { n: 0, title: "Docker refresher", era: "Week 1", hours: 5, lessons: [
      "A container is a process",
      "Images, layers and the build cache",
      "From Compose to Kubernetes"],
      about: [
      "Namespaces decide what a process can see, cgroups decide how much it can use. Everything else in this course builds on these two ideas.",
      "Why instruction order makes builds take 50 seconds or 5, how multi-stage builds shrink images, and why a tag is not a version.",
      "What happens under docker run, how your app must handle SIGTERM, and what each Compose key turns into in Kubernetes."] },
    { n: 1, title: "How Kubernetes thinks", era: "Week 1", hours: 3, lessons: [
      "Desired state and control loops",
      "From kubectl apply to a running container"],
      about: [
      "You never tell Kubernetes what to do. You tell it what you want, and control loops keep working until reality matches.",
      "Eleven hops through the API server, etcd, controllers, the scheduler and the kubelet, and how to tell which one is stuck."] },
    { n: 2, title: "Build the cluster with kubeadm", era: "Week 2", hours: 8.5, lessons: [
      "Prepare the VMs",
      "containerd and the Kubernetes packages",
      "kubeadm init and the control plane",
      "Cilium and joining the worker",
      "kubeconfig, snapshots and a smoke test"],
      about: [
      "Plan names and addresses, open only the ports you need, and get both machines ready for Kubernetes: hostnames, private network, swap, kernel modules and sysctl settings.",
      "Install the runtime with the systemd cgroup driver, then kubeadm, kubelet and kubectl from the 1.36 package repository, held at one version.",
      "Bootstrap VM1 behind a DNS name, then take apart what kubeadm created: certificates, kubeconfigs and the static pods that run the control plane.",
      "Install the network plugin, follow a packet from one node to the other, and join VM2 securely over the private network.",
      "Run kubectl from your laptop, let VM1 take workloads, prove the cluster works end to end, and save what you need to rebuild it."] },
    { n: 3, title: "Workloads", era: "Week 3", hours: 7, lessons: [
      "Pods and their lifecycle",
      "Deployments, rollouts and rollbacks",
      "Liveness, readiness and startup probes",
      "Requests, limits and QoS classes"],
      about: [
      "Phases, restart policies, init containers and the containers that share one network namespace.",
      "ReplicaSets per version, surge and unavailable settings, and a rollout that stalls safely.",
      "Which probe restarts a container, which one takes it out of traffic, and how to avoid restart loops.",
      "How the scheduler uses requests, how cgroups enforce limits, and who gets evicted first."] },
    { n: 4, title: "Configuration and secrets", era: "Week 3", hours: 3.5, lessons: [
      "ConfigMaps and Secrets",
      "Encrypting Secrets at rest"],
      about: [
      "Environment variables versus mounted files, and what happens to a running pod when config changes.",
      "Base64 is not encryption: turn on encryption in the API server and prove it in etcd."] },
    { n: 5, title: "Networking, domains and TLS", era: "Week 4", hours: 9, lessons: [
      "Services and cluster DNS",
      "The pod network with Cilium",
      "Gateway API with Traefik",
      "Real certificates with cert-manager",
      "NetworkPolicies"],
      about: [
      "ClusterIP, NodePort and headless Services, and how CoreDNS names them.",
      "How a packet travels between pods on different nodes, and watching it with Hubble.",
      "GatewayClass, Gateway and HTTPRoute on ports 80 and 443 of both nodes.",
      "Let’s Encrypt over HTTP-01, staging first, then production and HTTPS redirects.",
      "Default deny, then allow exactly the traffic your app needs."] },
    { n: 6, title: "Storage and stateful apps", era: "Week 5", hours: 7, lessons: [
      "Volumes, PersistentVolumes and claims",
      "StorageClasses and local-path",
      "PostgreSQL as a StatefulSet",
      "Backups you have restored"],
      about: [
      "Who asks for storage, who provides it, and how they meet.",
      "Dynamic provisioning on your VMs and why local volumes pin a pod to one node.",
      "Stable names, ordered startup and headless Services.",
      "A CronJob that dumps the database, and a restore you actually run."] },
    { n: 7, title: "Scheduling and workload types", era: "Week 6", hours: 5.5, lessons: [
      "Affinity, taints and topology spread",
      "DaemonSets, Jobs and CronJobs",
      "Drain, cordon and disruption budgets"],
      about: [
      "Tell the scheduler where pods may, must and must not go.",
      "One pod per node, run-to-completion work and schedules.",
      "Take a node out for maintenance without taking the app down."] },
    { n: 8, title: "Autoscaling and resource limits", era: "Week 6", hours: 3.5, lessons: [
      "metrics-server and the HorizontalPodAutoscaler",
      "ResourceQuotas and LimitRanges"],
      about: [
      "Load-test the app and watch it scale out and back.",
      "Budgets and defaults per namespace."] },
    { n: 9, title: "Packaging with Helm and Kustomize", era: "Week 7", hours: 5.5, lessons: [
      "Using Helm charts",
      "Writing your own chart",
      "Kustomize overlays"],
      about: [
      "Install, configure, upgrade and roll back third-party software.",
      "Templates and values for the course app.",
      "One base, a staging and a prod overlay."] },
    { n: 10, title: "Security", era: "Week 7", hours: 9, lessons: [
      "Users, certificates and RBAC",
      "ServiceAccounts and tokens",
      "Pod Security and securityContext",
      "Image scanning and secrets in Git",
      "WireGuard encryption between nodes"],
      about: [
      "Create a read-only teammate and prove what they cannot do.",
      "How pods authenticate to the API, and how to give them less.",
      "Run the app under the restricted profile: non-root, read-only, no extra capabilities.",
      "Trivy in your workflow, Sealed Secrets or SOPS for the repo.",
      "Capture pod traffic in clear text, turn on encryption, capture again and measure the cost."] },
    { n: 11, title: "Observability", era: "Week 8", hours: 7, lessons: [
      "Events, logs and kubectl debugging",
      "Metrics with Prometheus and Grafana",
      "Logs with Loki",
      "Alerts that reach you"],
      about: [
      "describe, logs --previous, debug containers and the order to look in.",
      "A lean monitoring stack and a dashboard for your app.",
      "Search every pod’s logs from one place.",
      "One alert rule, routed to Telegram or email."] },
    { n: 12, title: "Day-2 operations", era: "Week 9", hours: 9, lessons: [
      "etcd backup and restore",
      "Upgrading the cluster",
      "Certificates and their expiry",
      "Troubleshooting drills 1",
      "Troubleshooting drills 2"],
      about: [
      "Snapshot, delete something on purpose, restore.",
      "kubeadm upgrade from one minor version to the next, node by node.",
      "Check and renew everything kubeadm created.",
      "Stopped kubelet, wrong image tag, broken CoreDNS.",
      "Over-strict NetworkPolicy, full disk, expired certificate."] },
    { n: "12b", title: "Three-node lab", era: "Weeks 10–11", hours: 17.5, lessons: [
      "An HA control plane",
      "Losing quorum on purpose",
      "Node failure and self-healing",
      "Replicated storage with Longhorn",
      "Database failover with CloudNativePG",
      "Shrinking back to two VMs"],
      about: [
      "Add VM3, make all three nodes control planes and point the API name at them.",
      "Why 3 nodes survive 1 failure and 2 survive none.",
      "Hard power-off, NotReady, eviction timing and zone spreading.",
      "Move the database volume to 3 replicas and lose a node without losing data.",
      "One primary, two replicas, automatic failover.",
      "Remove etcd members cleanly and delete VM3."] },
    { n: 13, title: "GitOps and CI/CD", era: "Week 12", hours: 7, lessons: [
      "A build pipeline in GitHub Actions",
      "GitOps ideas",
      "Argo CD or Flux",
      "Promotion and rollback"],
      about: [
      "Build, scan and push the image, then update the tag in Git.",
      "Git as the desired state, the cluster as the actual state: the control loop again.",
      "Install one and let it sync the app.",
      "Staging to prod by pull request, rollback by git revert."] },
    { n: 14, title: "Capstone: production-style app, rebuilt from zero", era: "Weeks 13–14", hours: 17.5, lessons: [
      "Build it",
      "Rebuild from zero"],
      about: [
      "The Compose app from Module 0, run the way a small company would.",
      "Wipe both VMs and bring everything back from your repo in under 2 hours."] }
  ],
  ready: {
    "m00-l01": { q: 0, min: 90, href: "legacy.html#m0-l1" },
    "m00-l02": { q: 0, min: 90, href: "legacy.html#m0-l2" },
    "m00-l03": { q: 0, min: 120, href: "legacy.html#m0-l3" },
    "m01-l01": { q: 0, min: 90, href: "legacy.html#m1-l1" },
    "m01-l02": { q: 0, min: 90, href: "legacy.html#m1-l2" },
    "m02-l01": { q: 0, min: 90, href: "legacy.html#m2-l1" },
    "m02-l02": { q: 0, min: 90, href: "legacy.html#m2-l2" },
    "m02-l03": { q: 0, min: 120, href: "legacy.html#m2-l3" },
    "m02-l04": { q: 0, min: 120, href: "legacy.html#m2-l4" },
    "m02-l05": { q: 0, min: 90, href: "legacy.html#m2-l5" }
  }
};
