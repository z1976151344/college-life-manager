// 主题系统 V57 E2E：每项设置真实生效 + 持久化 + 刷新保持 + 失败回滚。
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const SETTINGS = {
  living: 2000, study: 200, fixed: 120, entertainment: 80,
  unexpected: 200, nonmeal: 150, dailyDining: 35
};

async function openApp(page, seed = {}) {
  await page.addInitScript((seedData) => {
    if (!sessionStorage.getItem('__clmSeeded')) {
      sessionStorage.setItem('__clmSeeded', '1');
      Object.entries(seedData).forEach(([key, value]) => localStorage.setItem(key, value));
    }
  }, seed);
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/index.html');
  await page.waitForSelector('.page.active');
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
}

function baseSeed(extra = {}) {
  return {
    collegeLifeExpensesV1: '[]',
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS),
    ...extra
  };
}

async function openTheme(page) {
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  if ((await page.locator('#themeToggle').getAttribute('aria-expanded')) !== 'true') {
    await page.locator('#themeToggle').click();
  }
  await expect(page.locator('#themeCollapseBody')).toBeVisible();
}

async function themeSettings(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeThemeSettingsV2') || 'null'));
}

async function rootAttr(page, name) {
  return page.evaluate((n) => document.documentElement.getAttribute(n), name);
}

test('主题折叠区：默认收起带摘要，展开后预览与八个分组齐全', async ({ page }) => {
  await openApp(page, baseSeed());
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await expect(page.locator('#themeCollapseBody')).toBeHidden();
  await expect(page.locator('#themeToggle')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#themeEntrySummary')).toContainText('紫色');
  await openTheme(page);
  await expect(page.locator('#themeToggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.theme-phone')).toBeVisible();
  for (const title of ['主题模式', '纯黑模式', '主题色彩', '底栏', '选项卡动画', '液态玻璃', '字体', '文本缩放']) {
    await expect(page.locator('.theme-group-title', { hasText: title })).toHaveCount(1);
  }
  await page.locator('#themeToggle').click();
  await expect(page.locator('#themeCollapseBody')).toBeHidden();
});

test('主题模式自动跟随系统并监听变化；浅色/深色固定', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-theme-setting="mode"][data-value="system"]').click();
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => rootAttr(page, 'data-theme')).toBe('light');
  await page.locator('[data-theme-setting="mode"][data-value="dark"]').click();
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
  expect((await themeSettings(page)).mode).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeThemeV1'))).toBe('dark');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
});

test('纯黑模式：深色背景变纯黑，浅色不生效但保留设置', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  await page.locator('[data-theme-setting="black"][data-value="pure"]').click();
  expect(await rootAttr(page, 'data-black')).toBe('pure');
  const pageColor = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
  expect(pageColor).toBe('#000000');
  await page.locator('[data-theme-setting="mode"][data-value="light"]').click();
  const lightColor = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--page').trim());
  expect(lightColor).not.toBe('#000000');
  expect((await themeSettings(page)).black).toBe('pure');
});

test('主题色彩：色板、自定义取色、配色风格与重置', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  const before = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--accent'));
  await page.locator('[data-accent="teal"]').click();
  await page.waitForTimeout(350);
  const teal = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--accent'));
  expect(teal).not.toBe(before);
  expect((await themeSettings(page)).accent).toBe('teal');
  await page.locator('#accentStyleSelect').selectOption('soft');
  const soft = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--accent'));
  expect(soft).not.toBe(teal);
  await page.evaluate(() => {
    const input = document.getElementById('accentCustomInput');
    input.value = '#ff6600';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await expect.poll(async () => (await themeSettings(page))?.accent).toBe('custom');
  expect((await themeSettings(page)).customColor).toBe('#ff6600');
  await page.locator('#accentResetButton').click();
  expect((await themeSettings(page)).accent).toBe('violet');
  expect((await themeSettings(page)).style).toBe('vivid');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  await openTheme(page);
  await expect(page.locator('[data-accent="violet"]')).toHaveClass(/selected/);
});

test('底栏悬浮不遮挡内容，固定恢复贴底', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-theme-setting="dock"][data-value="float"]').click();
  expect(await rootAttr(page, 'data-dock')).toBe('float');
  const nav = await page.locator('.bottom-nav').boundingBox();
  const viewport = page.viewportSize();
  expect(nav.y + nav.height).toBeLessThan(viewport.height - 4);
  expect(nav.x).toBeGreaterThan(0);
  const padding = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.querySelector('.app')).paddingBottom));
  expect(padding).toBeGreaterThanOrEqual(110);
  await page.locator('[data-theme-setting="dock"][data-value="fixed"]').click();
  expect(await rootAttr(page, 'data-dock')).toBe('fixed');
  expect((await themeSettings(page)).dock).toBe('fixed');
});

test('选项卡动画滑动/淡入真实切换', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-theme-setting="tabAnim"][data-value="slide"]').click();
  expect(await rootAttr(page, 'data-tab-anim')).toBe('slide');
  await page.locator('.nav-button[data-page="homePage"]').click();
  const anim = await page.evaluate(() =>
    getComputedStyle(document.getElementById('homePage')).animationName);
  expect(anim).toContain('slide');
  await openTheme(page);
  await page.locator('[data-theme-setting="tabAnim"][data-value="fade"]').click();
  await page.locator('.nav-button[data-page="homePage"]').click();
  const anim2 = await page.evaluate(() =>
    getComputedStyle(document.getElementById('homePage')).animationName);
  expect(anim2).toContain('fade');
});

test('液态玻璃三档与滑杆微调一致', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-theme-setting="glassPreset"][data-value="extreme"]').click();
  await expect(page.locator('#glassIntensity')).toHaveValue('100');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeGlassSettingsV1')).blur)).toBe(90);
  await page.locator('[data-theme-setting="glassPreset"][data-value="none"]').click();
  await expect(page.locator('#glassIntensity')).toHaveValue('0');
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-i'))).toBe('0');
  const slider = page.locator('#glassIntensity');
  await slider.fill('42');
  await slider.dispatchEvent('change');
  await expect(page.locator('#glassPresetCaption')).toContainText('自定义');
  expect((await themeSettings(page)).glassPreset).toBe('custom');
  await page.locator('[data-theme-setting="glassPreset"][data-value="standard"]').click();
  await expect(slider).toHaveValue('60');
});

test('字体与文本缩放生效且不横向溢出', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-theme-setting="font"][data-value="rounded"]').click();
  expect(await rootAttr(page, 'data-font')).toBe('rounded');
  const fontFamily = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(fontFamily.toLowerCase()).toContain('rounded');
  const slider = page.locator('#textScaleSlider');
  await slider.fill('120');
  await slider.dispatchEvent('change');
  await expect(page.locator('#textScaleValue')).toHaveText('120%');
  const scale = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--text-scale'));
  expect(scale).toBe('1.2');
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.locator('[data-theme-setting="textScaleMode"][data-value="system"]').click();
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--text-scale'))).toBe('1');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-font')).toBe('rounded');
});

test('主题保存失败回滚视觉与控件并真实提示', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'light' }));
  await openTheme(page);
  await page.locator('[data-accent="blue"]').click();
  expect((await themeSettings(page)).accent).toBe('blue');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.__origSetItem = original;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'collegeLifeThemeSettingsV2') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await page.locator('[data-accent="red"]').click();
  await expect.poll(() => page.evaluate(() =>
    document.getElementById('toast')?.textContent || '')).toContain('保存失败');
  expect((await themeSettings(page)).accent).toBe('blue');
  await expect(page.locator('[data-accent="blue"]')).toHaveClass(/selected/);
});

test('旧设置迁移：旧深色与玻璃值保留，档位推导为自定义', async ({ page }) => {
  await openApp(page, baseSeed({
    collegeLifeThemeV1: 'dark',
    collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 80, blur: 40, highlight: 70 })
  }));
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-i'))).toBe('0.8');
  await openTheme(page);
  await expect(page.locator('#glassPresetCaption')).toContainText('自定义');
  await expect(page.locator('[data-theme-setting="mode"][data-value="dark"]')).toHaveClass(/selected/);
});

test('备份导出包含主题设置，恢复后主题生效', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await page.locator('[data-accent="pink"]').click();
  await page.locator('[data-theme-setting="dock"][data-value="float"]').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackupButton').click();
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const saved = JSON.parse(backup.data.collegeLifeThemeSettingsV2);
  expect(saved.accent).toBe('pink');
  expect(saved.dock).toBe('float');

  const restore = {
    app: '大学生生活费管家', version: 1,
    data: {
      collegeLifeExpensesV1: '[]',
      collegeLifeThemeSettingsV2: JSON.stringify({
        mode: 'dark', black: 'pure', accent: 'green', customColor: '#22c55e',
        style: 'soft', dock: 'float', tabAnim: 'slide', glassPreset: 'extreme',
        font: 'mono', textScaleMode: 'custom', textScale: 110
      }),
      collegeLifeThemeV1: 'dark',
      collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 100, blur: 90, highlight: 100 })
    }
  };
  await page.locator('#backupFileInput').setInputFiles({
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(restore))
  });
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
  expect(await rootAttr(page, 'data-black')).toBe('pure');
  expect((await themeSettings(page)).accent).toBe('green');
});

test('多标签页主题同步', async ({ context }) => {
  const pageA = await context.newPage();
  await openApp(pageA, baseSeed());
  const pageB = await context.newPage();
  pageB.on('dialog', (dialog) => dialog.accept());
  await pageB.goto('/index.html');
  await pageB.evaluate(() => document.getElementById('splashScreen')?.remove());
  await openTheme(pageA);
  await pageA.locator('[data-accent="orange"]').click();
  await expect.poll(() => pageB.evaluate(() =>
    document.documentElement.style.getPropertyValue('--accent'))).not.toBe('#6d28d9');
  await pageA.locator('[data-theme-setting="mode"][data-value="dark"]').click();
  await expect.poll(() => rootAttr(pageB, 'data-theme')).toBe('dark');
});

test('预览样机实时联动全部设置', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  const phoneBg = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('.theme-phone')).backgroundColor);
  const darkBg = await phoneBg();
  await page.locator('[data-theme-setting="black"][data-value="pure"]').click();
  await page.waitForTimeout(350);
  expect(await phoneBg()).not.toBe(darkBg);
  await page.locator('[data-accent="teal"]').click();
  await page.waitForTimeout(350);
  const playBg = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.tp-play')).backgroundColor);
  expect(playBg).not.toContain('109, 40, 217');
  await page.locator('[data-theme-setting="dock"][data-value="float"]').click();
  await page.waitForTimeout(350);
  const navRadius = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.tp-nav')).borderRadius);
  expect(parseFloat(navRadius)).toBeGreaterThan(20);
  await page.locator('[data-theme-setting="glassPreset"][data-value="none"]').click();
  expect(await rootAttr(page, 'data-glass')).toBe('none');
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-h'))).toBe('0');
  await page.locator('[data-theme-setting="tabAnim"][data-value="slide"]').click();
  await expect(page.locator('.theme-phone')).toHaveClass(/tp-demo-slide/);
  const slider = page.locator('#textScaleSlider');
  await slider.fill('120');
  await slider.dispatchEvent('change');
  const heroSize = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.querySelector('.tp-hero strong')).fontSize));
  expect(heroSize).toBeGreaterThan(21);
});
