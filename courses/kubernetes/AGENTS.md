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
- Use `example.com` names in text (`k8s-1.example.com`, `api.k8s.example.com`, `app.example.com`); the learner substitutes their own domain.
- Every install step becomes a script in the learner's own repo; the capstone rebuild depends on it. Remind them.
- Keep port 6443 closed to the world for the whole course; use the Let's Encrypt staging issuer until certificates work.
- Watch the memory budget (about 8 GB across both VMs): prefer lighter options (VictoriaMetrics, Flux) and say when to scale tools to zero.

## How this course is built (not yet on the shared engine)

This course came from a Claude page and still uses its own engine:
- `index.html` is the whole site shell: module and lesson pickers, the course outline (as data in its script), and progress. It loads each lesson body from `lessons/m<module>-l<lesson>.html` with `fetch` (e.g. `lessons/m2-l3.html`). A lesson is published by marking it `ready:true` in the outline and adding its file.
- Saved state uses keys starting `k8s-course-` (done lessons, last lesson). Never change them.
- `archive/how-kubernetes-thinks.html` is the earlier standalone Module 1 page, kept for reference; the site's Module 1 lessons replaced it.
- Lesson widgets are data-driven: a block like `<div class="quiz" data-widget="quiz">` holds its settings in a `<script type="application/json" class="cfg">`, and `index.html` holds the code for every widget type (`explain`, `diagram`, `env`, `lab`, `quiz`, and one-offs such as `cgroup`, `layers`, `sigterm`, `taint`). The `env` widget stores the learner's own IPs and domains, and lab commands fill them in through `{{K1_PRIV}}`-style placeholders.
- **Widget library for the shared engine (T-005):** `assets/k8s-widgets.js` and `assets/kubernetes.css` hold the same widgets for lessons on the shared engine (reference: the header of `k8s-widgets.js`; every widget running: `widget-test/`). The live site does not load them yet; T-006 switches `index.html` over.
- **This course is moving onto the shared engine** (decision 2026-11-29, plan in `TASKS.md` T-002). New lessons wait until the move is done.
