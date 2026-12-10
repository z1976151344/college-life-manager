// 统计页交互小组件 E2E（v2.1.5）：环形图钻取、折线图看当天、月底预测模拟器。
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
function exp(id, amount, category, subcategory, date) {
  return { id, amount, category, subcategory, satisfaction: '', date, note: '', createdAt: '' };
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

async function openStats(page) {
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await page.locator('#periodSectionToggle').click();
  await expect(page.locator('#periodSectionBody')).not.toHaveAttribute('hidden', '');
}

const SEED = {
  collegeLifeExpensesV1: JSON.stringify([
    exp('a', 30, '正餐', '午餐', key(0)),
    exp('b', 20, '非正餐', '奶茶', key(0)),
    exp('c', 60, '固定支出', '话费', key(-1))
  ]),
  collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
};

test('环形图点选钻取：展开子分类与最近几笔，再点收起，点别的分类切换', async ({ page }) => {
  await openApp(page, SEED);
  await openStats(page);
  const drill = page.locator('#statsDonutDrilldown');
  await page.locator('.donut-legend-item[data-category-name="正餐"]').click();
  await expect(drill).toContainText('午餐');
  await expect(drill).toContainText('¥30.00');
  await expect(drill).toContainText(key(0));
  await expect(page.locator('.donut-legend-item[data-category-name="正餐"]'))
    .toHaveAttribute('aria-expanded', 'true');
  await page.locator('.donut-legend-item[data-category-name="正餐"]').click();
  await expect(drill).toBeEmpty();
  await page.locator('.donut-legend-item[data-category-name="非正餐"]').click();
  await expect(drill).toContainText('奶茶');
  await expect(drill).not.toContainText('午餐');
});

test('环形图点选环段同样钻取', async ({ page }) => {
  await openApp(page, SEED);
  await openStats(page);
  // 固定支出 60/110 最大，环段从顶部起顺时针约 196°，中点约 8° 方向落在环上
  await page.locator('#statsPeriodDonut svg').scrollIntoViewIfNeeded();
  const box = await page.locator('#statsPeriodDonut svg').boundingBox();
  const scale = box.width / 200;
  const rad = 8 * Math.PI / 180;
  await page.mouse.click(
    box.x + (100 + 70 * Math.cos(rad)) * scale,
    box.y + (100 + 70 * Math.sin(rad)) * scale
  );
  await expect(page.locator('#statsDonutDrilldown')).toContainText('话费');
});

test('折线图点选某天：下方显示当天明细，再点同一点收起，点空白处收起', async ({ page }) => {
  await openApp(page, SEED);
  await openStats(page);
  const detail = page.locator('#statsLineDetail');
  const point = page.locator('#statsPeriodLineChart .chart-point[data-date="' + key(0) + '"]');
  await point.click();
  await expect(detail).toContainText(key(0));
  await expect(detail).toContainText('合计 ¥50.00');
  await expect(detail).toContainText('正餐');
  await point.click();
  await expect(detail).toBeEmpty();
  await point.click();
  await expect(detail).toContainText(key(0));
  await page.locator('#statsPeriodLineChart svg').click({ position: { x: 5, y: 5 } });
  await expect(detail).toBeEmpty();
});

test('预测模拟器：松手才算，试算不改真实预测', async ({ page }) => {
  await openApp(page, SEED);
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await page.locator('#forecastSectionToggle').click();
  const slider = page.locator('#simDailySlider');
  const result = page.locator('#simResultBox');
  await expect(slider).toBeEnabled();
  const summaryBefore = await page.locator('#forecastCollapsedSummary').textContent();
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const remaining = daysInMonth - now.getDate();
  // 拖动但不松手（只发 input）：结果不重算，仍为默认值对应的试算
  await slider.evaluate((el) => { el.value = '0'; el.dispatchEvent(new window.Event('input', { bubbles: true })); });
  await expect(page.locator('#simDailyVal')).toContainText('¥0');
  // 松手（change）：每天花 0，模拟月底总消费 = 本月已花 110
  await slider.evaluate((el) => { el.dispatchEvent(new window.Event('change', { bubbles: true })); });
  await expect(result).toContainText('模拟月底总消费 ¥110.00');
  await expect(result).toContainText('预计剩余 ¥1890.00');
  // 每天花 100：总消费 110 + 100*剩余天数
  const expectedTotal = (110 + 100 * remaining).toFixed(2);
  await slider.evaluate((el) => { el.value = '100'; el.dispatchEvent(new window.Event('change', { bubbles: true })); });
  await expect(result).toContainText('模拟月底总消费 ¥' + expectedTotal);
  // 重置回 blendedDaily，真实预测摘要不变
  await page.locator('#simResetBtn').click();
  const summaryAfter = await page.locator('#forecastCollapsedSummary').textContent();
  expect(summaryAfter).toBe(summaryBefore);
  await expect(page.locator('#forecastBody')).toContainText('综合预计月底总消费');
});

test('预测模拟器：月末最后一天滑杆禁用', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 12, 0, 0) });
  await openApp(page, {
    collegeLifeExpensesV1: JSON.stringify([
      exp('a', 30, '正餐', '午餐', '2026-12-31'),
      exp('b', 20, '非正餐', '奶茶', '2026-12-30')
    ]),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS)
  });
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await page.locator('#forecastSectionToggle').click();
  await expect(page.locator('#simDailySlider')).toBeDisabled();
  await expect(page.locator('#forecastSimulator')).toContainText('本月最后一天，预测即实际');
});
