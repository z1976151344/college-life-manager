// 可靠性 E2E：真实交互 + localStorage 持久化结果断言。
// 覆盖保存/删除/备注/评价/预算/复盘/主题/玻璃设置失败回滚、
// 备份导出/恢复/恶意导入/恢复中断、多标签、SW 离线、深色、点击动画。
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const SETTINGS = {
  living: 2000, study: 200, fixed: 120, entertainment: 80,
  unexpected: 200, nonmeal: 150, dailyDining: 35
};

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}

function expense(id, amount, category = '非正餐', subcategory = '奶茶饮料', date = todayKey(), note = '') {
  return { id, amount, category, subcategory, satisfaction: '', date, note, createdAt: '' };
}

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

function baseSeed(expenses = [expense('e1', 12)], extra = {}) {
  return {
    collegeLifeExpensesV1: JSON.stringify(expenses),
    collegeLifeBudgetSettingsV2: JSON.stringify(SETTINGS),
    ...extra
  };
}

async function storedExpenses(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeExpensesV1') || '[]'));
}

async function toastText(page) {
  return page.evaluate(() => document.getElementById('toast')?.textContent || '');
}

async function failSetItem(page, keys) {
  await page.evaluate((failKeys) => {
    if (!window.__origSetItem) window.__origSetItem = Storage.prototype.setItem;
    const original = window.__origSetItem;
    Storage.prototype.setItem = function (key, value) {
      if (failKeys.includes(key)) {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      }
      return original.call(this, key, value);
    };
  }, keys);
}

async function restoreSetItem(page) {
  await page.evaluate(() => {
    if (window.__origSetItem) Storage.prototype.setItem = window.__origSetItem;
  });
}

async function gotoRecord(page) {
  await page.locator('.nav-button[data-page="recordPage"]').click();
  await expect(page.locator('#recordPage.active')).toHaveCount(1);
}

async function expandRecent(page) {
  const hidden = await page.evaluate(() => document.getElementById('recentRecordsSectionBody')?.hidden);
  if (hidden) await page.locator('#recentRecordsSectionToggle').click();
}

async function addExpense(page, amount, note = '') {
  await gotoRecord(page);
  await page.locator('[data-category="非正餐"]').click();
  await page.locator('[data-subcategory="奶茶饮料"]').click();
  await page.locator('#amountInput').fill(String(amount));
  if (note) await page.locator('#expenseNote').fill(note);
  await page.locator('#expenseForm button[type="submit"]').click();
  const satisfaction = page.locator('#satisfactionModal:not([hidden]) [data-satisfaction="neutral"]');
  if (await satisfaction.count()) {
    await satisfaction.click().catch(() => {});
  }
}

test('新增消费成功并持久化，刷新后仍在', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await addExpense(page, '18.50', '测试奶茶');
  await expect.poll(async () => (await storedExpenses(page)).length).toBe(1);
  const rows = await storedExpenses(page);
  expect(rows[0].amount).toBe(18.5);
  expect(rows[0].note).toBe('测试奶茶');
  expect(await page.locator('#amountInput').inputValue()).toBe('');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect((await storedExpenses(page)).length).toBe(1);
  await gotoRecord(page);
  await expandRecent(page);
  await expect(page.locator('#expenseList')).toContainText('18.50');
});

test('新增消费保存失败：保留输入、不误报成功、不落盘', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await failSetItem(page, ['collegeLifeExpensesV1']);
  await addExpense(page, '18.50', '别丢');
  await expect.poll(() => toastText(page)).toContain('未保存');
  expect(await page.locator('#amountInput').inputValue()).toBe('18.50');
  expect(await page.locator('#expenseNote').inputValue()).toBe('别丢');
  expect((await storedExpenses(page)).length).toBe(0);
});

test('快速连点保存不生成重复记录', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await gotoRecord(page);
  await page.locator('[data-category="正餐"]').click();
  await page.locator('[data-subcategory="午餐"]').click();
  await page.locator('#amountInput').fill('20');
  const submit = page.locator('#expenseForm button[type="submit"]');
  await submit.click();
  await submit.click();
  await submit.click();
  await page.waitForTimeout(400);
  expect((await storedExpenses(page)).length).toBe(1);
});

test('删除成功并持久化', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12), expense('e2', 30, '正餐', '午餐')]));
  await gotoRecord(page);
  await expandRecent(page);
  await page.locator('[data-delete-id="e1"]').click();
  await expect.poll(async () => (await storedExpenses(page)).length).toBe(1);
  expect((await storedExpenses(page))[0].id).toBe('e2');
});

test('删除保存失败回滚原记录', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12)]));
  await failSetItem(page, ['collegeLifeExpensesV1']);
  await gotoRecord(page);
  await expandRecent(page);
  await page.locator('[data-delete-id="e1"]').click();
  await expect.poll(() => toastText(page)).toContain('未保存');
  expect((await storedExpenses(page)).length).toBe(1);
  await expect(page.locator('[data-delete-id="e1"]')).toHaveCount(1);
});

test('备注修改成功；失败时弹窗保留且输入不丢', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12, '非正餐', '奶茶饮料', todayKey(), '旧备注')]));
  await gotoRecord(page);
  await expandRecent(page);
  await page.locator('#expenseList .record-item').first().click();
  await expect(page.locator('#detailModal')).toBeVisible();
  await page.locator('#detailNoteInput').fill('新备注');
  await page.locator('#detailSave').click();
  await expect.poll(async () => (await storedExpenses(page))[0].note).toBe('新备注');

  await failSetItem(page, ['collegeLifeExpensesV1']);
  await page.locator('#expenseList .record-item').first().click();
  await page.locator('#detailNoteInput').fill('失败也要保留');
  await page.locator('#detailSave').click();
  await expect.poll(() => toastText(page)).toContain('未保存');
  await expect(page.locator('#detailModal')).toBeVisible();
  expect(await page.locator('#detailNoteInput').inputValue()).toBe('失败也要保留');
  expect((await storedExpenses(page))[0].note).toBe('新备注');
});

test('评价保存失败不关弹窗不误报', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await failSetItem(page, ['collegeLifeExpensesV1']);
  // 先恢复写入能力完成新增，再在评价阶段失败
  await restoreSetItem(page);
  await gotoRecord(page);
  await page.locator('[data-category="非正餐"]').click();
  await page.locator('[data-subcategory="奶茶饮料"]').click();
  await page.locator('#amountInput').fill('15');
  await page.locator('#expenseForm button[type="submit"]').click();
  await expect(page.locator('#satisfactionModal')).toBeVisible();
  await failSetItem(page, ['collegeLifeExpensesV1']);
  await page.locator('#satisfactionModal [data-satisfaction="worth"]').click();
  await expect.poll(() => toastText(page)).toContain('未保存');
  await expect(page.locator('#satisfactionModal')).toBeVisible();
  expect((await storedExpenses(page))[0].satisfaction || '').toBe('');
});

test('预算修改成功并写调整历史', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  const input = page.locator('[data-setting="living"]');
  await input.click();
  await input.fill('2500');
  await input.dispatchEvent('change');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')).living)).toBe(2500);
  const history = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetHistoryV1') || '[]'));
  expect(history.length).toBe(1);
  expect(history[0].before).toBe(2000);
  expect(history[0].after).toBe(2500);
});

test('预算保存失败：输入框/内存/持久化一致回滚', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await failSetItem(page, ['collegeLifeBudgetSettingsV2']);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  const input = page.locator('[data-setting="living"]');
  await input.click();
  await input.fill('2500');
  await input.dispatchEvent('change');
  await expect.poll(() => toastText(page)).toContain('未保存');
  expect(await input.inputValue()).toBe('2000.00');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')).living)).toBe(2000);
});

test('预算防抖快速连改两字段：成功全落盘，失败全回滚', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('[data-setting="study"]').fill('300');
  await page.locator('[data-setting="fixed"]').fill('180');
  await page.waitForTimeout(700);
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')));
  expect(stored.study).toBe(300);
  expect(stored.fixed).toBe(180);

  await failSetItem(page, ['collegeLifeBudgetSettingsV2']);
  await page.locator('[data-setting="study"]').fill('999');
  await page.locator('[data-setting="fixed"]').fill('888');
  await page.waitForTimeout(700);
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')));
  expect(stored.study).toBe(300);
  expect(stored.fixed).toBe(180);
  expect(await page.locator('[data-setting="study"]').inputValue()).toBe('300.00');
  expect(await page.locator('[data-setting="fixed"]').inputValue()).toBe('180.00');
});

test('预算清空输入不把中间值落盘', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  const input = page.locator('[data-setting="living"]');
  await input.click();
  await input.fill('2500');
  await input.fill('');
  await page.waitForTimeout(700);
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')).living)).toBe(2000);
});

test('复盘确认保存失败不标记完成，成功后持久化', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12)]));
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await failSetItem(page, ['collegeLifeReviewHistoryV1']);
  await page.locator('#openReviewButton').click();
  await expect(page.locator('#reviewModal')).toBeVisible();
  await page.locator('#reviewConfirm').click();
  await expect.poll(() => toastText(page)).toContain('保存失败');
  await expect(page.locator('#reviewModal')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeReviewHistoryV1'))).toBeNull();

  await restoreSetItem(page);
  await page.locator('#reviewConfirm').click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeReviewHistoryV1') || '[]').length)).toBe(1);
});

test('深色模式持久化；保存失败真实反馈', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  await page.locator('[data-theme="dark"]').click();
  await page.locator('#themeConfirmButton').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('collegeLifeThemeV1'))).toBe('dark');
  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe('dark');

  await failSetItem(page, ['collegeLifeThemeV1']);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  await page.locator('[data-theme="light"]').click();
  await page.locator('#themeConfirmButton').click();
  await expect.poll(() => toastText(page)).toContain('保存失败');
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeThemeV1'))).toBe('dark');
});

test('备份导出完整：含消费/预算/玻璃/遗留键并记录时间', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12)], {
    collegeLifeAchievementsV1: '{"preserve":"legacy"}',
    collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 80, blur: 40, highlight: 70 })
  }));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#exportBackupButton').click();
  const download = await downloadPromise;
  const filePath = await download.path();
  const backup = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  expect(backup.app).toBe('大学生生活费管家');
  expect(backup.version).toBe(1);
  expect(JSON.parse(backup.data.collegeLifeExpensesV1)).toHaveLength(1);
  expect(backup.data.collegeLifeAchievementsV1).toContain('legacy');
  expect(JSON.parse(backup.data.collegeLifeGlassSettingsV1).intensity).toBe(80);
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeLastBackupV1'))).toBeTruthy();
});

test('备份导出读取失败不生成文件不假成功', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12)]));
  await page.evaluate(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'collegeLifeExpensesV1') throw new Error('read fail');
      return original.call(this, key);
    };
  });
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await page.locator('#exportBackupButton').click();
  await expect.poll(() => toastText(page)).toContain('未生成备份');
  await page.waitForTimeout(500);
  expect(downloaded).toBe(false);
});

function backupFile(data, extra = {}) {
  return {
    name: 'life-manager-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      app: '大学生生活费管家', version: 1,
      exportedAt: '2026-12-01T00:00:00.000Z', data, ...extra
    }))
  };
}

async function importBackup(page, file) {
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#backupFileInput').setInputFiles(file);
}

test('合法备份恢复：数据替换、白名单缺失键清除、其他应用键不动', async ({ page }) => {
  await openApp(page, baseSeed([expense('old', 99)], {
    collegeLifeReviewHistoryV1: JSON.stringify([{ month: '2026-11', reviewedAt: 'x' }]),
    otherAppData: 'keep-me'
  }));
  await importBackup(page, backupFile({
    collegeLifeExpensesV1: JSON.stringify([expense('new', 5, '正餐', '午餐')]),
    collegeLifeBudgetSettingsV2: JSON.stringify({ ...SETTINGS, living: 1900 }),
    collegeLifeThemeV1: 'dark'
  }));
  await page.waitForLoadState('load');
  await page.waitForTimeout(900);
  const rows = await storedExpenses(page);
  expect(rows).toHaveLength(1);
  expect(rows[0].id).toBe('new');
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeReviewHistoryV1'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('otherAppData'))).toBe('keep-me');
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeThemeV1'))).toBe('dark');
});

test('非法备份恢复：坏 JSON / 错应用 / 错版本均不改当前数据', async ({ page }) => {
  await openApp(page, baseSeed([expense('keep', 42)]));
  await importBackup(page, {
    name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{not json')
  });
  await expect.poll(() => toastText(page)).toContain('无法恢复');
  expect((await storedExpenses(page))[0].id).toBe('keep');

  await importBackup(page, backupFile(
    { collegeLifeExpensesV1: '[]' }, { app: '别的应用' }));
  await expect.poll(() => toastText(page)).toContain('不是大学生生活费管家');
  expect((await storedExpenses(page))[0].id).toBe('keep');

  await importBackup(page, backupFile(
    { collegeLifeExpensesV1: '[]' }, { version: 99 }));
  await expect.poll(() => toastText(page)).toContain('版本不受支持');
  expect((await storedExpenses(page))[0].id).toBe('keep');
});

test('恶意备份：任意键不写入、XSS 分类不执行', async ({ page }) => {
  await openApp(page, baseSeed([expense('keep', 42)]));
  const evilCategory = '<img src=x onerror="window.__xss=1">';
  await importBackup(page, backupFile({
    collegeLifeExpensesV1: JSON.stringify([
      expense('evil', 10, evilCategory, '', todayKey(), '<script>window.__xss=2</script>')
    ]),
    evilKey: 'pwned',
    collegeLifeSummaryV1: '{}'
  }));
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => localStorage.getItem('evilKey'))).toBeNull();
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await gotoRecord(page);
  await expandRecent(page);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  await expect(page.locator('#expenseList img')).toHaveCount(0);
});

test('恢复中断（写入失败）回滚原数据完整保留', async ({ page }) => {
  await openApp(page, baseSeed([expense('orig', 42)], {
    collegeLifeThemeV1: 'light'
  }));
  await failSetItem(page, ['collegeLifeExpensesV1']);
  await importBackup(page, backupFile({
    collegeLifeExpensesV1: JSON.stringify([expense('new', 5)]),
    collegeLifeThemeV1: 'dark',
    collegeLifeBudgetSettingsV2: JSON.stringify({ ...SETTINGS, living: 1900 })
  }));
  await expect.poll(() => toastText(page)).toContain('已恢复为恢复前的数据');
  const rows = await storedExpenses(page);
  expect(rows).toHaveLength(1);
  expect(rows[0].id).toBe('orig');
  expect(await page.evaluate(() => localStorage.getItem('collegeLifeThemeV1'))).toBe('light');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')).living)).toBe(2000);
});

test('异常日期/结构条目保留不丢、统计不计入', async ({ page }) => {
  const invalid = { id: 'bad-date', amount: 777, category: '非正餐', subcategory: '', date: '2026-02-30', note: '', createdAt: '' };
  await openApp(page, baseSeed([expense('good', 20), invalid]));
  await addExpense(page, '10');
  await expect.poll(async () => (await storedExpenses(page)).length).toBe(3);
  const rows = await storedExpenses(page);
  expect(rows.some((r) => r.id === 'bad-date' && r.amount === 777)).toBe(true);
  await page.locator('.nav-button[data-page="homePage"]').click();
  await expect(page.locator('#homeMonthSpent')).toContainText('30.00');
});

test('重复 ID 删除一笔不删另一笔', async ({ page }) => {
  await openApp(page, baseSeed([
    expense('dup', 11), expense('dup', 22, '正餐', '午餐')
  ]));
  await gotoRecord(page);
  await expandRecent(page);
  await page.locator('#expenseList [data-delete-id]').first().click();
  await expect.poll(async () => (await storedExpenses(page)).length).toBe(1);
});

test('多标签页：记账与主题同步', async ({ context }) => {
  const pageA = await context.newPage();
  await openApp(pageA, baseSeed([]));
  const pageB = await context.newPage();
  pageB.on('dialog', (dialog) => dialog.accept());
  await pageB.goto('/index.html');
  await pageB.evaluate(() => document.getElementById('splashScreen')?.remove());

  await addExpense(pageA, '33');
  await expect.poll(async () => (await storedExpenses(pageB)).length).toBe(1);
  await pageB.locator('.nav-button[data-page="homePage"]').click();
  await expect(pageB.locator('#homeMonthSpent')).toContainText('33.00');

  await pageA.locator('.nav-button[data-page="budgetPage"]').click();
  await pageA.locator('#themeToggle').click();
  await pageA.locator('[data-theme="dark"]').click();
  await pageA.locator('#themeConfirmButton').click();
  await expect.poll(() => pageB.evaluate(() =>
    document.documentElement.getAttribute('data-theme'))).toBe('dark');
});

test('液态玻璃调节：即时生效、持久化、刷新保持、恢复默认', async ({ page }) => {
  await openApp(page, baseSeed([]));
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  const slider = page.locator('#glassIntensity');
  await expect(slider).toHaveValue('60');
  await slider.fill('90');
  await slider.dispatchEvent('change');
  await page.locator('#themeConfirmButton').click();
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-i'))).toBe('0.9');
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeGlassSettingsV1')).intensity)).toBe(90);

  await page.reload();
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-i'))).toBe('0.9');
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  await expect(page.locator('#glassIntensity')).toHaveValue('90');

  await page.locator('#glassResetButton').click();
  await page.locator('#themeConfirmButton').click();
  await expect.poll(() => page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeGlassSettingsV1')).intensity)).toBe(60);
});

test('液态玻璃保存失败全站不变、待确认滑杆保留、取消恢复', async ({ page }) => {
  await openApp(page, baseSeed([], {
    collegeLifeGlassSettingsV1: JSON.stringify({ intensity: 60, blur: 55, highlight: 60 })
  }));
  await failSetItem(page, ['collegeLifeGlassSettingsV1']);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#themeToggle').click();
  const slider = page.locator('#glassIntensity');
  await slider.fill('95');
  await slider.dispatchEvent('change');
  await page.locator('#themeConfirmButton').click();
  await expect.poll(() => toastText(page)).toContain('保存失败');
  expect(await page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--lg-i'))).toBe('0.6');
  await expect(slider).toHaveValue('95');
  await page.locator('#themeCancelButton').click();
  await expect(slider).toHaveValue('60');
});

test('点击动画存在且不阻断操作', async ({ page }) => {
  await openApp(page, baseSeed([]));
  const transition = await page.evaluate(() => {
    const button = document.querySelector('.nav-button[data-page="recordPage"]');
    return getComputedStyle(button).transitionProperty;
  });
  expect(transition).toContain('transform');
  await page.locator('.nav-button[data-page="recordPage"]').click();
  await expect(page.locator('#recordPage.active')).toHaveCount(1);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await expect(page.locator('#budgetPage.active')).toHaveCount(1);
});

test('首页与统计页同数据金额一致', async ({ page }) => {
  await openApp(page, baseSeed([
    expense('a', 20), expense('b', 30, '正餐', '午餐'), expense('c', 5, '学习成长', '教材资料')
  ]));
  await expect(page.locator('#homeMonthSpent')).toContainText('55.00');
  await page.locator('.nav-button[data-page="statsPage"]').click();
  await expect(page.locator('#statsMonthSpent')).toContainText('55.00');
  await expect(page.locator('#statsRecordedExpenseCount')).toContainText('3 笔');
});

test('移动与桌面视口无横向溢出，深浅色可读', async ({ page }) => {
  await openApp(page, baseSeed([expense('e1', 12)]));
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(viewport);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => {
        document.documentElement.setAttribute('data-theme', t);
      }, theme);
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      const cardBg = await page.evaluate(() => {
        const card = document.querySelector('#homePage .card');
        return card ? getComputedStyle(card).backgroundColor : '';
      });
      expect(cardBg).not.toBe('');
      if (theme === 'dark') {
        // 深色卡面不得发浅（浅灰紫问题回归检查）：RGB 各通道应偏低
        const match = cardBg.match(/[\d.]+/g).map(Number);
        expect(Math.max(match[0], match[1], match[2])).toBeLessThan(90);
      }
    }
  }
});

test('Service Worker 注册、缓存 v2.1.3、离线可打开', async ({ context, page }) => {
  await openApp(page, baseSeed([expense('e1', 12)]));
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => page.evaluate(async () => {
    const keys = await caches.keys();
    return keys;
  })).toContain('college-life-manager-v2.1.3');

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.evaluate(() => document.getElementById('splashScreen')?.remove());
  await expect(page.locator('.page.active')).toHaveCount(1);
  await expect(page.locator('#homeMonthSpent')).toContainText('12.00');
  await context.setOffline(false);
});

test('预算建议采用保存失败回滚预算', async ({ page }) => {
  const now = new Date();
  const monthKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const analysis = {
    version: 2, monthKey, generatedAt: new Date().toISOString(),
    status: 'ready', omittedCount: 0, message: '',
    suggestions: [{
      key: 'study', label: '学习成长预算', status: 'ready',
      current: 200, suggested: 260, average: 236,
      first: { month: '2026-10', spent: 230, count: 3 },
      second: { month: '2026-11', spent: 242, count: 3 },
      reason: '测试建议', applied: false
    }]
  };
  await openApp(page, baseSeed([], {
    collegeLifeBudgetAnalysisV1: JSON.stringify(analysis)
  }));
  await failSetItem(page, ['collegeLifeBudgetSettingsV2']);
  await page.locator('.nav-button[data-page="budgetPage"]').click();
  await page.locator('#openBudgetAssistantButton').click();
  await page.locator('[data-apply-key="study"]').click();
  await expect.poll(() => toastText(page)).toContain('未保存');
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetSettingsV2')).study)).toBe(200);
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('collegeLifeBudgetHistoryV1') || '[]').length)).toBe(0);
});
