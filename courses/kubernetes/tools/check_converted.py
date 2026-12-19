"""Browser check for converted lessons (T-007, T-008): each new lesson against its old one.
From the repo root, with `python3 -m http.server 8765` running:
    python3 courses/kubernetes/tools/check_converted.py /tmp/k8s-shots
At 390 and 1280 px, light and dark, for every pair in PAIRS: page errors, sideways scroll, every widget started,
quiz and card counts, lab step count, and lab commands byte-identical to the old JSON (no lab values set).
Full-page screenshots of new and old lessons go to the output folder for a side-by-side look.
Needs Python Playwright and Chrome or Chromium."""
import asyncio, json, re, shutil, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:8765/courses/kubernetes/"
PAIRS = [("m0-l1", "m00-l01"), ("m0-l2", "m00-l02"), ("m0-l3", "m00-l03"), ("m1-l1", "m01-l01"), ("m1-l2", "m01-l02")]
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/k8s-shots"

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        exe = shutil.which("google-chrome") or shutil.which("chromium")
        b = await (p.chromium.launch(executable_path=exe) if exe else p.chromium.launch())
        report = {}
        for width in (390, 1280):
            for dark in (False, True):
                ctx = await b.new_context(viewport={"width": width, "height": 900}, color_scheme="dark" if dark else "light")
                await ctx.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
                page = await ctx.new_page()
                errs = []
                page.on("pageerror", lambda e: errs.append("pageerror " + str(e)))
                page.on("console", lambda m: errs.append("console " + m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
                tag = f"{width}{'-dark' if dark else ''}"
                for old, new in PAIRS:
                    errs.clear()
                    await page.goto(BASE + "index.html#" + new); await page.wait_for_timeout(900)
                    info = await page.evaluate("""() => ({
                      url: location.hash,
                      sections: [...document.querySelectorAll('#lesson section.sec')].map(s => s.id),
                      benches: document.querySelectorAll('#lesson .bench').length,
                      widgets: document.querySelectorAll('#lesson [data-widget]').length,
                      started: document.querySelectorAll('#lesson [data-widget].k8w').length,
                      qcards: document.querySelectorAll('#qlist > *').length,
                      cards: document.querySelectorAll('#cards > *').length,
                      labsteps: document.querySelectorAll('#lesson .lab-step').length,
                      cmds: [...document.querySelectorAll('#lesson pre.lab-cmd code, #lesson pre.lab-cmd')].filter(e => e.tagName === 'CODE' || !e.querySelector('code')).map(e => e.textContent.replace(/\\n$/, '')),
                      overflow: document.scrollingElement.scrollWidth - innerWidth,
                      complete: !!document.querySelector('#lesson button[class*=complete], #lesson .complete, #lesson [data-complete]')
                    })""")
                    info["errors"] = list(errs)
                    await page.screenshot(path=f"{OUT}/{new}-{tag}.png", full_page=True)
                    errs.clear()
                    await page.goto(BASE + "legacy.html#" + old); await page.wait_for_timeout(900)
                    oldinfo = await page.evaluate("""() => ({
                      cmds: [...document.querySelectorAll('.lab-step pre, .lab-step code.cmd, .lab-step .cmd')].map(e => e.textContent),
                      labsteps: document.querySelectorAll('.lab-step').length})""")
                    await page.screenshot(path=f"{OUT}/{old}-old-{tag}.png", full_page=True)
                    info["old_labsteps"] = oldinfo["labsteps"]
                    report[f"{new} {tag}"] = info
                await ctx.close()
        await b.close()
        # old lab commands come from the JSON cfg
        for old, new in PAIRS:
            src = open(f"courses/kubernetes/lessons/{old}.html", encoding="utf-8").read()
            labcfg = [c for c in re.findall(r'class="cfg">(.*?)</script>', src, re.S) if '"steps"' in c and '"c"' in c][-1]
            want = [s["c"] for s in json.loads(labcfg)["steps"]]
            for k, v in report.items():
                if k.startswith(new):
                    v["cmds_identical"] = v.pop("cmds") == want
        for k, v in report.items():
            print(k, json.dumps(v, ensure_ascii=False))

asyncio.run(main())
