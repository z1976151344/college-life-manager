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
