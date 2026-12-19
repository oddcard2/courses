# Kubernetes on Two VMs: course rules

Read the repo rules in `/AGENTS.md` first. These rules add to them and win where they differ.

## The course

- **Goal:** learn Kubernetes hands-on by building and running a real cluster by hand, through to a production-style app and a full rebuild from Git.
- **Learner:** has worked with Docker only, and may not understand some Docker details, so Module 0 refreshes them.
- **Lab:** two clean VMs (2 vCPU, 4 GB RAM, 40 GB disk each) with public IPs on the same cloud provider; public DNS names and real TLS certificates are available. VM1 is the control plane and also runs workloads, VM2 is a worker. A third VM of the same size is added temporarily (about two weeks) for Module 12b, then deleted. Node-to-node traffic uses the provider's private network; only SSH, the API (6443, open only to the learner's IP) and 80/443 face the internet.
- **Shape:** Modules 0–13 plus 12b and a capstone, about 14 weeks at 5 sessions a week (a "day" = one 1.5–2 h session). `PLAN.md` has every lesson.
- **Must include:** WireGuard practice (Module 10).
- **Language:** English.

## Lesson rules

- Each lesson is an HTML page with visual and interactive content.
- Each module has a goal, labs on the real cluster, and a **"Done when"** check the learner can verify.
- Commands must be copy-pasteable and correct for the versions used: the cluster starts on Kubernetes **1.36** (one minor below the newest when the course was planned) so Module 12 can practise an upgrade. Check versions and tool status (for example, ingress-nginx was retired in March 2026 and Gateway API replaced it) before writing; link the official docs.
- **Lab command safety:** once a context exists, every executable `kubectl` lab command must explicitly select it (for the two-VM cluster, `--context=course`; for kind, its own context). For namespaced operations also specify `-n <namespace>` or `--namespace=<namespace>`; omit it for cluster-scoped resources. Apply this to all terminals, pipelines (including `xargs`), scripts, optional exercises and cleanup. Do not rely on or change the current context or its default namespace just to run a lab. Before any mutation, ask learners to check the explicitly selected cluster's identity (e.g. `kubectl --context=course get nodes`, compare with their lab nodes). Create a fresh lab namespace; if it exists already or creation fails, stop rather than reuse or delete it. Delete a namespace only if the learner created it for that lab and has confirmed it contains only lab resources. Lessons that deliberately teach kubeconfig creation or context switching may modify it explicitly, with the scope and effect explained; before a named context exists, use the intended kubeconfig explicitly. Apply equivalent explicit targeting to other cluster tools when available.
- Use `example.com` names in text (`k8s-1.example.com`, `api.k8s.example.com`, `app.example.com`); the learner substitutes their own domain.
- Every install step becomes a script in the learner's own repo; the capstone rebuild depends on it. Remind them.
- Keep port 6443 closed to the world for the whole course; use the Let's Encrypt staging issuer until certificates work.
- Watch the memory budget (about 8 GB across both VMs): prefer lighter options (VictoriaMetrics, Flux) and say when to scale tools to zero.

## How this course is built (shared engine)

The course runs on the shared engine (decision 2026-11-29; the move was T-002, finished in T-008 on 2026-12-19):
- `index.html` is the shared-engine shell: the course map and every lesson (`shared/COMPONENTS.md`). `assets/catalog.js` lists all modules and lessons, `storeKey: "k8s"`. Lesson ids are `m02-l03` style; Module 12b is `m12b-l01` …, the capstone is module 14 (`m14-l01`, `m14-l02`). The catalog header explains the hours. Each lesson is `lessons/<id>.html` + `lessons/<id>.js`.
- **Widgets:** `assets/k8s-widgets.js` + `assets/kubernetes.css` (reference in the script's header). A lesson starts them with `setup() { K8s.start(); }`. `widget-test/` shows every widget running and stays as a gallery for lesson writers. A widget only one lesson needs lives in that lesson's script, styled in `assets/kubernetes.css` under a comment naming the lesson with a lesson prefix (3.1 uses `k31-`, 3.2 `k32-`); move it into `k8s-widgets.js` when a second lesson needs it.
- **Lesson layout** (as in Modules 0–2): hero with three pills (session time, what it needs, where the lab runs); numbered sections (eyebrow `1 · topic`), each widget in its own bench slide with a "What to notice" note; "Check yourself" (shared quiz, every option explained) after the teaching sections; the lab (labs on the VMs start with the compact lab-values form, `<div data-widget="env"></div>`, in the same bench as the steps); in a module's last lesson a `done-when` section with the module's "Done when" check from `PLAN.md`; the cheat sheet (about 8 flashcards) last.
- **Lab values and placeholders:** write `{{K1_PRIV}}`, `{{DOMAIN}}` etc. in lab commands, "look" texts and "where" labels; the env widget saves the six values once for the whole course (store `env` → `values`) and fills them in. Bench notes and prose are not filled: write "VM1’s private IP" there.
- **Saved data:** the shared engine's stores (`k8s-<store>:<name>`). The first engine's keys (`k8s-course-…`) may still sit in readers' browsers; nothing reads them since T-008, and nothing should delete them. `assets/migrate.js` maps the first engine's addresses (`#m2-l3`, `#overview`) to new ones.
- `archive/how-kubernetes-thinks.html` is the earlier standalone Module 1 page, kept for reference.
