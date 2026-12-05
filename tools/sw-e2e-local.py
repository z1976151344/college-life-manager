#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Real Service Worker upgrade E2E for college-life-manager v55.

Two stages on the SAME origin (127.0.0.1:8322), so Cache Storage is shared:
  stage 1: serve main@49906d4 split files (index/styles/app, SW v54);
           install v54, plant a foreign cache (other-app-v1) and a fake old
           prefixed cache (college-life-manager-v99).
  stage 2: overwrite the served files with the working-tree files
           (collapses + dark/glass V9, SW v55), navigate again, and assert:
           - v54 + v99 caches are gone, v55 exists (W2)
           - foreign cache other-app-v1 is untouched (W3)
           - new collapse toggles present, localStorage preserved (W2)
           - offline navigation still serves the cached new home (W4)

Usage: python3 tools/sw-e2e-local.py
Exit code 0 = all checks pass. Does NOT stub navigator.serviceWorker.
"""
import functools
import json
import os
import shutil
import subprocess
import sys
import threading
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVE = "/tmp/clm-sw-test/serve"
RESULTS = []


def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:200]) if detail else ""))


def safe_eval(page, expr, default=None, tries=5):
    """Evaluate with retries: SW activate client.navigate() reloads the
    page and destroys the execution context mid-poll."""
    for i in range(tries):
        try:
            return page.evaluate(expr)
        except Exception:
            if i == tries - 1:
                return default
            page.wait_for_timeout(500)
    return default


def git_show(rev_path):
    return subprocess.check_output(
        ["git", "show", rev_path], cwd=REPO).decode("utf-8")


FILES = ("index.html", "styles.css", "app.js", "service-worker.js")

def write_stage(stage):
    os.makedirs(SERVE, exist_ok=True)
    for name in FILES:
        if stage == 1:
            content = git_show("main:" + name)
        else:
            with open(os.path.join(REPO, name), encoding="utf-8") as f:
                content = f.read()
        with open(os.path.join(SERVE, name), "w", encoding="utf-8") as f:
            f.write(content)


def main():
    today = date.today()

    def d(offset):
        return (today + timedelta(days=offset)).isoformat()

    seed = {
        "collegeLifeBudgetSettingsV2": json.dumps(
            {"living": 2000, "study": 200, "fixed": 120, "entertainment": 80,
             "unexpected": 200, "nonmeal": 150, "dailyDining": 35,
             "emergencyReserve": 500}),
        "collegeLifeExpensesV1": json.dumps([
            {"id": "s1", "amount": 25, "category": "正餐", "subcategory": "午餐",
             "satisfaction": "", "date": d(0), "note": "",
             "createdAt": d(0) + "T10:00:00.000Z", "funding": "living"},
            {"id": "s2", "amount": 40, "category": "非正餐", "subcategory": "奶茶饮料",
             "satisfaction": "", "date": d(-1), "note": "",
             "createdAt": d(-1) + "T10:00:00.000Z", "funding": "living"},
            {"id": "s3", "amount": 200, "category": "应急支出", "subcategory": "就医购药",
             "satisfaction": "", "date": d(-2), "note": "",
             "createdAt": d(-2) + "T10:00:00.000Z", "funding": "reserve"},
        ]),
        "collegeLifeFundLedgerV1": json.dumps({"version": 1, "entries": [
            {"id": "l1", "amount": 500, "type": "存入", "source": "external",
             "destination": "reserve", "expenseId": "", "reverses": "",
             "clientToken": "", "date": d(-2), "note": "家长转入",
             "createdAt": d(-2) + "T09:00:00.000Z", "reserveAfter": 0,
             "savingsAfter": 0},
        ]}),
    }

    if os.path.exists(SERVE):
        shutil.rmtree(SERVE)
    os.makedirs(SERVE)
    for name in ("manifest.json",):
        shutil.copy(os.path.join(REPO, name), os.path.join(SERVE, name))
    shutil.copytree(os.path.join(REPO, "icons"), os.path.join(SERVE, "icons"))
    write_stage(1)

    handler = functools.partial(SimpleHTTPRequestHandler, directory=SERVE)
    httpd = ThreadingHTTPServer(("127.0.0.1", 8322), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    sys.path.insert(0, os.path.join(os.path.expanduser("~"), "workspace",
                                    "custom-skills", "last30days-cn", ".venv",
                                    "lib", "python3.12", "site-packages"))
    from playwright.sync_api import sync_playwright

    url = "http://127.0.0.1:8322/index.html"
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.path.expanduser(
            "~/.cache/ms-playwright/chromium-1255/chrome-linux/chrome"),
            args=["--no-sandbox", "--disable-gpu"])
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        ctx.add_init_script(
            "(function(){var seed=%s; Object.keys(seed).forEach(function(k)"
            "{localStorage.setItem(k,seed[k]);});})();" % json.dumps(seed))
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        # ---- stage 1: install v54
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_timeout(1000)
        v54_ok = False
        keys = []
        for _ in range(20):
            keys = safe_eval(page, "()=>caches.keys()", []) or []
            if "college-life-manager-v54" in keys:
                v54_ok = True
                break
            page.wait_for_timeout(1000)
        check("W1_sw_v54_installs", v54_ok, "keys=%s" % keys)
        check("W1_old_home_no_history_toggle",
              page.evaluate("()=>!document.querySelector('#budgetHistoryToggle')"),
              "v54 home should not have the new collapse toggle")
        # plant foreign + fake old prefixed caches
        safe_eval(page, """async ()=>{
            var c1 = await caches.open('other-app-v1');
            await c1.put('/other-app-v1/dummy', new Response('foreign-data'));
            var c2 = await caches.open('college-life-manager-v99');
            await c2.put('/v99/dummy', new Response('old-prefixed'));
        }""")
        page.wait_for_timeout(500)
        keys1 = safe_eval(page, "()=>caches.keys()", []) or []
        check("W1_foreign_cache_planted",
              "other-app-v1" in keys1 and "college-life-manager-v99" in keys1,
              "keys=%s" % keys1)

        # ---- stage 2: swap in v55 files, navigate again
        write_stage(2)
        page.goto(url, wait_until="domcontentloaded")
        upgraded = False
        keys2 = []
        for _ in range(30):
            keys2 = safe_eval(page, "()=>caches.keys()", []) or []
            if ("college-life-manager-v55" in keys2
                    and "college-life-manager-v54" not in keys2):
                upgraded = True
                break
            page.wait_for_timeout(1000)
        check("W2_sw_v55_upgrades_and_cleans_own_old", upgraded,
              "keys=%s" % keys2)
        check("W2_no_v54_or_v99_left",
              "college-life-manager-v54" not in keys2
              and "college-life-manager-v99" not in keys2, "keys=%s" % keys2)
        foreign = safe_eval(page,
            "async ()=>{var c=await caches.open('other-app-v1');"
            " var r=await c.match('/other-app-v1/dummy');"
            " return r ? await r.text() : null;}")
        check("W3_foreign_cache_kept", foreign == "foreign-data",
              "foreign=%r" % foreign)
        page.wait_for_timeout(800)
        check("W2_new_collapse_toggles_present",
              page.evaluate("()=>!!document.querySelector('#budgetHistoryToggle')"
                            " && !!document.querySelector('#forecastSectionToggle')"))
        check("W2_reserve_feature_removed",
              page.evaluate("()=>!document.querySelector('#openReserveButton')"
                            " && !document.querySelector('#reservePage')"
                            " && !document.querySelector('#emergencyReserveInput')"),
              "reserve page and its entry must be gone")
        check("W2_legacy_ledger_backed_up",
              page.evaluate("()=>{try{return !!localStorage.getItem("
                            "'collegeLifeFundLedgerV1BackupBeforeReserveRemoval')"
                            " && localStorage.getItem('collegeLifeFundLedgerV1')===null;}"
                            "catch(e){return false;}}"))
        n_exp = page.evaluate(
            "()=>{try{return JSON.parse(localStorage.getItem("
            "'collegeLifeExpensesV1')||'[]').length;}catch(e){return -1;}}")
        check("W2_localstorage_preserved", n_exp == 3, "expenses=%s" % n_exp)
        check("W2_no_page_errors", len(errors) == 0, "; ".join(errors))

        # ---- W4: offline serves cached new home
        ctx.set_offline(True)
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_timeout(800)
        check("W4_offline_serves_cached_home",
              page.evaluate("()=>!!document.querySelector('#todayAmount')"
                            " && document.body.innerText.indexOf('生活费管家')!==-1"))
        check("W4_offline_new_home_has_toggle",
              page.evaluate("()=>!!document.querySelector('#budgetHistoryToggle')"))
        ctx.set_offline(False)
        browser.close()
    httpd.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print("\n%d/%d passed, %d failed" % (len(RESULTS) - len(failed),
                                         len(RESULTS), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
