// 新增图表 E2E：渲染、数据与统计一致、空状态、主题可读。
import { test, expect } from '@playwright/test';

const SETTINGS = {
  living: 2000, study: 200, fixed: 120, entertainment: 80,
  unexpected: 200, nonmeal: 150, dailyDining: 35
};

function key(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}
function monthKey(offsetMonths, day) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(day).padStart(2, '0');
}
function exp(id, amount, category, date) {
  return { id, amount, category, subcategory: '其他', satisfaction: '', date, note: '', createdAt: '' };
}

async function openApp(page, seed) {
  await page.addInitScript((seedData) => {
    if (!sessionStorage.getItem('__clmSeeded')) {
      sessionStorage.setItem('__clmSeeded', '1');
      Object.entries(seedData).forEach(([k, v]) => localStorage.setItem(k, v));
    }
  }, seed);
  page.on('dialog', (d) => d.accept());
  await page.goto('/index.html');
  await page.waitForSelector('.page.active');
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
}

test('首页趋势图与预算环数据正确', async ({ page }) => {
  const expenses = [
    exp('a', 30, '正餐', key(0)),
    exp('b', 20, '非正餐', key(-3)),
    exp('c', 999, '正餐', key(-30))
  ];
  await openApp(page, {
    collegeLifeExpensesV1: JSON.stringify(expenses),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
  });
  const wrap = page.locator('#homeTrendChart .chart2-home-wrap');
  await expect(wrap).toHaveAttribute('data-total', '50.00');
  await expect(page.locator('#homeTrendChart polyline')).toHaveCount(1);
  await expect(page.locator('#homeTrendChart')).toContainText('未记账');
});

test('预算用量条：分类预算与超支标注正确', async ({ page }) => {
  const expenses = [
    exp('a', 100, '学习成长', key(0)),
    exp('b', 300, '非正餐', key(0))
  ];
  await openApp(page, {
    collegeLifeExpensesV1: JSON.stringify(expenses),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
  });
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  const study = page.locator('#budgetUsageChart [data-category="study"]');
  await expect(study).toHaveAttribute('data-rate', '50.0');
  const nonmeal = page.locator('#budgetUsageChart [data-category="nonmeal"]');
  await expect(nonmeal).toContainText('已超支');
  await expect(nonmeal.locator('.chart2-bar-fill')).toHaveClass(/is-over-fill/);
});

test('统计累计图与月度柱数据和统计一致', async ({ page }) => {
  const expenses = [
    exp('a', 40, '正餐', key(0)),
    exp('b', 60, '固定支出', monthKey(0, 1)),
    exp('c', 500, '正餐', monthKey(-1, 15)),
    exp('d', 300, '正餐', monthKey(-2, 15))
  ];
  await openApp(page, {
    collegeLifeExpensesV1: JSON.stringify(expenses),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
  });
  await page.locator('.nav-button[data-page="statsPage"]').click();
  const monthTotal = await page.evaluate(() => {
    const now = new Date();
    const prefix = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    return JSON.parse(localStorage.getItem('collegeLifeExpensesV1'))
      .filter((e) => e.date.slice(0, 7) === prefix)
      .reduce((s, e) => s + e.amount, 0);
  });
  const current = await page.locator('#cumulativeChart .chart2-card').getAttribute('data-current');
  expect(Number(current)).toBe(monthTotal);
  const bars = page.locator('#monthlyCompareChart rect[data-amount]');
  await expect(bars).toHaveCount(6);
  const amounts = await bars.evaluateAll((els) => els.map((e) => Number(e.dataset.amount)));
  expect(amounts[5]).toBe(monthTotal);
  expect(amounts[4]).toBe(500);
  expect(amounts[3]).toBe(300);
  await expect(page.locator('#monthlyCompareChart')).toContainText('星期消费规律');
});

test('无数据空状态不画假图，主题切换后图表可读', async ({ page }) => {
  await openApp(page, {
    collegeLifeExpensesV1: '[]',
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS),
    collegeLifeThemeV1: 'dark'
  });
  await expect(page.locator('#homeTrendChart')).toContainText('暂无消费记录');
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await expect(page.locator('#cumulativeChart svg')).toHaveCount(1);
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
