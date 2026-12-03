#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Viewport + overflow check for college-life-manager v43.
Loads home/record/budget/stats/reserve pages at 320/360/390/1280 widths,
light + dark, asserts no horizontal overflow and takes screenshots.
Usage: python3 tools/viewport-check.py [--shots DIR]
Exit code 0 = all checks pass.
"""
import functools
import json
import os
import sys
import threading
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)[:200]))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:160]) if detail else ""))


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", default="/tmp/clm-upgrade/shots-v43")
    args = ap.parse_args()
    os.makedirs(args.shots, exist_ok=True)
    today = date.today()

    def d(offset):
        return (today + timedelta(days=offset)).isoformat()

    seed = {
        "collegeLifeBudgetSettingsV2": json.dumps(
            {"living": 2000, "study": 200, "fixed": 120, "entertainment": 80,
             "unexpected": 200, "nonmeal": 150, "dailyDining": 35,
             "emergencyReserve": 500}),
        "collegeLifeExpensesV1": json.dumps([
            {"id": "v1", "amount": 25, "category": "正餐", "subcategory": "午餐",
             "satisfaction": "", "date": d(0), "note": "",
             "createdAt": d(0) + "T10:00:00.000Z", "funding": "living"},
            {"id": "v2", "amount": 200, "category": "应急支出", "subcategory": "就医购药",
             "satisfaction": "", "date": d(-2), "note": "",
             "createdAt": d(-2) + "T10:00:00.000Z", "funding": "reserve"},
        ]),
        "collegeLifeFundLedgerV1": json.dumps({"version": 1, "entries": []}),
    }
    handler = functools.partial(SimpleHTTPRequestHandler, directory=REPO)
    httpd = ThreadingHTTPServer(("127.0.0.1", 8323), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    sys.path.insert(0, os.path.join(os.path.expanduser("~"), "workspace",
                                    "custom-skills", "last30days-cn", ".venv",
                                    "lib", "python3.12", "site-packages"))
    from playwright.sync_api import sync_playwright
    pages = [("homePage", None), ("recordPage", "recordPage"),
             ("budgetPage", "budgetPage"), ("statsPage", "statsPage"),
             ("reservePage", None)]
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.path.expanduser(
            "~/.cache/ms-playwright/chromium-1255/chrome-linux/chrome"),
            args=["--no-sandbox", "--disable-gpu"])
        for theme in ("light", "dark"):
            for vw, vh in ((320, 700), (360, 780), (390, 844), (1280, 900)):
                ctx = browser.new_context(viewport={"width": vw, "height": vh})
                s2 = dict(seed)
                if theme == "dark":
                    s2["collegeLifeThemeV1"] = "dark"
                ctx.add_init_script(
                    "(function(){var seed=%s; Object.keys(seed).forEach(function(k)"
                    "{localStorage.setItem(k,seed[k]);});})();" % json.dumps(s2))
                # stub SW like the main e2e script (viewport check is about layout, not SW)
                ctx.add_init_script(
                    "(function(){try{Object.defineProperty(Navigator.prototype,"
                    "'serviceWorker',{configurable:true,get:function(){return{register:"
                    "function(){return Promise.resolve();}};}});}catch(e){}})();")
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto("http://127.0.0.1:8323/index.html",
                          wait_until="domcontentloaded")
                try:
                    page.wait_for_selector("#splashScreen", state="detached",
                                           timeout=8000)
                except Exception:
                    pass
                page.wait_for_selector(".page.active", timeout=6000)
                page.wait_for_timeout(400)
                for name, nav in pages:
                    if nav:
                        page.click('.nav-button[data-page="%s"]' % nav)
                        page.wait_for_timeout(400)
                    elif name == "reservePage":
                        page.click('.nav-button[data-page="homePage"]')
                        page.wait_for_timeout(300)
                        page.click("#openReserveButton")
                        page.wait_for_timeout(400)
                    ov = page.evaluate(
                        "()=>({sw: document.documentElement.scrollWidth,"
                        " cw: document.documentElement.clientWidth})")
                    check("V_%s_%s_%d_no_overflow" % (theme, name, vw),
                          ov["sw"] <= ov["cw"], "scrollWidth=%s clientWidth=%s"
                          % (ov["sw"], ov["cw"]))
                check("V_%s_%d_no_page_errors" % (theme, vw), len(errors) == 0,
                      "; ".join(errors))
                page.screenshot(path=os.path.join(
                    args.shots, "home-%s-%d.png" % (theme, vw)))
                ctx.close()
        browser.close()
    httpd.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print("\n%d/%d passed, %d failed" % (len(RESULTS) - len(failed),
                                         len(RESULTS), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
