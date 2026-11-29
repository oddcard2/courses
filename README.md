# Courses

Interactive courses that run as static web pages (HTML, CSS, JavaScript, no backend).

## Courses

| Course | Folder | Lessons |
|---|---|---|
| CV Interview Prep | [`courses/cv-interview/`](courses/cv-interview/) | 61 published |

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
