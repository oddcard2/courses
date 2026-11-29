#!/usr/bin/env python3
"""Screenshot a course's map and every published lesson, and compare two sets of screenshots.

Use it around any change to shared/ (and for big course changes) to prove nothing else moved.

    # from the repo root, with a local server running:  python3 -m http.server 8765
    python3 tools/screens.py shoot cv-interview /tmp/before          # before the change
    # ...make the change...
    python3 tools/screens.py shoot cv-interview /tmp/after
    python3 tools/screens.py compare /tmp/before /tmp/after

Options for shoot: --width 1280 (default; use 390 for phone), --dark, --port 8765.
Needs Python with Playwright and a Chromium/Chrome browser (pip install playwright; playwright install chromium).
External files (fonts, MathJax) are blocked on purpose so screenshots do not depend on the network.
Lessons with live animations can differ slightly between runs: look at the reported area before worrying.
"""
import argparse, asyncio, os, shutil, sys


async def shoot(course, out, width, dark, port):
    from playwright.async_api import async_playwright
    os.makedirs(out, exist_ok=True)
    base = f"http://localhost:{port}/courses/{course}/index.html"
    async with async_playwright() as p:
        exe = shutil.which("google-chrome") or shutil.which("chromium") or None
        browser = await p.chromium.launch(executable_path=exe) if exe else await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": width, "height": 900},
                                        color_scheme="dark" if dark else "light")
        await ctx.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
        page = await ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        await page.goto(base + "#home")
        await page.wait_for_timeout(800)
        ids = await page.evaluate("Object.keys(COURSE.ready)")
        await page.screenshot(path=f"{out}/home.png", full_page=True)
        for lesson in ids:
            await page.goto(base + "#" + lesson)
            await page.wait_for_timeout(700)
            await page.screenshot(path=f"{out}/{lesson}.png", full_page=True)
        await browser.close()
    print(f"{len(ids)} lessons + course map saved to {out}")
    if errors:
        print("JavaScript errors:", *errors[:10], sep="\n  ")
        sys.exit(1)


def compare(a, b):
    from PIL import Image, ImageChops
    names = sorted(set(os.listdir(a)) | set(os.listdir(b)))
    bad = 0
    for n in names:
        if not (os.path.exists(f"{a}/{n}") and os.path.exists(f"{b}/{n}")):
            print(f"{n}: only in one set"); bad += 1; continue
        x = Image.open(f"{a}/{n}").convert("RGB"); y = Image.open(f"{b}/{n}").convert("RGB")
        if x.size != y.size:
            print(f"{n}: size {x.size} -> {y.size}"); bad += 1; continue
        box = ImageChops.difference(x, y).getbbox()
        if box:
            print(f"{n}: pixels differ in area {box}"); bad += 1
    print(f"{len(names)} compared, {bad} differ")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("shoot"); s.add_argument("course"); s.add_argument("out")
    s.add_argument("--width", type=int, default=1280); s.add_argument("--dark", action="store_true")
    s.add_argument("--port", type=int, default=8765)
    c = sub.add_parser("compare"); c.add_argument("a"); c.add_argument("b")
    args = ap.parse_args()
    if args.cmd == "shoot":
        asyncio.run(shoot(args.course, args.out, args.width, args.dark, args.port))
    else:
        compare(args.a, args.b)
