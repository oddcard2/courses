#!/usr/bin/env python3
"""Check all published AB lessons for horizontal overflow and drawer behavior.

From the repo root, run python3 -m http.server 8765 in another terminal.
Then run python3 tools/check_ab_overflow.py (requires Python Playwright/Chromium).
External assets are requested normally; use an environment with network access for MathJax and fonts.
Without MathJax, raw TeX source is wider than rendered math and the check reports false overflows,
so each page stops with "MathJax did not load" instead of a result.
"""
import argparse
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    lessons = sorted((ROOT / "courses/ab-testing/lessons").glob("*.html"))
    assert lessons, "No lessons found"
    failures = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("chromium") or shutil.which("google-chrome"))
        for width in (390, 1280):
            for theme in ("light", "dark"):
                context = browser.new_context(viewport={"width": width, "height": 900},
                                              device_scale_factor=2, color_scheme=theme)
                page = context.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                for lesson in lessons:
                    errors.clear()
                    label = f"{lesson.name} {width}px {theme}"
                    try:
                        response = page.goto(f"http://localhost:{args.port}/courses/ab-testing/lessons/{lesson.name}")
                        assert response and response.ok, "HTTP error"
                        try:
                            page.wait_for_function("window.MathJax && MathJax.startup && MathJax.startup.promise",
                                                   timeout=15000)
                        except Exception:
                            raise AssertionError("MathJax did not load (no network?); overflow results would be wrong")
                        page.evaluate("MathJax.startup.promise")
                        page.evaluate("document.fonts.ready")
                        page.wait_for_timeout(350)
                        def no_overflow():
                            sizes = page.evaluate("({width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})")
                            assert sizes["scroll"] <= sizes["width"], str(sizes)
                        drawer = page.locator("#drawer")
                        opener = page.locator("#notation-open")
                        closer = page.locator("#notation-close")
                        no_overflow()
                        assert drawer.evaluate("(e) => e.inert")
                        opener.click()
                        no_overflow()
                        page.wait_for_timeout(350)
                        no_overflow()
                        assert drawer.get_attribute("aria-hidden") == "false"
                        assert closer.evaluate("(e) => document.activeElement === e")
                        closer.click()
                        no_overflow()
                        page.wait_for_timeout(350)
                        no_overflow()
                        assert drawer.evaluate("(e) => e.inert")
                        assert opener.evaluate("(e) => document.activeElement === e")
                        opener.click()
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(350)
                        no_overflow()
                        assert drawer.get_attribute("aria-hidden") == "true"
                        assert opener.evaluate("(e) => document.activeElement === e")
                        if lesson.name == "2-1.html":
                            card = page.locator(".flip").first
                            card.click()
                            page.wait_for_timeout(600)
                            no_overflow()
                            assert "is-flipped" in card.get_attribute("class")
                            assert page.locator(".face").evaluate_all(
                                "(es) => es.every(e => e.offsetWidth <= e.closest('.flip').clientWidth + 1)"
                            ), "Flashcard face overflows its card"
                            card.click()
                        assert not errors, "; ".join(errors)
                        print("PASS", label)
                    except Exception as exc:
                        failures.append(f"{label}: {exc}")
                        print("FAIL", failures[-1])
                context.close()
        browser.close()
    if failures:
        raise SystemExit("\n".join(failures))


if __name__ == "__main__":
    main()
