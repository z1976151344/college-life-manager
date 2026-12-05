import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = process.env.COLLEGE_LIFE_EDGE || undefined;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.css': 'text/css'
};
const results = [];

function check(name, pass, detail) {
  const text = detail === undefined || detail === null ? '' : String(detail);
  results.push({ name, pass: Boolean(pass), detail: text.length > 280 ? text.slice(0, 280) + '…' : text });
}

function dateKey(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function monthOffset(monthOffsetValue, day) {
  const now = new Date();
  return dateKey(new Date(now.getFullYear(), now.getMonth() - monthOffsetValue, day));
}

async function openApp(context, seed, waitForSplash = true) {
  await context.addInitScript((seedData) => {
    try {
      Object.defineProperty(Navigator.prototype, 'serviceWorker', {
        configurable: true,
        get: () => ({ register: () => Promise.resolve() })
      });
    } catch (error) {}
    if (!sessionStorage.getItem('__clmSeeded')) {
      sessionStorage.setItem('__clmSeeded', '1');
      Object.entries(seedData || {}).forEach(([key, value]) => localStorage.setItem(key, value));
    }
  }, seed || {});
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'app.local') {
      await route.abort();
      return;
    }
    const requestPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const file = path.join(ROOT, requestPath);
    try {
      await route.fulfill({
        status: 200,
        contentType: MIME[path.extname(file)] || 'application/octet-stream',
        body: fs.readFileSync(file)
      });
    } catch (error) {
      await route.fulfill({ status: 404, body: 'not found' });
    }
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => check('browser_runtime_error', false, String(error)));
  await page.goto('http://app.local/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.page.active') !== null, null, { timeout: 6000 });
  if (waitForSplash) await page.waitForSelector('#splashScreen', { state: 'detached', timeout: 8000 }).catch(() => {});
  return page;
}

async function clickIfPresent(page, selector) {
  try {
    await page.locator(selector).click({ timeout: 1200 });
    return true;
  } catch (error) {
    return false;
  }
}

async function main() {
  const browser = await chromium.launch({
    ...(EDGE ? { executablePath: EDGE } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu']
  });

  try {
    const workerSource = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
    const appSource = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const appScriptSource = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
    check('service_worker_updates_open_phone_pages', /service-worker\.js/.test(appScriptSource) && /updateViaCache:\s*"none"/.test(appScriptSource) && /controllerchange/.test(appScriptSource) && !/client\.navigate/.test(workerSource), 'SW must not force-navigate windows');
    check('service_worker_v2_1_3_prefix_only_cleanup', /college-life-manager-v2\.1\.3/.test(workerSource) && /CACHE_PREFIX/.test(workerSource) && /indexOf\(CACHE_PREFIX\) === 0/.test(workerSource), '');
    check('static_assets_are_extracted_and_precached', /href="\.\/styles\.css"/.test(appSource) && /src="\.\/app\.js"/.test(appSource) && !/<style\b/.test(appSource) && /"\.\/styles\.css"/.test(workerSource) && /"\.\/app\.js"/.test(workerSource), '');
    const now = new Date();
    const recentDates = [];
    for (let offset = 1; offset <= 9 && recentDates.length < 2; offset += 1) {
      recentDates.push(dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)));
    }
    const secondDate = recentDates[0];
    const firstDate = recentDates[1] || recentDates[0];
    const tenDayCutoff = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 9));
    const achievementSentinel = '{"preserve":"legacy-achievement-data"}';
    const levelSentinel = '{"xp":95,"best":2}';
    const summarySentinel = JSON.stringify({ text: '旧版手写总结', savedAt: '2026-11-01T00:00:00.000Z' });
    const expenses = [
      { id: 'current-meal', amount: 20, category: '正餐', subcategory: '午餐', date: firstDate, note: '', createdAt: firstDate + 'T10:00:00.000Z' },
      { id: 'current-tea', amount: 10, category: '非正餐', subcategory: '奶茶饮料', date: secondDate, note: '', createdAt: secondDate + 'T11:00:00.000Z' },
      { id: 'legacy-shopping', amount: 5, category: '购物消费', subcategory: '服饰鞋包', date: secondDate, note: '', createdAt: secondDate + 'T12:00:00.000Z' }
    ];
    const monthKey = dateKey(now).slice(0, 7);
    const monthFixtureExpenses = expenses.filter((item) => item.date.slice(0, 7) === monthKey);
    const monthFixtureCount = monthFixtureExpenses.length;
    const monthFixtureDays = new Set(monthFixtureExpenses.map((item) => item.date)).size;
    const monthTotalText = monthFixtureExpenses.reduce((sum, item) => sum + item.amount, 0).toFixed(2);
    // 统一口径：日均按本月已过的完整自然日计算，未记账日期按 ¥0（不再除以记账天数）。
    const monthAverageText = (monthFixtureExpenses.reduce((sum, item) => sum + item.amount, 0) / new Date().getDate()).toFixed(2);
    const baseSettings = {
      living: 2000,
      study: 100,
      fixed: 100,
      entertainment: 100,
      unexpected: 100,
      nonmeal: 100,
      dailyDining: 30,
      emergencyReserve: 0
    };
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
    const page = await openApp(context, {
      collegeLifeExpensesV1: JSON.stringify(expenses),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings),
      collegeLifeAchievementsV1: achievementSentinel,
      collegeLifeLevelV1: levelSentinel,
      collegeLifeSummaryV1: summarySentinel,
      collegeLifeTimelineV1: '[{"id":"legacy","title":"preserve"}]',
      collegeLifeChallengesV1: '{"pickedId":"legacy"}',
      collegeLifeAchievementPrefsV1: '{"favorites":["legacy"]}'
    }, false);

    const startup = await page.evaluate(() => ({
      navCount: document.querySelectorAll('.nav-button').length,
      achievementPage: Boolean(document.getElementById('achievementPage')),
      achievementHome: Boolean(document.querySelector('.achievement-home-card')),
      legacyAchievement: localStorage.getItem('collegeLifeAchievementsV1'),
      legacyLevel: localStorage.getItem('collegeLifeLevelV1'),
      darkPageColor: getComputedStyle(document.documentElement).getPropertyValue('--page').trim(),
      splashLogo: document.getElementById('splashLogo')?.getAttribute('src') || ''
    }));
    check('startup_four_primary_nav_items', startup.navCount === 4, 'count=' + startup.navCount);
    check('achievement_ui_removed', !startup.achievementPage && !startup.achievementHome, JSON.stringify(startup));
    check('legacy_achievement_data_untouched', startup.legacyAchievement === achievementSentinel && startup.legacyLevel === levelSentinel, JSON.stringify(startup));
    check('splash_logo_uses_brand_lockup', startup.splashLogo === './icons/splash-lockup.svg', startup.splashLogo);
    await page.waitForFunction(() => {
      const logo = document.getElementById('splashLogo');
      return !document.getElementById('splashScreen') || (logo && logo.complete && logo.naturalWidth === 512);
    }, null, { timeout: 3000 });
    const splashHold = await page.evaluate(() => {
      const screen = document.querySelector('.splash-screen');
      const logo = document.querySelector('.splash-logo');
      if (!screen || !logo) return { present: false };
      const screenStyle = getComputedStyle(screen.querySelector('.splash-bg') || screen);
      const bodyStyle = getComputedStyle(document.body);
      const logoStyle = getComputedStyle(logo);
      return {
        present: true,
        backgroundColor: screenStyle.backgroundColor,
        bodyBackground: bodyStyle.backgroundColor,
        logoBlendMode: logoStyle.mixBlendMode,
        logoOpacity: logoStyle.opacity,
        shadow: logoStyle.boxShadow,
        radius: logoStyle.borderRadius,
        filter: logoStyle.filter,
        source: logo.getAttribute('src')
      };
    });
    // 启动层背景独立层跟随主题（深色时同 manifest.background_color），边缘不换底色
    check('splash_uses_brand_dark_canvas', splashHold.present && splashHold.backgroundColor === 'rgb(16, 24, 32)', JSON.stringify(splashHold));
    check('splash_logo_is_transparent_overlay_no_blend_hack',
      splashHold.present && splashHold.logoBlendMode === 'normal', JSON.stringify(splashHold));
    check('splash_logo_uses_matching_launch_art_without_runtime_filters', splashHold.present &&
      Number(splashHold.logoOpacity) >= 0 && splashHold.shadow === 'none' &&
      splashHold.radius === '0px' && splashHold.filter === 'none' &&
      splashHold.source === './icons/splash-lockup.svg', JSON.stringify(splashHold));

    const installedIconState = await page.evaluate(async () => {
      const manifestUrl = document.querySelector('link[rel="manifest"]')?.getAttribute('href') || './manifest.json';
      const manifestResponse = await fetch(manifestUrl);
      const manifest = await manifestResponse.json();
      const browserIcon = document.querySelector('link[rel="icon"]')?.getAttribute('href') || '';
      const appleIcon = document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || '';
      const manifestIcons = Array.isArray(manifest.icons) ? manifest.icons : [];
      const assetSizes = [
        { src: document.getElementById('splashLogo')?.getAttribute('src') || '', size: 512 },
        { src: browserIcon, size: 512 },
        { src: appleIcon, size: 512 },
        { src: manifestIcons.find((icon) => icon.sizes === '192x192')?.src || '', size: 192 },
        { src: manifestIcons.find((icon) => icon.purpose === 'any' && icon.sizes === '512x512')?.src || '', size: 512 },
        { src: manifestIcons.find((icon) => icon.purpose === 'maskable')?.src || '', size: 512 }
      ];
      const loadedAssets = await Promise.all(assetSizes.map(async ({ src, size }) => {
        if (!src) return { src, size, loaded: false };
        try {
          const response = await fetch(src);
          if (!response.ok) return { src, size, loaded: false };
          if (src.endsWith('.svg')) {
            const img = new Image();
            img.src = src;
            await img.decode();
            return { src, size, loaded: img.naturalWidth === size && img.naturalHeight === size };
          }
          const bitmap = await createImageBitmap(await response.blob());
          const result = { src, size, loaded: bitmap.width === size && bitmap.height === size };
          bitmap.close();
          return result;
        } catch (error) {
          return { src, size, loaded: false };
        }
      }));
      let backgroundSample = null;
      try {
        const iconResponse = await fetch('./icons/icon-splash-violet-512.png');
        const bitmap = await createImageBitmap(await iconResponse.blob());
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, 0, 0);
        backgroundSample = Array.from(context.getImageData(100, 250, 1, 1).data);
        bitmap.close();
      } catch (error) {}
      return {
        manifestUrl,
        backgroundColor: manifest.background_color,
        themeColor: manifest.theme_color,
        browserIcon,
        appleIcon,
        manifestIcons,
        loadedAssets,
        backgroundSample
      };
    });
    const expectedBg = [16, 24, 32];
    const bgSample = installedIconState.backgroundSample;
    const sampleAlpha = bgSample ? bgSample[3] / 255 : 0;
    const compositedSample = bgSample
      ? bgSample.slice(0, 3).map((channel, index) => Math.round(channel * sampleAlpha + expectedBg[index] * (1 - sampleAlpha)))
      : [];
    const backgroundMatched = compositedSample.length === 3 &&
      compositedSample.every((channel, index) => Math.abs(channel - expectedBg[index]) <= 2);
    check('pwa_native_splash_icon_matches_manifest_background',
      installedIconState.backgroundColor === '#101820' &&
      installedIconState.themeColor === '#101820' &&
      backgroundMatched, JSON.stringify({ backgroundColor: installedIconState.backgroundColor, themeColor: installedIconState.themeColor, sample: bgSample, compositedSample }));
    check('desktop_and_pwa_icons_use_the_background_matched_launch_asset',
      installedIconState.manifestUrl === './manifest.json' &&
      installedIconState.browserIcon === './icons/icon-splash-violet-512.png' &&
      installedIconState.appleIcon === './icons/icon-splash-violet-512.png' &&
      installedIconState.manifestIcons.length === 3 &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-192-violet.png' && icon.sizes === '192x192' && icon.purpose === 'any') &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-splash-violet-512.png' && icon.sizes === '512x512' && icon.purpose === 'any') &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-splash-violet-512.png' && icon.sizes === '512x512' && icon.purpose === 'maskable'),
      JSON.stringify(installedIconState));
    check('desktop_and_pwa_icon_assets_load_at_expected_sizes',
      installedIconState.loadedAssets.length === 6 && installedIconState.loadedAssets.every((asset) => asset.loaded),
      JSON.stringify(installedIconState.loadedAssets));
    const splashState = await page.evaluate(() => ({
      frames: document.querySelectorAll('.splash-frame').length,
      logo: Boolean(document.getElementById('splashLogo'))
    }));
    check('splash_logo_only_no_frame_overlay', splashState.frames === 0 && splashState.logo, JSON.stringify(splashState));
    await page.waitForSelector('#splashScreen', { state: 'detached', timeout: 8000 }).catch(() => {});

    await clickIfPresent(page, '.nav-button[data-page="statsPage"]');
    const stats = await page.evaluate(() => ({
      today: document.getElementById('statsTodaySpent')?.textContent.trim() || '',
      month: document.getElementById('statsMonthSpent')?.textContent.trim() || '',
      recordCount: document.getElementById('statsRecordedExpenseCount')?.textContent.trim() || '',
      recordedDays: document.getElementById('statsRecordedDayCount')?.textContent.trim() || '',
      recordedAverage: document.getElementById('statsRecordedDayAverage')?.textContent.trim() || '',
      dailyBars: document.querySelectorAll('#recordedDayTrend [data-date]').length,
      forecast: Boolean(document.getElementById('forecastSpent')),
      categoryParents: Array.from(document.querySelectorAll('[data-stats-category]')).map((el) => el.getAttribute('data-stats-category'))
    }));
    check('stats_unknown_today_not_zero', stats.today === '尚未记录', 'today=' + stats.today);
    const periodLabels = await page.evaluate(() => ({
      homeToday: document.getElementById('homeTodaySpent')?.textContent.trim() || '',
      homeWeek: document.getElementById('homeWeekSpent')?.textContent.trim() || '',
      homeMonth: document.getElementById('homeMonthSpent')?.textContent.trim() || '',
      statsToday: document.getElementById('statsTodaySpent')?.textContent.trim() || '',
      statsWeek: document.getElementById('statsWeekSpent')?.textContent.trim() || '',
      statsMonth: document.getElementById('statsMonthSpent')?.textContent.trim() || '',
      basis: document.getElementById('forecastBasis')?.textContent || '',
      health: document.getElementById('financialHealthDetails')?.textContent || '',
      categorySum: Array.from(document.querySelectorAll('[data-stats-category] .ranking-value')).reduce((total, element) => total + Number(element.textContent.replace(/[^\d.-]/g, '')), 0),
      subcategoryMatches: Array.from(document.querySelectorAll('[data-stats-category]')).every((group) => {
        const parent = Number(group.querySelector('.ranking-value')?.textContent.replace(/[^\d.-]/g, '') || 0);
        const children = Array.from(group.querySelectorAll('.stats-subcategory-row span:last-child')).reduce((total, element) => {
          const amount = element.textContent.match(/¥([\d.]+)/);
          return total + (amount ? Number(amount[1]) : 0);
        }, 0);
        return Math.abs(parent - children) < 0.001;
      })
    }));
    check('home_and_stats_use_the_same_period_totals', periodLabels.homeToday === periodLabels.statsToday && periodLabels.homeWeek === periodLabels.statsWeek && periodLabels.homeMonth === periodLabels.statsMonth && periodLabels.statsMonth.includes(monthTotalText), JSON.stringify(periodLabels));
    check('category_amounts_sum_to_month_total', Math.abs(periodLabels.categorySum - Number(monthTotalText)) < 0.001 && periodLabels.subcategoryMatches, JSON.stringify(periodLabels));
    check('recorded_spend_card_does_not_extrapolate', !/外推|预计月末|月末结余估算/.test(periodLabels.basis + periodLabels.health), periodLabels.basis + ' ' + periodLabels.health);
    check('stats_logged_total', stats.month.indexOf(monthTotalText) !== -1, 'month=' + stats.month);
    check('stats_recorded_entry_and_day_counts', stats.recordCount.includes(String(monthFixtureCount)) && stats.recordedDays.includes(String(monthFixtureDays)), JSON.stringify(stats));
    check('stats_average_uses_full_calendar_days', stats.recordedAverage.indexOf(monthAverageText) !== -1, 'average=' + stats.recordedAverage);
    check('stats_trend_omits_unrecorded_dates', stats.dailyBars === recentDates.length, 'bars=' + stats.dailyBars);
    check('stats_month_forecast_removed', !stats.forecast, '');
    check('stats_keeps_existing_parent_category', stats.categoryParents.includes('固定支出'), JSON.stringify(stats.categoryParents));
    check('stats_keeps_milk_tea_under_nonmeal', stats.categoryParents.includes('非正餐'), JSON.stringify(stats.categoryParents));
    const subcategoryToggleCount = await page.locator('button.stats-category-toggle, .stats-category-toggle').count();
    check('stats_category_has_no_subcategory_toggle', subcategoryToggleCount === 0, 'toggles=' + subcategoryToggleCount);
    const fixedCategoryDetail = await page.locator('[data-stats-category="固定支出"]').innerText().catch(() => '');
    check('stats_category_detail_visible_without_toggle', /1\s*笔/.test(fixedCategoryDetail) && fixedCategoryDetail.includes('服饰鞋包') && !fixedCategoryDetail.includes('展开子分类') && !fixedCategoryDetail.includes('收起子分类'), fixedCategoryDetail);
    const trendDates = await page.locator('#recordedDayTrend [data-date]').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-date')));
    check('recorded_day_list_is_within_ten_days', trendDates.length === 2 && trendDates.every((date) => date >= tenDayCutoff && date <= dateKey(now)), JSON.stringify(trendDates));
    const crossContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await crossContext.addInitScript(() => {
      const fixed = new Date(2026, 11, 3, 12, 0, 0).getTime();
      const OriginalDate = Date;
      function FrozenDate(...args) {
        if (args.length === 0) return new OriginalDate(fixed);
        return new OriginalDate(...args);
      }
      FrozenDate.now = () => fixed;
      FrozenDate.parse = OriginalDate.parse;
      FrozenDate.UTC = OriginalDate.UTC;
      FrozenDate.prototype = OriginalDate.prototype;
      window.Date = FrozenDate;
    });
    const crossPage = await openApp(crossContext, {
      collegeLifeExpensesV1: JSON.stringify([
        { id: 'prior-month', amount: 12, category: '正餐', subcategory: '午餐', date: '2026-11-28', note: '', createdAt: '2026-11-28T10:00:00.000Z' },
        { id: 'outside-window', amount: 99, category: '正餐', subcategory: '午餐', date: '2026-11-20', note: '', createdAt: '2026-11-20T10:00:00.000Z' },
        { id: 'current-month', amount: 7, category: '非正餐', subcategory: '咖啡', date: '2026-12-02', note: '', createdAt: '2026-12-02T10:00:00.000Z' }
      ]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await crossPage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await clickIfPresent(crossPage, '.nav-button[data-page="statsPage"]');
    const crossStats = await crossPage.evaluate(() => ({
      month: document.getElementById('statsMonthSpent')?.textContent.trim() || '',
      days: document.getElementById('statsRecordedDayCount')?.textContent.trim() || '',
      dates: Array.from(document.querySelectorAll('#recordedDayTrend [data-date]')).map((row) => row.getAttribute('data-date')),
      caption: document.querySelector('#recordedDaySectionToggle .section-caption')?.textContent.trim() || ''
    }));
    check('recorded_day_list_includes_previous_month_inside_ten_days', crossStats.dates.includes('2026-11-28') && crossStats.dates.includes('2026-12-02') && !crossStats.dates.includes('2026-11-20') && crossStats.month.includes('7.00') && /1/.test(crossStats.days) && crossStats.caption.includes('含跨月'), JSON.stringify(crossStats));
    await crossContext.close();

    const touchContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true
    });
    const touchPage = await openApp(touchContext, {
      collegeLifeExpensesV1: JSON.stringify(expenses),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await clickIfPresent(touchPage, '.nav-button[data-page="statsPage"]');
    const touchToggleCount = await touchPage.locator('button.stats-category-toggle, .stats-category-toggle').count();
    const touchFixedDetail = await touchPage.locator('[data-stats-category="固定支出"]').innerText().catch(() => '');
    check('stats_mobile_category_detail_has_no_toggle', touchToggleCount === 0 && touchFixedDetail.includes('服饰鞋包'), JSON.stringify({ touchToggleCount, touchFixedDetail }));

    const dateSectionToggle = touchPage.locator('#recordedDaySectionToggle');
    const dateList = touchPage.locator('#recordedDayTrend');
    if (await dateSectionToggle.count()) {
      await dateSectionToggle.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    }
    const dateSectionMetrics = (await dateSectionToggle.count())
      ? await dateSectionToggle.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { tagName: element.tagName, height: rect.height, centerX: rect.left + rect.width / 2, centerY: rect.top + rect.height / 2 };
      })
      : null;
    check('recorded_days_use_a_full_section_button', Boolean(dateSectionMetrics && dateSectionMetrics.tagName === 'BUTTON' && dateSectionMetrics.height >= 56), JSON.stringify(dateSectionMetrics));
    if (dateSectionMetrics && dateSectionMetrics.tagName === 'BUTTON' && dateSectionMetrics.height >= 56) {
      await touchPage.touchscreen.tap(dateSectionMetrics.centerX, dateSectionMetrics.centerY);
      await touchPage.waitForFunction(() => document.querySelector('#recordedDaySectionToggle')?.getAttribute('aria-expanded') === 'true' && document.querySelector('#recordedDayTrend')?.hidden === false, null, { timeout: 1200 }).catch(() => {});
      const reopenedDateSection = await dateSectionToggle.getAttribute('aria-expanded', { timeout: 800 }).catch(() => 'missing');
      check('recorded_day_section_expands_as_a_whole', reopenedDateSection === 'true' && !(await dateList.evaluate((element) => element.hidden)), reopenedDateSection);
      await touchPage.waitForTimeout(350);
      await dateSectionToggle.click();
      await touchPage.waitForFunction(() => document.querySelector('#recordedDaySectionToggle')?.getAttribute('aria-expanded') === 'false' && document.querySelector('#recordedDayTrend')?.hidden === true, null, { timeout: 1200 }).catch(() => {});
      const closedDateSection = await dateSectionToggle.getAttribute('aria-expanded', { timeout: 800 }).catch(() => 'missing');
      check('recorded_day_section_collapses_as_a_whole', closedDateSection === 'false' && await dateList.evaluate((element) => element.hidden), closedDateSection);
      const rowDisclosureCount = await dateList.locator('.recorded-day-toggle, .recorded-day-chevron, .recorded-day-details').count();
      check('recorded_day_rows_have_no_individual_trailing_disclosures', rowDisclosureCount === 0, 'row-level disclosure nodes=' + rowDisclosureCount);
    } else {
      check('recorded_day_section_collapses_as_a_whole', false, 'section toggle unavailable');
      check('recorded_day_section_expands_as_a_whole', false, 'section toggle unavailable');
      check('recorded_day_rows_have_no_individual_trailing_disclosures', false, 'section toggle unavailable');
    }

    await clickIfPresent(touchPage, '.nav-button[data-page="recordPage"]');
    await touchPage.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      window.scrollTo(0, 0);
    });
    const recordViewportAudit = await touchPage.evaluate(() => {
      const hint = document.querySelector('#recordPage .hint');
      const nav = document.querySelector('.bottom-nav');
      const amount = document.querySelector('#amountInput');
      const amountShell = amount?.closest('.amount-input');
      document.documentElement.setAttribute('data-theme', 'light');
      const navStyle = getComputedStyle(nav);
      const lightNav = { color: navStyle.backgroundColor, filter: navStyle.backdropFilter || navStyle.webkitBackdropFilter || '' };
      document.documentElement.setAttribute('data-theme', 'dark');
      const darkNavStyle = getComputedStyle(nav);
      const darkNav = { color: darkNavStyle.backgroundColor, filter: darkNavStyle.backdropFilter || darkNavStyle.webkitBackdropFilter || '' };
      const cardImage = getComputedStyle(document.querySelector('#recordPage .card')).backgroundImage;
      const daySection = document.querySelector('#recordedDaySectionToggle');
      const hintRect = hint?.getBoundingClientRect();
      const navRect = nav?.getBoundingClientRect();
      const hintRange = document.createRange();
      if (hint) hintRange.selectNodeContents(hint);
      amount?.focus();
      const focusShadow = amountShell ? getComputedStyle(amountShell).boxShadow : '';
      const amountFocusStyle = amount ? getComputedStyle(amount) : null;
      return {
        hintBottom: hintRect?.bottom ?? null,
        navTop: navRect?.top ?? null,
        hintText: hint?.textContent.trim() || '',
        hintLineCount: hint ? hintRange.getClientRects().length : 0,
        navColor: darkNav.color,
        navFilter: darkNav.filter,
        navBackgroundImage: navStyle.backgroundImage + ' ' + getComputedStyle(nav, '::before').backgroundImage,
        lightNav,
        darkNav,
        cardImage,
        daySectionImage: daySection ? getComputedStyle(daySection).backgroundImage : '',
        focusShadow,
        amountFocusOutline: amountFocusStyle?.outline || '',
        amountFocusBoxShadow: amountFocusStyle?.boxShadow || '',
        pageWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth
      };
    });
    const navSurfaceIsReadable = (surface) => {
      const alpha = surface.color.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/);
      const opacity = alpha ? Number(alpha[1]) : 1;
      return opacity === 1 || (opacity >= 0.8 && /blur\(/.test(surface.filter));
    };
    check('bottom_nav_glass_surface_keeps_content_obscured', navSurfaceIsReadable(recordViewportAudit.lightNav) && navSurfaceIsReadable(recordViewportAudit.darkNav), JSON.stringify({ light: recordViewportAudit.lightNav, dark: recordViewportAudit.darkNav }));
    check('glass_surfaces_have_layered_highlights', recordViewportAudit.navBackgroundImage.includes('linear-gradient') && recordViewportAudit.cardImage.includes('linear-gradient') && recordViewportAudit.daySectionImage.includes('linear-gradient'), JSON.stringify({ nav: recordViewportAudit.navBackgroundImage, card: recordViewportAudit.cardImage, daySection: recordViewportAudit.daySectionImage }));
    const reducedTransparencySession = await touchPage.context().newCDPSession(touchPage);
    await reducedTransparencySession.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    const reducedTransparencyAudit = await touchPage.evaluate(() => ({
      matchesPreference: window.matchMedia('(prefers-reduced-transparency: reduce)').matches,
      navFilter: getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter,
      dateFilter: getComputedStyle(document.querySelector('.date-disclosure-summary')).backdropFilter,
      daySectionFilter: getComputedStyle(document.querySelector('#recordedDaySectionToggle')).backdropFilter
    }));
    check('reduced_transparency_disables_glass_blur', reducedTransparencyAudit.matchesPreference && [reducedTransparencyAudit.navFilter, reducedTransparencyAudit.dateFilter, reducedTransparencyAudit.daySectionFilter].every((filter) => filter === 'none'), JSON.stringify(reducedTransparencyAudit));
    await reducedTransparencySession.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'no-preference' }] });
    await reducedTransparencySession.detach();
    check('record_privacy_hint_stays_above_bottom_nav', Number.isFinite(recordViewportAudit.hintBottom) && recordViewportAudit.hintBottom <= recordViewportAudit.navTop + 1, JSON.stringify(recordViewportAudit));
    check('record_privacy_hint_is_compact_on_mobile', recordViewportAudit.hintLineCount <= 1, JSON.stringify(recordViewportAudit));
    const focusMetrics = recordViewportAudit.focusShadow.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)\s+0px 0px 0px ([\d.]+)px/);
    check('amount_focus_ring_is_clear_but_not_double_heavy', Boolean(focusMetrics && Number(focusMetrics[1]) <= 0.16 && Number(focusMetrics[2]) <= 2), recordViewportAudit.focusShadow);
    check('amount_input_does_not_draw_a_second_focus_ring', /none/.test(recordViewportAudit.amountFocusOutline) && /none/.test(recordViewportAudit.amountFocusBoxShadow), JSON.stringify({ outline: recordViewportAudit.amountFocusOutline, boxShadow: recordViewportAudit.amountFocusBoxShadow }));
    check('mobile_record_page_has_no_horizontal_overflow', recordViewportAudit.documentWidth <= recordViewportAudit.pageWidth, JSON.stringify(recordViewportAudit));

    const responsiveSizes = [
      { width: 320, height: 700 },
      { width: 360, height: 780 },
      { width: 390, height: 844 },
      { width: 585, height: 1280 }
    ];
    const primaryPages = ['homePage', 'recordPage', 'budgetPage', 'statsPage'];
    for (const size of responsiveSizes) {
      await touchPage.setViewportSize(size);
      for (const theme of ['light', 'dark']) {
        await touchPage.evaluate((selectedTheme) => document.documentElement.setAttribute('data-theme', selectedTheme), theme);
        for (const targetPage of primaryPages) {
          await clickIfPresent(touchPage, '.nav-button[data-page="' + targetPage + '"]');
          const metrics = await touchPage.evaluate(() => ({
            activePage: document.querySelector('.page.active')?.id || '',
            viewportWidth: document.documentElement.clientWidth,
            documentWidth: document.documentElement.scrollWidth
          }));
          check('responsive_width_' + size.width + '_' + theme + '_' + targetPage,
            metrics.activePage === targetPage && metrics.documentWidth <= metrics.viewportWidth, JSON.stringify(metrics));
        }
        await clickIfPresent(touchPage, '.nav-button[data-page="statsPage"]');
        await clickIfPresent(touchPage, '#openInsightButton');
        const insightMetrics = await touchPage.evaluate(() => ({
          activePage: document.querySelector('.page.active')?.id || '',
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth
        }));
        check('responsive_width_' + size.width + '_' + theme + '_insightPage',
          insightMetrics.activePage === 'insightPage' && insightMetrics.documentWidth <= insightMetrics.viewportWidth, JSON.stringify(insightMetrics));
        await clickIfPresent(touchPage, '.nav-button[data-page="budgetPage"]');
        await clickIfPresent(touchPage, '#openBudgetAssistantButton');
        const assistantMetrics = await touchPage.evaluate(() => ({
          activePage: document.querySelector('.page.active')?.id || '',
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth
        }));
        check('responsive_width_' + size.width + '_' + theme + '_budgetAssistantPage',
          assistantMetrics.activePage === 'budgetAssistantPage' && assistantMetrics.documentWidth <= assistantMetrics.viewportWidth, JSON.stringify(assistantMetrics));
      }
    }
    await touchContext.close();

    await clickIfPresent(page, '#openReviewButton');
    const monthlyReview = await page.locator('#reviewSummary').innerText().catch(() => '');
    check('monthly_review_uses_calendar_day_average', monthlyReview.includes(monthAverageText), monthlyReview);
    await clickIfPresent(page, '#reviewConfirm');

    const openedInsight = await clickIfPresent(page, '#openInsightButton');
    const insight = await page.evaluate(() => ({
      active: document.getElementById('insightPage')?.classList.contains('active') || false,
      parentNavActive: document.querySelector('.nav-button[data-page="statsPage"]')?.classList.contains('active') || false,
      body: document.getElementById('insightPage')?.innerText || ''
    }));
    check('insight_opened_from_statistics', openedInsight && insight.active && insight.parentNavActive, JSON.stringify(insight));
    check('insight_has_recorded_basis', /已记录|记账/.test(insight.body), insight.body.slice(0, 240));
    const hasDuplicateInsightGrid = await page.evaluate(() => Boolean(document.querySelector('#insightPage .stats-grid')));
    check('insight_not_duplicate_summary_grid', !hasDuplicateInsightGrid, '');
    const systemSummary = await page.locator('#stageSummaryContent').innerText().catch(() => '');
    check('system_stage_summary_uses_recorded_facts', systemSummary.includes('支出结构') && systemSummary.includes('消费节奏'), systemSummary);
    const legacySummaryState = await page.evaluate(() => ({
      archiveExists: Boolean(document.getElementById('legacySummaryArchive')),
      stored: localStorage.getItem('collegeLifeSummaryV1') || ''
    }));
    check('legacy_manual_summary_removed', !legacySummaryState.archiveExists && !legacySummaryState.stored, JSON.stringify(legacySummaryState));
    await clickIfPresent(page, '#backToStatsButton');

    await clickIfPresent(page, '.nav-button[data-page="recordPage"]');
    const recent20StartsCollapsed = await page.evaluate(() => {
      const body = document.getElementById('recentRecordsSectionBody');
      const toggle = document.getElementById('recentRecordsSectionToggle');
      return Boolean(body && body.hidden && toggle && toggle.getAttribute('aria-expanded') === 'false');
    });
    check('record_recent20_starts_collapsed', recent20StartsCollapsed, '');
    await clickIfPresent(page, '#recentRecordsSectionToggle');
    const today = dateKey(new Date());
    const yesterday = dateKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
    const [yearPart, monthPart, dayPart] = yesterday.split('-');
    const yesterdayLabel = yearPart + '年' + Number(monthPart) + '月' + Number(dayPart) + '日';
    const dateStartsCollapsed = await page.evaluate(() => {
      const disclosure = document.getElementById('expenseDateDisclosure');
      return disclosure && !disclosure.open &&
        document.getElementById('expenseDateSummary')?.textContent.trim().length > 0;
    });
    check('expense_date_starts_collapsed_with_value', dateStartsCollapsed, 'today=' + today);
    const dateSummaryOpened = await clickIfPresent(page, '#expenseDateDisclosure > summary');
    const dateInputOpened = dateSummaryOpened && await page.locator('#expenseDateDisclosure').evaluate((el) => el.open);
    check('expense_date_expands_on_summary', dateInputOpened, 'open=' + dateInputOpened);
    await page.locator('#expenseDate').fill(yesterday);
    const dateAfterSelection = await page.evaluate(() => ({
      open: document.getElementById('expenseDateDisclosure')?.open,
      value: document.getElementById('expenseDate').value,
      summary: document.getElementById('expenseDateSummary')?.textContent.trim() || ''
    }));
    check('expense_date_updates_summary_and_collapses', !dateAfterSelection.open &&
      dateAfterSelection.value === yesterday && dateAfterSelection.summary === yesterdayLabel, JSON.stringify(dateAfterSelection));
    const emergencyCategoryText = await page.locator('[data-category="应急支出"]').innerText();
    check('emergency_category_icon_renders_without_missing_glyph', emergencyCategoryText.includes('⚠️'), emergencyCategoryText);
    const categoryExpectations = {
      '正餐': ['早餐', '午餐', '晚餐', '其他'],
      '非正餐': ['烘焙面包', '便利店'],
      '娱乐消费': ['电影演出', '运动健身', 'KTV桌游'],
      '学习成长': ['文具用品', '电子资料', '学习软件', '技能培训'],
      '固定支出': ['交通出行', '日用品', '个人护理', '服饰鞋包', '数码配件', '宿舍用品'],
      '应急支出': ['就医购药', '紧急出行']
    };
    for (const [parent, expectedChildren] of Object.entries(categoryExpectations)) {
      await clickIfPresent(page, '[data-category="' + parent + '"]');
      const availableChildren = await page.locator('[data-subcategory]').allTextContents();
      check('category_children_' + parent, expectedChildren.every((child) => availableChildren.includes(child)),
        'expected=' + expectedChildren.join(',') + '; actual=' + availableChildren.join(','));
    }
    const selectableChildren = [
      ['非正餐', '烘焙面包'],
      ['娱乐消费', '电影演出'],
      ['学习成长', '文具用品'],
      ['固定支出', '交通出行'],
      ['应急支出', '就医购药']
    ];
    for (const [parent, child] of selectableChildren) {
      await clickIfPresent(page, '[data-category="' + parent + '"]');
      await clickIfPresent(page, '[data-subcategory="' + child + '"]');
      const selected = await page.locator('[data-subcategory="' + child + '"]').getAttribute('aria-pressed');
      check('category_selectable_' + child, selected === 'true', 'aria-pressed=' + selected);
    }
    await clickIfPresent(page, '[data-category="非正餐"]');
    const touchTargets = await page.evaluate(() => {
      const heightOf = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return 0;
        const minHeight = parseFloat(getComputedStyle(element).minHeight) || 0;
        return Math.max(minHeight, element.getBoundingClientRect().height);
      };
      return {
        delete: heightOf('.delete-button'),
        quickNote: heightOf('.quick-note-button'),
        suggestion: heightOf('.suggestion-action')
      };
    });
    check('primary_touch_targets_are_at_least_44', touchTargets.delete >= 44 && touchTargets.quickNote >= 44 && touchTargets.suggestion >= 44, JSON.stringify(touchTargets));
    const newSubcategoryExists = await page.locator('[data-subcategory="烘焙面包"]').count().catch(() => 0);
    check('new_nonmeal_child_available', newSubcategoryExists === 1, 'count=' + newSubcategoryExists);
    if (newSubcategoryExists) {
      await page.locator('[data-subcategory="烘焙面包"]').click();
      await page.locator('#amountInput').fill('8.50');
      const acceptLateNight = (dialog) => dialog.accept();
      page.on('dialog', acceptLateNight);
      await page.locator('#expenseForm button[type="submit"]').click();
      page.off('dialog', acceptLateNight);
      const savedChild = await page.evaluate(() => {
        const rows = JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]');
        return rows.find((item) => item.subcategory === '烘焙面包');
      });
      check('new_child_saved_under_nonmeal', Boolean(savedChild && savedChild.category === '非正餐' && savedChild.amount === 8.5 && savedChild.date === yesterday), JSON.stringify(savedChild));
      const satisfactionChoice = page.locator('#satisfactionModal:not([hidden]) [data-satisfaction="neutral"]');
      if (await satisfactionChoice.count() || await page.locator('#satisfactionModal').waitFor({ state: 'visible', timeout: 800 }).then(() => true).catch(() => false)) {
        await page.locator('#satisfactionModal [data-satisfaction="neutral"]').click({ timeout: 1500 });
      }
      if (await page.locator('#impulseModal:not([hidden])').count()) {
        await page.locator('#impulseCancel').click({ timeout: 1500 });
      }
      const recentBodyHidden = await page.evaluate(() => document.getElementById('recentRecordsSectionBody')?.hidden);
      if (recentBodyHidden) await clickIfPresent(page, '#recentRecordsSectionToggle');
      const savedRowDelete = page.locator('#expenseList .record-item').filter({ hasText: '烘焙面包' }).locator('[data-delete-id]');
      page.once('dialog', (dialog) => dialog.accept());
      if (await savedRowDelete.count()) {
        await savedRowDelete.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
        await savedRowDelete.click({ timeout: 3000 });
      } else {
        check('expense_delete_still_works', false, 'saved row not visible');
      }
      const childAfterDelete = await page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]').some((item) => item.subcategory === '烘焙面包'));
      check('expense_delete_still_works', !childAfterDelete, '');
      const legacyExpenseAfterActions = await page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]').find((item) => item.id === 'legacy-shopping'));
      check('legacy_expense_data_preserved', Boolean(legacyExpenseAfterActions && legacyExpenseAfterActions.category === '购物消费' && legacyExpenseAfterActions.subcategory === '服饰鞋包' && legacyExpenseAfterActions.amount === 5), JSON.stringify(legacyExpenseAfterActions));
    } else {
      check('new_child_saved_under_nonmeal', false, 'category button unavailable');
      check('expense_delete_still_works', false, 'new category not available');
      check('legacy_expense_data_preserved', false, 'new category not available');
    }

    await clickIfPresent(page, '.nav-button[data-page="budgetPage"]');
    const openedAssistant = await clickIfPresent(page, '#openBudgetAssistantButton');
    check('assistant_opened_from_budget', openedAssistant && await page.locator('#budgetAssistantPage.active').count() === 1, '');
    const assistantParentActive = await page.locator('.nav-button[data-page="budgetPage"].active').count();
    check('assistant_keeps_budget_parent_active', assistantParentActive === 1, 'active=' + assistantParentActive);
    await clickIfPresent(page, '#backToBudgetButton');

    await page.evaluate(() => {
      document.querySelectorAll('[data-theme]').forEach((button) => {
        if (button.getAttribute('data-theme') === 'dark') button.click();
      });
    });
    const darkState = await page.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-theme'),
      page: getComputedStyle(document.documentElement).getPropertyValue('--page').trim(),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      placeholderColor: getComputedStyle(document.getElementById('expenseNote'), '::placeholder').color,
      batteryLabel: document.getElementById('unexpectedBudgetBattery')?.textContent || '',
      healthText: document.querySelector('#budgetHealthList .health-item')?.textContent || '',
      healthMarkerColor: document.querySelector('#budgetHealthList .health-item')
        ? getComputedStyle(document.querySelector('#budgetHealthList .health-item'), '::before').backgroundColor
        : ''
    }));
    check('dark_mode_remains_available', darkState.theme === 'dark' && darkState.page === '#101820', JSON.stringify(darkState));
    check('dark_mode_controls_and_statuses_are_legible', darkState.colorScheme === 'dark' &&
      darkState.placeholderColor !== 'rgba(0, 0, 0, 0)' &&
      !/[█░]/.test(darkState.batteryLabel) &&
      !/[🟢🟡🔴🚨]/u.test(darkState.healthText) &&
      darkState.healthMarkerColor !== 'rgba(0, 0, 0, 0)', JSON.stringify(darkState));

    const legacyAfterActions = await page.evaluate(() => ({
      achievement: localStorage.getItem('collegeLifeAchievementsV1'),
      level: localStorage.getItem('collegeLifeLevelV1'),
      timeline: localStorage.getItem('collegeLifeTimelineV1'),
      challenges: localStorage.getItem('collegeLifeChallengesV1'),
      prefs: localStorage.getItem('collegeLifeAchievementPrefsV1')
    }));
    check('legacy_data_unchanged_after_navigation_and_entry', legacyAfterActions.achievement === achievementSentinel &&
      legacyAfterActions.level === levelSentinel &&
      legacyAfterActions.timeline === '[{"id":"legacy","title":"preserve"}]' &&
      legacyAfterActions.challenges === '{"pickedId":"legacy"}' &&
      legacyAfterActions.prefs === '{"favorites":["legacy"]}', JSON.stringify(legacyAfterActions));
    await clickIfPresent(page, '.nav-button[data-page="budgetPage"]');
    const backupDownloadPromise = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
    const backupExportClicked = await clickIfPresent(page, '#exportBackupButton');
    const backupDownload = backupExportClicked ? await backupDownloadPromise : null;
    let backupLegacyPreserved = false;
    if (backupDownload) {
      const backupPath = await backupDownload.path();
      const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
      backupLegacyPreserved = backup.data.collegeLifeAchievementsV1 === achievementSentinel &&
        backup.data.collegeLifeLevelV1 === levelSentinel;
    }
    check('backup_export_keeps_legacy_achievement_data', backupLegacyPreserved, backupDownload ? backupDownload.suggestedFilename() : 'no download');
    await context.close();

    const emptyContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const emptyPage = await openApp(emptyContext, {
      collegeLifeExpensesV1: '[]',
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings),
      collegeLifeBudgetAnalysisV1: JSON.stringify({
        monthKey: new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2, '0'),
        suggestions: [{ key: 'nonmeal', current: 100, suggested: 120 }]
      })
    });
    await clickIfPresent(emptyPage, '.nav-button[data-page="statsPage"]');
    const emptyMonthStats = await emptyPage.evaluate(() => ({
      month: document.getElementById('statsMonthSpent')?.textContent.trim() || '',
      count: document.getElementById('statsRecordedExpenseCount')?.textContent.trim() || '',
      average: document.getElementById('statsRecordedDayAverage')?.textContent.trim() || '',
      trendRows: document.querySelectorAll('#recordedDayTrend [data-date]').length,
      forecast: document.getElementById('forecastBigRemaining')?.textContent.trim() || '',
      healthScore: document.getElementById('financialHealthScore')?.textContent.trim() || '',
      homeToday: document.getElementById('homeTodaySpent')?.textContent.trim() || '',
      homeWeek: document.getElementById('homeWeekSpent')?.textContent.trim() || '',
      homeMonth: document.getElementById('homeMonthSpent')?.textContent.trim() || '',
      statsWeek: document.getElementById('statsWeekSpent')?.textContent.trim() || ''
    }));
    check('stats_empty_month_has_no_invented_values', emptyMonthStats.month === '暂无记录' && emptyMonthStats.count === '0 笔' && emptyMonthStats.average === '暂无记录' && emptyMonthStats.trendRows === 0 && emptyMonthStats.forecast === '暂无数据' && emptyMonthStats.healthScore === '—', JSON.stringify(emptyMonthStats));
    check('empty_home_periods_match_stats', emptyMonthStats.homeToday === '尚未记录' && emptyMonthStats.homeWeek === '尚未记录' && emptyMonthStats.statsWeek === '尚未记录' && emptyMonthStats.homeMonth === '暂无记录', JSON.stringify(emptyMonthStats));
    await clickIfPresent(emptyPage, '.nav-button[data-page="budgetPage"]');
    const emptyAssistantOpened = await clickIfPresent(emptyPage, '#openBudgetAssistantButton');
    const emptyAssistantText = await emptyPage.locator('#budgetAssistantPage').innerText().catch(() => '');
    const emptySuggestionCount = await emptyPage.locator('#budgetSuggestions .suggestion-item').count().catch(() => 0);
    check('assistant_requires_history', emptyAssistantOpened && emptySuggestionCount === 0 && /依据不足|暂无足够/.test(emptyAssistantText), emptyAssistantText.slice(0, 240));
    const refreshedAnalysis = await emptyPage.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeBudgetAnalysisV1') || '{}'));
    check('assistant_replaces_legacy_analysis_format', refreshedAnalysis.version === 2 && refreshedAnalysis.status === 'insufficient' && refreshedAnalysis.suggestions.length === 0, JSON.stringify(refreshedAnalysis));
    await emptyContext.close();

    const unsafeCategory = '<img src=x onerror="window.__unsafeCategoryExecuted=true">';
    const safeRenderContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const safeRenderPage = await openApp(safeRenderContext, {
      collegeLifeExpensesV1: JSON.stringify([
        { id: 'legacy-unusual-category', amount: 8, category: unsafeCategory, date: dateKey(new Date()), note: '', createdAt: '' }
      ]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    });
    const unsafeCategoryRenderedSafely = await safeRenderPage.evaluate((expectedText) => ({
      categoryText: document.getElementById('homeRecentRecords')?.textContent || '',
      insertedImages: document.querySelectorAll('#homeRecentRecords img').length,
      executed: Boolean(window.__unsafeCategoryExecuted),
      expectedText
    }), unsafeCategory);
    check('home_recent_legacy_category_is_rendered_as_text', unsafeCategoryRenderedSafely.categoryText.includes(unsafeCategory) &&
      unsafeCategoryRenderedSafely.insertedImages === 0 && !unsafeCategoryRenderedSafely.executed, JSON.stringify(unsafeCategoryRenderedSafely));
    await safeRenderContext.close();

    const weekContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const weekExpense = [{ id: 'week-review-entry', amount: 23.45, category: '正餐', subcategory: '午餐', date: dateKey(new Date()), note: '', createdAt: '' }];
    const weekPage = await openApp(weekContext, {
      collegeLifeExpensesV1: JSON.stringify(weekExpense),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    });
    await clickIfPresent(weekPage, '.nav-button[data-page="statsPage"]');
    const weekReviewButtonClicked = await clickIfPresent(weekPage, '#openWeekReviewButton');
    const weekModalOpen = await weekPage.evaluate(() => !document.getElementById('weekReviewModal').hidden);
    check('weekly_review_modal_opens', weekReviewButtonClicked && weekModalOpen, 'clicked=' + weekReviewButtonClicked + '; open=' + weekModalOpen);
    const weeklyReview = await weekPage.locator('#weekReviewSummary').innerText().catch(() => '');
    check('weekly_review_uses_calendar_day_average', /日均（按7个自然日）\s*¥3\.35/.test(weeklyReview), weeklyReview);
    await clickIfPresent(weekPage, '#weekReviewConfirm');
    const weekReviewSaved = await weekPage.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeReviewHistoryV1') || '[]').some((item) => Boolean(item.week)));
    check('weekly_review_persistence_kept', weekReviewSaved, '');
    await weekContext.close();

    const previousExpenses = [
      { id: 'prior-1', amount: 150, category: '非正餐', subcategory: '奶茶饮料', date: monthOffset(1, 10), note: '', createdAt: '' },
      { id: 'prior-2', amount: 160, category: '非正餐', subcategory: '奶茶饮料', date: monthOffset(2, 10), note: '', createdAt: '' }
    ];
    const zeroBudgetSettings = { ...baseSettings, nonmeal: 0 };
    const zeroBudgetContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const zeroBudgetPage = await openApp(zeroBudgetContext, {
      collegeLifeExpensesV1: JSON.stringify(previousExpenses),
      collegeLifeBudgetSettingsV2: JSON.stringify(zeroBudgetSettings)
    });
    await clickIfPresent(zeroBudgetPage, '.nav-button[data-page="budgetPage"]');
    await clickIfPresent(zeroBudgetPage, '#openBudgetAssistantButton');
    const zeroBudgetText = await zeroBudgetPage.locator('#budgetAssistantPage').innerText().catch(() => '');
    check('assistant_zero_budget_is_unset_not_zero_percent', /尚未设置预算/.test(zeroBudgetText) && !/0%/.test(zeroBudgetText), zeroBudgetText.slice(0, 240));
    await zeroBudgetContext.close();

    const assistantContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const assistantPage = await openApp(assistantContext, {
      collegeLifeExpensesV1: JSON.stringify(previousExpenses),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    });
    const assistantPageErrors = [];
    assistantPage.on('pageerror', (error) => assistantPageErrors.push(String(error)));
    await clickIfPresent(assistantPage, '.nav-button[data-page="budgetPage"]');
    await clickIfPresent(assistantPage, '#openBudgetAssistantButton');
    const suggestion = assistantPage.locator('#budgetSuggestions [data-suggestion-key="nonmeal"]');
    const suggestionCount = await suggestion.count().catch(() => 0);
    const suggestionText = suggestionCount ? await suggestion.innerText() : '';
    check('assistant_shows_real_monthly_basis', suggestionCount === 1 && suggestionText.includes('¥150.00') && suggestionText.includes('¥160.00'), suggestionText);
    const beforeHistory = await assistantPage.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeBudgetHistoryV1') || '[]').length);
    const applied = await clickIfPresent(assistantPage, '#budgetSuggestions [data-apply-key="nonmeal"]');
    const afterApply = await assistantPage.evaluate(() => ({
      settings: JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2') || '{}'),
      history: JSON.parse(localStorage.getItem('collegeLifeBudgetHistoryV1') || '[]'),
      suggestion: JSON.parse(localStorage.getItem('collegeLifeBudgetAnalysisV1') || '{}').suggestions?.find((item) => item.key === 'nonmeal') || null,
      assistantActive: document.getElementById('budgetAssistantPage')?.classList.contains('active'),
      buttonCount: document.querySelectorAll('#budgetSuggestions [data-apply-key="nonmeal"]').length,
      cardText: document.querySelector('#budgetSuggestions [data-suggestion-key="nonmeal"]')?.innerText || ''
    }));
    check('assistant_single_apply_updates_budget_history', applied && afterApply.settings.nonmeal > 100 && afterApply.history.length === beforeHistory + 1, JSON.stringify(afterApply));
    const reapplyButtonCount = afterApply.buttonCount;
    const secondApply = await clickIfPresent(assistantPage, '#budgetSuggestions [data-apply-key="nonmeal"]');
    const afterSecondApply = await assistantPage.evaluate(() => ({
      settings: JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2') || '{}'),
      history: JSON.parse(localStorage.getItem('collegeLifeBudgetHistoryV1') || '[]')
    }));
    check('assistant_marks_adopted_suggestion', Boolean(afterApply.suggestion?.applied) && reapplyButtonCount === 0,
      'applied=' + Boolean(afterApply.suggestion?.applied) + '; buttonCount=' + reapplyButtonCount + '; active=' + afterApply.assistantActive + '; pageErrors=' + assistantPageErrors.join(' | ') + '; card=' + afterApply.cardText);
    check('assistant_cannot_apply_same_suggestion_twice', afterSecondApply.settings.nonmeal === afterApply.settings.nonmeal && afterSecondApply.history.length === afterApply.history.length, JSON.stringify({ secondApply, afterSecondApply }));
    await assistantContext.close();

    const fundContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const todayKey = dateKey(new Date());
    const legacyLedger = JSON.stringify({
      version: 1,
      entries: [
        { id: 'f1', amount: 500, type: '存入', source: 'external', destination: 'reserve', date: todayKey, note: '家长转入' },
        { id: 'f2', amount: 100, type: '资金划转', source: 'living', destination: 'reserve', date: todayKey, note: '' },
        { id: 'f3', amount: 30, type: '用于应急消费', source: 'reserve', destination: 'expense', expenseId: 'e-legacy', date: todayKey, note: '' }
      ]
    });
    const fundPage = await openApp(fundContext, {
      collegeLifeBudgetSettingsV2: JSON.stringify(Object.assign({}, baseSettings, { living: 2000, emergencyReserve: 500 })),
      collegeLifeFundLedgerV1: legacyLedger,
      collegeLifeExpensesV1: JSON.stringify([
        { id: 'e-legacy', amount: 30, category: '应急支出', subcategory: '就医购药', date: todayKey, note: '', createdAt: '', funding: 'reserve' }
      ])
    }, false);
    await fundPage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await fundPage.waitForFunction(() => document.getElementById('disposableRemaining')?.textContent.includes('1970.00'), null, { timeout: 4000 }).catch(() => {});
    const reserveRemoved = await fundPage.evaluate(() => ({
      button: !!document.getElementById('openReserveButton'),
      page: !!document.getElementById('reservePage'),
      input: !!document.getElementById('emergencyReserveInput'),
      backup: !!localStorage.getItem('collegeLifeFundLedgerV1BackupBeforeReserveRemoval'),
      ledgerKey: localStorage.getItem('collegeLifeFundLedgerV1'),
      summary: JSON.parse(localStorage.getItem('collegeLifeReserveRemovalV1') || 'null'),
      available: document.getElementById('disposableRemaining')?.textContent || '',
      emergencyUsed: document.getElementById('unexpectedBudgetUsed')?.textContent || ''
    }));
    check('reserve_feature_is_removed', !reserveRemoved.button && !reserveRemoved.page && !reserveRemoved.input, JSON.stringify(reserveRemoved));
    check('legacy_ledger_backed_up_once', reserveRemoved.backup && reserveRemoved.ledgerKey === null && reserveRemoved.summary && reserveRemoved.summary.legacyReserveBalance === 570 && reserveRemoved.summary.reserveFundedCount === 1, JSON.stringify(reserveRemoved.summary));
    check('legacy_reserve_spend_counts_in_living_cash', reserveRemoved.available.includes('1970.00') && reserveRemoved.emergencyUsed.includes('30.00'), JSON.stringify(reserveRemoved));
    const summaryBeforeReload = reserveRemoved.summary;
    await fundPage.reload({ waitUntil: 'domcontentloaded' });
    await fundPage.waitForFunction(() => document.querySelector('.page.active') !== null);
    await fundPage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await fundPage.waitForFunction(() => document.getElementById('disposableRemaining')?.textContent.includes('1970.00'), null, { timeout: 4000 }).catch(() => {});
    const afterReload = await fundPage.evaluate(() => ({
      backup: !!localStorage.getItem('collegeLifeFundLedgerV1BackupBeforeReserveRemoval'),
      ledgerKey: localStorage.getItem('collegeLifeFundLedgerV1'),
      summary: JSON.parse(localStorage.getItem('collegeLifeReserveRemovalV1') || 'null'),
      available: document.getElementById('disposableRemaining')?.textContent || ''
    }));
    check('reserve_migration_is_not_repeated', afterReload.backup && afterReload.ledgerKey === null && afterReload.summary && afterReload.summary.time === summaryBeforeReload.time && afterReload.available.includes('1970.00'), JSON.stringify(afterReload));
    await clickIfPresent(fundPage, '.nav-button[data-page="recordPage"]');
    await clickIfPresent(fundPage, '[data-category="应急支出"]');
    await clickIfPresent(fundPage, '[data-subcategory="就医购药"]');
    await fundPage.locator('#amountInput').fill('40');
    await fundPage.locator('#expenseForm button[type="submit"]').click();
    await fundPage.waitForFunction(() => document.getElementById('disposableRemaining')?.textContent.includes('1930.00'), null, { timeout: 4000 }).catch(() => {});
    const afterReservePay = await fundPage.evaluate(() => {
      const expenses = JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]');
      return {
        count: expenses.length,
        fundingFields: expenses.filter((item) => 'funding' in item).length,
        available: document.getElementById('disposableRemaining').textContent,
        emergencyUsed: document.getElementById('unexpectedBudgetUsed').textContent,
        emergencyRemaining: document.getElementById('unexpectedBudgetRemaining').textContent
      };
    });
    check('emergency_spend_reduces_living_cash_once', afterReservePay.count === 2 && afterReservePay.fundingFields === 1 && afterReservePay.available.includes('1930.00') && afterReservePay.emergencyUsed.includes('70.00') && afterReservePay.emergencyRemaining.includes('30.00'), JSON.stringify(afterReservePay));
    await clickIfPresent(fundPage, '.nav-button[data-page="budgetPage"]');
    await fundPage.locator('#unexpectedBudgetInput').fill('300');
    await fundPage.locator('#unexpectedBudgetInput').dispatchEvent('change');
    const emergencyBudgetSaved = await fundPage.evaluate(() => ({
      settings: JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2') || '{}'),
      remaining: document.getElementById('unexpectedBudgetRemaining')?.textContent || ''
    }));
    check('emergency_budget_is_editable_like_other_budgets', emergencyBudgetSaved.settings.unexpected === 300 && !('emergencyReserve' in emergencyBudgetSaved.settings), JSON.stringify(emergencyBudgetSaved));
    await fundContext.close();

    const analysisContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await analysisContext.addInitScript(() => {
      const fixed = new Date(2024, 2, 10, 12, 0, 0).getTime();
      const OriginalDate = Date;
      function FrozenDate(...args) {
        if (args.length === 0) return new OriginalDate(fixed);
        return new OriginalDate(...args);
      }
      FrozenDate.now = () => fixed;
      FrozenDate.parse = OriginalDate.parse;
      FrozenDate.UTC = OriginalDate.UTC;
      FrozenDate.prototype = OriginalDate.prototype;
      window.Date = FrozenDate;
    });
    const analysisPage = await openApp(analysisContext, {
      collegeLifeExpensesV1: JSON.stringify([
        { id: 'leap', amount: 12, category: '非正餐', subcategory: '奶茶饮料', date: '2024-02-29', note: '', createdAt: '' },
        { id: 'feb', amount: 12, category: '非正餐', subcategory: '奶茶饮料', date: '2024-02-10', note: '', createdAt: '' },
        { id: 'feb-fixed-a', amount: 200, category: '固定支出', subcategory: '交通出行', date: '2024-02-02', note: '', createdAt: '' },
        { id: 'feb-fixed-b', amount: 90, category: '固定支出', subcategory: '交通出行', date: '2024-02-03', note: '', createdAt: '' },
        { id: 'feb-em-a', amount: 70, category: '应急支出', subcategory: '就医购药', date: '2024-02-02', note: '', createdAt: '' },
        { id: 'feb-em-b', amount: 80, category: '应急支出', subcategory: '就医购药', date: '2024-02-03', note: '', createdAt: '' },
        { id: 'feb-em-c', amount: 70, category: '应急支出', subcategory: '就医购药', date: '2024-02-10', note: '', createdAt: '' },
        { id: 'jan-fixed-a', amount: 40, category: '固定支出', subcategory: '交通出行', date: '2024-01-02', note: '', createdAt: '' },
        { id: 'jan-fixed-b', amount: 40, category: '固定支出', subcategory: '交通出行', date: '2024-01-03', note: '', createdAt: '' },
        { id: 'meal', amount: 20, category: '正餐', subcategory: '午餐', date: '2024-03-01', note: '', createdAt: '' },
        { id: 'tea1', amount: 8, category: '非正餐', subcategory: '奶茶饮料', date: '2024-03-02', note: '', createdAt: '' },
        { id: 'tea2', amount: 8, category: '非正餐', subcategory: '奶茶饮料', date: '2024-03-02', note: '', createdAt: '' },
        { id: 'tea3', amount: 8, category: '非正餐', subcategory: '奶茶饮料', date: '2024-03-03', note: '', createdAt: '' },
        { id: 'tea4', amount: 8, category: '非正餐', subcategory: '奶茶饮料', date: '2024-03-09', note: '', createdAt: '' },
        { id: 'year-a', amount: 40, category: '娱乐消费', subcategory: '社交活动', date: '2023-12-31', note: '', createdAt: '' },
        { id: 'year-b', amount: 10, category: '娱乐消费', subcategory: '社交活动', date: '2024-01-15', note: '', createdAt: '' }
      ]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await analysisPage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await clickIfPresent(analysisPage, '.nav-button[data-page="statsPage"]');
    await analysisPage.evaluate(() => {
      const body = document.getElementById('periodSectionBody');
      if (body && body.hidden) document.getElementById('periodSectionToggle')?.click();
    });
    await analysisPage.locator('#statsPeriodSelect').waitFor({ state: 'visible', timeout: 4000 });
    await analysisPage.locator('#statsPeriodSelect').selectOption('lastMonth');
    const february = await analysisPage.evaluate(() => ({
      range: document.getElementById('statsPeriodRange').textContent,
      spent: document.getElementById('statsPeriodSummary').textContent,
      leapListed: document.getElementById('statsTrend30').textContent.includes('2024-02-29'),
      missingMonth: document.getElementById('statsMonthTrend').textContent.includes('2023-10') && document.getElementById('statsMonthTrend').textContent.includes('暂无记录') && !document.getElementById('statsMonthTrend').textContent.includes('2023-10 ¥0.00')
    }));
    check('last_month_includes_leap_day_and_not_march', february.range.includes('2024-02-01') && february.range.includes('2024-02-29') && february.spent.includes('534.00') && !february.spent.includes('2024-03-01'), JSON.stringify(february));
    check('recent_30_days_cross_month_and_empty_month_is_not_zero', february.leapListed && february.missingMonth, JSON.stringify(february));
    await analysisPage.locator('#statsPeriodSelect').selectOption('month');
    const march = await analysisPage.evaluate(() => ({
      spent: document.getElementById('statsPeriodSummary').textContent,
      frequent: document.getElementById('statsFrequent').textContent,
      anomaly: document.getElementById('statsAnomaly').textContent,
      nonmeal: document.getElementById('statsNonmeal').textContent
    }));
    check('month_to_date_matches_recorded_entries', march.spent.includes('52.00') && march.spent.includes('5 笔') && march.spent.includes('完整自然日') && march.spent.includes('10 天'), JSON.stringify(march));
    check('frequent_small_spend_uses_real_counts', march.frequent.includes('奶茶饮料') && march.frequent.includes('4 笔') && march.frequent.includes('32.00'), JSON.stringify(march));
    check('thin_history_does_not_call_spend_abnormal', march.anomaly.includes('请核对是否重复记账') && march.nonmeal.includes('较上期'), JSON.stringify(march));
    check('milk_tea_stays_under_nonmeal_in_period', march.nonmeal.includes('奶茶饮料') && march.nonmeal.includes('占非正餐'), JSON.stringify(march));
    await analysisPage.locator('#statsPeriodSelect').selectOption('custom');
    await analysisPage.locator('#statsRangeStart').fill('2023-12-31');
    await analysisPage.locator('#statsRangeEnd').fill('2024-01-15');
    await analysisPage.locator('#statsRangeApply').click();
    const yearSpan = await analysisPage.locator('#statsPeriodSummary').innerText();
    check('custom_range_crosses_year', yearSpan.includes('130.00'), yearSpan.slice(0, 180));
    await analysisPage.locator('#statsRangeStart').fill('2024-03-09');
    await analysisPage.locator('#statsRangeEnd').fill('2024-03-01');
    await analysisPage.locator('#statsRangeApply').click();
    const invalidRange = await analysisPage.locator('#statsPeriodRange').innerText();
    check('custom_range_rejects_reversed_dates', invalidRange.includes('开始日期不能晚于结束日期'), invalidRange);
    await analysisPage.locator('#statsPeriodSelect').selectOption('lastMonth');
    await analysisPage.locator('[data-day-detail="2024-03-02"]').click();
    const dayDetail = await analysisPage.locator('[data-day-detail="2024-03-02"] + .day-detail-panel').innerText();
    check('day_click_shows_category_breakdown', dayDetail.includes('奶茶饮料') && dayDetail.includes('16.00'), dayDetail);
    const twoMonths = await analysisPage.locator('#statsMonthCompare').innerText();
    check('two_complete_months_are_listed', twoMonths.includes('2024-02') && twoMonths.includes('2024-01') && twoMonths.includes('534.00'), twoMonths.slice(0, 180));
    await analysisPage.locator('[data-month-span="6"]').click();
    const sixMonths = await analysisPage.locator('#statsMonthCompare').innerText();
    check('six_complete_months_keep_empty_months', sixMonths.includes('2023-09') && sixMonths.includes('暂无记录') && !sixMonths.includes('2023-09 ¥0.00'), sixMonths.slice(0, 220));
    const februaryNotes = await analysisPage.locator('#statsAnomaly').innerText();
    check('distribution_notes_cover_outlier_fixed_and_emergency', februaryNotes.includes('单笔偏离中位数') && februaryNotes.includes('固定支出变动') && februaryNotes.includes('应急支出集中'), februaryNotes.slice(0, 240));
    const shotDir = path.join(ROOT, 'work', 'period-shots');
    fs.mkdirSync(shotDir, { recursive: true });
    for (const width of [320, 360, 390, 1280]) {
      await analysisPage.setViewportSize({ width, height: width >= 1280 ? 900 : 844 });
      for (const theme of ['light', 'dark']) {
        await analysisPage.evaluate((nextTheme) => document.documentElement.setAttribute('data-theme', nextTheme), theme);
        const card = analysisPage.locator('section[aria-labelledby="periodAnalysisTitle"]');
        await card.scrollIntoViewIfNeeded();
        const fit = await analysisPage.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          tip: getComputedStyle(document.querySelector('.period-tip')).position
        }));
        check('period_layout_' + theme + '_' + width, fit.scrollWidth <= fit.clientWidth + 1 && fit.tip === 'absolute', JSON.stringify(fit));
        await card.screenshot({ path: path.join(shotDir, theme + '-' + width + '.png') });
      }
    }
    await analysisContext.close();

    // Storage failure regression: failed writes must not look like successful saves.
    const expenseFailureContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const expenseFailurePage = await openApp(expenseFailureContext, {
      collegeLifeExpensesV1: JSON.stringify([]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await expenseFailurePage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await clickIfPresent(expenseFailurePage, '.nav-button[data-page="recordPage"]');
    await clickIfPresent(expenseFailurePage, '[data-category="非正餐"]');
    await clickIfPresent(expenseFailurePage, '[data-subcategory="奶茶饮料"]');
    await expenseFailurePage.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'collegeLifeExpensesV1') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem.call(this, key, value);
      };
    });
    await expenseFailurePage.locator('#amountInput').fill('12');
    await expenseFailurePage.locator('#expenseForm button[type="submit"]').click();
    const expenseFailureState = await expenseFailurePage.evaluate(() => ({
      amount: document.getElementById('amountInput').value,
      saved: JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]').length,
      toast: document.getElementById('toast')?.textContent || ''
    }));
    check('storage_failure_does_not_report_expense_saved',
      expenseFailureState.saved === 0 && expenseFailureState.amount === '12' &&
      expenseFailureState.toast.includes('浏览器存储不可用'),
      JSON.stringify(expenseFailureState));
    await expenseFailureContext.close();

    const deleteFailureContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const deleteFailurePage = await openApp(deleteFailureContext, {
      collegeLifeExpensesV1: JSON.stringify([{
        id: 'storage-delete-protected',
        amount: 18,
        category: '固定支出',
        subcategory: '日用品',
        satisfaction: '',
        date: dateKey(new Date()),
        note: '',
        createdAt: new Date().toISOString()
      }]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await deleteFailurePage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await clickIfPresent(deleteFailurePage, '.nav-button[data-page="recordPage"]');
    await clickIfPresent(deleteFailurePage, '#recentRecordsSectionToggle');
    deleteFailurePage.on('dialog', (dialog) => dialog.accept());
    await deleteFailurePage.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'collegeLifeExpensesV1') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem.call(this, key, value);
      };
    });
    await deleteFailurePage.locator('#expenseList [data-delete-id="storage-delete-protected"]').click();
    const deleteFailureState = await deleteFailurePage.evaluate(() => ({
      stored: JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]').length,
      visible: document.querySelectorAll('#expenseList [data-record-id="storage-delete-protected"]').length,
      toast: document.getElementById('toast')?.textContent || ''
    }));
    check('storage_failure_rolls_back_expense_delete',
      deleteFailureState.stored === 1 && deleteFailureState.visible === 1 &&
      deleteFailureState.toast.includes('浏览器存储不可用'),
      JSON.stringify(deleteFailureState));
    await deleteFailureContext.close();

    const budgetFailureContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const budgetFailurePage = await openApp(budgetFailureContext, {
      collegeLifeExpensesV1: JSON.stringify([]),
      collegeLifeBudgetSettingsV2: JSON.stringify(baseSettings)
    }, false);
    await budgetFailurePage.evaluate(() => document.getElementById('splashScreen')?.remove());
    await clickIfPresent(budgetFailurePage, '.nav-button[data-page="budgetPage"]');
    await budgetFailurePage.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'collegeLifeBudgetSettingsV2') {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return originalSetItem.call(this, key, value);
      };
    });
    const livingBudgetInput = budgetFailurePage.locator('[data-setting="living"]');
    await livingBudgetInput.fill('2500');
    await livingBudgetInput.dispatchEvent('change');
    const budgetFailureState = await budgetFailurePage.evaluate(() => ({
      input: document.querySelector('[data-setting="living"]')?.value || '',
      stored: JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2') || '{}').living,
      toast: document.getElementById('toast')?.textContent || ''
    }));
    check('storage_failure_restores_last_saved_budget',
      budgetFailureState.stored === baseSettings.living &&
      budgetFailureState.input === baseSettings.living.toFixed(2) &&
      budgetFailureState.toast.includes('浏览器存储不可用'),
      JSON.stringify(budgetFailureState));
    await budgetFailureContext.close();

    const failed = results.filter((item) => !item.pass);
    console.log(JSON.stringify({ root: ROOT, passed: results.length - failed.length, failed: failed.length, results }, null, 2));
    process.exitCode = failed.length ? 1 : 0;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error('E2E_FATAL', error);
  process.exitCode = 1;
});
