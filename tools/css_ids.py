#!/usr/bin/env python3
"""List ids that a course's stylesheet targets and that more than one lesson uses.

Every lesson of a course loads the same course stylesheet (for example
`courses/cv-interview/assets/cv.css`). A rule written against an element id
(`#rfTable ...`) therefore applies to every lesson that has an element with
that id, not only to the lesson it was written for.

Usage, from the repo root:
    python3 tools/css_ids.py cv-interview

It reads every `.css` file in `courses/<course>/assets/` and every file in
`courses/<course>/lessons/`, and prints each `#id` used in a CSS selector
together with the lessons whose HTML or JavaScript create an element with
that id. It exits with status 1 if any id belongs to more than one lesson,
and 0 otherwise.
"""
import collections
import pathlib
import re
import sys


def css_ids(text):
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    selectors = " ".join(re.findall(r"([^{}]+)\{", text))
    ids = set(re.findall(r"#([A-Za-z][\w-]*)", selectors))
    return {i for i in ids if not re.fullmatch(r"[0-9a-fA-F]{3,8}", i)}  # skip colours


def lesson_ids(path):
    text = path.read_text(encoding="utf-8")
    ids = set(re.findall(r'id=\\?"([A-Za-z][\w-]*)', text))
    if path.suffix == ".js":
        ids |= set(re.findall(r"""["'`]#([A-Za-z][\w-]*)""", text))
        ids |= set(re.findall(r"""getElementById\(["']([\w-]+)""", text))
    return ids


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = pathlib.Path(__file__).resolve().parent.parent / "courses" / sys.argv[1]
    if not root.is_dir():
        sys.exit(f"no course folder {root}")
    styled = set()
    for css in sorted((root / "assets").glob("*.css")):
        styled |= css_ids(css.read_text(encoding="utf-8"))
    used = collections.defaultdict(set)
    for f in sorted((root / "lessons").glob("*")):
        lesson = f.name.split(".")[0]
        for i in lesson_ids(f):
            used[i].add(lesson)
    shared = {i: sorted(used[i]) for i in sorted(styled) if len(used[i]) > 1}
    unused = [i for i in sorted(styled) if not used[i]]
    print(f"{len(styled)} ids in the stylesheet; {len(shared)} used by more than one lesson.")
    for i, lessons in shared.items():
        print(f"  #{i}: {', '.join(lessons)}")
    if unused:
        print("Not used by any lesson (old rules?): " + ", ".join("#" + i for i in unused))
    sys.exit(1 if shared else 0)


if __name__ == "__main__":
    main()
