"""Browser check for converted lessons (T-007, T-008): each new lesson against its old one.
From the repo root, with `python3 -m http.server 8765` running:
    python3 courses/kubernetes/tools/check_converted.py /tmp/k8s-shots
At 390 and 1280 px, light and dark, for every pair in PAIRS: page errors, sideways scroll, every widget started,
quiz and card counts, lab step count. Lab commands are checked twice, with no lab values and with all six filled
in (T-008): the text shown, and what each Copy button puts on the clipboard in the new lesson and in the old one
(legacy.html), must all equal the old JSON with the values substituted. "where" and "look" texts must have no
placeholder left once values are set.
Full-page screenshots of new and old lessons go to the output folder for a side-by-side look.
Needs Python Playwright and Chrome or Chromium."""
import asyncio, json, re, shutil, sys
from playwright.async_api import async_playwright

BASE = "http://localhost:8765/courses/kubernetes/"
PAIRS = [("m0-l1", "m00-l01"), ("m0-l2", "m00-l02"), ("m0-l3", "m00-l03"), ("m1-l1", "m01-l01"), ("m1-l2", "m01-l02"),
         ("m2-l1", "m02-l01"), ("m2-l2", "m02-l02"), ("m2-l3", "m02-l03"), ("m2-l4", "m02-l04"), ("m2-l5", "m02-l05")]
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/k8s-shots"
VALUES = {"DOMAIN": "mylab.dev", "MY_IP": "203.0.113.7", "K1_PUB": "198.51.100.11", "K1_PRIV": "10.10.0.2",
          "K2_PUB": "198.51.100.12", "K2_PRIV": "10.10.0.3"}
# Copy buttons write to the clipboard; record what they write instead.
CAPTURE = """Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: t => {
  (window.__copied = window.__copied || []).push(t); return Promise.resolve(); }}});"""
TOK = re.compile(r"\{\{([A-Z0-9_]+)\}\}")

def fill(t, vals):
    def rep(m):
        k = m.group(1)
        v = ("api.k8s." + vals["DOMAIN"] if vals.get("DOMAIN") else None) if k == "API" else vals.get(k)
        return v or f"<{k}>"
    return TOK.sub(rep, t)

def old_steps(old):
    src = open(f"courses/kubernetes/lessons/{old}.html", encoding="utf-8").read()
    labcfg = [c for c in re.findall(r'class="cfg">(.*?)</script>', src, re.S) if '"steps"' in c and '"c"' in c][-1]
    return json.loads(labcfg)["steps"]

async def copies(page, sel):
    await page.evaluate("window.__copied = []")
    for b in await page.query_selector_all(sel):
        await b.scroll_into_view_if_needed(); await b.click()
    await page.wait_for_timeout(100)
    return await page.evaluate("window.__copied")

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        exe = shutil.which("google-chrome") or shutil.which("chromium")
        b = await (p.chromium.launch(executable_path=exe) if exe else p.chromium.launch())
        report, bad = {}, []
        for width in (390, 1280):
            for dark in (False, True):
                for filled in (False, True):
                    ctx = await b.new_context(viewport={"width": width, "height": 900}, color_scheme="dark" if dark else "light")
                    await ctx.route("**/*", lambda r: r.continue_() if "localhost" in r.request.url else r.abort())
                    await ctx.add_init_script(CAPTURE)
                    if filled:
                        v = json.dumps(json.dumps(VALUES))
                        await ctx.add_init_script(f"localStorage.setItem('k8s-env:values', {v}); localStorage.setItem('k8s-course-env', {v});")
                    page = await ctx.new_page()
                    errs = []
                    page.on("pageerror", lambda e: errs.append("pageerror " + str(e)))
                    page.on("console", lambda m: errs.append("console " + m.text) if m.type == "error" and "ERR_FAILED" not in m.text else None)
                    tag = f"{width}{'-dark' if dark else ''}{'-filled' if filled else ''}"
                    vals = VALUES if filled else {}
                    for old, new in PAIRS:
                        want = [fill(s["c"], vals) for s in old_steps(old)]
                        errs.clear()
                        await page.goto(BASE + "index.html#" + new); await page.wait_for_timeout(900)
                        info = await page.evaluate("""() => ({
                          sections: [...document.querySelectorAll('#lesson section.sec')].map(s => s.id),
                          benches: document.querySelectorAll('#lesson .bench').length,
                          notes: document.querySelectorAll('#lesson .bench > .note').length,
                          widgets: document.querySelectorAll('#lesson [data-widget]').length,
                          started: document.querySelectorAll('#lesson [data-widget].k8w').length,
                          qcards: document.querySelectorAll('#qlist > *').length,
                          cards: document.querySelectorAll('#cards > *').length,
                          labsteps: document.querySelectorAll('#lesson .lab-step').length,
                          shown: [...document.querySelectorAll('#lesson pre.lab-cmd')].map(e => (e.querySelector('code') || e).textContent.replace(/\\n$/, '')),
                          leftover: [...document.querySelectorAll('#lesson .lab-where, #lesson .lab-look, #lesson pre.lab-cmd')].filter(e => /\\{\\{[A-Z0-9_]+\\}\\}/.test(e.textContent) || e.querySelector('mark.lab-ph')).length,
                          overflow: document.scrollingElement.scrollWidth - innerWidth
                        })""")
                        if not filled:
                            await page.screenshot(path=f"{OUT}/{new}-{tag}.png", full_page=True)
                        newcopy = await copies(page, "#lesson .lab-copy")
                        info["errors"] = list(errs)
                        errs.clear()
                        await page.goto(BASE + "legacy.html#" + old); await page.wait_for_timeout(900)
                        if not filled:
                            await page.screenshot(path=f"{OUT}/{old}-old-{tag}.png", full_page=True)
                        info["old_labsteps"] = await page.evaluate("document.querySelectorAll('.lab-step').length")
                        oldcopy = await copies(page, ".lab-step .copy")
                        info["shown_ok"] = info.pop("shown") == want
                        info["copy_new_ok"] = newcopy == want
                        info["copy_old_ok"] = oldcopy == want
                        if not filled: info.pop("leftover")
                        ok = (not info["errors"] and info["overflow"] <= 0 and info["started"] == info["widgets"]
                              and info["labsteps"] == info["old_labsteps"] == len(want) and info["shown_ok"]
                              and info["copy_new_ok"] and info["copy_old_ok"] and info.get("leftover", 0) == 0
                              and info["notes"] == info["benches"] and info["qcards"] > 0 and info["cards"] > 0)
                        if not ok: bad.append(f"{new} {tag}")
                        report[f"{new} {tag}"] = info
                    await ctx.close()
        await b.close()
        for k, v in report.items():
            print(k, json.dumps(v, ensure_ascii=False))
        print("FAILED:" if bad else "ALL OK", bad if bad else "")

asyncio.run(main())
