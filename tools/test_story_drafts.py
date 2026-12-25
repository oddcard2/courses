#!/usr/bin/env python3
"""Check that Databases lesson VII.4's saved drafts survive the actions that could destroy them.

The story builder and the follow-up drill save to localStorage as the reader works. This test checks that:
  1. "Show the example" opens a read-only preview and leaves the reader's draft unchanged, also after a reload;
  2. "Clear this story" asks first, and choosing "Keep my draft" leaves the draft intact after a reload;
  3. confirming "Clear it" does clear it, and clearing an empty draft asks nothing;
  4. "Clear the tally" in the drill asks first, and "Keep the tally" leaves it intact after a reload.

    # from the repo root, with a local server running:  python3 -m http.server 8765
    python3 tools/test_story_drafts.py              # options: --port 8765, --width 390

Needs Python with Playwright and a Chromium/Chrome browser (pip install playwright; playwright install chromium).
Exits with status 1 and lists the failed checks if any fail. External files are blocked, as in screens.py.
"""
import argparse, shutil, sys

DRAFT = "My own situation: our billing table, 40 million rows."


def run(port, width):
    from playwright.sync_api import sync_playwright
    url = f"http://localhost:{port}/courses/databases/index.html#m07-l04"
    fails, errors = [], []

    def check(ok, what):
        print(("ok   " if ok else "FAIL ") + what)
        if not ok:
            fails.append(what)

    with sync_playwright() as p:
        exe = shutil.which("google-chrome") or shutil.which("chromium") or None
        browser = p.chromium.launch(executable_path=exe) if exe else p.chromium.launch()
        ctx = browser.new_context(viewport={"width": width, "height": 900})
        ctx.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
        pg = ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("dialog", lambda d: (errors.append("unexpected dialog: " + d.message), d.dismiss()))

        def load():
            pg.wait_for_selector("#sbForm textarea", timeout=15000)

        def situation():
            return pg.input_value('#sbForm textarea[data-k="S"]')

        def reload():
            pg.reload(); load()

        pg.goto(url); load()
        pg.evaluate("Object.keys(localStorage).filter(k => k.includes('m07-l04')).forEach(k => localStorage.removeItem(k))")
        reload()

        # 1. the example is a preview
        pg.fill('#sbForm textarea[data-k="S"]', DRAFT)
        pg.click("#sbEx")
        check(pg.is_visible("#sbPreview") and pg.query_selector("#sbPreview .st-prev-part") is not None, "Show the example opens a read-only preview")
        check(situation() == DRAFT, "the draft is unchanged while the example is shown")
        check("8 of 8" in pg.inner_text("#sbPreview .st-checks .st-sum"), "the example passes its own checks")
        reload()
        check(situation() == DRAFT, "the draft is unchanged after a reload")

        # 2. clear asks, and keeping leaves the draft
        pg.click("#sbClear")
        check(pg.is_visible('#sbConfirm [data-act="keep"]'), "Clear this story asks first")
        check(situation() == DRAFT, "nothing is cleared before an answer")
        pg.click('#sbConfirm [data-act="keep"]')
        check(not pg.is_visible("#sbConfirm"), "Keep my draft closes the question")
        reload()
        check(situation() == DRAFT, "after Keep my draft, the draft survives a reload")

        # 3. confirming clears; an empty draft asks nothing
        pg.click("#sbClear"); pg.click('#sbConfirm [data-act="clear"]')
        reload()
        check(situation() == "", "Clear it clears the draft, also after a reload")
        pg.click("#sbClear")
        check(not pg.is_visible("#sbConfirm"), "clearing an empty draft asks nothing")

        # 4. the drill's tally
        pg.click("#fdDraw"); pg.click("#fdReveal"); pg.click('#fdCard [data-g="ok"]')
        pg.click("#fdReset")
        check(pg.is_visible('#fdConfirm [data-act="keep"]'), "Clear the tally asks first")
        pg.click('#fdConfirm [data-act="keep"]')
        reload()
        check(pg.inner_text("#fdTally .kpi .v").strip() == "1", "after Keep the tally, one graded answer survives a reload")

        check(not errors, "no script errors or browser dialogs" + (": " + "; ".join(errors) if errors else ""))
        browser.close()
    return fails


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--width", type=int, default=1280)
    a = ap.parse_args()
    failed = run(a.port, a.width)
    print(f"\n{len(failed)} failed" if failed else "\nall passed")
    sys.exit(1 if failed else 0)
