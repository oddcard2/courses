# Courses

Interactive courses that run as static web pages (HTML, CSS, JavaScript, no backend).

**Live site:** https://oddcard2.github.io/courses/ (GitHub Pages, published from `main`).

## Courses

| Course | Folder | Lessons |
|---|---|---|
| CV Interview Prep | [`courses/cv-interview/`](courses/cv-interview/) | 61 of 115 published |
| Experimentation Interview Course (A/B testing and causal inference) | [`courses/ab-testing/`](courses/ab-testing/) | 13 of 28 published |
| Databases for Backend Interviews | [`courses/databases/`](courses/databases/) | 42 of 42 published |
| Python Coding Interview Prep | [`courses/python-interview/`](courses/python-interview/) | 3 of 40 published |
| Kubernetes on Two VMs | [`courses/kubernetes/`](courses/kubernetes/) | 10 of 61 published |
| Quantum Mechanics for Linear Algebra Graduates | [`courses/quantum-mechanics/`](courses/quantum-mechanics/) | 6 of 8 published |
| AI-Assisted Web Testing for QA Engineers | [`courses/ai-web-testing/`](courses/ai-web-testing/) | 18 core lessons and one elective |

CV Interview Prep, AI-Assisted Web Testing and Kubernetes run on the shared engine; Databases (hub moved, lessons in progress) is moving onto it; Python Coding Interview Prep, Quantum Mechanics and A/B testing keep their own engines by decision.

## Viewing a course locally

Lessons are loaded with `fetch`, so open them through a web server, not as `file://`. Serve from the **repo root**, because courses load the shared engine from `../../shared/`:

```
python3 -m http.server 8000
# open http://localhost:8000/courses/cv-interview/
```

## Layout

```
index.html                 hub page listing the courses
shared/engine/theme.css    colour tokens (light/dark), fonts, base typography
shared/engine/course.css   site shell, course map, lesson layout, shared components
shared/engine/course.js    the course engine; documented at the top of the file
courses/<course>/          index.html, assets/catalog.js, assets/<course>.css, lessons/
```


## Working on the courses

- **Rules for people and AI tools:** [`AGENTS.md`](AGENTS.md) (all courses) and `courses/<course>/AGENTS.md` (one course). `CLAUDE.md` files only import them.
- **How to build lessons:** [`shared/COMPONENTS.md`](shared/COMPONENTS.md).
- **Each course tracks its work** in `PLAN.md` (lessons and status), `TASKS.md`, `FEEDBACK.md` (write your comments here) and `LOG.md` (one entry per session).
- **New course:** copy [`shared/templates/course/`](shared/templates/course/) and follow its README.
- **Checking a change:** `tools/screens.py` screenshots every page so you can compare before and after.
