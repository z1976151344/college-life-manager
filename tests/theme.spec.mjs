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

test('主题预设：一键套用整套、持久化、手动改单项变自定义', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  await expect(page.locator('[data-theme-preset]')).toHaveCount(8);
  await expect(page.locator('#themePresetCaption')).toContainText('自定义');
  await page.locator('[data-theme-preset="taro-boba"]').click();
  await expect(page.locator('[data-theme-preset="taro-boba"]')).toHaveClass(/selected/);
  await expect(page.locator('#themePresetCaption')).toContainText('芋泥波波');
  await expect(page.locator('#themeEntrySummary')).toContainText('芋泥波波');
  let saved = await themeSettings(page);
  expect(saved.mode).toBe('dark');
  expect(saved.accent).toBe('violet');
  expect(saved.dock).toBe('float');
  expect(saved.bgStyle).toBe('gradient');
  expect(saved.accentGradient).toBe('on');
  expect(await rootAttr(page, 'data-theme')).toBe('dark');
  expect(await rootAttr(page, 'data-bg')).toBe('gradient');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  await openTheme(page);
  await expect(page.locator('[data-theme-preset="taro-boba"]')).toHaveClass(/selected/);
  await page.locator('[data-accent="teal"]').click();
  await expect(page.locator('#themePresetCaption')).toContainText('自定义');
  await expect(page.locator('[data-theme-preset="taro-boba"]')).not.toHaveClass(/selected/);
  saved = await themeSettings(page);
  expect(saved.accent).toBe('teal');
  /* 调字号不参与比对，不丢预设 */
  await page.locator('[data-theme-preset="matcha-latte"]').click();
  const slider = page.locator('#textScaleSlider');
  await slider.fill('110');
  await slider.dispatchEvent('change');
  await expect(page.locator('#themePresetCaption')).toContainText('抹茶拿铁');
});

test('每套预设都能套用且不横向溢出、语义色保留', async ({ page }) => {
  await openApp(page, baseSeed());
  await openTheme(page);
  const ids = await page.locator('[data-theme-preset]').evaluateAll(
    (cards) => cards.map((card) => card.getAttribute('data-theme-preset')));
  expect(ids).toHaveLength(8);
  for (const id of ids) {
    await page.locator(`[data-theme-preset="${id}"]`).click();
    await expect(page.locator(`[data-theme-preset="${id}"]`)).toHaveClass(/selected/);
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const saved = await themeSettings(page);
    expect(saved.bgStyle).toBeTruthy();
    expect(saved.cardStyle).toBeTruthy();
  }
  /* 极简黑白：纯净背景 + 描边卡片 + 无玻璃 */
  await page.locator('[data-theme-preset="minimal-mono"]').click();
  expect(await rootAttr(page, 'data-bg')).toBe('pure');
  expect(await rootAttr(page, 'data-card')).toBe('outline');
  expect(await rootAttr(page, 'data-glass')).toBe('none');
  /* 赛博深夜：深蓝黑双色（去死黑）+ 星点 + 极致玻璃 */
  await page.locator('[data-theme-preset="midnight-cyber"]').click();
  expect(await rootAttr(page, 'data-black')).toBe('standard');
  expect((await themeSettings(page)).bgColor1).toBe('#050b14');
  expect(await rootAttr(page, 'data-bg')).toBe('stars');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeGlassSettingsV1')).intensity)).toBe(100);
});

test('背景氛围/卡片风格/强调渐变：生效、预览联动、备份含新设置', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  await page.locator('[data-theme-setting="bgStyle"][data-value="stars"]').click();
  expect(await rootAttr(page, 'data-bg')).toBe('stars');
  const starBg = await page.evaluate(() =>
    getComputedStyle(document.body, '::before').backgroundImage);
  expect(starBg).toContain('radial-gradient');
  await page.locator('[data-theme-setting="bgStyle"][data-value="pure"]').click();
  const pureOpacity = await page.evaluate(() =>
    getComputedStyle(document.body, '::before').opacity);
  expect(pureOpacity).toBe('0');
  await page.locator('[data-theme-setting="cardStyle"][data-value="outline"]').click();
  expect(await rootAttr(page, 'data-card')).toBe('outline');
  const tpBorder = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.tp-card')).borderTopWidth);
  expect(tpBorder).toBe('2px');
  await page.locator('[data-theme-setting="cardStyle"][data-value="solid"]').click();
  const cardImage = await page.evaluate(() =>
    getComputedStyle(document.querySelector('#budgetPage .card')).backgroundImage);
  expect(cardImage).toBe('none');
  await page.locator('[data-theme-setting="accentGradient"][data-value="on"]').click();
  expect(await rootAttr(page, 'data-accent-gradient')).toBe('on');
  const playBg = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.tp-play')).backgroundImage);
  expect(playBg).toContain('linear-gradient');
  const saved = await themeSettings(page);
  expect(saved.bgStyle).toBe('pure');
  expect(saved.cardStyle).toBe('solid');
  expect(saved.accentGradient).toBe('on');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackupButton').click();
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const backed = JSON.parse(backup.data.collegeLifeThemeSettingsV2);
  expect(backed.bgStyle).toBe('pure');
  expect(backed.cardStyle).toBe('solid');
  expect(backed.accentGradient).toBe('on');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-bg')).toBe('pure');
  expect(await rootAttr(page, 'data-card')).toBe('solid');
});

test('预设套用保存失败回滚', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'light' }));
  await openTheme(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'collegeLifeThemeSettingsV2') {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  });
  await page.locator('[data-theme-preset="midnight-cyber"]').click();
  await expect.poll(() => page.evaluate(() =>
    document.getElementById('toast')?.textContent || '')).toContain('保存失败');
  expect(await rootAttr(page, 'data-theme')).toBe('light');
  await expect(page.locator('[data-theme-preset="midnight-cyber"]')).not.toHaveClass(/selected/);
});

test('开屏动画可选：标志放大冷启动播放、点击跳过、无开屏直接进', async ({ page }) => {
  await openApp(page, baseSeed({
    collegeLifeThemeSettingsV2: JSON.stringify({ mode: 'dark', splashStyle: 'zoom' })
  }));
  /* 冷启动开屏最终消失、首页可操作 */
  await expect(page.locator('#splashScreen')).toHaveCount(0, { timeout: 4000 });
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await expect(page.locator('#budgetPage')).toHaveClass(/active/);
  await openTheme(page);
  await expect(page.locator('[data-theme-setting="splashStyle"][data-value="zoom"]'))
    .toHaveClass(/selected/);
  /* 预览重播：覆盖层出现，点击关闭 */
  await page.locator('#splashPreviewButton').click();
  await expect(page.locator('.splash-preview-overlay')).toBeVisible();
  await page.locator('.splash-preview-overlay').click();
  await expect(page.locator('.splash-preview-overlay')).toHaveCount(0);
  /* 选无开屏并持久化，刷新后无开屏层 */
  await page.locator('[data-theme-setting="splashStyle"][data-value="none"]').click();
  expect((await themeSettings(page)).splashStyle).toBe('none');
  await page.reload();
  await page.waitForSelector('.page.active');
  await expect(page.locator('#splashScreen')).toBeHidden();
  /* 光晕扩散预览自动结束 */
  await openTheme(page);
  await page.locator('[data-theme-setting="splashStyle"][data-value="glow"]').click();
  await page.locator('#splashPreviewButton').click();
  await expect(page.locator('.splash-preview-overlay.splash-style-glow')).toBeVisible();
  await expect(page.locator('.splash-preview-overlay')).toHaveCount(0, { timeout: 3000 });
});

test('背景波浪与自选颜色：生效、持久化、备份含新字段', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  await page.locator('[data-theme-setting="bgStyle"][data-value="wave"]').click();
  expect(await rootAttr(page, 'data-bg')).toBe('wave');
  const waveBg = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  expect(waveBg).toContain('radial-gradient');
  await page.evaluate(() => {
    const input = document.getElementById('bgColor1Input');
    input.value = '#123456';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await expect.poll(async () => (await themeSettings(page))?.bgColorMode).toBe('custom');
  expect((await themeSettings(page)).bgColor1).toBe('#123456');
  expect(await rootAttr(page, 'data-bg-color')).toBe('custom');
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
  expect(bodyBg).toContain('18, 52, 86');
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackupButton').click();
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const backed = JSON.parse(backup.data.collegeLifeThemeSettingsV2);
  expect(backed.bgStyle).toBe('wave');
  expect(backed.bgColor1).toBe('#123456');
  expect(backed.splashStyle).toBeTruthy();
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-bg')).toBe('wave');
  expect(await rootAttr(page, 'data-bg-color')).toBe('custom');
});

test('黑边修复：标题栏延伸到顶、边缘底色全链路同色', async ({ page }) => {
  await openApp(page, baseSeed({
    collegeLifeThemeSettingsV2: JSON.stringify({
      mode: 'light', bgColorMode: 'custom', bgColor1: '#fde68a',
      bgColor2: '#fca5a5', bgStyle: 'gradient', splashStyle: 'none'
    })
  }));
  const info = await page.evaluate(() => {
    const header = document.querySelector('.app-header').getBoundingClientRect();
    return {
      headerTop: header.top,
      meta: document.querySelector('meta[name="theme-color"]').content,
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      bodyBg: getComputedStyle(document.body).backgroundColor
    };
  });
  expect(info.headerTop).toBeLessThanOrEqual(0.5);
  expect(info.meta).toBe('#fde68a');
  expect(info.htmlBg).toBe('rgb(253, 230, 138)');
  expect(info.bodyBg).toBe('rgb(253, 230, 138)');
  /* 深色/纯黑/浅色切换后 meta 与 html 底色同步 */
  await openTheme(page);
  await page.locator('[data-theme-setting="bgColorMode"][data-value="theme"]').click();
  await page.locator('[data-theme-setting="mode"][data-value="dark"]').click();
  await page.locator('[data-theme-setting="black"][data-value="pure"]').click();
  expect(await page.evaluate(() =>
    document.querySelector('meta[name="theme-color"]').content)).toBe('#000000');
  expect(await page.evaluate(() =>
    getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(0, 0, 0)');
  await page.locator('[data-theme-setting="mode"][data-value="light"]').click();
  expect(await page.evaluate(() =>
    document.querySelector('meta[name="theme-color"]').content)).toBe('#f3f5f9');
});

test('Origin 风格自定义：粗细/字距/密度/氛围光/底栏形状/动效/大卡排版生效持久化', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  const picks = [
    ['fontWeight', 'bold'], ['letterSpacing', 'wide'], ['density', 'roomy'],
    ['edgeGlow', 'strong'], ['navShape', 'square'], ['motionCurve', 'smooth'],
    ['heroLayout', 'center']
  ];
  for (const [key, value] of picks) {
    await page.locator(`[data-theme-setting="${key}"][data-value="${value}"]`).click();
    expect((await themeSettings(page))[key]).toBe(value);
  }
  expect(await rootAttr(page, 'data-font-weight')).toBe('bold');
  expect(await rootAttr(page, 'data-density')).toBe('roomy');
  const computed = await page.evaluate(() => ({
    weight: getComputedStyle(document.body).fontWeight,
    spacing: getComputedStyle(document.body).letterSpacing,
    cardPad: getComputedStyle(document.querySelector('.theme-collapse-body').closest('.card')).paddingTop,
    heroAlign: getComputedStyle(document.querySelector('.hero')).textAlign,
    navRadius: getComputedStyle(document.querySelector('.bottom-nav')).borderTopLeftRadius,
    previewAlign: getComputedStyle(document.querySelector('.tp-hero')).textAlign
  }));
  expect(Number(computed.weight)).toBeGreaterThanOrEqual(600);
  expect(computed.spacing).not.toBe('normal');
  expect(computed.cardPad).toBe('20px');
  expect(computed.heroAlign).toBe('center');
  expect(computed.previewAlign).toBe('center');
  /* 备份包含新字段，刷新保持 */
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackupButton').click();
  const download = await downloadPromise;
  const backup = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  const backed = JSON.parse(backup.data.collegeLifeThemeSettingsV2);
  expect(backed.fontWeight).toBe('bold');
  expect(backed.edgeGlow).toBe('strong');
  /* 圆角拉满 40 + 舒展密度不横向溢出 */
  await page.evaluate(() => {
    const slider = document.getElementById('radiusSlider');
    slider.value = '40';
    slider.dispatchEvent(new window.Event('input', { bubbles: true }));
    slider.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await expect.poll(async () => (await themeSettings(page))?.radius).toBe(40);
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBeLessThanOrEqual(1);
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await rootAttr(page, 'data-edge-glow')).toBe('strong');
  expect(await rootAttr(page, 'data-hero-layout')).toBe('center');
});

test('壁纸取色：从图片提取主色生成配色，图片不入库', async ({ page }) => {
  await openApp(page, baseSeed({ collegeLifeThemeV1: 'dark' }));
  await openTheme(page);
  /* 32x32 不透明青色 PNG */
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAALElEQVR4nO3NMQEAMAjAsLEL+1hBISbgSwU0kdXvsn96BwAAAAAAAAAAAIsNOz8Bixk+VlsAAAAASUVORK5CYII=',
    'base64');
  await page.locator('#wallpaperColorInput').setInputFiles({
    name: 'wall.png', mimeType: 'image/png', buffer: png
  });
  await expect.poll(async () => (await themeSettings(page))?.accent).toBe('custom');
  const settings = await themeSettings(page);
  expect(settings.bgColorMode).toBe('custom');
  expect(settings.bgStyle).toBe('gradient');
  expect(settings.customColor).toMatch(/^#[0-9a-f]{6}$/);
  expect(await page.evaluate(() =>
    document.querySelector('meta[name="theme-color"]').content)).toBe(settings.bgColor1);
});

test('Z 开屏逐帧连续：统一时序、放大上限、结束帧对齐', async ({ page }) => {
  await openApp(page, baseSeed({
    collegeLifeThemeSettingsV2: JSON.stringify({ mode: 'dark', splashStyle: 'zoom' })
  }));
  await expect(page.locator('#splashScreen')).toHaveCount(0, { timeout: 4000 });
  await openTheme(page);
  await page.locator('#splashPreviewButton').scrollIntoViewIfNeeded();
  await page.locator('#splashPreviewButton').click();
  await page.waitForSelector('.splash-preview-overlay.splash-playing');
  const samples = await page.evaluate(async () => {
    const overlay = document.querySelector('.splash-preview-overlay');
    const anims = overlay.getAnimations({ subtree: true });
    anims.forEach((a) => a.pause());
    const out = [];
    for (const t of [0, 94, 188, 282, 376, 470, 564, 658, 752, 846, 939]) {
      anims.forEach((a) => { a.currentTime = t; });
      await new Promise((r) => window.requestAnimationFrame(r));
      const logo = overlay.querySelector('.splash-logo');
      const matrix = new window.DOMMatrixReadOnly(getComputedStyle(logo).transform);
      out.push({
        t,
        overlay: Number(getComputedStyle(overlay).opacity),
        logoOp: Number(getComputedStyle(logo).opacity),
        scale: matrix.a
      });
    }
    return out;
  });
  expect(samples[0].overlay).toBe(1);
  expect(samples[0].logoOp).toBe(0);
  expect(samples[5].logoOp).toBeGreaterThan(0.9);
  expect(samples[10].overlay).toBeLessThan(0.01);
  expect(samples[10].scale).toBeLessThanOrEqual(2.61);
  for (let i = 1; i < samples.length; i += 1) {
    expect(Math.abs(samples[i].overlay - samples[i - 1].overlay)).toBeLessThan(0.3);
    expect(Math.abs(samples[i].logoOp - samples[i - 1].logoOp)).toBeLessThan(0.45);
    expect(samples[i].scale / samples[i - 1].scale).toBeLessThan(1.4);
    expect(samples[i].scale).toBeGreaterThanOrEqual(samples[i - 1].scale - 0.05);
  }
  await page.locator('.splash-preview-overlay').click();
  await expect(page.locator('.splash-preview-overlay')).toHaveCount(0, { timeout: 2000 });
});
