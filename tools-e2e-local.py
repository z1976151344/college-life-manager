#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Headless-browser E2E for college-life-manager upgrade branch.
Seeds localStorage (incl. legacy savings ledger entries), loads the app in
Chromium 159 via Playwright, and asserts the acceptance criteria.
Usage: python3 tools-e2e-local.py [--scenario normal|overspend] [--theme light|dark]
Exit code 0 = all checks pass.
"""
import json
import os
import sys
import threading
import functools
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

REPO = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.expanduser("~"), "workspace", "custom-skills", "last30days-cn", ".venv", "lib", "python3.12", "site-packages"))

TODAY = date.today()

def d(offset):
    return (TODAY + timedelta(days=offset)).isoformat()

def exp(eid, offset, amount, category, subcategory="", funding="living", note=""):
    return {"id": eid, "amount": amount, "category": category, "subcategory": subcategory,
            "satisfaction": "", "date": d(offset), "note": note,
            "createdAt": d(offset) + "T10:00:00.000Z", "funding": funding}

def ledger(eid, offset, amount, typ, source, dest, expense_id="", note=""):
    return {"id": eid, "amount": amount, "type": typ, "source": source, "destination": dest,
            "expenseId": expense_id, "reverses": "", "clientToken": "",
            "date": d(offset), "note": note, "createdAt": d(offset) + "T09:00:00.000Z",
            "reserveAfter": 0, "savingsAfter": 0}

def build_seed(scenario="normal"):
    expenses = [
        exp("e-19a", -19, 25, "正餐", "午餐"),
        exp("e-19b", -19, 18, "非正餐", "奶茶饮料"),
        exp("e-17", -17, 60, "娱乐消费", "游戏"),
        exp("e-15a", -15, 30, "正餐", "午餐"),
        exp("e-15b", -15, 22, "正餐", "晚餐"),
        exp("e-15c", -15, 12, "非正餐", "水果"),
        exp("e-10", -10, 50, "固定支出", "话费"),
        exp("e-7", -7, 120, "学习成长", "教材资料"),
        exp("e-6", -6, 28, "正餐", "午餐"),
        exp("e-5a", -5, 15, "非正餐", "奶茶饮料"),
        exp("e-5b", -5, 10, "非正餐", "零食"),
        exp("e-3", -3, 200, "应急支出", "就医购药", funding="reserve"),
        exp("e-2a", -2, 80, "正餐", "晚餐"),
        exp("e-2b", -2, 150, "娱乐消费", "电影演出"),
        exp("e-1", -1, 20, "正餐", "午餐"),
        exp("e0a", 0, 15, "正餐", "早餐"),
        exp("e0b", 0, 22, "非正餐", "咖啡"),
        # previous 20-day window (Oct 24 - Nov 12 relative to Dec 2)
        exp("p-35a", -35, 35, "正餐", "午餐"),
        exp("p-35b", -35, 50, "娱乐消费", "游戏"),
        exp("p-30", -30, 30, "非正餐", "奶茶饮料"),
        exp("p-28", -28, 100, "正餐", "午餐"),
        exp("p-25", -25, 40, "正餐", "晚餐"),
        exp("p-23", -23, 200, "学习成长", "教材资料"),
    ]
    if scenario == "overspend":
        expenses = [
            exp("o-1", -1, 400, "正餐", "午餐"),
            exp("o0", 0, 200, "正餐", "晚餐"),
        ]
    settings = {"living": 2000, "savings": 600, "study": 200, "fixed": 120,
                "entertainment": 80, "unexpected": 200, "nonmeal": 150,
                "dailyDining": 35, "emergencyReserve": 500}
    if scenario == "overspend":
        settings["living"] = 500
    fund = {"version": 1, "entries": [
        ledger("l1", -12, 500, "存入", "external", "reserve", note="家长转入"),
        ledger("l2", -7, 200, "资金划转", "living", "reserve"),
        ledger("l3", -3, 200, "用于应急消费", "reserve", "expense", expense_id="e-3"),
        ledger("l4", -4, 300, "资金划转", "living", "savings", note="生活费划入实际储蓄"),
        ledger("l5", -2, 100, "取出", "savings", "living", note="实际储蓄转回生活费"),
        ledger("l6", -1, 100, "资金划转", "living", "reserve"),
    ]}
    if scenario == "overspend":
        fund = {"version": 1, "entries": []}
    # forecast history: snapshot in last 3 days of last month
    last_month_end = date(TODAY.year, TODAY.month, 1) - timedelta(days=1)
    snap_date = last_month_end - timedelta(days=2)
    forecast_hist = [{"date": snap_date.isoformat(),
                      "monthKey": last_month_end.strftime("%Y-%m"),
                      "forecastOrdinaryTotal": 900, "blendedDaily": 30,
                      "ordinarySpent": 800, "ordinaryAvailable": 1000}]
    seed = {
        "collegeLifeBudgetSettingsV2": json.dumps(settings),
        "collegeLifeExpensesV1": json.dumps(expenses),
        "collegeLifeFundLedgerV1": json.dumps(fund),
        "collegeLifeSavingsHistoryV1": json.dumps([{"time": "2026-11-01T00:00:00.000Z", "before": 500, "after": 600}]),
        "collegeLifeForecastHistoryV1": json.dumps(forecast_hist),
    }
    # expected values for the normal scenario (computed in Python, mirrors the spec)
    expct = {}
    if scenario == "normal":
        last20 = [e for e in expenses if d(-19) <= e["date"] <= d(0)]
        expct["last20_total"] = round(sum(e["amount"] for e in last20), 2)
        expct["last20_count"] = len(last20)
        expct["last20_days"] = len({e["date"] for e in last20})
        expct["last7_total"] = round(sum(e["amount"] for e in expenses if d(-6) <= e["date"] <= d(0)), 2)
        expct["dec_ordinary"] = round(sum(e["amount"] for e in expenses
                                          if e["date"] >= date(TODAY.year, TODAY.month, 1).isoformat()
                                          and e["funding"] != "reserve"), 2)
        expct["dec_total"] = round(sum(e["amount"] for e in expenses
                                       if e["date"] >= date(TODAY.year, TODAY.month, 1).isoformat()), 2)
        expct["nov_ordinary"] = round(sum(e["amount"] for e in expenses
                                          if e["date"].startswith(last_month_end.strftime("%Y-%m"))
                                          and e["funding"] != "reserve"), 2)
        expct["reserve_balance"] = 600.0
    return seed, expct

RESULTS = []
def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok), str(detail)[:300]))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:200]) if detail else ""))

def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--scenario", default="normal")
    ap.add_argument("--theme", default="light")
    ap.add_argument("--shots", default="/tmp/clm-upgrade/shots")
    ap.add_argument("--viewport", default="390x844")
    args = ap.parse_args()
    os.makedirs(args.shots, exist_ok=True)
    seed, expct = build_seed(args.scenario)
    if args.theme == "dark":
        seed["collegeLifeThemeV1"] = "dark"

    from playwright.sync_api import sync_playwright
    handler = functools.partial(SimpleHTTPRequestHandler, directory=REPO)
    httpd = ThreadingHTTPServer(("127.0.0.1", 8321), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.path.expanduser(
            "~/.cache/ms-playwright/chromium-1255/chrome-linux/chrome"),
            args=["--no-sandbox", "--disable-gpu"])
        vw, vh = [int(x) for x in args.viewport.split("x")]
        ctx = browser.new_context(viewport={"width": vw, "height": vh})
        ctx.add_init_script(
            "(function(){try{Object.defineProperty(Navigator.prototype,'serviceWorker',{configurable:true,get:function(){return{register:function(){return Promise.resolve();}};}});}catch(e){} "
            "var seed=%s; Object.keys(seed).forEach(function(k){localStorage.setItem(k,seed[k]);});})();" % json.dumps(seed))
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.goto("http://127.0.0.1:8321/index.html", wait_until="domcontentloaded")
        try:
            page.wait_for_selector("#splashScreen", state="detached", timeout=8000)
        except Exception:
            pass
        page.wait_for_selector(".page.active", timeout=6000)
        page.wait_for_timeout(400)

        txt = lambda sel: page.evaluate(
            "(s)=>{var el=document.querySelector(s); return el?el.textContent:'';}", sel)
        exists = lambda sel: page.evaluate(
            "(s)=>{return !!document.querySelector(s);}", sel)

        check("A0_no_page_errors", len(errors) == 0, "; ".join(errors))
        # ---- B savings removed
        check("B1_no_savings_dom", not exists("#fundSavings") and not exists("#fundSavingsActual")
              and not exists("#savingsGoalInput") and not exists("#savingsTransferForm")
              and not exists("#savingsWithdrawForm") and not exists("#savingsActualBalance"),
              "fundSavings=%s goal=%s" % (exists("#fundSavings"), exists("#savingsGoalInput")))
        body_text = page.evaluate("()=>document.body.innerText")
        check("B2_no_savings_text", "储蓄" not in body_text)
        # ---- C migration
        mig = page.evaluate("()=>{try{return JSON.parse(localStorage.getItem('collegeLifeSavingsRemovalV1')||'null');}catch(e){return null;}}")
        backup = page.evaluate("()=>{try{return JSON.parse(localStorage.getItem('collegeLifeFundLedgerV1BackupBeforeSavingsRemoval')||'null');}catch(e){return null;}}")
        hist = page.evaluate("()=>localStorage.getItem('collegeLifeSavingsHistoryV1')")
        if args.scenario == "normal":
            check("C1_migration_record", bool(mig) and mig.get("removedCount") == 2
                  and mig.get("netSavingsRemoved") == 200, json.dumps(mig))
            check("C2_backup_kept", bool(backup) and len(backup.get("entries", [])) == 6)
            check("C3_savings_history_cleared", hist is None)
        # ---- H home regression
        check("H1_home_renders", exists("#todayAmount") and exists("#disposableRemaining")
              and exists("#openReserveButton") and exists("#homeQuickRecordButton"))
        if args.scenario == "normal":
            check("H2_disposable", txt("#disposableRemaining") == "¥1843.00", txt("#disposableRemaining"))
        # ---- v43: home reserve display removed, caliber unified
        check("H3_home_no_reserve_display", not exists("#fundReserveBalance") and not exists("#fundReserveTarget"))
        check("H4_fund_basis_formula", "本月实际划转净额" in txt("#fundBasis"), txt("#fundBasis"))
        check("H5_forecast_basis_unified", "未记账 ≠ 当天没消费" in txt("#forecastBasis"), txt("#forecastBasis"))
        # ---- D reserve (opened from home via #openReserveButton)
        page.click("#openReserveButton")
        page.wait_for_timeout(300)
        check("D1_reserve_balance", txt("#reserveBalance") == ("¥600.00" if args.scenario == "normal" else "¥0.00"), txt("#reserveBalance"))
        check("D2_reserve_deposited", txt("#reserveDeposited") == ("¥800.00" if args.scenario == "normal" else "¥0.00"), txt("#reserveDeposited"))
        ledger_n = page.evaluate("()=>document.querySelectorAll('#reserveLedger .history-item').length")
        check("D3_ledger_rows_reserve_only", ledger_n == (4 if args.scenario == "normal" else 0), "rows=%s" % ledger_n)
        # ---- I record page (20 calendar days)
        page.click('.nav-button[data-page="recordPage"]')
        page.wait_for_timeout(300)
        check("I1_record_heading", txt("#recentRecordsTitle") == "最近20天消费记录", txt("#recentRecordsTitle"))
        rec_rows = page.evaluate("()=>document.querySelectorAll('#expenseList .record-item').length")
        if args.scenario == "normal":
            check("I2_record_rows_17", rec_rows == 17, "rows=%s" % rec_rows)
            check("I3_record_range_caption", "共 17 笔" in txt("#recentRecordsRange"), txt("#recentRecordsRange"))
        # ---- v43: record-page last20 fold (default collapsed)
        check("I4_record_collapsed_default",
              page.evaluate("()=>document.querySelector('#recentRecordsSectionBody').hidden")
              and page.evaluate("()=>document.querySelector('#recentRecordsSectionToggle').getAttribute('aria-expanded')") == "false")
        if args.scenario == "normal":
            check("I5_record_collapsed_summary",
                  "共 17 笔 · 合计 ¥877.00 · 有记录 11 天" in txt("#recentRecordsCollapsedSummary"),
                  txt("#recentRecordsCollapsedSummary"))
        page.click("#recentRecordsSectionToggle")
        page.wait_for_timeout(300)
        check("I6_record_expanded",
              not page.evaluate("()=>document.querySelector('#recentRecordsSectionBody').hidden")
              and page.evaluate("()=>document.querySelector('#recentRecordsSectionToggle').getAttribute('aria-expanded')") == "true")
        page.click("#recentRecordsSectionToggle")
        page.wait_for_timeout(300)
        check("I7_record_collapsed_again",
              page.evaluate("()=>document.querySelector('#recentRecordsSectionBody').hidden"))
        # ---- stats page
        page.click('.nav-button[data-page="statsPage"]')
        page.wait_for_timeout(400)
        check("E0_stats_no_errors", len(errors) == 0, "; ".join(errors))
        collapsed = txt("#periodCollapsedSummary")
        if args.scenario == "normal":
            check("E1_period_collapsed", "合计 ¥57.00" in collapsed and "日均 ¥28.50" in collapsed, collapsed)
        check("E2_period_body_hidden_default", page.evaluate("()=>document.querySelector('#periodSectionBody').hidden"))
        page.click("#periodSectionToggle")
        page.wait_for_timeout(300)
        check("E3_period_expanded", not page.evaluate("()=>document.querySelector('#periodSectionBody').hidden"))
        prow = page.evaluate("()=>document.querySelectorAll('#statsPeriodTable tbody tr').length")
        if args.scenario == "normal":
            check("E4_period_table_month_2rows", prow == 2, "rows=%s" % prow)
        check("E5_line_chart_svg", exists("#statsPeriodLineChart svg"))
        check("E6_donut_svg", exists("#statsPeriodDonut svg"))
        check("E7_auto_summary", len(txt("#statsPeriodAutoSummary")) > 20, txt("#statsPeriodAutoSummary")[:80])
        check("J1_stats_coverage_unified", "未记账 ≠ 当天没消费" in txt("#statsCoverage"), txt("#statsCoverage"))
        # switch to last7
        page.select_option("#statsPeriodSelect", "last7")
        page.wait_for_timeout(400)
        prow7 = page.evaluate("()=>document.querySelectorAll('#statsPeriodTable tbody tr').length")
        check("E8_period_table_last7_7rows", prow7 == 7, "rows=%s" % prow7)
        zero_row = page.evaluate("""()=>{
            var rows=[...document.querySelectorAll('#statsPeriodTable tbody tr')];
            var r=rows.find(function(tr){return tr.children[2].textContent.indexOf('¥0.00')!==-1;});
            return r?r.textContent:'';}""")
        check("E9_zero_day_row", "¥0.00" in zero_row and "无" in zero_row, zero_row)
        if args.scenario == "normal":
            metrics = page.evaluate("()=>{var els=[...document.querySelectorAll('#statsPeriodSummary .period-metrics div')]; return els.map(function(e){return e.textContent;}).join('|');}")
            check("E10_last7_daily_avg", "¥77.14" in metrics, metrics)
        # ---- last20
        check("F0_last20_collapsed_summary", "合计 ¥877.00" in txt("#last20CollapsedSummary") if args.scenario == "normal" else True,
              txt("#last20CollapsedSummary"))
        page.click("#last20SectionToggle")
        page.wait_for_timeout(300)
        lrows = page.evaluate("()=>document.querySelectorAll('#last20Table tbody tr').length")
        check("F1_last20_table_20rows", lrows == 20, "rows=%s" % lrows)
        check("F2_last20_line_chart", exists("#last20LineChart svg"))
        check("F3_last20_details_20", page.evaluate("()=>document.querySelectorAll('#last20Details .day-detail-button').length") == 20)
        if args.scenario == "normal":
            check("F4_last20_avg", "日均 ¥43.85" in txt("#last20CollapsedSummary"), txt("#last20CollapsedSummary"))
            check("F5_last20_recorded11", "11 天有记录" in txt("#last20CollapsedSummary"), txt("#last20CollapsedSummary"))
        # ---- forecast
        ftext = txt("#forecastBody")
        if args.scenario == "normal":
            for name, frag in [("G1_forecast_total", "¥1116.37"), ("G2_modelA", "¥883.50"),
                               ("G3_modelB", "¥1465.53"), ("G4_remaining", "¥783.63"),
                               ("G5_risk_normal", "正常"), ("G6_conf_low", "低")]:
                check(name, frag in ftext, ftext[:120])
            acc = txt("#forecastAccuracy")
            check("G7_accuracy_row", "2026-11" in acc and "¥900.00" in acc and "¥990.00" in acc
                  and "¥90.00" in acc and "9.1%" in acc, acc)
        else:
            check("G1_overspend_risk", "已超支" in ftext, ftext[:150])
            check("G2_overspend_remaining", "-¥6314.12" in ftext, ftext[:200])
        # ---- delete flow: remove today's coffee (e0b) -> last20 total drops by 22
        if args.scenario == "normal":
            page.click('.nav-button[data-page="recordPage"]')
            page.wait_for_timeout(300)
            page.click("#recentRecordsSectionToggle")
            page.wait_for_timeout(300)
            before = page.evaluate("()=>document.querySelectorAll('#expenseList .record-item').length")
            page.click('[data-delete-id="e0b"]')
            page.wait_for_timeout(400)
            after = page.evaluate("()=>document.querySelectorAll('#expenseList .record-item').length")
            check("E11_delete_record", before == 17 and after == 16, "before=%s after=%s" % (before, after))
            check("E13_record_summary_after_delete",
                  "共 16 笔 · 合计 ¥855.00 · 有记录 11 天" in txt("#recentRecordsCollapsedSummary"),
                  txt("#recentRecordsCollapsedSummary"))
            page.click('.nav-button[data-page="statsPage"]')
            page.wait_for_timeout(400)
            check("E12_last20_recalc_after_delete", "合计 ¥855.00" in txt("#last20CollapsedSummary"),
                  txt("#last20CollapsedSummary"))
        page.screenshot(path=os.path.join(args.shots, "stats-%s-%s-%s.png" % (args.scenario, args.theme, args.viewport)), full_page=True)
        browser.close()
    httpd.shutdown()
    failed = [r for r in RESULTS if not r[1]]
    print("\n%d/%d passed, %d failed" % (len(RESULTS) - len(failed), len(RESULTS), len(failed)))
    return 1 if failed else 0

if __name__ == "__main__":
    raise SystemExit(main())
