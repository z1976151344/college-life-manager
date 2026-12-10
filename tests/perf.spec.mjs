// 帧率优化回归：空闲预渲染/延后渲染下切页数据仍正确，快速连切不丢页。
import { test, expect } from '@playwright/test';

const SETTINGS = {
  living: 2000, study: 200, fixed: 120, entertainment: 80,
  unexpected: 200, nonmeal: 150, dailyDining: 35
};

function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}

async function openApp(page) {
  const expenses = [
    { id: 'a', amount: 30, category: '正餐', subcategory: '其他', satisfaction: '', date: todayKey(), note: '', createdAt: '' },
    { id: 'b', amount: 20, category: '非正餐', subcategory: '其他', satisfaction: '', date: todayKey(), note: '', createdAt: '' },
    // 非法日期记录应被排除在统计外（日期校验语义不变）
    { id: 'bad', amount: 999, category: '正餐', subcategory: '其他', satisfaction: '', date: '2026-02-30', note: '', createdAt: '' }
  ];
  await page.addInitScript((seed) => {
    if (!sessionStorage.getItem('__clmSeeded')) {
      sessionStorage.setItem('__clmSeeded', '1');
      Object.entries(seed).forEach(([k, v]) => localStorage.setItem(k, v));
    }
  }, {
    collegeLifeExpensesV1: JSON.stringify(expenses),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
  });
  page.on('dialog', (d) => d.accept());
  await page.goto('/index.html');
  await page.waitForSelector('.page.active');
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
}

test('切统计页数据正确（预渲染/延后渲染不丢数据）', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await expect(page.locator('#statsPage')).toHaveClass(/active/);
  await expect(page.locator('#statsTodaySpent')).toContainText('50');
});

test('快速连切页面最终停在目标页且数据正确', async ({ page }) => {
  await openApp(page);
  for (const target of ['statsPage', 'recordPage', 'budgetPage', 'homePage', 'statsPage']) {
    await page.locator(`.nav-button[data-page="${target}"]`).click();
  }
  await expect(page.locator('#statsPage')).toHaveClass(/active/);
  await expect(page.locator('#statsTodaySpent')).toContainText('50');
  await page.locator('.nav-button[data-page="recordPage"]').click();
  await expect(page.locator('#recordPage')).toHaveClass(/active/);
  await expect(page.locator('#recordPage .record-item')).toHaveCount(2);
});

test('更多自定义：光晕/圆角/动画速度/大卡样式生效并持久化', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  await expect(page.locator('#themeCollapseBody')).toBeVisible();
  await page.locator('#glowSlider').fill('0');
  await page.locator('#radiusSlider').fill('14');
  await page.locator('[data-theme-setting="animSpeed"][data-value="fast"]').click();
  await page.locator('[data-theme-setting="heroStyle"][data-value="dark"]').click();
  await page.locator('#themeConfirmButton').click();
  const vars = await page.evaluate(() => {
    const root = document.documentElement;
    return {
      glow: root.style.getPropertyValue('--glow-i'),
      radius: root.style.getPropertyValue('--lg-radius'),
      anim: root.style.getPropertyValue('--anim-scale'),
      hero: root.getAttribute('data-hero'),
      headerBackdrop: getComputedStyle(document.querySelector('.app-header')).backdropFilter
    };
  });
  expect(vars).toEqual({ glow: '0', radius: '14px', anim: '0.62', hero: 'dark', headerBackdrop: 'none' });
  await page.waitForTimeout(600);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeThemeSettingsV2')));
  expect(saved.glow).toBe(0);
  expect(saved.radius).toBe(14);
  expect(saved.animSpeed).toBe('fast');
  expect(saved.heroStyle).toBe('dark');
  await page.reload();
  await page.waitForSelector('.page.active');
  const after = await page.evaluate(() => document.documentElement.getAttribute('data-hero'));
  expect(after).toBe('dark');
});

test('顶部融合与滚动降档：背景附件不固定、滚动中底栏模糊降档', async ({ page }) => {
  await openApp(page);
  const attach = await page.evaluate(() => getComputedStyle(document.body).backgroundAttachment);
  expect(attach).toBe('scroll');
  const headerBg = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.app-header')).backgroundImage);
  expect(headerBg).toContain('linear-gradient');
  await page.evaluate(() => document.documentElement.classList.add('is-scrolling'));
  const blur = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter);
  expect(blur).toContain('blur(8px)');
  await page.evaluate(() => document.documentElement.classList.remove('is-scrolling'));
});

test('v2.1.4 运动中剥离实时模糊、停稳恢复静止玻璃', async ({ page }) => {
  await openApp(page);
  await page.waitForTimeout(1000); // 等冷启动开屏结束（播放期间本就降级）
  const cardBlur = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('#homePage .hero')).backdropFilter);
  // 静止：玻璃模糊存在（不降级）
  expect(await cardBlur()).toContain('blur(');
  // 滚动中：实时模糊剥离
  await page.evaluate(() => document.documentElement.classList.add('is-scrolling'));
  expect(await cardBlur()).toBe('none');
  await page.evaluate(() => document.documentElement.classList.remove('is-scrolling'));
  expect(await cardBlur()).toContain('blur(');
  // 切页动画期间同样剥离，底栏降档 8px
  await page.evaluate(() => document.documentElement.classList.add('page-animating'));
  expect(await cardBlur()).toBe('none');
  const navBlur = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter);
  expect(navBlur).toContain('blur(8px)');
  await page.evaluate(() => document.documentElement.classList.remove('page-animating'));
  expect(await cardBlur()).toContain('blur(');
});

test('v2.1.4 主题分组屏外跳过渲染且展开后内容完整', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  await expect(page.locator('#themeCollapseBody')).toBeVisible();
  const cv = await page.evaluate(() =>
    getComputedStyle(document.querySelector('.theme-group')).contentVisibility);
  expect(cv).toBe('auto');
  // 滚到底部开屏选项仍可达、可选（content-visibility 不丢内容）
  await page.locator('[data-theme-setting="splashStyle"][data-value="zoom"]').scrollIntoViewIfNeeded();
  await page.locator('[data-theme-setting="splashStyle"][data-value="zoom"]').click();
  await expect(page.locator('[data-theme-setting="splashStyle"][data-value="zoom"]'))
    .toHaveClass(/selected/);
  await page.locator('#themeCancelButton').click();
});

test('v2.1.6 运动中剥离全部玻璃面模糊、停稳恢复静止玻璃', async ({ page }) => {
  await openApp(page);
  // 探针用真正带实时模糊的元素：.hero（10px）、.bottom-nav、
  // .theme-confirm-bar（14px）。注意 .card 等的模糊早已被“流畅度层”
  // 收敛为半透明底+镜面高光、.app-header 的模糊在 v58 修顶部色带时
  // 已去掉，静止时本就是 none，不能当探针。
  // 开屏播放期间 hero 也被剥离，先等开屏退出再测静止值。
  await page.waitForFunction(() =>
    !document.documentElement.classList.contains('splash-playing') &&
    !document.documentElement.classList.contains('splash-home-playing'),
    null, { timeout: 8000 });
  const heroBlur = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('#homePage .hero')).backdropFilter);
  const navBlur = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('.bottom-nav')).backdropFilter);
  const confirmBlur = () => page.evaluate(() =>
    getComputedStyle(document.querySelector('.theme-confirm-bar')).backdropFilter);
  // 静止：玻璃模糊存在（不降级）
  expect(await heroBlur()).toContain('blur(');
  expect(await navBlur()).toContain('blur(');
  expect(await confirmBlur()).toContain('blur(');
  // 切页动画期间：hero 剥离、底栏降档 8px
  await page.evaluate(() => document.documentElement.classList.add('page-animating'));
  expect(await heroBlur()).toBe('none');
  expect(await navBlur()).toContain('blur(8px)');
  await page.evaluate(() => document.documentElement.classList.remove('page-animating'));
  expect(await heroBlur()).toContain('blur(');
  // 主题展开期间确认条剥离
  await page.evaluate(() => document.documentElement.classList.add('theme-animating'));
  expect(await confirmBlur()).toBe('none');
  await page.evaluate(() => document.documentElement.classList.remove('theme-animating'));
  expect(await confirmBlur()).toContain('blur(');
});

test('v2.1.6 小组件钻取展开时瞬态降级、停稳恢复且内容正常', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await page.locator('#periodSectionToggle').click();
  await expect(page.locator('#periodSectionBody')).not.toHaveAttribute('hidden', '');
  await page.locator('.donut-legend-item[data-category-name="正餐"]').click();
  // 展开瞬间（300ms 内）挂上 widget-animating，hero 模糊剥离；先断言再等内容，避免等文本时窗口已过
  expect(await page.evaluate(() =>
    document.documentElement.classList.contains('widget-animating'))).toBe(true);
  const blurDuring = await page.evaluate(() =>
    getComputedStyle(document.querySelector('#homePage .hero')).backdropFilter);
  expect(blurDuring).toBe('none');
  await expect(page.locator('#statsDonutDrilldown')).toContainText('正餐');
  // 停稳后恢复：类摘掉、模糊回来、钻取内容仍在
  await page.waitForTimeout(600);
  expect(await page.evaluate(() =>
    document.documentElement.classList.contains('widget-animating'))).toBe(false);
  const blurAfter = await page.evaluate(() =>
    getComputedStyle(document.querySelector('#homePage .hero')).backdropFilter);
  expect(blurAfter).toContain('blur(');
  await expect(page.locator('#statsDonutDrilldown')).toContainText('正餐');
});

test('v2.1.4 快速连点主题展开收起不残留动画类、预绘类切页后清理', async ({ page }) => {
  await openApp(page);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  for (let i = 0; i < 4; i++) {
    await page.locator('#themeToggle').click();
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(700);
  const state = await page.evaluate(() => ({
    animating: document.documentElement.classList.contains('theme-animating'),
    expanded: document.getElementById('themeToggle').getAttribute('aria-expanded'),
    bodyHidden: document.getElementById('themeCollapseBody').hidden
  }));
  expect(state.animating).toBe(false);
  expect(state.expanded).toBe('false');
  expect(state.bodyHidden).toBe(true);
  // 切页后任何页面都不应残留预绘类
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await page.waitForTimeout(500);
  await expect(page.locator('.page.page-prewarm')).toHaveCount(0);
  await expect(page.locator('#statsPage')).toHaveClass(/active/);
});
