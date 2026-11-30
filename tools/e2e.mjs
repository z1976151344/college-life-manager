import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/HW/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EDGE = process.env.COLLEGE_LIFE_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.png': 'image/png',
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
    Object.entries(seedData || {}).forEach(([key, value]) => localStorage.setItem(key, value));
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
    executablePath: EDGE,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu']
  });

  try {
    const now = new Date();
    const recordDays = now.getDate() > 5 ? [1, 3] : [10, 12];
    const firstDate = dateKey(new Date(now.getFullYear(), now.getMonth(), recordDays[0]));
    const secondDate = dateKey(new Date(now.getFullYear(), now.getMonth(), recordDays[1]));
    const achievementSentinel = '{"preserve":"legacy-achievement-data"}';
    const levelSentinel = '{"xp":95,"best":2}';
    const summarySentinel = JSON.stringify({ text: '旧版手写总结', savedAt: '2026-11-01T00:00:00.000Z' });
    const expenses = [
      { id: 'current-meal', amount: 20, category: '正餐', subcategory: '午餐', date: firstDate, note: '', createdAt: firstDate + 'T10:00:00.000Z' },
      { id: 'current-tea', amount: 10, category: '非正餐', subcategory: '奶茶饮料', date: secondDate, note: '', createdAt: secondDate + 'T11:00:00.000Z' },
      { id: 'legacy-shopping', amount: 5, category: '购物消费', subcategory: '服饰鞋包', date: secondDate, note: '', createdAt: secondDate + 'T12:00:00.000Z' }
    ];
    const baseSettings = {
      living: 2000,
      savings: 600,
      study: 100,
      fixed: 100,
      entertainment: 100,
      unexpected: 100,
      nonmeal: 100,
      dailyDining: 30,
      emergencyReserve: 0
    };
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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
    check('splash_logo_uses_violet_palette_variant', startup.splashLogo === './icons/icon-splash-violet-512.png', startup.splashLogo);
    const splashPalette = await page.evaluate(async () => {
      try {
        const response = await fetch(document.getElementById('splashLogo').getAttribute('src'));
        const bitmap = await createImageBitmap(await response.blob());
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, 0, 0);
        const sample = (x, y) => Array.from(context.getImageData(x, y, 1, 1).data);
        const result = {
          size: [bitmap.width, bitmap.height],
          top: sample(200, 170),
          lower: sample(205, 290),
          background: sample(100, 250),
          corner: sample(0, 0)
        };
        bitmap.close();
        return result;
      } catch (error) {
        return null;
      }
    });
    const splashPaletteIsHarmonized = Boolean(splashPalette && splashPalette.size[0] === 512 && splashPalette.size[1] === 512 &&
      splashPalette.top[0] > splashPalette.top[1] && splashPalette.top[2] > 200 &&
      splashPalette.lower[1] > splashPalette.lower[0] + 80 && splashPalette.lower[2] > splashPalette.lower[0] + 80 &&
      splashPalette.background[0] === 16 && splashPalette.background[1] === 24 && splashPalette.background[2] === 32 &&
      splashPalette.corner[3] === 0);
    check('splash_logo_uses_violet_teal_palette_on_blended_background', splashPaletteIsHarmonized, JSON.stringify(splashPalette));
    const installedIconState = await page.evaluate(async () => {
      const manifestResponse = await fetch('./manifest.json');
      const manifest = await manifestResponse.json();
      const browserIcon = document.querySelector('link[rel="icon"]')?.getAttribute('href') || '';
      const appleIcon = document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || '';
      const manifestIcons = Array.isArray(manifest.icons) ? manifest.icons : [];
      const assetSizes = [
        { src: document.getElementById('splashLogo')?.getAttribute('src') || '', size: 512 },
        { src: browserIcon, size: 192 },
        { src: appleIcon, size: 180 },
        { src: manifestIcons.find((icon) => icon.sizes === '192x192')?.src || '', size: 192 },
        { src: manifestIcons.find((icon) => icon.purpose === 'any' && icon.sizes === '512x512')?.src || '', size: 512 },
        { src: manifestIcons.find((icon) => icon.purpose === 'maskable')?.src || '', size: 512 }
      ];
      const loadedAssets = await Promise.all(assetSizes.map(async ({ src, size }) => {
        if (!src) return { src, size, loaded: false };
        try {
          const response = await fetch(src);
          if (!response.ok) return { src, size, loaded: false };
          const bitmap = await createImageBitmap(await response.blob());
          const result = { src, size, loaded: bitmap.width === size && bitmap.height === size };
          bitmap.close();
          return result;
        } catch (error) {
          return { src, size, loaded: false };
        }
      }));
      return {
        browserIcon,
        appleIcon,
        manifestIcons,
        loadedAssets
      };
    });
    check('desktop_and_pwa_icons_use_violet_assets',
      installedIconState.browserIcon === './icons/icon-192-violet.png' &&
      installedIconState.appleIcon === './icons/apple-touch-icon-violet.png' &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-192-violet.png') &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-512-violet.png') &&
      installedIconState.manifestIcons.some((icon) => icon.src === './icons/icon-maskable-512-violet.png'),
      JSON.stringify(installedIconState));
    check('desktop_and_pwa_icon_assets_load_at_expected_sizes',
      installedIconState.loadedAssets.length === 6 && installedIconState.loadedAssets.every((asset) => asset.loaded),
      JSON.stringify(installedIconState.loadedAssets));
    let splashFrameTint = '';
    try {
      await page.waitForFunction(() => {
        const frame = document.querySelector('.splash-frame');
        const color = frame?.style.borderColor.match(/rgba\((\d+),\s*(\d+),\s*(\d+)/);
        return color && Number(color[1]) >= 155 && Number(color[2]) < 145 && Number(color[3]) > 225;
      }, null, { timeout: 2000 });
      splashFrameTint = await page.locator('.splash-frame').first().evaluate((frame) => frame.style.borderColor);
    } catch (error) {}
    const splashTintComponents = splashFrameTint.match(/rgba\((\d+),\s*(\d+),\s*(\d+)/);
    const splashUsesVioletTint = splashTintComponents && Number(splashTintComponents[1]) >= 155 &&
      Number(splashTintComponents[2]) < 145 && Number(splashTintComponents[3]) > 225;
    check('splash_motion_accents_violet_frames', Boolean(splashUsesVioletTint), splashFrameTint);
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
    check('stats_logged_total', stats.month.indexOf('35.00') !== -1, 'month=' + stats.month);
    check('stats_recorded_entry_and_day_counts', /3/.test(stats.recordCount) && /2/.test(stats.recordedDays), JSON.stringify(stats));
    check('stats_average_uses_only_two_recorded_days', stats.recordedAverage.indexOf('17.50') !== -1, 'average=' + stats.recordedAverage);
    check('stats_trend_omits_unrecorded_dates', stats.dailyBars === 2, 'bars=' + stats.dailyBars);
    check('stats_month_forecast_removed', !stats.forecast, '');
    check('stats_keeps_existing_parent_category', stats.categoryParents.includes('固定支出'), JSON.stringify(stats.categoryParents));
    check('stats_keeps_milk_tea_under_nonmeal', stats.categoryParents.includes('非正餐'), JSON.stringify(stats.categoryParents));
    const fixedCategory = page.locator('[data-stats-category="固定支出"]');
    const fixedCategoryButton = fixedCategory.locator('button.stats-category-summary');
    const fixedCategoryButtonTag = await fixedCategory.evaluate((element) => element.querySelector('.stats-category-summary')?.tagName || 'MISSING');
    const fixedCategoryButtonBlockContent = await fixedCategory.evaluate((element) => Boolean(element.querySelector('.stats-category-summary div, .stats-category-summary section, .stats-category-summary article, .stats-category-summary p')));
    check('stats_category_toggle_uses_explicit_button', fixedCategoryButtonTag === 'BUTTON', fixedCategoryButtonTag);
    check('stats_category_button_uses_valid_content_structure', !fixedCategoryButtonBlockContent, fixedCategoryButtonBlockContent ? 'block element nested in button' : 'phrasing content only');
    if (await fixedCategoryButton.count()) await fixedCategoryButton.click().catch(() => {});
    const fixedCategoryDetail = await fixedCategory.innerText().catch(() => '');
    const fixedCategoryExpanded = await fixedCategory.evaluate((element) => element.querySelector('button.stats-category-summary')?.getAttribute('aria-expanded') || null);
    check('stats_category_detail_includes_count_and_legacy_child', fixedCategoryExpanded === 'true' && /1\s*笔/.test(fixedCategoryDetail) && fixedCategoryDetail.includes('服饰鞋包'), fixedCategoryDetail);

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
    const touchCategory = touchPage.locator('[data-stats-category="固定支出"]');
    const touchControl = touchCategory.locator('.stats-category-toggle');
    const touchButtonTag = await touchCategory.evaluate((element) => element.querySelector('.stats-category-summary')?.tagName || 'MISSING');
    check('stats_mobile_control_is_explicit_button', touchButtonTag === 'BUTTON', touchButtonTag);
    await touchControl.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' })).catch(() => {});
    const touchControlMetrics = await touchControl.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return {
        height: rect.height,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
        label: element.textContent.trim()
      };
    }).catch(() => null);
    check('stats_subcategory_toggle_has_touch_target', Boolean(touchControlMetrics && touchControlMetrics.height >= 44), JSON.stringify(touchControlMetrics));
    if (touchControlMetrics && touchControlMetrics.height >= 44) {
      await touchPage.touchscreen.tap(touchControlMetrics.centerX, touchControlMetrics.centerY);
      await touchPage.waitForFunction(() => {
        const category = document.querySelector('[data-stats-category="固定支出"]');
        const button = category?.querySelector('button.stats-category-summary');
        return button?.getAttribute('aria-expanded') === 'true' && category.querySelector('.stats-subcategory-list')?.hidden === false;
      }, null, { timeout: 1200 }).catch(() => {});
      const openedByTouch = await touchCategory.evaluate((element) => ({
        open: element.querySelector('button.stats-category-summary')?.getAttribute('aria-expanded') === 'true',
        label: element.querySelector('.stats-category-toggle')?.textContent.trim() || ''
      }));
      check('stats_subcategory_opens_with_touch', openedByTouch.open && openedByTouch.label === '收起子分类', JSON.stringify(openedByTouch));

      const openControlMetrics = await touchControl.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { centerX: rect.left + rect.width / 2, centerY: rect.top + rect.height / 2 };
      });
      await touchPage.touchscreen.tap(openControlMetrics.centerX, openControlMetrics.centerY);
      await touchPage.waitForFunction(() => {
        const category = document.querySelector('[data-stats-category="固定支出"]');
        const button = category?.querySelector('button.stats-category-summary');
        return button?.getAttribute('aria-expanded') === 'false' && category.querySelector('.stats-subcategory-list')?.hidden === true;
      }, null, { timeout: 1200 }).catch(() => {});
      const closedByTouch = await touchCategory.evaluate((element) => ({
        open: element.querySelector('button.stats-category-summary')?.getAttribute('aria-expanded') === 'true',
        label: element.querySelector('.stats-category-toggle')?.textContent.trim() || ''
      }));
      check('stats_subcategory_closes_with_touch', !closedByTouch.open && closedByTouch.label === '展开子分类', JSON.stringify(closedByTouch));
    } else {
      check('stats_subcategory_opens_with_touch', false, 'touch toggle target unavailable');
      check('stats_subcategory_closes_with_touch', false, 'touch toggle target unavailable');
    }

    const dateRow = touchPage.locator('#recordedDayTrend [data-date="' + secondDate + '"]');
    const dateButton = dateRow.locator('button.recorded-day-toggle');
    const dateButtonCount = await dateButton.count();
    if (dateButtonCount) await dateButton.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    const dateButtonMetrics = dateButtonCount ? await dateButton.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { tagName: element.tagName, height: rect.height, centerX: rect.left + rect.width / 2, centerY: rect.top + rect.height / 2 };
    }).catch(() => null) : null;
    check('recorded_day_detail_has_accessible_touch_control', Boolean(dateButtonMetrics && dateButtonMetrics.tagName === 'BUTTON' && dateButtonMetrics.height >= 48), JSON.stringify(dateButtonMetrics));
    if (dateButtonMetrics && dateButtonMetrics.tagName === 'BUTTON' && dateButtonMetrics.height >= 48) {
      await touchPage.touchscreen.tap(dateButtonMetrics.centerX, dateButtonMetrics.centerY);
      await touchPage.waitForFunction((expectedDate) => {
        const row = document.querySelector('#recordedDayTrend [data-date="' + expectedDate + '"]');
        return row?.querySelector('.recorded-day-toggle')?.getAttribute('aria-expanded') === 'true' && row.querySelector('.recorded-day-details')?.hidden === false;
      }, secondDate, { timeout: 1200 }).catch(() => {});
      const dayDetails = await dateRow.locator('.recorded-day-details').innerText().catch(() => '');
      check('recorded_day_expands_real_ledger_entries', /奶茶饮料/.test(dayDetails) && /服饰鞋包/.test(dayDetails) && dayDetails.includes('¥10.00') && dayDetails.includes('¥5.00'), dayDetails);
      const closeDateMetrics = await dateButton.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { centerX: rect.left + rect.width / 2, centerY: rect.top + rect.height / 2 };
      });
      await touchPage.touchscreen.tap(closeDateMetrics.centerX, closeDateMetrics.centerY);
      await touchPage.waitForFunction((expectedDate) => {
        const row = document.querySelector('#recordedDayTrend [data-date="' + expectedDate + '"]');
        return row?.querySelector('.recorded-day-toggle')?.getAttribute('aria-expanded') === 'false' && row.querySelector('.recorded-day-details')?.hidden === true;
      }, secondDate, { timeout: 1200 }).catch(() => {});
      const dateCollapsed = await dateButton.getAttribute('aria-expanded').catch(() => 'missing');
      check('recorded_day_details_collapse_with_touch', dateCollapsed === 'false', dateCollapsed);
    } else {
      check('recorded_day_expands_real_ledger_entries', false, 'date detail button unavailable');
      check('recorded_day_details_collapse_with_touch', false, 'date detail button unavailable');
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
      const navStyle = getComputedStyle(nav);
      const lightNav = { color: navStyle.backgroundColor, filter: navStyle.backdropFilter || navStyle.webkitBackdropFilter || '' };
      document.documentElement.setAttribute('data-theme', 'dark');
      const darkNavStyle = getComputedStyle(nav);
      const darkNav = { color: darkNavStyle.backgroundColor, filter: darkNavStyle.backdropFilter || darkNavStyle.webkitBackdropFilter || '' };
      const cardImage = getComputedStyle(document.querySelector('#recordPage .card')).backgroundImage;
      const dayDetails = document.querySelector('#statsPage .recorded-day-details');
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
        navBackgroundImage: navStyle.backgroundImage,
        lightNav,
        darkNav,
        cardImage,
        dayDetailsImage: dayDetails ? getComputedStyle(dayDetails).backgroundImage : '',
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
      return opacity === 1 || (opacity >= 0.95 && /blur\(16px\)/.test(surface.filter));
    };
    check('bottom_nav_glass_surface_keeps_content_obscured', navSurfaceIsReadable(recordViewportAudit.lightNav) && navSurfaceIsReadable(recordViewportAudit.darkNav), JSON.stringify({ light: recordViewportAudit.lightNav, dark: recordViewportAudit.darkNav }));
    check('glass_surfaces_have_layered_highlights', recordViewportAudit.navBackgroundImage.includes('linear-gradient') && recordViewportAudit.cardImage.includes('linear-gradient') && recordViewportAudit.dayDetailsImage.includes('linear-gradient'), JSON.stringify({ nav: recordViewportAudit.navBackgroundImage, card: recordViewportAudit.cardImage, dayDetails: recordViewportAudit.dayDetailsImage }));
    const reducedTransparencySession = await touchPage.context().newCDPSession(touchPage);
    await reducedTransparencySession.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    const reducedTransparencyAudit = await touchPage.evaluate(() => ({
      matchesPreference: window.matchMedia('(prefers-reduced-transparency: reduce)').matches,
      navFilter: getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter,
      dateFilter: getComputedStyle(document.querySelector('.date-disclosure-summary')).backdropFilter,
      dayDetailsFilter: getComputedStyle(document.querySelector('.recorded-day-details')).backdropFilter
    }));
    check('reduced_transparency_disables_glass_blur', reducedTransparencyAudit.matchesPreference && [reducedTransparencyAudit.navFilter, reducedTransparencyAudit.dateFilter, reducedTransparencyAudit.dayDetailsFilter].every((filter) => filter === 'none'), JSON.stringify(reducedTransparencyAudit));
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
    check('monthly_review_uses_recorded_day_average', monthlyReview.includes('17.50'), monthlyReview);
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
    const newSubcategoryExists = await page.locator('[data-subcategory="烘焙面包"]').count().catch(() => 0);
    check('new_nonmeal_child_available', newSubcategoryExists === 1, 'count=' + newSubcategoryExists);
    if (newSubcategoryExists) {
      await page.locator('[data-subcategory="烘焙面包"]').click();
      await page.locator('#amountInput').fill('8.50');
      await page.locator('#expenseForm button[type="submit"]').click();
      const savedChild = await page.evaluate(() => {
        const rows = JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]');
        return rows.find((item) => item.subcategory === '烘焙面包');
      });
      check('new_child_saved_under_nonmeal', Boolean(savedChild && savedChild.category === '非正餐' && savedChild.amount === 8.5 && savedChild.date === yesterday), JSON.stringify(savedChild));
      if (await page.locator('#satisfactionModal:not([hidden])').count()) {
        await page.locator('#satisfactionModal [data-satisfaction="neutral"]').click();
      }
      page.once('dialog', (dialog) => dialog.accept());
      await page.locator('.record-item').filter({ hasText: '烘焙面包' }).locator('[data-delete-id]').click();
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
      healthScore: document.getElementById('financialHealthScore')?.textContent.trim() || ''
    }));
    check('stats_empty_month_has_no_invented_values', emptyMonthStats.month === '暂无记录' && emptyMonthStats.count === '0 笔' && emptyMonthStats.average === '暂无记录' && emptyMonthStats.trendRows === 0 && emptyMonthStats.forecast === '暂无数据' && emptyMonthStats.healthScore === '—', JSON.stringify(emptyMonthStats));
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
    check('weekly_review_uses_recorded_day_average', /日均（有记账日）\s*¥23\.45/.test(weeklyReview), weeklyReview);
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
