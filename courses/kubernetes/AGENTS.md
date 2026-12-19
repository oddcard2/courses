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

## How this course is built (moving onto the shared engine)

The course is moving onto the shared engine (decision 2026-11-29, plan `TASKS.md` T-002). Modules 0–1 are converted (T-007); Module 2 is still on the old engine until T-008:
- `index.html` is the shared-engine shell: the course map and, once converted, every lesson (`shared/COMPONENTS.md`). `assets/catalog.js` lists all modules and lessons, `storeKey: "k8s"`. Lesson ids are `m02-l03` style; Module 12b is `m12b-l01` …, the capstone is module 14 (`m14-l01`, `m14-l02`). The catalog header explains the hours.
- **Widgets:** `assets/k8s-widgets.js` + `assets/kubernetes.css` (reference in the script's header). A lesson starts them with `setup() { K8s.start(); }`. `widget-test/` shows every widget running and stays as a gallery for lesson writers.
- **Lessons not yet converted** (Module 2) still run on the course's first engine, `legacy.html` (the old shell, which loads `lessons/m<module>-l<lesson>.html`, e.g. `lessons/m2-l3.html`). Their catalog entries have `href: "legacy.html#m2-l3"`. To convert a lesson (T-008): add it to `tools/convert_spec.py`, run `tools/convert_legacy.py`, check with `tools/check_converted.py` (headers explain both), then remove its `href`, set `q`, bump `version`. The old files of Modules 0–1 (`lessons/m0-l1.html` …) stay until T-008 removes `legacy.html`.
- **Lesson layout on the shared engine** (as in Modules 0–1): hero with three pills (session time, what it needs, where the lab runs); numbered sections (eyebrow `1 · topic`), each widget in its own bench slide with a "What to notice" note; "Check yourself" (shared quiz, every option explained) after the teaching sections; the lab; in a module's last lesson a `done-when` section with the module's "Done when" check from `PLAN.md`; the cheat sheet (about 8 flashcards) last.
- **Saved data:** the old engine's keys start with `k8s-course-` (done lessons, last lesson, lab values, lab ticks). Never change or delete them while `legacy.html` exists. `legacy.html` also writes every save in the shared engine's format, and `assets/migrate.js` copies older data once and maps old addresses (`#m2-l3`, `#overview`) to new ones.
- `archive/how-kubernetes-thinks.html` is the earlier standalone Module 1 page, kept for reference.
- **New lessons wait** until the move is done (T-008).
