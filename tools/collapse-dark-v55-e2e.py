#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v55: new collapses + dark-mode / liquid-glass regression.

Seeds expenses + budget history, checks:
- budget history / month forecast default collapsed, summary, expand, re-collapse,
  re-render keeps state, empty-history summary
- budget suggestions / category ranking default expanded and can collapse
- dark card computed background is the V9 deep surface (not pale), axis labels
- light mode still renders, viewports 320/360/390/1280 dark+light no overflow
- prefers-reduced-transparency / reduced-motion degradation via emulation
Usage: python3 tools/collapse-dark-v55-e2e.py [--shots DIR]
"""
import argparse, functools, json, os, sys, threading
from datetime import date, timedelta
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.expanduser("~"), "workspace",
    "custom-skills", "last30days-cn", ".venv", "lib", "python3.12", "site-packages"))
TODAY = date.today()
def d(o): return (TODAY + timedelta(days=o)).isoformat()
def exp(i, o, a, c, s=""):
    return {"id": i, "amount": a, "category": c, "subcategory": s, "satisfaction": "",
            "date": d(o), "note": "", "createdAt": d(o) + "T10:00:00.000Z"}

EXPENSES = [exp("e1", -4, 117.91, "娱乐消费", "游戏"), exp("e2", -3, 50.33, "正餐", "午餐"),
            exp("e3", -2, 18.29, "正餐", "晚餐"), exp("e4", -1, 34.4, "非正餐", "奶茶饮料"),
            exp("e5", 0, 22, "学习成长", "教材资料"), exp("e6", -35, 83.57, "应急支出", "就医购药"),
            exp("e7", -20, 81.30, "应急支出", "就医购药")]
HISTORY = [
    {"time": "2026-12-02T13:42:41.000Z", "key": "living", "label": "月生活费预算",
     "before": 1900, "after": 1500, "reason": "手动调整"},
    {"time": "2026-12-02T13:42:58.000Z", "key": "entertainment", "label": "娱乐消费预算",
     "before": 80, "after": 1000, "reason": "手动调整"},
    {"time": "2026-12-02T14:22:27.000Z", "key": "entertainment", "label": "娱乐消费预算",
     "before": 1000, "after": 100, "reason": "手动调整"},
]
def seed(theme="dark", history=True):
    s = {"collegeLifeThemeV1": theme, "collegeLifeExpensesV1": json.dumps(EXPENSES),
         "collegeLifeBudgetSettingsV2": json.dumps(
             {"living": 1900, "study": 200, "fixed": 120, "entertainment": 100,
              "unexpected": 100, "nonmeal": 150, "dailyDining": 35})}
    if history:
        s["collegeLifeBudgetHistoryV1"] = json.dumps(HISTORY)
    return s

RESULTS = []
def check(name, ok, detail=""):
    RESULTS.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + ((" | " + str(detail)[:220]) if detail else ""))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--shots", default="/tmp/v55-shots/final")
    args = ap.parse_args(); os.makedirs(args.shots, exist_ok=True)
    handler = functools.partial(SimpleHTTPRequestHandler, directory=REPO)
    httpd = ThreadingHTTPServer(("127.0.0.1", 8331), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.path.expanduser(
            "~/.cache/ms-playwright/chromium-1255/chrome-linux/chrome"),
            args=["--no-sandbox", "--disable-gpu"])
        def new_page(theme="dark", width=390, history=True, **kw):
            ctx = browser.new_context(viewport={"width": width, "height": 844}, **kw)
            ctx.add_init_script(
                "(function(){try{Object.defineProperty(Navigator.prototype,'serviceWorker',"
                "{configurable:true,get:function(){return{register:function(){return Promise.resolve();}};}});}catch(e){}"
                "var seed=%s;Object.keys(seed).forEach(function(k){localStorage.setItem(k,seed[k]);});})();"
                % json.dumps(seed(theme, history)))
            page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto("http://127.0.0.1:8331/index.html", wait_until="domcontentloaded")
            try: page.wait_for_selector("#splashScreen", state="detached", timeout=8000)
            except Exception: pass
            page.wait_for_timeout(450)
            return ctx, page
        txt = lambda page, sel: page.evaluate("(s)=>{var e=document.querySelector(s);return e?e.textContent:'';}", sel)
        hidden = lambda page, sel: page.evaluate("(s)=>document.querySelector(s).hidden", sel)
        expanded = lambda page, sel: page.evaluate("(s)=>document.querySelector(s).getAttribute('aria-expanded')", sel)

        ctx, page = new_page("dark")
        # --- budget history collapse
        page.click('.nav-button[data-page="budgetPage"]'); page.wait_for_timeout(250)
        page.click("#openBudgetAssistantButton"); page.wait_for_timeout(400)
        check("K1_history_default_collapsed", hidden(page, "#budgetHistorySectionBody")
              and expanded(page, "#budgetHistoryToggle") == "false")
        check("K2_history_summary", "共 3 条" in txt(page, "#budgetHistorySummary")
              and "娱乐消费预算" in txt(page, "#budgetHistorySummary")
              and "¥1000.00 → ¥100.00" in txt(page, "#budgetHistorySummary"),
              txt(page, "#budgetHistorySummary"))
        check("K3_suggestions_default_expanded", not hidden(page, "#budgetSuggestions")
              and expanded(page, "#budgetSuggestionsToggle") == "true"
              and "条建议" in txt(page, "#budgetSuggestionsSummary"),
              txt(page, "#budgetSuggestionsSummary"))
        page.click("#budgetHistoryToggle"); page.wait_for_timeout(250)
        rows = page.evaluate("()=>document.querySelectorAll('#budgetHistoryList .history-item').length")
        check("K4_history_expanded_rows", not hidden(page, "#budgetHistorySectionBody") and rows == 3, rows)
        page.screenshot(path=os.path.join(args.shots, "budget-history-expanded-dark.png"))
        # re-render keeps expanded state
        page.click("#analyzeBudgetButton"); page.wait_for_timeout(400)
        check("K5_history_rerender_keeps_open", not hidden(page, "#budgetHistorySectionBody")
              and expanded(page, "#budgetHistoryToggle") == "true")
        page.click("#budgetHistoryToggle"); page.wait_for_timeout(200)
        check("K6_history_recollapsed", hidden(page, "#budgetHistorySectionBody"))
        page.click("#budgetSuggestionsToggle"); page.wait_for_timeout(200)
        check("K7_suggestions_collapse", hidden(page, "#budgetSuggestions"))
        page.click("#budgetSuggestionsToggle"); page.wait_for_timeout(200)
        check("K8_suggestions_reexpand", not hidden(page, "#budgetSuggestions"))
        # dark computed surface
        bg = page.evaluate("""()=>{var el=document.querySelector('#budgetHistoryList').closest('.card');
            var cs=getComputedStyle(el);var b=getComputedStyle(el,'::before');
            return {bg:cs.backgroundColor,img:cs.backgroundImage,beforeOpacity:b.opacity,
                    beforeSize:b.backgroundSize};}""")
        check("K9_dark_card_deep_surface", bg["bg"] == "rgba(23, 33, 44, 0.88)", bg)
        check("K10_dark_card_px_gradient", "76px" in bg["img"] and "28%" not in bg["img"], bg["img"])
        check("K11_dark_before_top_limited", "240px" in bg["beforeSize"], bg)
        page.evaluate("()=>document.querySelector('#budgetHistoryToggle').scrollIntoView({block:'center'})")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(args.shots, "budget-history-collapsed-dark.png"))

        # --- stats: category ranking + forecast
        page.click('.nav-button[data-page="statsPage"]'); page.wait_for_timeout(400)
        check("K12_category_default_expanded", not hidden(page, "#categoryRankingBody")
              and "个分类" in txt(page, "#categoryRankingSummary"),
              txt(page, "#categoryRankingSummary"))
        page.click("#categoryRankingToggle"); page.wait_for_timeout(200)
        check("K13_category_collapse", hidden(page, "#categoryRankingBody"))
        page.click("#categoryRankingToggle"); page.wait_for_timeout(200)
        check("K14_forecast_default_collapsed", hidden(page, "#forecastSectionBody")
              and expanded(page, "#forecastSectionToggle") == "false"
              and "综合预计" in txt(page, "#forecastCollapsedSummary"),
              txt(page, "#forecastCollapsedSummary"))
        page.evaluate("()=>document.querySelector('#forecastSectionToggle').scrollIntoView({block:'center'})")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(args.shots, "forecast-collapsed-dark.png"))
        page.click("#forecastSectionToggle"); page.wait_for_timeout(300)
        check("K15_forecast_expanded", not hidden(page, "#forecastSectionBody")
              and "综合预计月底总消费" in txt(page, "#forecastBody"))
        page.click("#forecastSectionToggle"); page.wait_for_timeout(200)
        check("K16_forecast_recollapsed", hidden(page, "#forecastSectionBody"))
        # period chart axis colour in dark
        page.click("#periodSectionToggle"); page.wait_for_timeout(600)
        axis = page.evaluate("""()=>{var t=document.querySelector('#statsPeriodLineChart svg text');
            return t?t.getAttribute('fill'):null;}""")
        check("K17_dark_axis_label_color", axis == "#a7b6c0", axis)
        page.evaluate("()=>document.querySelector('#statsPeriodDonut').scrollIntoView({block:'center'})")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(args.shots, "stats-period-dark.png"))
        ctx.close()

        # empty history
        ctx, page = new_page("dark", history=False)
        page.click('.nav-button[data-page="budgetPage"]'); page.wait_for_timeout(250)
        page.click("#openBudgetAssistantButton"); page.wait_for_timeout(400)
        check("K18_history_empty_summary", "暂无预算调整记录" in txt(page, "#budgetHistorySummary"),
              txt(page, "#budgetHistorySummary"))
        page.click("#budgetHistoryToggle"); page.wait_for_timeout(200)
        check("K19_history_empty_expanded", "暂无预算调整记录" in txt(page, "#budgetHistoryList"))
        ctx.close()

        # viewports dark+light, all main pages, no overflow
        for theme in ("dark", "light"):
            for width in (320, 360, 390, 1280):
                ctx, page = new_page(theme, width=width)
                ok = True; detail = ""
                for nav in (None, "recordPage", "budgetPage", "statsPage"):
                    if nav:
                        page.click(f'.nav-button[data-page="{nav}"]'); page.wait_for_timeout(250)
                    overflow = page.evaluate(
                        "()=>document.documentElement.scrollWidth - document.documentElement.clientWidth")
                    if overflow > 1:
                        ok = False; detail = f"{nav} overflow={overflow}"
                page.screenshot(path=os.path.join(args.shots, f"stats-{theme}-{width}.png"))
                check(f"K20_viewport_{theme}_{width}", ok, detail)
                ctx.close()

        # reduced transparency + reduced motion
        ctx, page = new_page("dark", reduced_motion="reduce")
        page.emulate_media(reduced_motion="reduce")
        cdp = ctx.new_cdp_session(page)
        cdp.send("Emulation.setEmulatedMedia", {"features": [
            {"name": "prefers-reduced-transparency", "value": "reduce"},
            {"name": "prefers-reduced-motion", "value": "reduce"}]})
        page.wait_for_timeout(250)
        rt = page.evaluate("()=>matchMedia('(prefers-reduced-transparency: reduce)').matches")
        before_display = page.evaluate(
            "()=>getComputedStyle(document.querySelector('#homePage .card'),'::before').display")
        card_bg = page.evaluate(
            "()=>getComputedStyle(document.querySelector('#homePage .card')).backgroundColor")
        nav_backdrop = page.evaluate(
            "()=>getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter")
        check("K21_reduced_transparency_degrades",
              rt and before_display == "none" and nav_backdrop == "none",
              f"rt={rt} before={before_display} bg={card_bg} navBackdrop={nav_backdrop}")
        blob_anim = page.evaluate("()=>getComputedStyle(document.body,'::before').animationName")
        check("K22_reduced_motion_no_blob_drift", blob_anim == "none", blob_anim)
        ctx.close()
        browser.close()
    httpd.shutdown()
    check("K23_no_page_errors", len(errors) == 0, "; ".join(errors))
    failed = [r for r in RESULTS if not r[1]]
    print("\n%d/%d passed, %d failed" % (len(RESULTS) - len(failed), len(RESULTS), len(failed)))
    return 1 if failed else 0

if __name__ == "__main__":
    raise SystemExit(main())
