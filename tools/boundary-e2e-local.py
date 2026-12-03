#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Boundary E2E for college-life-manager v43 (Playwright + Chromium 159).

Scenarios (each runs the real UI, no internal functions):
  empty        - no expenses at all: record fold empty state, last20 all-zero,
                 forecast shows no NaN/Infinity
  gaps         - only 3 recorded days inside the 20-day window: 20-row table
                 still has 20 rows, zero days shown as 0 / ¥0.00 / 无
  reserve-only - current month has only one reserve-paid expense: forecast
                 ordinary side is ¥0.00, risk stays 正常, no double counting
  custom-future-  custom period ending 10 days in the future is truncated
  cross-month  - last30 preset spans November + December, 30 rows
Usage: python3 tools/boundary-e2e-local.py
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
    RESULTS.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:200]) if detail else ""))


def main():
    today = date.today()

    def d(offset):
        return (today + timedelta(days=offset)).isoformat()

    def exp(eid, offset, amount, category, subcategory="", funding="living"):
        return {"id": eid, "amount": amount, "category": category,
                "subcategory": subcategory, "satisfaction": "", "date": d(offset),
                "note": "", "createdAt": d(offset) + "T10:00:00.000Z",
                "funding": funding}

    settings = {"living": 2000, "study": 200, "fixed": 120, "entertainment": 80,
                "unexpected": 200, "nonmeal": 150, "dailyDining": 35,
                "emergencyReserve": 500}
    scenarios = {
        "empty": {"collegeLifeBudgetSettingsV2": json.dumps(settings),
                  "collegeLifeExpensesV1": json.dumps([]),
                  "collegeLifeFundLedgerV1": json.dumps({"version": 1, "entries": []})},
        "gaps": {"collegeLifeBudgetSettingsV2": json.dumps(settings),
                 "collegeLifeExpensesV1": json.dumps([
                     exp("g-19", -19, 25, "正餐", "午餐"),
                     exp("g-10", -10, 50, "固定支出", "话费"),
                     exp("g0", 0, 15, "正餐", "早餐")]),
                 "collegeLifeFundLedgerV1": json.dumps({"version": 1, "entries": []})},
        "reserve-only": {"collegeLifeBudgetSettingsV2": json.dumps(settings),
                         "collegeLifeExpensesV1": json.dumps([
                             exp("r0", 0, 200, "应急支出", "就医购药", funding="reserve")]),
                         "collegeLifeFundLedgerV1": json.dumps({"version": 1, "entries": [
                             {"id": "l1", "amount": 500, "type": "存入", "source": "external",
                              "destination": "reserve", "expenseId": "", "reverses": "",
                              "clientToken": "", "date": d(-2), "note": "家长转入",
                              "createdAt": d(-2) + "T09:00:00.000Z", "reserveAfter": 0,
                              "savingsAfter": 0},
                             {"id": "l2", "amount": 200, "type": "用于应急消费", "source": "reserve",
                              "destination": "expense", "expenseId": "r0", "reverses": "",
                              "clientToken": "", "date": d(0), "note": "",
                              "createdAt": d(0) + "T09:00:00.000Z", "reserveAfter": 0,
                              "savingsAfter": 0}]})},
    }
    handler = functools.partial(SimpleHTTPRequestHandler, directory=REPO)
    httpd = ThreadingHTTPServer(("127.0.0.1", 8325), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    sys.path.insert(0, os.path.join(os.path.expanduser("~"), "workspace",
                                    "custom-skills", "last30days-cn", ".venv",
                                    "lib", "python3.12", "site-packages"))
    from playwright.sync_api import sync_playwright

    def run(page, name, seed, ctx):
        txt = lambda sel: page.evaluate(
            "(s)=>{var el=document.querySelector(s); return el?el.textContent:'';}", sel)
        page.goto("http://127.0.0.1:8325/index.html", wait_until="domcontentloaded")
        try:
            page.wait_for_selector("#splashScreen", state="detached", timeout=8000)
        except Exception:
            pass
        page.wait_for_selector(".page.active", timeout=6000)
        page.wait_for_timeout(400)
        return txt

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.path.expanduser(
            "~/.cache/ms-playwright/chromium-1255/chrome-linux/chrome"),
            args=["--no-sandbox", "--disable-gpu"])
        for name, seed in scenarios.items():
            ctx = browser.new_context(viewport={"width": 390, "height": 844})
            ctx.add_init_script(
                "(function(){var seed=%s; Object.keys(seed).forEach(function(k)"
                "{localStorage.setItem(k,seed[k]);});})();" % json.dumps(seed))
            ctx.add_init_script(
                "(function(){try{Object.defineProperty(Navigator.prototype,"
                "'serviceWorker',{configurable:true,get:function(){return{register:"
                "function(){return Promise.resolve();}};}});}catch(e){}})();")
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            txt = run(page, name, seed, ctx)
            check("B_%s_no_page_errors" % name, len(errors) == 0, "; ".join(errors))
            # record page fold
            page.click('.nav-button[data-page="recordPage"]')
            page.wait_for_timeout(300)
            if name == "empty":
                check("B_empty_fold_summary",
                      "共 0 笔 · 合计 ¥0.00 · 有记录 0 天" in txt("#recentRecordsCollapsedSummary"),
                      txt("#recentRecordsCollapsedSummary"))
            if name == "gaps":
                check("B_gaps_fold_summary",
                      "共 3 笔 · 合计 ¥90.00 · 有记录 3 天" in txt("#recentRecordsCollapsedSummary"),
                      txt("#recentRecordsCollapsedSummary"))
            page.click("#recentRecordsSectionToggle")
            page.wait_for_timeout(300)
            if name == "empty":
                check("B_empty_list_empty_state",
                      "最近20天暂无消费记录" in txt("#expenseList"), txt("#expenseList"))
            # stats page: last20 table + forecast
            page.click('.nav-button[data-page="statsPage"]')
            page.wait_for_timeout(400)
            page.click("#last20SectionToggle")
            page.wait_for_timeout(300)
            lrows = page.evaluate(
                "()=>document.querySelectorAll('#last20Table tbody tr').length")
            check("B_%s_last20_20rows" % name, lrows == 20, "rows=%s" % lrows)
            ftext = txt("#forecastBody")
            check("B_%s_forecast_no_nan" % name,
                  "NaN" not in ftext and "Infinity" not in ftext, ftext[:120])
            if name == "reserve-only":
                check("B_reserve_only_forecast_ordinary_zero",
                      "普通生活费已消费¥0.00" in ftext.replace(" ", ""), ftext[:200])
                check("B_reserve_only_risk_normal", "正常" in ftext, ftext[:200])
                check("B_reserve_only_month_total",
                      "¥200.00" in txt("#forecastBigRemaining"),
                      txt("#forecastBigRemaining"))
            if name == "gaps":
                zero = page.evaluate("""()=>{
                    var rows=[...document.querySelectorAll('#last20Table tbody tr')];
                    return rows.filter(function(tr){return tr.textContent.indexOf('¥0.00')!==-1;}).length;}""")
                check("B_gaps_zero_rows", zero == 17, "zero_rows=%s" % zero)
            ctx.close()
        # ---- custom-future + cross-month on the normal-ish gaps seed
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        ctx.add_init_script(
            "(function(){var seed=%s; Object.keys(seed).forEach(function(k)"
            "{localStorage.setItem(k,seed[k]);});})();" % json.dumps(scenarios["gaps"]))
        ctx.add_init_script(
            "(function(){try{Object.defineProperty(Navigator.prototype,"
            "'serviceWorker',{configurable:true,get:function(){return{register:"
            "function(){return Promise.resolve();}};}});}catch(e){}})();")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        txt = run(page, "custom", scenarios["gaps"], ctx)
        page.click('.nav-button[data-page="statsPage"]')
        page.wait_for_timeout(400)
        page.click("#periodSectionToggle")
        page.wait_for_timeout(300)
        page.select_option("#statsPeriodSelect", "custom")
        page.wait_for_timeout(300)
        page.fill("#statsRangeStart", d(-5))
        page.fill("#statsRangeEnd", d(10))
        page.click("#statsRangeApply")
        page.wait_for_timeout(500)
        prow = page.evaluate(
            "()=>document.querySelectorAll('#statsPeriodTable tbody tr').length")
        prange = txt("#statsPeriodRange")
        check("B_custom_future_truncated_to_today",
              prow == 6 and d(0) in prange and d(10) not in prange,
              "rows=%s range=%s" % (prow, prange))
        cov = txt("#statsCoverage")
        check("B_custom_future_coverage_6days",
              "共 6 个日历日期" in cov, cov)
        page.select_option("#statsPeriodSelect", "last30")
        page.wait_for_timeout(500)
        prow30 = page.evaluate(
            "()=>document.querySelectorAll('#statsPeriodTable tbody tr').length")
        has_nov = page.evaluate(
            "()=>[...document.querySelectorAll('#statsPeriodTable tbody tr')]"
            ".some(function(tr){return tr.textContent.indexOf('2026-11')!==-1;})")
        check("B_cross_month_last30_30rows", prow30 == 30 and has_nov,
              "rows=%s has_nov=%s" % (prow30, has_nov))
        check("B_custom_no_page_errors", len(errors) == 0, "; ".join(errors))
        ctx.close()
        browser.close()
    httpd.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print("\n%d/%d passed, %d failed" % (len(RESULTS) - len(failed),
                                         len(RESULTS), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
