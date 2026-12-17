# Kubernetes on Two VMs: plan

## Goal
A serious hands-on course on two VMs: a real two-node cluster built by hand, public domains, real TLS, stateful apps, upgrades and GitOps. Rules: `AGENTS.md`. The original plan doc is the Claude doc "Kubernetes Hands-On Course Plan": https://claude.ai/artifact/ExCYL1XDe8LFDj8srBy25R (lab topology diagram, DNS and firewall tables, memory budget).

## Status
Statuses: `planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.

**Totals:** 61 lessons in 15 modules plus the capstone. 10 published (`review`: written before this repo, not yet marked approved), 51 planned. About 14 weeks at 5 sessions a week.

Two VMs cover roughly 90% of the course. They cannot teach an HA control plane (etcd needs 3 members), replicated block storage that survives a node loss, or cloud LoadBalancer Services (traffic goes through a Gateway on ports 80/443 instead). Module 12b rents a temporary third VM for those.

| Week | Modules | Milestone |
|---|---|---|
| 1 | 0 Docker, 1 Concepts | Image in GHCR, Compose app kept |
| 2 | 2 Cluster build | Two Ready nodes, VMs snapshotted |
| 3 | 3 Workloads, 4 Config | Zero-downtime rollout |
| 4 | 5 Networking and TLS | App live on HTTPS |
| 5 | 6 Storage | Database restored from backup |
| 6 | 7 Scheduling, 8 Autoscaling | Node drained without downtime |
| 7 | 9 Helm/Kustomize, 10 Security | One-command deploy, restricted pods |
| 8 | 11 Observability | Dashboard and alert |
| 9 | 12 Day-2 operations | Cluster upgraded, etcd restored |
| 10–11 | 12b Three-node lab (VM3 rented) | HA failover drills passed, back to two VMs |
| 12 | 13 GitOps | Deploy by `git push` |
| 13–14 | Capstone | Full rebuild from repo |

| Id | Module · lesson | Status | Done when (per module) |
|---|---|---|---|
| m0-l1 | 0 Docker refresher · A container is a process | done | Can explain why deleting a container loses data, what happens on SIGTERM, and what each Compose key becomes in Kubernetes |
| m0-l2 | 0 · Images, layers and the build cache | done | |
| m0-l3 | 0 · From Compose to Kubernetes | done | |
| m1-l1 | 1 How Kubernetes thinks · Desired state and control loops | done | Can describe every step from `kubectl apply` to a running container |
| m1-l2 | 1 · From kubectl apply to a running container | done | |
| m2-l1 | 2 Build the cluster with kubeadm · Prepare the VMs | done | `kubectl get nodes` shows two Ready nodes and a pod on VM1 reaches a pod on VM2 |
| m2-l2 | 2 · containerd and the Kubernetes packages | done | |
| m2-l3 | 2 · kubeadm init and the control plane | done | |
| m2-l4 | 2 · Cilium and joining the worker | done | |
| m2-l5 | 2 · kubeconfig, snapshots and a smoke test | done | |
| m3-l1 | 3 Workloads · Pods and their lifecycle | planned | App updated with zero failed requests during the rollout |
| m3-l2 | 3 · Deployments, rollouts and rollbacks | planned | |
| m3-l3 | 3 · Liveness, readiness and startup probes | planned | |
| m3-l4 | 3 · Requests, limits and QoS classes | planned | |
| m4-l1 | 4 Configuration and secrets · ConfigMaps and Secrets | planned | Same image runs with two configs without a rebuild |
| m4-l2 | 4 · Encrypting Secrets at rest | planned | |
| m5-l1 | 5 Networking, domains and TLS · Services and cluster DNS | planned | Valid padlock on `app.example.com`; a pod outside the allowed policy can't reach the database |
| m5-l2 | 5 · The pod network with Cilium | planned | |
| m5-l3 | 5 · Gateway API with Traefik | planned | |
| m5-l4 | 5 · Real certificates with cert-manager | planned | |
| m5-l5 | 5 · NetworkPolicies | planned | |
| m6-l1 | 6 Storage and stateful apps · Volumes, PersistentVolumes and claims | planned | Database restored from a backup, not just backed up |
| m6-l2 | 6 · StorageClasses and local-path | planned | |
| m6-l3 | 6 · PostgreSQL as a StatefulSet | planned | |
| m6-l4 | 6 · Backups you have restored | planned | |
| m7-l1 | 7 Scheduling and workload types · Affinity, taints and topology spread | planned | Either node can be taken out without downtime for stateless parts |
| m7-l2 | 7 · DaemonSets, Jobs and CronJobs | planned | |
| m7-l3 | 7 · Drain, cordon and disruption budgets | planned | |
| m8-l1 | 8 Autoscaling and resource limits · metrics-server and the HorizontalPodAutoscaler | planned | Can explain why requests, not limits, drive scheduling and HPA |
| m8-l2 | 8 · ResourceQuotas and LimitRanges | planned | |
| m9-l1 | 9 Packaging with Helm and Kustomize · Using Helm charts | planned | One command deploys the whole app to a fresh namespace |
| m9-l2 | 9 · Writing your own chart | planned | |
| m9-l3 | 9 · Kustomize overlays | planned | |
| m10-l1 | 10 Security · Users, certificates and RBAC | planned | App runs non-root with no extra privileges, API port closed to the world, packet capture between nodes shows only encrypted traffic |
| m10-l2 | 10 · ServiceAccounts and tokens | planned | |
| m10-l3 | 10 · Pod Security and securityContext | planned | |
| m10-l4 | 10 · Image scanning and secrets in Git | planned | |
| m10-l5 | 10 · WireGuard encryption between nodes | planned | |
| m11-l1 | 11 Observability · Events, logs and kubectl debugging | planned | A dashboard shows the app's request rate and an alert fires when its pods are killed |
| m11-l2 | 11 · Metrics with Prometheus and Grafana | planned | |
| m11-l3 | 11 · Logs with Loki | planned | |
| m11-l4 | 11 · Alerts that reach you | planned | |
| m12-l1 | 12 Day-2 operations · etcd backup and restore | planned | Each drill done without looking up the answer |
| m12-l2 | 12 · Upgrading the cluster | planned | |
| m12-l3 | 12 · Certificates and their expiry | planned | |
| m12-l4 | 12 · Troubleshooting drills 1 | planned | |
| m12-l5 | 12 · Troubleshooting drills 2 | planned | |
| m12b-l1 | 12b Three-node lab · An HA control plane | planned | kubectl keeps working while any one node is powered off |
| m12b-l2 | 12b · Losing quorum on purpose | planned | Can explain why 3 nodes survive 1 failure but 2 survive none |
| m12b-l3 | 12b · Node failure and self-healing | planned | Can predict and shorten how long the app runs degraded after a node dies |
| m12b-l4 | 12b · Replicated storage with Longhorn | planned | A node loss costs the database minutes of downtime, not data |
| m12b-l5 | 12b · Database failover with CloudNativePG | planned | Failover completes without the learner touching anything |
| m12b-l6 | 12b · Shrinking back to two VMs | planned | One etcd member, both nodes Ready, no data lost |
| m13-l1 | 13 GitOps and CI/CD · A build pipeline in GitHub Actions | planned | A `git push` to main ends with the new version live; `git revert` rolls it back |
| m13-l2 | 13 · GitOps ideas | planned | |
| m13-l3 | 13 · Argo CD or Flux | planned | |
| m13-l4 | 13 · Promotion and rollback | planned | |

### Capstone: production-style app, then rebuild from zero (1–2 weeks)
Run the Module 0 Compose app (API + PostgreSQL, optional frontend) the way a small company would, then wipe both VMs and rebuild everything from the repo:
- `staging` and `prod` namespaces on `staging.app.example.com` and `app.example.com` with valid TLS
- API with 2+ replicas across nodes, probes, requests/limits, HPA and a PodDisruptionBudget
- PostgreSQL with a nightly backup and one tested restore
- Default-deny NetworkPolicies, Pod Security `restricted`, non-root images scanned in CI
- Secrets encrypted in Git (Sealed Secrets or SOPS)
- A Grafana dashboard for the app and one working alert
- Every change deployed by GitOps from a `git push`
- Both VMs wiped and the whole stack rebuilt from repo and scripts in under 2 hours

## Decisions

- Two VMs are enough; don't buy more now. A temporary third VM only for Module 12b; more RAM on one VM (4 → 8 GB) is the cheapest fix if memory gets tight.
- Gateway API (Traefik) is the way in; Ingress is read once because older clusters use it.
- Start on Kubernetes 1.36 and upgrade in Module 12.
- Modules 1–12 cover most of the CKA curriculum; add a week of timed practice exams after Module 12 if the certificate is wanted.
- 2026-11-29: course moved from its Claude page into this repo, unchanged except the plan link (now this file); the earlier standalone Module 1 page went to `archive/`.
- 2026-11-29: **the course moves onto the shared engine before Module 3 is written.** Reason: 51 of 61 lessons are still to come, and its lessons are already small pieces loaded into one page, close to how the shared engine works. Its data-driven widgets stay as the course's own widget library. Plan: T-002 in `TASKS.md`. It goes after Databases, reusing the shared lab component built there.
- 2026-12-17: **widget library for the shared engine (T-005).** The widgets live in `assets/k8s-widgets.js` and `assets/kubernetes.css`; a lesson starts them with `K8s.start()` in `setup()`. Each widget keeps its `data-widget` + JSON `cfg` markup, so T-007/T-008 move the blocks unchanged into a shared bench. The old quiz widget is dropped (shared quiz instead). The `lab` widget turns its JSON steps into shared lab markup when the lesson opens, rather than rewriting 88 steps by hand: copied commands stay byte-identical, and the old "look" texts become `lab-note`s (many are not "You should see…" sentences). Lab values move to the course store (`env` → `values`); placeholders in the `where` label are now filled too (the old engine showed `{{K2_PRIV}}` literally). Styles are scoped to `.k8w` so the shared `.note` callout and other shared classes are untouched outside widgets. `widget-test/` is a test page with one of each widget.
