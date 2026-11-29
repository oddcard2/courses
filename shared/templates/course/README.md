# Starting a new course

1. Copy this folder to `courses/<course>/` (short lowercase name with hyphens, e.g. `databases`).
2. Replace `COURSE TITLE` in every file, and `UNIQUE-KEY` in `assets/catalog.js` and `AGENTS.md.template` with a short key no other course uses.
3. Rename `AGENTS.md.template` to `AGENTS.md` and `CLAUDE.md.template` to `CLAUDE.md` (they carry `.template` here so AI tools do not load them as rules while working in `shared/`). Rename `assets/COURSE.css` to `assets/<course>.css` and fix its link in `index.html`. Delete this README.
4. Fill in `AGENTS.md` (goal, audience, lesson structure) and the module list in `assets/catalog.js` and `PLAN.md`.
5. Add the course to the root `index.html` and `README.md`.
6. Preview from the repo root: `python3 -m http.server 8000`, open `http://localhost:8000/courses/<course>/`.
