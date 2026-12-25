# Kubernetes on Two VMs: plan

## Goal
A serious hands-on course on two VMs: a real two-node cluster built by hand, public domains, real TLS, stateful apps, upgrades and GitOps. Rules: `AGENTS.md`. The original plan doc is the Claude doc "Kubernetes Hands-On Course Plan": https://claude.ai/artifact/ExCYL1XDe8LFDj8srBy25R (lab topology diagram, DNS and firewall tables, memory budget).

## Status
Statuses: `planned` → `draft` → `review` → `done`; `rework` = published but must be rewritten.

**Totals:** 59 lessons: 57 in 15 modules (0–13 and 12b) plus 2 capstone lessons (module 14). 10 published and approved (`done`), 2 waiting for your review (`review`), 47 planned. About 14 weeks at 5 sessions a week. (Before 2026-12-17 this line said 61; the outline and this table have always had 59.)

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
| m00-l01 | 0 Docker refresher · A container is a process | done | Can explain why deleting a container loses data, what happens on SIGTERM, and what each Compose key becomes in Kubernetes |
| m00-l02 | 0 · Images, layers and the build cache | done | |
| m00-l03 | 0 · From Compose to Kubernetes | done | |
| m01-l01 | 1 How Kubernetes thinks · Desired state and control loops | review | Can describe every step from `kubectl apply` to a running container |
| m01-l02 | 1 · From kubectl apply to a running container | review | |
| m02-l01 | 2 Build the cluster with kubeadm · Prepare the VMs | done | `kubectl get nodes` shows two Ready nodes and a pod on VM1 reaches a pod on VM2 |
| m02-l02 | 2 · containerd and the Kubernetes packages | done | |
| m02-l03 | 2 · kubeadm init and the control plane | review | |
| m02-l04 | 2 · Cilium and joining the worker | review | |
| m02-l05 | 2 · kubeconfig, snapshots and a smoke test | review | |
| m03-l01 | 3 Workloads · Pods and their lifecycle | review | App updated with zero failed requests during the rollout |
| m03-l02 | 3 · Deployments, rollouts and rollbacks | review | |
| m03-l03 | 3 · Liveness, readiness and startup probes | planned | |
| m03-l04 | 3 · Requests, limits and QoS classes | planned | |
| m04-l01 | 4 Configuration and secrets · ConfigMaps and Secrets | planned | Same image runs with two configs without a rebuild |
| m04-l02 | 4 · Encrypting Secrets at rest | planned | |
| m05-l01 | 5 Networking, domains and TLS · Services and cluster DNS | planned | Valid padlock on `app.example.com`; a pod outside the allowed policy can't reach the database |
| m05-l02 | 5 · The pod network with Cilium | planned | |
| m05-l03 | 5 · Gateway API with Traefik | planned | |
| m05-l04 | 5 · Real certificates with cert-manager | planned | |
| m05-l05 | 5 · NetworkPolicies | planned | |
| m06-l01 | 6 Storage and stateful apps · Volumes, PersistentVolumes and claims | planned | Database restored from a backup, not just backed up |
| m06-l02 | 6 · StorageClasses and local-path | planned | |
| m06-l03 | 6 · PostgreSQL as a StatefulSet | planned | |
| m06-l04 | 6 · Backups you have restored | planned | |
| m07-l01 | 7 Scheduling and workload types · Affinity, taints and topology spread | planned | Either node can be taken out without downtime for stateless parts |
| m07-l02 | 7 · DaemonSets, Jobs and CronJobs | planned | |
| m07-l03 | 7 · Drain, cordon and disruption budgets | planned | |
| m08-l01 | 8 Autoscaling and resource limits · metrics-server and the HorizontalPodAutoscaler | planned | Can explain why requests, not limits, drive scheduling and HPA |
| m08-l02 | 8 · ResourceQuotas and LimitRanges | planned | |
| m09-l01 | 9 Packaging with Helm and Kustomize · Using Helm charts | planned | One command deploys the whole app to a fresh namespace |
| m09-l02 | 9 · Writing your own chart | planned | |
| m09-l03 | 9 · Kustomize overlays | planned | |
| m10-l01 | 10 Security · Users, certificates and RBAC | planned | App runs non-root with no extra privileges, API port closed to the world, packet capture between nodes shows only encrypted traffic |
| m10-l02 | 10 · ServiceAccounts and tokens | planned | |
| m10-l03 | 10 · Pod Security and securityContext | planned | |
| m10-l04 | 10 · Image scanning and secrets in Git | planned | |
| m10-l05 | 10 · WireGuard encryption between nodes | planned | |
| m11-l01 | 11 Observability · Events, logs and kubectl debugging | planned | A dashboard shows the app's request rate and an alert fires when its pods are killed |
| m11-l02 | 11 · Metrics with Prometheus and Grafana | planned | |
| m11-l03 | 11 · Logs with Loki | planned | |
| m11-l04 | 11 · Alerts that reach you | planned | |
| m12-l01 | 12 Day-2 operations · etcd backup and restore | planned | Each drill done without looking up the answer |
| m12-l02 | 12 · Upgrading the cluster | planned | |
| m12-l03 | 12 · Certificates and their expiry | planned | |
| m12-l04 | 12 · Troubleshooting drills 1 | planned | |
| m12-l05 | 12 · Troubleshooting drills 2 | planned | |
| m12b-l01 | 12b Three-node lab · An HA control plane | planned | kubectl keeps working while any one node is powered off |
| m12b-l02 | 12b · Losing quorum on purpose | planned | Can explain why 3 nodes survive 1 failure but 2 survive none |
| m12b-l03 | 12b · Node failure and self-healing | planned | Can predict and shorten how long the app runs degraded after a node dies |
| m12b-l04 | 12b · Replicated storage with Longhorn | planned | A node loss costs the database minutes of downtime, not data |
| m12b-l05 | 12b · Database failover with CloudNativePG | planned | Failover completes without the learner touching anything |
| m12b-l06 | 12b · Shrinking back to two VMs | planned | One etcd member, both nodes Ready, no data lost |
| m13-l01 | 13 GitOps and CI/CD · A build pipeline in GitHub Actions | planned | A `git push` to main ends with the new version live; `git revert` rolls it back |
| m13-l02 | 13 · GitOps ideas | planned | |
| m13-l03 | 13 · Argo CD or Flux | planned | |
| m13-l04 | 13 · Promotion and rollback | planned | |
| m14-l01 | 14 Capstone · Build it | planned | See "Capstone" below |
| m14-l02 | 14 · Rebuild from zero | planned | |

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
- 2026-12-17: **lesson ids on the shared engine (T-006).** `m<module, 2 digits>-l<lesson, 2 digits>` as in every shared-engine course (2.3 → `m02-l03`). Module 12b keeps its name: ids `m12b-l01` … `m12b-l06` (the engine accepts "12b" as a module number; it shows as 12b.1). The capstone becomes module 14, "Capstone" (`m14-l01`, `m14-l02`), so every id is lowercase and sorts after Module 13. Old ids still work as addresses (`assets/migrate.js`).
- 2026-12-17: **course map on the shared engine before the lessons are converted (T-006).** `index.html` is the shared shell with `storeKey: "k8s"` and `markComplete`. The 10 published lessons still run on the old engine, now `legacy.html`; the catalog sends them there with `href`. `legacy.html` writes everything it saves in the new format too, and `assets/migrate.js` copies older saved data once, so the map shows the right ticks and "Continue" lesson. Quiz counts (`q`) are 0 until each lesson's quiz moves to the shared format (T-007, T-008). Module hours are planning estimates (rule in the catalog header): 124.5 h in total, inside the plan's 105–140 h.
- 2026-12-17: you decided to keep `widget-test/` as a gallery of every widget for whoever writes future lessons.
- 2026-12-19: **Modules 0–1 on the shared engine (T-007).** Lesson text and widget blocks unchanged; each old 4-question quiz became the shared quiz with an explanation for every option; 8–9 flashcards per lesson; section order kept (teaching, quiz, lab). The modules' "Done when" checks were only in this plan, not in the lessons: they are now a closing `done-when` section in each module's last lesson (0.3, 1.2). Statuses stay `done` (approved content kept); the new quiz explanations, flashcards and Done-when sections wait for your look in the pull request.
- 2026-12-19: **Module 2 on the shared engine; the move is finished (T-008, T-002).** Same method as T-007: lesson text, widget blocks and lab commands unchanged, plus bench notes, an explanation for every quiz option, 8–9 flashcards per lesson and Module 2's "Done when" as a closing section in 2.5. In labs on the VMs (2.2–2.5) the compact lab-values form sits in the same bench as the steps. The first engine is gone: old lesson files, `legacy.html`, the converter in `tools/` and the one-time import of old saved data (anyone who last opened the course before 2026-12-17 starts with empty values and ticks; the import is in Git history). Old addresses (`#m2-l3`) still work. Statuses stay `done`; the new texts wait for your look in the pull request. Module 3 (T-003) is no longer blocked.
- 2026-12-19: **Lesson 3.1 is the first lesson written for the shared engine (T-003).** Layout as Modules 0–2, plus a short objectives slide after the hero and a “Next” bridge before the cheat sheet. Widgets a single lesson needs live in that lesson's script (3.1: lifecycle simulator, start-up and shutdown order), styled in `assets/kubernetes.css` under a comment naming the lesson, with a lesson prefix (`k31-`); they move to `k8s-widgets.js` only if a second lesson needs them. Labs in Module 3 work from the laptop in a throwaway namespace and switch back to `default` at the end. Behaviour the lesson states (restart backoff 10 s doubling to 300 s with the first restart immediate, phases, the STATUS column, sidecar order) was checked against the Kubernetes 1.36 source and docs, not only the docs; the sources are listed in the header of `lessons/m03-l01.js`.
- 2026-12-19: **Lesson 3.2, Deployments (T-003).** Same layout as 3.1. Its two lesson widgets (rollout simulator, revision explorer) live in `lessons/m03-l02.js`, styled under `k32-`. The simulator follows the Kubernetes 1.36 controller code (`pkg/controller/deployment`: scale the new ReplicaSet up to replicas + maxSurge, then the old one down while replicas − maxUnavailable pods stay available; terminating pods not counted; surge rounds up, unavailable down) and kubectl's own rollout-status and rollback messages; sources are in the script's header, and the simulator's numbers quoted in the lesson were computed by running it. The lab reaches the app through a Service (`kubectl expose`) before Module 5 explains Services, so a request loop can show each rollout from the user's side; its Deployment uses `maxSurge: 1, maxUnavailable: 0, minReadySeconds: 5` and `progressDeadlineSeconds: 60` so a broken version is reported within a minute. Module 3's hours go from 7 to 7.5 (3.2 is a 2 h session).
- 2026-12-19: **Explicit cluster and namespace safety (lesson 3.2 follow-up).** Supersedes the earlier Module 3 convention of switching the default namespace and resetting it at cleanup. Use explicit context and namespace for all executable lab commands; verify cluster identity before mutations and stop if a throwaway namespace already exists or creation fails. Cleanup deletes only a namespace created for that lab. The 3.2 lab stays at `review`; T-010 tracks the same risk in earlier lessons.
- 2026-12-19: **Earlier lab targeting audit (T-010).** Module 1 uses a separate kind kubeconfig and the fresh `control-loops` namespace across both lessons; Modules 2–3 explicitly target the VM bootstrap config or `course`, with isolated Cilium and smoke-test namespaces. Kubeconfig setup intentionally teaches merging/renaming but refuses collisions, preserves a backup and verifies the merged config before replacing it. Six revised lessons are in review; five earlier lessons have no cluster-facing executable labs and remain unchanged. Static audit passed; browser and live-cluster validation remain outstanding.
