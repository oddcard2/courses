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
shared/engine/theme.css    colour tokens (light/dark), fonts, base typography
shared/engine/course.css   site shell, course map, lesson layout, shared components
shared/engine/course.js    the course engine; documented at the top of the file
courses/<course>/          index.html, assets/catalog.js, assets/<course>.css, lessons/
```

Shared rules (`AGENTS.md`), `shared/COMPONENTS.md` and the per-course tracking files are coming next.
