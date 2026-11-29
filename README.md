# Courses

Interactive courses that run as static web pages (HTML, CSS, JavaScript, no backend).

## Courses

| Course | Folder | Lessons |
|---|---|---|
| CV Interview Prep | [`courses/cv-interview/`](courses/cv-interview/) | 61 published |

## Viewing a course locally

Lessons are loaded with `fetch`, so open them through a web server, not as `file://`:

```
cd courses/cv-interview
python3 -m http.server 8000
# open http://localhost:8000
```

Shared rules (`AGENTS.md`), the shared engine (`shared/`) and the per-course tracking files are coming next.
